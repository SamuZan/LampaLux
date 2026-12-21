import testi from '../i18n/testi.ts';
import { SourceLink } from '../ui/SourceLink.tsx';
import { TestoConTermini } from '../ui/TestoConTermini.tsx';

interface NotaStampaProps {
  /** Testo di it.json → `precauzioni` (con i termini del glossario), già con i valori. */
  testo: string;
  /** Fonti dei numeri citati nel testo. */
  fonti?: readonly string[];
}

/**
 * Precauzione di stampa accanto a un controllo dello step 2 (compito 7.1d). I testi sono gli
 * stessi della guida «Come stampare» mostrata all'export (src/export/3mf/guida.ts).
 */
export function NotaStampa({ testo, fonti = [] }: NotaStampaProps) {
  return (
    <p className="nota nota-stampa">
      <span aria-hidden="true">🖨 </span>
      <strong>{testi.precauzioni.etichetta}:</strong> <TestoConTermini testo={testo} />
      {fonti.map((id) => (
        <SourceLink key={id} id={id} />
      ))}
    </p>
  );
}
