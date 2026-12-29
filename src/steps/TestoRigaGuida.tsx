import type { RigaGuida } from '../export/3mf/guida.ts';
import { SourceLink } from '../ui/SourceLink.tsx';
import { TestoConTermini } from '../ui/TestoConTermini.tsx';

/** Una riga della guida, con i termini del glossario e le fonti del dato che riporta. */
export function TestoRigaGuida({ riga }: { riga: RigaGuida }) {
  return (
    <>
      <TestoConTermini testo={riga.testo} />
      {riga.sourceIds?.map((id) => (
        <span key={id}>
          {' '}
          <SourceLink id={id} />
        </span>
      ))}
    </>
  );
}
