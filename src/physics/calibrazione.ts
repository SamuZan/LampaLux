import { quotaLumenPerBanda } from './colore.ts';
import { alphaDaTd } from './filamento.ts';
import { corpoKubelkaMunk, riflettanzaFresnel } from './parete.ts';
import { bandeUniformi, N_CAMPIONI, type Bande } from './spettro.ts';

/**
 * Calibrazione del materiale: dai lux misurati con il luxmetro dello smartphone attraverso i
 * gradini del campione al coefficiente di assorbimento. Spiegazione e limiti: docs/fisica.md,
 * «Calibrazione».
 *
 * 1. Trasmissione di ogni gradino: T = lux con il gradino / lux senza campione.
 * 2. Retta ai minimi quadrati di ln T contro lo spessore: ln T = b − α d. La pendenza dà α
 *    (luminoso); l'intercetta b raccoglie le perdite che non dipendono dallo spessore (riflessioni
 *    sulle facce, luce diffusa che non arriva al sensore) e non entra in α.
 * 3. Spettro: si cerca il TD «equivalente» per cui la conversione TD → α (filamento.ts), con il
 *    colore HEX del filamento, dà la stessa pendenza luminosa sugli spessori misurati. Così le 8
 *    bande hanno gli stessi rapporti dei filamenti del database. Trasmissione e TD equivalente usano
 *    la stessa riflettanza R∞ del materiale (parete.ts, Kubelka-Munk) che userà la simulazione.
 */

export interface MisuraGradino {
  spessoreMm: number;
  lux: number;
}

export interface MisureCalibrazione {
  /** Lux senza campione, con lampada e telefono nella stessa posizione. */
  riferimentoLux: number;
  gradini: readonly MisuraGradino[];
}

export type ErroreCalibrazione =
  'riferimento_mancante' | 'pochi_gradini' | 'trasmissione_crescente';

export type AvvisoCalibrazione =
  'lux_bassi' | 'sopra_riferimento' | 'retta_imprecisa' | 'td_non_trovato';

export interface RisultatoCalibrazione {
  /** Coefficiente di assorbimento luminoso (1/mm), pendenza della retta. */
  alphaLuminosoPerMm: number;
  /** Trasmissione a spessore zero secondo la retta (e^b). */
  trasmissioneSpessoreZero: number;
  /** Bontà della retta, da 0 a 1 (coefficiente di determinazione). */
  r2: number;
  /** TD equivalente (mm); null se il colore non permette di riprodurre la pendenza. */
  tdEquivalenteMm: number | null;
  alphaPerMm: Bande;
  /** Riflettanza R∞ per banda usata nel calcolo (tutta zero per un materiale che non diffonde). */
  riflettanzaInfinita: Bande;
  /** Gradini usati nel calcolo (lux > 0). */
  gradiniUsati: number;
  avvisi: AvvisoCalibrazione[];
}

export type EsitoCalibrazione =
  { ok: true; risultato: RisultatoCalibrazione } | { ok: false; errore: ErroreCalibrazione };

/**
 * Sotto questa lettura il luxmetro di un telefono (che di solito mostra numeri interi) sbaglia di
 * oltre il 10%: soglia dell'interfaccia per l'avviso, non un dato tecnico.
 */
export const LUX_MINIMI_AFFIDABILI = 10;
/** Sotto questo valore di r² la retta spiega male le misure: avviso dell'interfaccia. */
export const R2_MINIMO = 0.95;

const QUOTE_SPETTRO_PIATTO: Bande = quotaLumenPerBanda(new Array<number>(N_CAMPIONI).fill(1));

/**
 * Trasmissione luminosa (spettro piatto) di una lastra a incidenza normale, Fresnel compreso, con
 * l'attenuazione α e la riflettanza R∞ di ogni banda (parete.ts).
 */
export function trasmissioneLuminosa(
  alpha: Bande,
  spessoreMm: number,
  n: number,
  riflettanzaInfinita: Bande,
): number {
  const passaggio = (1 - riflettanzaFresnel(n, 0)) ** 2;
  return alpha.reduce(
    (s, a, i) =>
      s +
      (QUOTE_SPETTRO_PIATTO[i] ?? 0) *
        passaggio *
        corpoKubelkaMunk(a * spessoreMm, riflettanzaInfinita[i] ?? 0).trasmessa,
    0,
  );
}

/** Retta ai minimi quadrati y = b − α x; r² = 1 se i punti sono allineati. */
function retta(punti: readonly { x: number; y: number }[]) {
  const n = punti.length;
  const mx = punti.reduce((s, p) => s + p.x, 0) / n;
  const my = punti.reduce((s, p) => s + p.y, 0) / n;
  let sxx = 0;
  let sxy = 0;
  let syy = 0;
  for (const p of punti) {
    sxx += (p.x - mx) ** 2;
    sxy += (p.x - mx) * (p.y - my);
    syy += (p.y - my) ** 2;
  }
  const pendenza = sxy / sxx;
  const r2 = syy === 0 ? 1 : (sxy * sxy) / (sxx * syy);
  return { alpha: -pendenza, b: my - pendenza * mx, r2 };
}

/**
 * α luminoso che una calibrazione misurerebbe sugli spessori dati per un materiale con questi α per
 * banda: pendenza della retta di ln T. Serve anche a confrontare la calibrazione con il database.
 */
export function pendenzaLuminosa(
  alpha: Bande,
  spessori: readonly number[],
  n: number,
  riflettanzaInfinita: Bande,
): number {
  return retta(
    spessori.map((d) => ({
      x: d,
      y: Math.log(trasmissioneLuminosa(alpha, d, n, riflettanzaInfinita)),
    })),
  ).alpha;
}

/**
 * Intervallo della ricerca del TD equivalente (mm). Non sono dati: sotto 0,05 mm le trasmissioni
 * calcolate vanno sotto il più piccolo numero rappresentabile (e la pendenza non è più definita),
 * e nessun luxmetro di telefono misura pendenze così forti; sopra 1 m il materiale è trasparente.
 */
const TD_RICERCA_MM = [0.05, 1000] as const;

/**
 * TD per cui alphaDaTd(TD, hex) dà, sugli stessi spessori misurati, una retta di ln T con pendenza
 * `alpha`. La pendenza cala quando il TD cresce: bisezione sul logaritmo del TD. null se nessun TD
 * dell'intervallo di ricerca riproduce la pendenza misurata.
 */
function tdEquivalente(
  alpha: number,
  hex: string,
  n: number,
  riflettanzaInfinita: Bande,
  spessori: readonly number[],
) {
  const pendenza = (td: number) =>
    pendenzaLuminosa(alphaDaTd(td, hex, n, riflettanzaInfinita), spessori, n, riflettanzaInfinita);
  let basso = Math.log(TD_RICERCA_MM[0]);
  let alto = Math.log(TD_RICERCA_MM[1]);
  if (pendenza(Math.exp(basso)) < alpha || pendenza(Math.exp(alto)) > alpha) return null;
  for (let k = 0; k < 80; k++) {
    const medio = (basso + alto) / 2;
    if (pendenza(Math.exp(medio)) > alpha) basso = medio;
    else alto = medio;
  }
  return Math.exp((basso + alto) / 2);
}

/**
 * Dai lux misurati ai coefficienti del materiale. `n` è l'indice di rifrazione, `riflettanzaInfinita`
 * la R∞ per banda del materiale (src/data/filamenti.ts, `riflettanzaPerCalcolo`).
 */
export function calibra(
  misure: MisureCalibrazione,
  hex: string,
  n: number,
  riflettanzaInfinita: Bande,
): EsitoCalibrazione {
  if (!(misure.riferimentoLux > 0)) return { ok: false, errore: 'riferimento_mancante' };
  const validi = misure.gradini.filter((g) => g.spessoreMm > 0 && g.lux > 0);
  const spessori = validi.map((g) => g.spessoreMm);
  const d1 = Math.min(...spessori);
  const d2 = Math.max(...spessori);
  if (validi.length < 2 || !(d2 > d1)) return { ok: false, errore: 'pochi_gradini' };

  const { alpha, b, r2 } = retta(
    validi.map((g) => ({ x: g.spessoreMm, y: Math.log(g.lux / misure.riferimentoLux) })),
  );
  if (!(alpha > 0)) return { ok: false, errore: 'trasmissione_crescente' };

  const avvisi: AvvisoCalibrazione[] = [];
  if (validi.some((g) => g.lux < LUX_MINIMI_AFFIDABILI)) avvisi.push('lux_bassi');
  if (validi.some((g) => g.lux > misure.riferimentoLux)) avvisi.push('sopra_riferimento');
  if (r2 < R2_MINIMO) avvisi.push('retta_imprecisa');

  const td = tdEquivalente(alpha, hex, n, riflettanzaInfinita, spessori);
  let alphaPerMm: Bande;
  if (td === null) {
    avvisi.push('td_non_trovato');
    alphaPerMm = bandeUniformi(alpha);
  } else alphaPerMm = alphaDaTd(td, hex, n, riflettanzaInfinita);

  return {
    ok: true,
    risultato: {
      alphaLuminosoPerMm: alpha,
      trasmissioneSpessoreZero: Math.exp(b),
      r2,
      tdEquivalenteMm: td,
      alphaPerMm,
      riflettanzaInfinita: [...riflettanzaInfinita],
      gradiniUsati: validi.length,
      avvisi,
    },
  };
}
