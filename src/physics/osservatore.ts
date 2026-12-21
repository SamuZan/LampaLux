/**
 * Osservatore standard CIE 1931 (2°): funzioni x̄(λ), ȳ(λ), z̄(λ) e curva di sensibilità
 * dell'occhio V(λ). Spiegazione e limiti: docs/fisica.md, «Occhio e colore».
 *
 * Al posto delle tabelle CIE si usa l'approssimazione analitica «multi-lobe» di Wyman, Sloan e
 * Shirley (sourceId: wyman-2013-cmf-analitiche): somma di gaussiane con larghezza diversa a
 * sinistra e a destra del picco (equazione 4 e tabella 1 dell'articolo). L'errore quadratico
 * medio rispetto alle tabelle CIE a 1 nm è sotto la variabilità tra osservatori umani.
 *
 * V(λ) della visione diurna coincide per costruzione con ȳ(λ) dell'osservatore 1931
 * (sourceId: tannous-2013-v-lambda).
 */

/** Lobo gaussiano a due pendenze: ampiezza, picco (nm), 1/σ a sinistra e a destra (1/nm). */
type Lobo = readonly [
  ampiezza: number,
  piccoNm: number,
  inversoSigmaSx: number,
  inversoSigmaDx: number,
];

// Coefficienti della tabella 1 di Wyman, Sloan e Shirley (2013), sourceId: wyman-2013-cmf-analitiche
const LOBI_X: readonly Lobo[] = [
  [0.362, 442.0, 0.0624, 0.0374],
  [1.056, 599.8, 0.0264, 0.0323],
  [-0.065, 501.1, 0.049, 0.0382],
];
const LOBI_Y: readonly Lobo[] = [
  [0.821, 568.8, 0.0213, 0.0247],
  [0.286, 530.9, 0.0613, 0.0322],
];
const LOBI_Z: readonly Lobo[] = [
  [1.217, 437.0, 0.0845, 0.0278],
  [0.681, 459.0, 0.0385, 0.0725],
];

function somma(lobi: readonly Lobo[], lambdaNm: number): number {
  let s = 0;
  for (const [a, picco, sx, dx] of lobi) {
    const t = (lambdaNm - picco) * (lambdaNm < picco ? sx : dx);
    s += a * Math.exp(-0.5 * t * t);
  }
  return s;
}

export const xBarra = (lambdaNm: number) => somma(LOBI_X, lambdaNm);
export const yBarra = (lambdaNm: number) => somma(LOBI_Y, lambdaNm);
export const zBarra = (lambdaNm: number) => somma(LOBI_Z, lambdaNm);

/** Sensibilità relativa dell'occhio alla luce di giorno, V(λ) = ȳ(λ) (massimo ≈ 1 a 555 nm). */
export const vLambda = yBarra;
