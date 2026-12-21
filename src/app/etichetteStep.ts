import testi from '../i18n/testi.ts';
import { formatta } from '../i18n/formatta.ts';
import { ID_STEP, NUMERO_STEP } from '../store/progetto.ts';

export type StatoStep = 'fatto' | 'corrente' | 'da-fare';

export function statoStep(indice: number, stepCorrente: number): StatoStep {
  if (indice < stepCorrente) return 'fatto';
  return indice === stepCorrente ? 'corrente' : 'da-fare';
}

/**
 * Nome accessibile del pulsante di uno step (WCAG 4.1.2): numero, totale e nome, anche quando su
 * smartphone il nome non è visibile. Lo step corrente è indicato a parte da aria-current.
 */
export function etichettaStep(indice: number, stepCorrente: number): string {
  const id = ID_STEP[indice] ?? ID_STEP[0];
  const valori = { numero: indice + 1, totale: NUMERO_STEP, nome: testi.step[id].nome };
  return statoStep(indice, stepCorrente) === 'fatto'
    ? formatta(testi.wizard.etichettaStepFatto, valori)
    : formatta(testi.wizard.etichettaStep, valori);
}
