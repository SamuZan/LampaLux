/**
 * Una parete piena del paralume: riflessione di Fresnel sulle due facce, assorbimento e diffusione
 * nello spessore (Kubelka-Munk, che senza diffusione si riduce a Beer-Lambert), con l'angolo di
 * incidenza. Spiegazione: docs/fisica.md, «Parete del paralume».
 *
 * Unità: spessore in mm, attenuazione α in 1/mm, angoli in radianti; R∞ (riflettanza di uno strato
 * infinitamente spesso) tra 0 e 1.
 */

/**
 * Riflettanza di Fresnel per luce non polarizzata che passa dall'aria (n = 1) a un materiale di
 * indice n, con angolo di incidenza θ dalla normale: media delle componenti s e p.
 * A incidenza normale vale ((n − 1)/(n + 1))².
 */
export function riflettanzaFresnel(n: number, angoloRad: number): number {
  const cosI = Math.cos(Math.min(Math.abs(angoloRad), Math.PI / 2));
  const sinT = Math.sqrt(1 - cosI * cosI) / n;
  const cosT = Math.sqrt(Math.max(0, 1 - sinT * sinT));
  const rs = (cosI - n * cosT) / (cosI + n * cosT);
  const rp = (n * cosI - cosT) / (n * cosI + cosT);
  return (rs * rs + rp * rp) / 2;
}

/** Coseno dell'angolo di rifrazione dentro il materiale (legge di Snell). */
export function cosRifrazione(n: number, angoloRad: number): number {
  const sinT = Math.sin(Math.min(Math.abs(angoloRad), Math.PI / 2)) / n;
  return Math.sqrt(Math.max(0, 1 - sinT * sinT));
}

export interface BilancioParete {
  /** Frazione trasmessa dall'altra parte (diffusa, lambertiana). */
  trasmessa: number;
  /** Frazione rimandata dal lato da cui arriva la luce. */
  riflessa: number;
  /** Frazione assorbita nel materiale. Le tre frazioni sommano a 1. */
  assorbita: number;
}

/**
 * Limite numerico per R∞: con R∞ = 1 (nessun assorbimento) b = 0 e l'attenuazione esponenziale
 * non è definita. Non è un dato del materiale: un HEX bianco puro non è un bianco perfetto.
 */
export const RIFLETTANZA_INFINITA_MASSIMA = 0.999;

/**
 * Corpo della lastra secondo Kubelka-Munk (sourceId: kubelka-1948-josa), senza le facce:
 * trasmittanza e riflettanza diffuse di uno strato con attenuazione x = α·d.
 *
 * - α è l'attenuazione della luce trasmessa negli strati spessi (pendenza di ln T), quella che
 *   danno TD e calibrazione: con i coefficienti K (assorbimento) e S (diffusione) di Kubelka-Munk
 *   vale α = b·S.
 * - R∞ è la riflettanza di uno strato così spesso da non far passare nulla. Fissa il rapporto
 *   K/S = (1 − R∞)² / (2R∞), da cui a = 1 + K/S e b = √(a² − 1).
 * - T = b / (a·sinh x + b·cosh x), R = sinh x / (a·sinh x + b·cosh x), scritte con tanh per non
 *   andare in overflow negli strati spessi.
 * - Con R∞ = 0 il materiale non diffonde: T = e^(−x), R = 0 (Beer-Lambert).
 */
export function corpoKubelkaMunk(
  attenuazione: number,
  riflettanzaInfinita: number,
): { trasmessa: number; riflessa: number } {
  const x = Math.max(0, attenuazione);
  const rInf = Math.min(RIFLETTANZA_INFINITA_MASSIMA, Math.max(0, riflettanzaInfinita));
  if (rInf === 0) return { trasmessa: Math.exp(-x), riflessa: 0 };
  const a = (1 + rInf * rInf) / (2 * rInf);
  const b = (1 - rInf * rInf) / (2 * rInf);
  const th = Math.tanh(x);
  // 1 / cosh x = 2e^(−x) / (1 + e^(−2x)), stabile anche per x grande.
  const sech = (2 * Math.exp(-x)) / (1 + Math.exp(-2 * x));
  const d = a * th + b;
  return { trasmessa: (b * sech) / d, riflessa: th / d };
}

/**
 * Bilancio di una parete di spessore d per la luce che arriva con angolo θ.
 * - Corpo della lastra: Kubelka-Munk (`corpoKubelkaMunk`) con l'attenuazione α·d′, dove
 *   d′ = d / cos θₜ è il percorso obliquo dentro il materiale. R∞ = 0 (materiale che non diffonde)
 *   dà Beer-Lambert: T = (1 − R)² · e^(−α·d′), come nella SPECIFICA.
 * - Trasmessa: (1 − R)² · T_KM.
 * - Riflessa: R sulla prima faccia, la luce rimandata indietro dal corpo (diffusione), più quella
 *   riflessa dalla seconda faccia che riattraversa lo spessore: R + (1 − R)² · (R_KM + R · T_KM²).
 *   Le riflessioni successive (fattore R² ≈ 0,1% per il PLA) si contano come assorbite.
 * - Assorbita: il resto, mai negativo.
 */
export function bilancioParete(
  n: number,
  alphaPerMm: number,
  spessoreMm: number,
  angoloRad: number,
  riflettanzaInfinita = 0,
): BilancioParete {
  const r = riflettanzaFresnel(n, angoloRad);
  const corpo = corpoKubelkaMunk(
    (alphaPerMm * spessoreMm) / cosRifrazione(n, angoloRad),
    riflettanzaInfinita,
  );
  const trasmessa = (1 - r) ** 2 * corpo.trasmessa;
  const riflessa = r + (1 - r) ** 2 * (corpo.riflessa + r * corpo.trasmessa ** 2);
  return { trasmessa, riflessa, assorbita: Math.max(0, 1 - trasmessa - riflessa) };
}

/**
 * Quota della luce trasmessa (`bilancioParete`) che attraversa lo spessore **senza essere diffusa**
 * e quindi conserva la sua direzione (compito 9.2b, secondo strato del diffusore). Dal rapporto
 * K/S fissato da R∞ e da α = b·S (`corpoKubelkaMunk`) il coefficiente di diffusione di
 * Kubelka-Munk è S = α / b = α · 2R∞ / (1 − R∞²); la probabilità di non essere diffusa lungo il
 * percorso obliquo d′ = d / cos θₜ è e^(−S·d′). Con R∞ = 0 (materiale che non diffonde, trattato
 * con Beer-Lambert) vale 1: tutta la luce trasmessa prosegue dritta; con un PLA bianco coprente
 * quasi 0. Approssimazione: S di Kubelka-Munk descrive flussi diffusi, non un fascio collimato
 * (docs/fisica.md, sezione 18).
 */
export function frazioneNonDiffusa(
  n: number,
  alphaPerMm: number,
  spessoreMm: number,
  angoloRad: number,
  riflettanzaInfinita = 0,
): number {
  const rInf = Math.min(RIFLETTANZA_INFINITA_MASSIMA, Math.max(0, riflettanzaInfinita));
  if (rInf === 0) return 1;
  const s = (Math.max(0, alphaPerMm) * 2 * rInf) / (1 - rInf * rInf);
  return Math.exp((-s * spessoreMm) / cosRifrazione(n, angoloRad));
}

const PASSI_DIFFUSA = 90;

/**
 * Bilancio per luce diffusa (lambertiana), come quella che rimbalza dentro il paralume: media sugli
 * angoli pesata con cos θ · sin θ, cioè ∫ B(θ) sin 2θ dθ da 0 a 90°.
 */
export function bilancioPareteDiffusa(
  n: number,
  alphaPerMm: number,
  spessoreMm: number,
  riflettanzaInfinita = 0,
): BilancioParete {
  let trasmessa = 0;
  let riflessa = 0;
  let pesoTotale = 0;
  const passo = Math.PI / 2 / PASSI_DIFFUSA;
  for (let k = 0; k < PASSI_DIFFUSA; k++) {
    const theta = (k + 0.5) * passo;
    const peso = Math.sin(2 * theta) * passo;
    const b = bilancioParete(n, alphaPerMm, spessoreMm, theta, riflettanzaInfinita);
    trasmessa += b.trasmessa * peso;
    riflessa += b.riflessa * peso;
    pesoTotale += peso;
  }
  // Si divide per la somma dei pesi (≈ 1): così il bilancio resta esatto anche nel discreto.
  trasmessa /= pesoTotale;
  riflessa /= pesoTotale;
  return { trasmessa, riflessa, assorbita: Math.max(0, 1 - trasmessa - riflessa) };
}
