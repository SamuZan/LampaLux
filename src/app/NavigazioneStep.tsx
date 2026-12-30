import testi from '../i18n/testi.ts';
import { NUMERO_STEP, useApp } from '../store/progetto.ts';

// Pulsanti Indietro / Avanti, sempre visibili in fondo al pannello (app.css). Nell'ultimo step
// «Avanti» non c'è: lì il pulsante principale è il download.
export function NavigazioneStep() {
  const stepCorrente = useApp((s) => s.stepCorrente);
  const avanti = useApp((s) => s.avanti);
  const indietro = useApp((s) => s.indietro);

  return (
    <div className="navigazione-step">
      <button type="button" onClick={indietro} disabled={stepCorrente === 0}>
        <span aria-hidden="true">←</span> {testi.wizard.indietro}
      </button>
      {stepCorrente < NUMERO_STEP - 1 && (
        <button type="button" className="primario" onClick={avanti}>
          {testi.wizard.avanti} <span aria-hidden="true">→</span>
        </button>
      )}
    </div>
  );
}
