import type { ReactNode } from 'react';
import testi from '../i18n/testi.ts';

export type LivelloAvviso = 'attenzione' | 'problema';

export interface WarningProps {
  /** `attenzione` = giallo (scelta da controllare), `problema` = rosso (scelta da correggere). */
  livello: LivelloAvviso;
  titolo?: string;
  children: ReactNode;
}

const ICONE: Record<LivelloAvviso, string> = { attenzione: '⚠', problema: '⛔' };

/**
 * Avviso giallo o rosso. Il livello è scritto anche a parole (per chi non distingue i colori e per
 * i lettori di schermo); gli avvisi rossi vengono annunciati subito (`role="alert"`).
 *
 * Esempio:
 *   <Warning livello="attenzione" titolo="Parete sottile">Testo dell'avviso.</Warning>
 */
export function Warning({ livello, titolo, children }: WarningProps) {
  return (
    <div className={`avviso avviso--${livello}`} role={livello === 'problema' ? 'alert' : 'status'}>
      <span className="avviso-icona" aria-hidden="true">
        {ICONE[livello]}
      </span>
      <div className="avviso-testo">
        <p className="avviso-titolo">
          <span className="avviso-livello">{testi.ui.avviso[livello]}</span>
          {titolo && <>: {titolo}</>}
        </p>
        <div>{children}</div>
      </div>
    </div>
  );
}
