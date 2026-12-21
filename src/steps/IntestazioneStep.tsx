import testi from '../i18n/testi.ts';
import type { IdStep } from '../store/progetto.ts';
import { TestoConTermini } from '../ui/TestoConTermini.tsx';

interface IntestazioneStepProps {
  id: IdStep;
}

/**
 * Titolo e spiegazione introduttiva di uno step (testi in it.json → step.<id>), con i termini
 * tecnici collegati al glossario. Ogni step la mette in cima al proprio contenuto.
 */
export function IntestazioneStep({ id }: IntestazioneStepProps) {
  const testo = testi.step[id];
  return (
    <header className="step-intestazione">
      <h2 id={`titolo-step-${id}`}>{testo.titolo}</h2>
      <p className="step-introduzione">
        <TestoConTermini testo={testo.introduzione} />
      </p>
    </header>
  );
}
