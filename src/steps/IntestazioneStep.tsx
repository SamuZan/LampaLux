import testi from '../i18n/testi.ts';
import type { IdStep } from '../store/progetto.ts';
import { TestoConTermini } from '../ui/TestoConTermini.tsx';
import { Tooltip } from '../ui/Tooltip.tsx';

interface IntestazioneStepProps {
  id: IdStep;
}

/**
 * Titolo e una riga di introduzione di uno step (testi in it.json → step.<id>); la spiegazione
 * intera, con i termini tecnici collegati al glossario, si apre dal «?» accanto al
 * titolo. Ogni step la mette in cima al proprio contenuto.
 */
export function IntestazioneStep({ id }: IntestazioneStepProps) {
  const testo = testi.step[id];
  return (
    <header className="step-intestazione">
      <div className="step-titolo">
        <h2 id={`titolo-step-${id}`}>{testo.titolo}</h2>
        <Tooltip argomento={testo.titolo}>
          <TestoConTermini testo={testo.introduzione} />
        </Tooltip>
      </div>
      <p className="step-introduzione">{testo.breve}</p>
    </header>
  );
}
