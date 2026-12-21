import {
  PARETI_STANZA,
  type GrigliaLux,
  type PareteStanza,
  type RisultatoIlluminamento,
} from './illuminamento.ts';

/**
 * Riepilogo dell'illuminamento della stanza (compito 5.3c): lux medio, minimo e massimo per
 * superficie, uniformità e lumen persi da finestre e porte. Funzioni pure sui risultati di
 * `calcolaIlluminamento`. Spiegazione: docs/fisica.md, «Riepilogo dei lux».
 */

export interface StatisticheLux {
  /** Media pesata con l'area dei punti (lux). */
  medioLux: number;
  minimoLux: number;
  massimoLux: number;
  /** Uniformità U₀ = minimo / medio (0–1); null se il medio è 0 (stanza al buio). */
  uniformita: number | null;
  /** Punti usati (quelli `escluso`, su aperture o sotto la lampada, non contano). */
  punti: number;
}

/**
 * Statistiche di una o più griglie insieme (es. le quattro pareti). I punti `escluso` (su finestre e
 * porte, o sotto la lampada) non contano. Ogni punto pesa quanto l'area della sua cella, così griglie di superfici
 * diverse si possono unire. null se non resta nessun punto.
 */
export function statisticheLux(griglie: readonly GrigliaLux[]): StatisticheLux | null {
  let somma = 0;
  let area = 0;
  let minimo = Infinity;
  let massimo = -Infinity;
  let punti = 0;
  for (const g of griglie) {
    const areaCella = (g.lunghezzaUM * g.lunghezzaVM) / (g.nU * g.nV);
    for (let i = 0; i < g.lux.length; i++) {
      if (g.escluso?.[i]) continue;
      const e = g.lux[i] ?? 0;
      somma += e * areaCella;
      area += areaCella;
      if (e < minimo) minimo = e;
      if (e > massimo) massimo = e;
      punti++;
    }
  }
  if (punti === 0 || area === 0) return null;
  const medio = somma / area;
  return {
    medioLux: medio,
    minimoLux: minimo,
    massimoLux: massimo,
    uniformita: medio > 0 ? minimo / medio : null,
    punti,
  };
}

/** Fattore di luce diurna di una o più griglie (compito 6.1b), in percentuale. */
export interface StatisticheFattoreLuceDiurna {
  /** Media pesata con l'area dei punti (%). */
  medio: number;
  minimo: number;
  massimo: number;
  punti: number;
}

/** Valori di ogni punto non escluso, con l'area della sua cella; null se una griglia non li ha. */
function puntiValidi(
  griglie: readonly GrigliaLux[],
  valori: (g: GrigliaLux) => Float32Array | null,
): { valore: number; area: number }[] | null {
  const lista: { valore: number; area: number }[] = [];
  for (const g of griglie) {
    const v = valori(g);
    if (!v) return null;
    const area = (g.lunghezzaUM * g.lunghezzaVM) / (g.nU * g.nV);
    for (let i = 0; i < v.length; i++) if (!g.escluso?.[i]) lista.push({ valore: v[i] ?? 0, area });
  }
  return lista;
}

/**
 * Medio (pesato con l'area), minimo e massimo del fattore di luce diurna sui punti non esclusi.
 * null di notte (griglie senza fattore di luce diurna) o se non resta nessun punto.
 */
export function statisticheFattoreLuceDiurna(
  griglie: readonly GrigliaLux[],
): StatisticheFattoreLuceDiurna | null {
  const lista = puntiValidi(griglie, (g) => g.fattoreLuceDiurna);
  if (!lista || lista.length === 0) return null;
  const area = lista.reduce((s, p) => s + p.area, 0);
  return {
    medio: lista.reduce((s, p) => s + p.valore * p.area, 0) / area,
    minimo: Math.min(...lista.map((p) => p.valore)),
    massimo: Math.max(...lista.map((p) => p.valore)),
    punti: lista.length,
  };
}

/**
 * Quota (0–1, pesata con l'area) dei punti non esclusi con almeno `sogliaLux`: sui lux totali
 * (lampada + giorno) o sulla sola luce del giorno. null se mancano i valori o i punti. La soglia la
 * sceglie chi chiama: i livelli indicativi hanno bisogno di una fonte (src/data/sources.json).
 */
export function quotaSopraSoglia(
  griglie: readonly GrigliaLux[],
  sogliaLux: number,
  valori: 'lux' | 'luxGiorno' = 'lux',
): number | null {
  const lista = puntiValidi(griglie, (g) => g[valori]);
  if (!lista || lista.length === 0) return null;
  const area = lista.reduce((s, p) => s + p.area, 0);
  return lista.reduce((s, p) => s + (p.valore >= sogliaLux ? p.area : 0), 0) / area;
}

export type TipoApertura = 'finestra' | 'porta';

export interface LucePersaApertura {
  id: string;
  tipo: TipoApertura;
  /** Lumen che escono dall'apertura (quelli riflessi dal vetro restano nella stanza). */
  lumenPersi: number;
  /** Frazione dei lumen usciti dal paralume (0–1). */
  quota: number;
}

export interface RiepilogoIlluminamento {
  pavimento: StatisticheLux | null;
  pianoLavoro: StatisticheLux | null;
  /** Tutte le pareti insieme, senza le aperture. */
  pareti: StatisticheLux | null;
  perParete: Record<PareteStanza, StatisticheLux | null>;
  aperture: LucePersaApertura[];
  lumenPersiFinestre: number;
  lumenPersiPorte: number;
  /** Lumen usciti dal paralume (= quelli distribuiti nella stanza). */
  emessiLm: number;
}

/**
 * Riepilogo del risultato. `tipi` dice se ogni apertura (per id) è una finestra o una porta; le
 * aperture senza tipo contano come finestre.
 */
export function riepilogoIlluminamento(
  r: RisultatoIlluminamento,
  tipi: Readonly<Record<string, TipoApertura>>,
): RiepilogoIlluminamento {
  const emessi = r.bilancio.emessiLm;
  const aperture = r.aperture.map((a): LucePersaApertura => ({
    id: a.id,
    tipo: tipi[a.id] ?? 'finestra',
    lumenPersi: a.lumenUsciti,
    quota: emessi > 0 ? a.lumenUsciti / emessi : 0,
  }));
  const somma = (tipo: TipoApertura) =>
    aperture.filter((a) => a.tipo === tipo).reduce((s, a) => s + a.lumenPersi, 0);
  return {
    pavimento: statisticheLux([r.pavimento]),
    pianoLavoro: statisticheLux([r.pianoLavoro]),
    pareti: statisticheLux(PARETI_STANZA.map((p) => r.pareti[p])),
    perParete: Object.fromEntries(
      PARETI_STANZA.map((p) => [p, statisticheLux([r.pareti[p]])]),
    ) as Record<PareteStanza, StatisticheLux | null>,
    aperture,
    lumenPersiFinestre: somma('finestra'),
    lumenPersiPorte: somma('porta'),
    emessiLm: emessi,
  };
}
