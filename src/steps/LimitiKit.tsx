import type { LimitiModulo } from '../data/schemaLampadina.ts';
import { frasiLimitiKit } from '../export/kitLed.ts';
import type { VersoLuce } from '../geometry/attaccoModulo.ts';
import testi from '../i18n/testi.ts';
import { SourceLink } from '../ui/SourceLink.tsx';
import { TestoConTermini } from '../ui/TestoConTermini.tsx';
import { Warning } from '../ui/Warning.tsx';

const t = testi.passoLampadina.scheda.kit.limiti;

/**
 * Revisione R9: i limiti d'installazione delle istruzioni del kit (non coprire, non su superfici
 * infiammabili, distanza minima dagli oggetti) contrastano con un kit chiuso in una lampada
 * stampata. Problema, con le fonti; niente se le istruzioni non dicono nulla. Il divieto di montarlo
 * con la luce verso l'alto è un problema solo se `luce` è 'alto', altrimenti un'attenzione.
 */
export function LimitiKit({ limiti, luce }: { limiti: LimitiModulo; luce: VersoLuce | null }) {
  const frasi = frasiLimitiKit(limiti, luce);
  const fonti = (
    <p className="nota">
      {t.fonte}{' '}
      {limiti.sourceIds.map((id) => (
        <SourceLink key={id} id={id} />
      ))}
    </p>
  );
  const nota =
    limiti.nonVersoAlto && luce !== 'alto' ? (
      <Warning livello="attenzione">
        <p>{t.soloSoffittoParete}</p>
        {fonti}
      </Warning>
    ) : null;
  if (frasi.length === 0) return nota;
  return (
    <>
      <Warning livello="problema" titolo={t.titolo}>
        <ul className="scheda-kit-avviso">
          {frasi.map((f) => (
            <li key={f}>
              <TestoConTermini testo={f} />
            </li>
          ))}
        </ul>
        <p>{t.conclusione}</p>
        {fonti}
      </Warning>
      {nota}
    </>
  );
}
