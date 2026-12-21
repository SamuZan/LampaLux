import { useEffect, useRef, useState } from 'react';
import testi from '../i18n/testi.ts';
import { formatta } from '../i18n/formatta.ts';
import { esportaProgettoCorrente } from '../store/azioniProgetto.ts';
import { useApp } from '../store/progetto.ts';
import { TestoConTermini } from '../ui/TestoConTermini.tsx';
import { formattaNumero } from '../ui/numeri.ts';
import {
  creaLink,
  fraseTolta,
  LUNGHEZZA_MASSIMA_LINK,
  type EsitoCreaLink,
} from './linkProgetto.ts';

const t = testi.progetto.link;

interface FinestraLinkProgettoProps {
  onChiudi: () => void;
}

/** Su smartphone e tablet si apre il pannello di condivisione del sistema, se c'è. */
const usaCondivisione = () =>
  typeof navigator.share === 'function' && window.matchMedia('(pointer: coarse)').matches;

/**
 * Finestra «Link del progetto»: prepara il link appena si apre, così copia e condivisione
 * avvengono subito al clic (navigator.share vuole un gesto dell'utente recente). Prima del
 * pulsante elenca cosa non entra nel link; se il progetto non ci sta propone il file `.json`.
 * Si monta solo mentre è aperta: ogni apertura riparte da capo con il progetto di quel momento.
 */
export function FinestraLinkProgetto({ onChiudi }: FinestraLinkProgettoProps) {
  const finestra = useRef<HTMLDialogElement>(null);
  const campo = useRef<HTMLInputElement>(null);
  const [esito, setEsito] = useState<EsitoCreaLink | null>(null);
  const [stato, setStato] = useState('');
  const condividi = usaCondivisione();

  useEffect(() => {
    const d = finestra.current;
    if (d && !d.open) d.showModal();
    let valido = true;
    void creaLink(useApp.getState().progetto, window.location.href).then((e) => {
      if (valido) setEsito(e);
    });
    return () => {
      valido = false;
    };
  }, []);

  const copia = async (link: string) => {
    if (condividi) {
      try {
        await navigator.share({ title: useApp.getState().progetto.meta.nome, url: link });
        setStato(t.condiviso);
        return;
      } catch (errore) {
        // Annullata dall'utente: nessun messaggio. Altri errori: si prova con gli appunti.
        if (errore instanceof DOMException && errore.name === 'AbortError') return;
      }
    }
    try {
      await navigator.clipboard.writeText(link);
      setStato(t.copiato);
    } catch {
      setStato(t.copiaNonRiuscita);
      campo.current?.select();
    }
  };

  return (
    <dialog
      ref={finestra}
      className="pannello-progetti finestra-link"
      aria-labelledby="titolo-link-progetto"
      onClose={onChiudi}
    >
      <header>
        <h2 id="titolo-link-progetto">{t.titolo}</h2>
        <button type="button" onClick={onChiudi}>
          {t.chiudi}
        </button>
      </header>
      <p className="nota">{t.privacy}</p>

      {!esito && <p>{t.preparazione}</p>}

      {esito && !esito.ok && (
        <>
          <p>
            <TestoConTermini
              testo={formatta(t.troppoLungo, {
                n: formattaNumero(esito.lunghezza, 0),
                max: formattaNumero(LUNGHEZZA_MASSIMA_LINK, 0),
              })}
            />
          </p>
          <div className="link-azioni">
            <button
              type="button"
              className="primario"
              onClick={() => {
                esportaProgettoCorrente();
                onChiudi();
              }}
            >
              {t.esportaJson}
            </button>
          </div>
        </>
      )}

      {esito?.ok && (
        <>
          {esito.tolti.length > 0 && (
            <ul className="link-tolti">
              {esito.tolti.map((v) => (
                <li key={v.cosa}>
                  <TestoConTermini testo={fraseTolta(t.tolti, v)} />
                </li>
              ))}
            </ul>
          )}
          <label htmlFor="campo-link-progetto" className="solo-lettori">
            {t.etichetta}
          </label>
          <input
            id="campo-link-progetto"
            ref={campo}
            className="link-campo"
            readOnly
            value={esito.link}
            onFocus={(evento) => evento.target.select()}
          />
          <p className="nota">
            {formatta(t.lunghezza, { n: formattaNumero(esito.link.length, 0) })}
          </p>
          <div className="link-azioni">
            <button type="button" className="primario" onClick={() => void copia(esito.link)}>
              {condividi ? t.condividi : t.copia}
            </button>
          </div>
        </>
      )}
      <p className="link-stato" role="status" aria-live="polite">
        {stato}
      </p>
    </dialog>
  );
}
