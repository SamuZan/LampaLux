import { INDICE_RIFRAZIONE_VETRO, TRASMISSIONE_VETRO_FLOAT_4MM } from './constants.ts';

/**
 * Riflessione dei vetri delle finestre (compito 5.3c) e trasmissione della luce del sole (6.1a).
 * Spiegazione: docs/fisica.md, «Vetri» e «Sole».
 *
 * Ogni faccia riflette secondo Fresnel (luce non polarizzata, media delle componenti s e p). Le
 * lastre sono senza assorbimento e le riflessioni multiple tra le facce si sommano in intensità
 * (le lastre sono molto più spesse della lunghezza di coerenza della luce): per m facce uguali,
 * ognuna con riflettanza r, la pila riflette R = m·r / (1 + (m − 1)·r) (formula di Stokes),
 * calcolata a parte per s e p. Funzioni pure.
 */

export type TipoVetro = 'nessuno' | 'singolo' | 'doppio' | 'triplo';

/** Lastre di vetro di ogni tipo; ogni lastra ha due facce. */
export const LASTRE_VETRO: Readonly<Record<TipoVetro, number>> = {
  nessuno: 0,
  singolo: 1,
  doppio: 2,
  triplo: 3,
};

/** Campioni per la media sull'emisfero (scelta di calcolo). */
const CAMPIONI_EMISFERO = 2000;

function controllaIndice(n: number): void {
  if (!(n >= 1) || !Number.isFinite(n))
    throw new RangeError(`Indice di rifrazione non valido: ${n}`);
}

/** Riflettanze s e p di una faccia aria → vetro con angolo di incidenza di coseno `cosI`. */
function fresnelSP(n: number, cosI: number): [number, number] {
  const c = Math.min(1, Math.max(0, cosI));
  if (c === 0) return [1, 1];
  const sin2T = (1 - c * c) / (n * n);
  const cosT = Math.sqrt(1 - sin2T);
  const rs = (c - n * cosT) / (c + n * cosT);
  const rp = (cosT - n * c) / (cosT + n * c);
  return [rs * rs, rp * rp];
}

/** Riflettanza di una faccia (luce non polarizzata). A incidenza normale ((n − 1)/(n + 1))². */
export function riflettanzaFaccia(n = INDICE_RIFRAZIONE_VETRO, cosI = 1): number {
  controllaIndice(n);
  const [s, p] = fresnelSP(n, cosI);
  return (s + p) / 2;
}

const pila = (facce: number, r: number): number =>
  facce === 0 ? 0 : r >= 1 ? 1 : (facce * r) / (1 + (facce - 1) * r);

/** Riflettanza di `lastre` lastre (2 facce ciascuna) con incidenza di coseno `cosI`. */
export function riflettanzaLastre(lastre: number, n = INDICE_RIFRAZIONE_VETRO, cosI = 1): number {
  if (!Number.isInteger(lastre) || lastre < 0) throw new RangeError(`Lastre non valide: ${lastre}`);
  controllaIndice(n);
  const [s, p] = fresnelSP(n, cosI);
  return (pila(2 * lastre, s) + pila(2 * lastre, p)) / 2;
}

/**
 * Riflettanza per la luce diffusa (uguale da tutte le direzioni, come quella che arriva sulla
 * finestra dalle pareti): media sull'emisfero pesata con cos θ, R_d = ∫ R(θ) d(sin² θ).
 */
export function riflettanzaDiffusaLastre(lastre: number, n = INDICE_RIFRAZIONE_VETRO): number {
  let somma = 0;
  for (let i = 0; i < CAMPIONI_EMISFERO; i++) {
    const sin2 = (i + 0.5) / CAMPIONI_EMISFERO;
    somma += riflettanzaLastre(lastre, n, Math.sqrt(1 - sin2));
  }
  return somma / CAMPIONI_EMISFERO;
}

/** Riflessione di un tipo di vetro: a incidenza normale (riflesso visto di fronte) e per luce diffusa. */
export function riflessioneVetro(vetro: TipoVetro): { normale: number; diffusa: number } {
  const lastre = LASTRE_VETRO[vetro];
  return { normale: riflettanzaLastre(lastre), diffusa: riflettanzaDiffusaLastre(lastre) };
}

/**
 * Trasmissione interna di una lastra (assorbimento del vetro, senza le riflessioni): la lastra float
 * chiara da 4 mm della fonte trasmette il 91% a incidenza normale; tolte le riflessioni di Fresnel
 * delle sue due facce resta l'assorbimento, circa l'1%.
 */
export function trasmissioneInternaLastra(n = INDICE_RIFRAZIONE_VETRO): number {
  return Math.min(1, TRASMISSIONE_VETRO_FLOAT_4MM / (1 - riflettanzaLastre(1, n)));
}

/**
 * Trasmissione luminosa di un tipo di vetro per la luce diretta (il sole) con incidenza di coseno
 * `cosI`: (1 − R della pila di facce) × trasmissione interna^lastre. A incidenza normale il vetro
 * singolo torna il 91% della fonte; doppi e tripli vetri sono lastre chiare uguali, senza
 * rivestimenti basso-emissivi. Senza vetro: 1.
 */
export function trasmissioneVetro(vetro: TipoVetro, cosI = 1): number {
  const lastre = LASTRE_VETRO[vetro];
  if (lastre === 0) return 1;
  const n = INDICE_RIFRAZIONE_VETRO;
  return (1 - riflettanzaLastre(lastre, n, cosI)) * trasmissioneInternaLastra(n) ** lastre;
}
