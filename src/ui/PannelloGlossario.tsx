import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { cercaNelGlossario, raggruppaPerCategoria, voceGlossario } from '../data/glossario.ts';
import testi from '../i18n/testi.ts';
import { useGlossario } from '../store/glossario.ts';

/**
 * Pannello laterale del glossario: a destra su desktop, dal basso su smartphone. Non blocca il
 * resto della pagina. Mostra una voce (aperta da <GlossaryTerm>) oppure l'elenco con ricerca.
 * Una finestra modale copre tutto il resto: se ha `data-ospita-glossario` il pannello si apre lì dentro.
 * Esc, "Chiudi" o un clic fuori lo chiudono e riportano il focus dove si trovava.
 */
export function PannelloGlossario() {
  const aperto = useGlossario((s) => s.aperto);
  const idVoce = useGlossario((s) => s.idVoce);
  const apri = useGlossario((s) => s.apri);
  const chiudi = useGlossario((s) => s.chiudi);
  const [ricerca, setRicerca] = useState('');
  const titolo = useRef<HTMLHeadingElement>(null);
  const pannello = useRef<HTMLElement>(null);
  const focusPrecedente = useRef<HTMLElement | null>(null);

  // All'apertura e a ogni cambio di voce il focus va sul titolo, così lo si legge subito.
  useEffect(() => {
    if (!aperto) return;
    if (!focusPrecedente.current && document.activeElement instanceof HTMLElement) {
      focusPrecedente.current = document.activeElement;
    }
    titolo.current?.focus();
  }, [aperto, idVoce]);

  useEffect(() => {
    if (aperto) return;
    focusPrecedente.current?.focus();
    focusPrecedente.current = null;
  }, [aperto]);

  useEffect(() => {
    if (!aperto) return;
    const suTasto = (evento: KeyboardEvent) => {
      if (evento.key !== 'Escape') return;
      // Dentro una finestra modale Esc chiude prima il glossario, non la finestra.
      evento.preventDefault();
      chiudi();
    };
    // Clic o tocco fuori dal pannello: si chiude. Non per i pulsanti che aprono il glossario
    // (termini e «Glossario»): quelli cambiano la voce mostrata.
    const suTocco = (evento: PointerEvent) => {
      const bersaglio = evento.target as Element | null;
      if (pannello.current?.contains(bersaglio)) return;
      if (bersaglio?.closest('[data-apre-glossario]')) return;
      chiudi();
    };
    document.addEventListener('keydown', suTasto);
    document.addEventListener('pointerdown', suTocco);
    return () => {
      document.removeEventListener('keydown', suTasto);
      document.removeEventListener('pointerdown', suTocco);
    };
  }, [aperto, chiudi]);

  if (!aperto) return null;

  const voce = idVoce ? voceGlossario(idVoce) : undefined;
  const risultati = voce ? [] : cercaNelGlossario(ricerca);

  const contenuto = (
    <aside
      ref={pannello}
      className="pannello-glossario"
      role="dialog"
      aria-labelledby="titolo-glossario"
    >
      <header className="pannello-glossario-testata">
        <h2 id="titolo-glossario" ref={titolo} tabIndex={-1}>
          {voce ? voce.termine : testi.glossario.titolo}
        </h2>
        <button type="button" onClick={chiudi} aria-label={testi.glossario.chiudi}>
          <span aria-hidden="true">✕</span>
        </button>
      </header>

      {idVoce && !voce && <p>{testi.glossario.nonTrovato}</p>}

      {voce && (
        <div className="pannello-glossario-voce">
          <p>{voce.definizione}</p>
          <h3>{testi.glossario.esempio}</h3>
          <p>{voce.esempio}</p>
          {voce.correlati.length > 0 && (
            <>
              <h3>{testi.glossario.correlati}</h3>
              <ul className="pannello-glossario-correlati">
                {voce.correlati.map((idCorrelato) => {
                  const correlato = voceGlossario(idCorrelato);
                  return correlato ? (
                    <li key={idCorrelato}>
                      <button
                        type="button"
                        className="termine-glossario"
                        onClick={() => apri(idCorrelato)}
                      >
                        {correlato.termine}
                      </button>
                    </li>
                  ) : null;
                })}
              </ul>
            </>
          )}
        </div>
      )}

      {idVoce ? (
        <button type="button" className="pannello-glossario-tutti" onClick={() => apri(null)}>
          <span aria-hidden="true">←</span> {testi.glossario.tutti}
        </button>
      ) : (
        <div className="pannello-glossario-elenco">
          <label htmlFor="ricerca-glossario" className="solo-lettori">
            {testi.glossario.cerca}
          </label>
          <input
            id="ricerca-glossario"
            type="search"
            placeholder={testi.glossario.cerca}
            value={ricerca}
            onChange={(evento) => setRicerca(evento.target.value)}
          />
          {risultati.length === 0 ? (
            <p>{testi.glossario.nessunRisultato}</p>
          ) : (
            <nav aria-label={testi.glossario.temi}>
              {raggruppaPerCategoria(risultati).map((gruppo) => (
                <section key={gruppo.categoria} aria-labelledby={`tema-${gruppo.categoria}`}>
                  <h3 id={`tema-${gruppo.categoria}`} className="pannello-glossario-tema">
                    {testi.glossario.categorie[gruppo.categoria]}
                  </h3>
                  <ul>
                    {gruppo.voci.map((risultato) => (
                      <li key={risultato.id}>
                        <button type="button" onClick={() => apri(risultato.id)}>
                          {risultato.termine}
                        </button>
                      </li>
                    ))}
                  </ul>
                </section>
              ))}
            </nav>
          )}
        </div>
      )}
    </aside>
  );
  const finestra = document.querySelector('dialog[open][data-ospita-glossario]');
  return finestra ? createPortal(contenuto, finestra) : contenuto;
}
