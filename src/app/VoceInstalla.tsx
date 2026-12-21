import { version } from '../../package.json';
import { formatta } from '../i18n/formatta.ts';
import testi from '../i18n/testi.ts';
import { inDesktop } from './desktop.ts';
import { INDIRIZZI } from './rotte.ts';

export interface VoceInstallaProps {
  /** La pagina Installa è quella aperta (navigazione delle pagine informative). */
  corrente?: boolean;
  onClick?: () => void;
}

/**
 * Voce «Installa l'app» dei menu e dei piè di pagina. Nella versione per Windows (compito 11.2)
 * l'app è già installata: al suo posto il numero di versione, preso da package.json nel build.
 */
export function VoceInstalla({ corrente = false, onClick }: VoceInstallaProps) {
  if (inDesktop()) {
    return (
      <span className="voce-versione">
        {formatta(testi.info.versioneWindows, { versione: version })}
      </span>
    );
  }
  return (
    <a href={INDIRIZZI.installa} aria-current={corrente ? 'page' : undefined} onClick={onClick}>
      {testi.info.installa}
    </a>
  );
}
