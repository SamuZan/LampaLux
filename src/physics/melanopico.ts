import { z } from 'zod';
import datiD65 from './data/cie-d65.json';
import datiMelanopica from './data/cie-s026-melanopica.json';
import type { LuxOcchi } from './illuminamento.ts';
import { vLambda } from './osservatore.ts';
import { LAMBDA_MIN_NM, LAMBDA_NM, N_CAMPIONI, PASSO_NM, type Spettro } from './spettro.ts';

/**
 * Componente melanopica della luce (compito 8.4), secondo CIE S 026:2018. Spiegazione e limiti:
 * docs/fisica.md, «Luce e ritmo circadiano».
 *
 * - Funzione di azione melanopica s_mel(λ): tabella CIE (sourceId: cie-s026-alpha-opic-dataset).
 * - Rapporto melanopico (melanopic DER, «daylight efficacy ratio»): quanta luce melanopica dà la
 *   sorgente per lux rispetto a D65 (sourceId: cie-d65-dataset). D65 vale 1 per definizione:
 *   DER = (∫ S s_mel dλ / ∫ S V dλ) / (∫ D65 s_mel dλ / ∫ D65 V dλ).
 *   Con lo stesso V(λ) sopra e sotto (src/physics/osservatore.ts) l'errore dell'approssimazione
 *   analitica di V si compensa quasi del tutto; le costanti 683 lm/W e K_mel,v^D65 si semplificano.
 * - Melanopic EDI (lx) = illuminamento verticale all'occhio (lx) × DER.
 */

const tabellaSchema = z.object({
  lambdaMinNm: z.literal(LAMBDA_MIN_NM),
  passoNm: z.literal(PASSO_NM),
  valori: z.array(z.number().nonnegative()).length(N_CAMPIONI),
});

/** s_mel(λ) ai campioni di `LAMBDA_NM` (massimo 1 a 490 nm). */
export const S_MEL: readonly number[] = tabellaSchema.parse(datiMelanopica).valori;

/** Distribuzione spettrale relativa di D65 ai campioni di `LAMBDA_NM` (100 a 560 nm). */
export const D65: Spettro = tabellaSchema.parse(datiD65).valori;

const V_CAMPIONI = LAMBDA_NM.map(vLambda);

const integra = (spettro: Spettro, peso: readonly number[]) =>
  spettro.reduce((s, v, i) => s + v * (peso[i] ?? 0), 0);

/** Rapporto tra parte melanopica e parte luminosa (unità relative): la scala si semplifica. */
const melSuLux = (spettro: Spettro): number => {
  const lux = integra(spettro, V_CAMPIONI);
  return lux > 0 ? integra(spettro, S_MEL) / lux : 0;
};

const MEL_SU_LUX_D65 = melSuLux(D65);

/** Melanopic DER dello spettro (0 se lo spettro non ha luce visibile). */
export function rapportoMelanopico(spettro: Spettro): number {
  return melSuLux(spettro) / MEL_SU_LUX_D65;
}

/** Melanopic EDI (lx) da illuminamento verticale all'occhio (lx) e DER. */
export const ediMelanopico = (luxVerticali: number, rapporto: number): number =>
  luxVerticali * rapporto;

/** Melanopic EDI all'altezza degli occhi nella stanza: media e massimo dei punti validi (lx). */
export interface EdiOcchi {
  altezzaM: number;
  medioLx: number;
  massimoLx: number;
  /** Illuminamento verticale medio (lx), per confronto. */
  luxMedi: number;
}

/**
 * Melanopic EDI dalla griglia degli occhi di `calcolaIlluminamento`. La luce della lampada ha il
 * DER dello spettro in uscita dal paralume (`rapportoLampada`), anche quella riflessa dalle pareti
 * (superfici grigie); la luce del giorno si conta come D65 (DER 1), un'approssimazione. null se
 * non ci sono punti validi.
 */
export function ediOcchi(occhi: LuxOcchi, rapportoLampada: number): EdiOcchi | null {
  let n = 0;
  let somma = 0;
  let sommaLux = 0;
  let massimo = 0;
  for (let i = 0; i < occhi.luxLampada.length; i++) {
    if (occhi.escluso?.[i]) continue;
    const lampada = occhi.luxLampada[i] ?? 0;
    const giorno = occhi.luxGiorno?.[i] ?? 0;
    const edi = ediMelanopico(lampada, rapportoLampada) + ediMelanopico(giorno, 1);
    n++;
    somma += edi;
    sommaLux += lampada + giorno;
    massimo = Math.max(massimo, edi);
  }
  if (n === 0) return null;
  return {
    altezzaM: occhi.altezzaM,
    medioLx: somma / n,
    massimoLx: massimo,
    luxMedi: sommaLux / n,
  };
}
