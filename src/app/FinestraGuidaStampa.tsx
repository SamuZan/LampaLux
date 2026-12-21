import { useEffect, useRef } from 'react';
import type { GuidaStampa } from '../export/3mf/guida.ts';
import { formatta } from '../i18n/formatta.ts';
import testi from '../i18n/testi.ts';
import { TestoConTermini } from '../ui/TestoConTermini.tsx';
import { Warning } from '../ui/Warning.tsx';

interface FinestraGuidaStampaProps {
  /** La guida dell'ultimo export riuscito; null = finestra chiusa. */
  guida: GuidaStampa | null;
  /** Esito del download appena fatto (file e piatti); assente se la guida si apre senza export. */
  avviso?: string;
  onChiudi: () => void;
}

const t3 = testi.esportazione3mf;

/**
 * «Come stampare» dopo l'export 3MF (compito 7.1d): lo stesso contenuto di istruzioni.txt, con le
 * precauzioni in un avviso. Finestra **non modale** (`show`, non `showModal`): così i termini del
 * glossario aprono il loro pannello sopra di essa. Esc la chiude e il focus va sul titolo.
 */
export function FinestraGuidaStampa({ guida, avviso, onChiudi }: FinestraGuidaStampaProps) {
  const finestra = useRef<HTMLDialogElement>(null);
  const titolo = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    const d = finestra.current;
    if (!d) return;
    if (guida && !d.open) {
      d.show();
      titolo.current?.focus();
    } else if (!guida && d.open) {
      d.close();
    }
  }, [guida]);

  return (
    <dialog
      ref={finestra}
      className="finestra-guida"
      aria-labelledby="titolo-guida-stampa"
      onKeyDown={(evento) => {
        if (evento.key === 'Escape') onChiudi();
      }}
    >
      {guida && (
        <>
          <header>
            <h2 id="titolo-guida-stampa" ref={titolo} tabIndex={-1}>
              {formatta(t3.finestraTitolo, { nome: guida.nomeProgetto })}
            </h2>
            <button type="button" onClick={onChiudi}>
              {t3.chiudi}
            </button>
          </header>
          {avviso && (
            <p className="guida-avviso" role="status">
              {avviso}
            </p>
          )}
          <p className="nota">{t3.finestraIntro}</p>
          {guida.sezioni.map((sezione, i) => {
            const elenco = (
              <ul className="guida-righe">
                {sezione.righe.map((r, k) => (
                  <li key={k} className={r.rientro ? 'guida-dettaglio' : undefined}>
                    <TestoConTermini testo={r.testo} />
                  </li>
                ))}
              </ul>
            );
            if (sezione.precauzioni) {
              return (
                <Warning key={i} livello="attenzione" titolo={sezione.titolo ?? undefined}>
                  {elenco}
                </Warning>
              );
            }
            return (
              <section key={i} className="guida-sezione">
                {sezione.titolo && <h3>{sezione.titolo}</h3>}
                {elenco}
              </section>
            );
          })}
        </>
      )}
    </dialog>
  );
}
