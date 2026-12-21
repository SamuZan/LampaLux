import type { LimitiModulo } from '../data/schemaLampadina.ts';
import { frasiLimitiKit } from '../export/kitLed.ts';
import testi from '../i18n/testi.ts';
import { SourceLink } from '../ui/SourceLink.tsx';
import { TestoConTermini } from '../ui/TestoConTermini.tsx';
import { Warning } from '../ui/Warning.tsx';

const t = testi.passoLampadina.scheda.kit.limiti;

/**
 * Revisione R9: i limiti d'installazione delle istruzioni del kit (non coprire, non su superfici
 * infiammabili, distanza minima dagli oggetti) contrastano con un kit chiuso in una lampada
 * stampata. Problema, con le fonti; niente se le istruzioni non dicono nulla.
 */
export function LimitiKit({ limiti }: { limiti: LimitiModulo }) {
  const frasi = frasiLimitiKit(limiti);
  if (frasi.length === 0) return null;
  return (
    <Warning livello="problema" titolo={t.titolo}>
      <ul className="scheda-kit-avviso">
        {frasi.map((f) => (
          <li key={f}>
            <TestoConTermini testo={f} />
          </li>
        ))}
      </ul>
      <p>{t.conclusione}</p>
      <p className="nota">
        {t.fonte}{' '}
        {limiti.sourceIds.map((id) => (
          <SourceLink key={id} id={id} />
        ))}
      </p>
    </Warning>
  );
}
