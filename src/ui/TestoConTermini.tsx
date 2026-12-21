import { GlossaryTerm } from './GlossaryTerm.tsx';
import { analizzaTesto } from './termini.ts';

export interface TestoConTerminiProps {
  /** Testo di it.json con marcatori `[[id]]` o `[[id|parola]]` (vedi termini.ts). */
  testo: string;
}

/**
 * Mostra un testo di it.json collegando al glossario i termini tecnici marcati.
 *
 * Esempio:
 *   <p><TestoConTermini testo={testi.step.lampadina.introduzione} /></p>
 */
export function TestoConTermini({ testo }: TestoConTerminiProps) {
  return (
    <>
      {analizzaTesto(testo).map((pezzo, indice) =>
        pezzo.tipo === 'testo' ? (
          pezzo.valore
        ) : (
          <GlossaryTerm key={indice} id={pezzo.id}>
            {pezzo.testo ?? undefined}
          </GlossaryTerm>
        ),
      )}
    </>
  );
}
