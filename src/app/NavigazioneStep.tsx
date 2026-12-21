import testi from '../i18n/testi.ts';
import { NUMERO_STEP, useApp } from '../store/progetto.ts';

// Pulsanti Indietro / Avanti in fondo a ogni step.
export function NavigazioneStep() {
  const stepCorrente = useApp((s) => s.stepCorrente);
  const avanti = useApp((s) => s.avanti);
  const indietro = useApp((s) => s.indietro);

  return (
    <div className="navigazione-step">
      <button type="button" onClick={indietro} disabled={stepCorrente === 0}>
        <span aria-hidden="true">←</span> {testi.wizard.indietro}
      </button>
      <button
        type="button"
        className="primario"
        onClick={avanti}
        disabled={stepCorrente === NUMERO_STEP - 1}
      >
        {testi.wizard.avanti} <span aria-hidden="true">→</span>
      </button>
    </div>
  );
}
