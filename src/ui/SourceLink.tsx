import { INDIRIZZI } from '../app/rotte.ts';
import { fontePerId } from '../data/registroFonti.ts';
import testi from '../i18n/testi.ts';
import { formatta } from '../i18n/formatta.ts';

export interface SourceLinkProps {
  /** Id della fonte in src/data/sources.json. */
  id: string;
}

/**
 * Piccola icona accanto a un dato: apre la pagina Fonti già posizionata sulla fonte
 * (#fonti/<id> → ancora fonte-<id>). Se l'id non esiste non mostra nulla e lo segnala in console;
 * tests/fonti.test.ts controlla che gli id scritti nel codice esistano nel registro.
 *
 * Esempio:
 *   {valore} <SourceLink id="prusa-td-hueforge" />
 */
export function SourceLink({ id }: SourceLinkProps) {
  const fonte = fontePerId(id);
  if (!fonte) {
    if (import.meta.env.DEV) console.warn(`SourceLink: fonte non presente in sources.json: ${id}`);
    return null;
  }
  const etichetta = formatta(testi.fonti.link, { titolo: fonte.titolo });
  return (
    <a className="link-fonte" href={INDIRIZZI.fonte(id)} aria-label={etichetta} title={etichetta}>
      <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true" focusable="false">
        <path
          d="M3 1.5h7l3 3v10H3z M10 1.5v3h3 M5.5 8h5 M5.5 10.5h5 M5.5 13h3"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.3"
          strokeLinejoin="round"
        />
      </svg>
    </a>
  );
}
