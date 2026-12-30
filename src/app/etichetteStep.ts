import testi from '../i18n/testi.ts';
import { formatta } from '../i18n/formatta.ts';
import { ID_STEP, NUMERO_STEP } from '../store/progetto.ts';

/** `incompleto`: già superato, ma manca una scelta (scelteMancanti.ts). */
export type StatoStep = 'fatto' | 'incompleto' | 'corrente' | 'da-fare';

export function statoStep(indice: number, stepCorrente: number, manca = false): StatoStep {
  if (indice < stepCorrente) return manca ? 'incompleto' : 'fatto';
  return indice === stepCorrente ? 'corrente' : 'da-fare';
}

/**
 * Nome accessibile del pulsante di uno step (WCAG 4.1.2): numero, totale e nome, anche quando su
 * smartphone il nome non è visibile. Lo step corrente è indicato a parte da aria-current.
 */
export function etichettaStep(indice: number, stepCorrente: number, manca = false): string {
  const id = ID_STEP[indice] ?? ID_STEP[0];
  const valori = { numero: indice + 1, totale: NUMERO_STEP, nome: testi.step[id].nome };
  const stato = statoStep(indice, stepCorrente, manca);
  if (stato === 'incompleto') return formatta(testi.wizard.etichettaStepIncompleto, valori);
  return stato === 'fatto'
    ? formatta(testi.wizard.etichettaStepFatto, valori)
    : formatta(testi.wizard.etichettaStep, valori);
}
