import { useEffect, useRef, type ReactNode } from 'react';
import { INDIRIZZI } from '../app/rotte.ts';
import testi from '../i18n/testi.ts';
import { VoceInstalla } from '../app/VoceInstalla.tsx';
import './pagine.css';

export interface PaginaInfoProps {
  titolo: string;
  pagina: 'guida' | 'crediti' | 'fonti' | 'installa';
  children: ReactNode;
  /** false quando la pagina deve scorrere fino a un'ancora invece di partire dall'alto. */
  focusSulTitolo?: boolean;
}

/** Struttura comune delle pagine Guida, Crediti, Fonti e Installa: ritorno al progetto, navigazione, titolo. */
export function PaginaInfo({ titolo, pagina, children, focusSulTitolo = true }: PaginaInfoProps) {
  const intestazione = useRef<HTMLHeadingElement>(null);

  // Cambiando pagina il focus va sul titolo, così tastiera e lettori di schermo ripartono da lì.
  useEffect(() => {
    if (!focusSulTitolo) return;
    window.scrollTo({ top: 0 });
    intestazione.current?.focus({ preventScroll: true });
  }, [pagina, focusSulTitolo]);

  return (
    <div className="pagina-info">
      <nav className="pagina-info-nav" aria-label={testi.info.navigazione}>
        <a href={INDIRIZZI.app} className="pagina-info-torna">
          <span aria-hidden="true">←</span> {testi.info.torna}
        </a>
        <span className="pagina-info-collegamenti">
          <a href={INDIRIZZI.guida} aria-current={pagina === 'guida' ? 'page' : undefined}>
            {testi.info.guida}
          </a>
          <a href={INDIRIZZI.crediti} aria-current={pagina === 'crediti' ? 'page' : undefined}>
            {testi.info.crediti}
          </a>
          <a href={INDIRIZZI.fonti} aria-current={pagina === 'fonti' ? 'page' : undefined}>
            {testi.info.fonti}
          </a>
          <VoceInstalla corrente={pagina === 'installa'} />
        </span>
      </nav>
      <main className="pagina-info-contenuto">
        <h1 ref={intestazione} tabIndex={-1}>
          {titolo}
        </h1>
        {children}
      </main>
    </div>
  );
}
