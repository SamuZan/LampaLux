import testi from '../i18n/testi.ts';
import type { IdStep } from '../store/progetto.ts';
import { IntestazioneStep } from './IntestazioneStep.tsx';

interface SegnapostoStepProps {
  id: IdStep;
}

// Contenuto provvisorio comune a tutti gli step finché non vengono implementati.
export function SegnapostoStep({ id }: SegnapostoStepProps) {
  return (
    <section className="step" aria-labelledby={`titolo-step-${id}`}>
      <IntestazioneStep id={id} />
      <p className="step-segnaposto">{testi.wizard.segnaposto}</p>
    </section>
  );
}
