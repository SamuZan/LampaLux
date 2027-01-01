import { useEffect, useRef } from 'react';
import testi from '../i18n/testi.ts';
import { salvaEApriProgetto } from '../store/azioniProgetto.ts';
import { ESEMPI, progettoDaEsempio, type Esempio } from '../store/esempi.ts';
import { useGalleria } from '../store/galleria.ts';
import { TestoConTermini } from '../ui/TestoConTermini.tsx';
import { MiniaturaSvg } from './MiniaturaSvg.tsx';

const t = testi.galleria;

/** Descrizione dell'esempio da it.json (le chiavi sono controllate da tests/esempi.test.ts). */
function descrizione(id: string): string {
  return (t.descrizioni as Record<string, string | undefined>)[id] ?? '';
}

/**
 * Galleria di esempi (compito 7.5): dal menu Progetto «Nuovo da esempio». All'avvio gli esempi li
 * mostra la pagina di inizio (src/pages/Inizio.tsx). Scegliere un esempio crea un progetto nuovo (copia) e lo salva subito.
 */
export default function GalleriaEsempi() {
  const aperta = useGalleria((s) => s.aperta);
  const chiudi = useGalleria((s) => s.chiudi);
  const dialogo = useRef<HTMLDialogElement>(null);

  // Chiudendo, la finestra si smonta e il browser non ridà il focus: lo si rimette dov'era.
  // Prima dell'effetto che la apre, che lo sposta.
  useEffect(() => {
    const prima = document.activeElement;
    return () => {
      if (prima instanceof HTMLElement) prima.focus();
    };
  }, []);

  useEffect(() => {
    const finestra = dialogo.current;
    if (!finestra) return;
    if (aperta && !finestra.open) finestra.showModal();
    else if (!aperta && finestra.open) finestra.close();
  }, [aperta]);

  const scegli = async (esempio: Esempio) => {
    await salvaEApriProgetto(progettoDaEsempio(esempio));
    chiudi();
  };

  return (
    <dialog
      ref={dialogo}
      className="galleria"
      aria-labelledby="titolo-galleria"
      aria-describedby="intro-galleria"
      onClose={chiudi}
    >
      <header>
        <h2 id="titolo-galleria">{t.titolo}</h2>
        <button type="button" onClick={chiudi}>
          {testi.progetto.chiudi}
        </button>
      </header>
      <p id="intro-galleria" className="nota">
        {t.intro}
      </p>
      <ul className="galleria-elenco">
        {ESEMPI.map((esempio) => (
          <li key={esempio.id} className="galleria-voce">
            <MiniaturaSvg esempio={esempio} />
            <div className="galleria-testo">
              <h3>{esempio.progetto.meta.nome}</h3>
              <p>
                <TestoConTermini testo={descrizione(esempio.id)} />
              </p>
            </div>
            <button
              type="button"
              aria-label={`${t.usa}: ${esempio.progetto.meta.nome}`}
              onClick={() => void scegli(esempio)}
            >
              {t.usa}
            </button>
          </li>
        ))}
      </ul>
    </dialog>
  );
}
