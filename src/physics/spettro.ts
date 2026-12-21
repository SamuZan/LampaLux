import { C2_M_K, type PrimariaLed } from './constants.ts';

/**
 * Spettri campionati nel visibile e bande del materiale. Spiegazione: docs/fisica.md,
 * «Spettro della sorgente».
 *
 * - Lo spettro è campionato da 380 a 780 nm ogni 5 nm (81 valori). I valori sono relativi:
 *   la scala assoluta la danno i lumen dichiarati della lampadina.
 * - Il materiale si descrive con 8 bande larghe 50 nm (380–430, 430–480, …, 730–780): ogni banda ha
 *   un coefficiente costante, e ogni campione dello spettro appartiene a una banda.
 */

export const LAMBDA_MIN_NM = 380;
export const LAMBDA_MAX_NM = 780;
export const PASSO_NM = 5;
export const N_CAMPIONI = (LAMBDA_MAX_NM - LAMBDA_MIN_NM) / PASSO_NM + 1;

/** Lunghezze d'onda dei campioni (nm). */
export const LAMBDA_NM: readonly number[] = Array.from(
  { length: N_CAMPIONI },
  (_, i) => LAMBDA_MIN_NM + i * PASSO_NM,
);

export const N_BANDE = 8;
export const LARGHEZZA_BANDA_NM = (LAMBDA_MAX_NM - LAMBDA_MIN_NM) / N_BANDE;

/** Una grandezza per banda (8 valori, dal violetto al rosso). */
export type Bande = readonly number[];

/** Spettro relativo: un valore per campione di `LAMBDA_NM`. */
export type Spettro = readonly number[];

/** Banda di una lunghezza d'onda (0–7); il bordo comune va alla banda più rossa, 780 nm alla 7. */
export const bandaDi = (lambdaNm: number): number =>
  Math.min(N_BANDE - 1, Math.max(0, Math.floor((lambdaNm - LAMBDA_MIN_NM) / LARGHEZZA_BANDA_NM)));

/** Banda di ogni campione dello spettro. */
export const BANDA_DEL_CAMPIONE: readonly number[] = LAMBDA_NM.map(bandaDi);

/** Stessa grandezza in tutte le bande (materiale grigio). */
export const bandeUniformi = (valore: number): Bande =>
  Array.from({ length: N_BANDE }, () => valore);

/**
 * Corpo nero alla temperatura T (legge di Planck), relativo: M(λ) ∝ λ⁻⁵ / (e^(c₂/λT) − 1).
 * Normalizzato a 1 nel massimo del campionamento.
 */
export function spettroCorpoNero(temperaturaK: number): Spettro {
  if (!(temperaturaK > 0)) throw new RangeError('Temperatura di colore non positiva');
  const valori = LAMBDA_NM.map((nm) => {
    const m = nm * 1e-9;
    return 1 / (m ** 5 * Math.expm1(C2_M_K / (m * temperaturaK)));
  });
  const massimo = Math.max(...valori);
  return valori.map((v) => v / massimo);
}

/** Emissione di un LED colorato: gaussiana con il picco e la larghezza a metà altezza dati. */
export function spettroPrimaria({ piccoNm, larghezzaMetaAltezzaNm }: PrimariaLed): Spettro {
  const sigma = larghezzaMetaAltezzaNm / (2 * Math.sqrt(2 * Math.LN2));
  return LAMBDA_NM.map((nm) => Math.exp(-0.5 * ((nm - piccoNm) / sigma) ** 2));
}

/** Somma pesata di spettri (stessa lunghezza). */
export function sommaSpettri(termini: readonly { peso: number; spettro: Spettro }[]): Spettro {
  return LAMBDA_NM.map((_, i) => termini.reduce((s, t) => s + t.peso * (t.spettro[i] ?? 0), 0));
}

/** Spettro filtrato: ogni campione moltiplicato per il fattore della sua banda. */
export const filtraPerBande = (spettro: Spettro, fattori: Bande): Spettro =>
  spettro.map((v, i) => v * (fattori[BANDA_DEL_CAMPIONE[i] ?? 0] ?? 0));
