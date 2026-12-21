import type { ReactNode } from 'react';
import { voceGlossario } from '../data/glossario.ts';
import testi from '../i18n/testi.ts';
import { formatta } from '../i18n/formatta.ts';
import { useGlossario } from '../store/glossario.ts';

export interface GlossaryTermProps {
  /** Id della voce in src/data/glossary.it.json. */
  id: string;
  /** Testo mostrato; se manca si usa il termine del glossario. */
  children?: ReactNode;
}

/**
 * Parola tecnica cliccabile: apre il pannello del glossario sulla definizione.
 * Se l'id non esiste, mostra il testo normale e lo segnala in console (in sviluppo).
 *
 * Esempio:
 *   I <GlossaryTerm id="lumen">lumen</GlossaryTerm> indicano la luce totale emessa.
 */
export function GlossaryTerm({ id, children }: GlossaryTermProps) {
  const apri = useGlossario((s) => s.apri);
  const voce = voceGlossario(id);

  if (!voce) {
    if (import.meta.env.DEV) console.warn(formatta(testi.ui.glossario.termineMancante, { id }));
    return <>{children ?? id}</>;
  }

  return (
    <button
      type="button"
      className="termine-glossario"
      aria-haspopup="dialog"
      data-apre-glossario
      onClick={() => apri(id)}
    >
      {children ?? voce.termine}
    </button>
  );
}
