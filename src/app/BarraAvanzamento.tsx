import testi from '../i18n/testi.ts';
import { formatta } from '../i18n/formatta.ts';
import { ID_STEP, NUMERO_STEP, useApp } from '../store/progetto.ts';
import { etichettaStep, statoStep, type StatoStep } from './etichetteStep.ts';
import { scelteMancanti } from './scelteMancanti.ts';

/** Al posto del numero: lo stato non è solo un colore. */
const SEGNI: Partial<Record<StatoStep, string>> = { fatto: '✓', incompleto: '!' };

// Barra di avanzamento del wizard: ogni step è cliccabile, si può tornare indietro o saltare avanti.
export function BarraAvanzamento() {
  const stepCorrente = useApp((s) => s.stepCorrente);
  const vaiAStep = useApp((s) => s.vaiAStep);
  const progetto = useApp((s) => s.progetto);
  const mancanti = scelteMancanti(progetto);
  const percentuale = (stepCorrente / (NUMERO_STEP - 1)) * 100;

  return (
    <nav className="avanzamento" aria-label={testi.wizard.navigazione}>
      <p className="avanzamento-passo">
        {formatta(testi.wizard.passo, { numero: stepCorrente + 1, totale: NUMERO_STEP })}
      </p>
      <div className="avanzamento-traccia" aria-hidden="true">
        <div className="avanzamento-riempimento" style={{ width: `${percentuale}%` }} />
      </div>
      <ol className="avanzamento-elenco">
        {ID_STEP.map((id, indice) => {
          const manca = mancanti.includes(id);
          const stato = statoStep(indice, stepCorrente, manca);
          return (
            <li key={id} className={`avanzamento-voce avanzamento-voce--${stato}`}>
              {/* Il nome accessibile è nell'aria-label: su smartphone il nome visibile è nascosto. */}
              <button
                type="button"
                onClick={() => vaiAStep(indice)}
                aria-current={indice === stepCorrente ? 'step' : undefined}
                aria-label={etichettaStep(indice, stepCorrente, manca)}
              >
                <span className="avanzamento-numero" aria-hidden="true">
                  {SEGNI[stato] ?? indice + 1}
                </span>
                <span className="avanzamento-nome" aria-hidden="true">
                  {testi.step[id].nome}
                </span>
              </button>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
