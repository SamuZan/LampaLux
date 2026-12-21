import type { ReactNode } from 'react';
import testi from '../i18n/testi.ts';
import { usePwa } from '../store/pwa.ts';

export interface LinkEsternoProps {
  href: string;
  children: ReactNode;
  className?: string;
  'aria-label'?: string;
}

/**
 * Link a un sito esterno, aperto in una nuova scheda. L'app non scarica mai nulla da altri
 * server: questi link li apre l'utente, e senza rete il link lo dice (compito 8.1a).
 *
 * Esempio:
 *   <LinkEsterno href={fonte.url}>{t.campi.link}</LinkEsterno>
 */
export function LinkEsterno({
  href,
  children,
  className,
  'aria-label': etichetta,
}: LinkEsternoProps) {
  const online = usePwa((s) => s.online);
  const nota = testi.ui.linkEsterno.offline;
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className={className}
      aria-label={etichetta && !online ? `${etichetta} (${nota})` : etichetta}
      title={online ? undefined : nota}
    >
      {children}
      {!online && <span className="link-esterno-offline"> ({nota})</span>}
    </a>
  );
}
