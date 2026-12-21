import { useEffect, useRef, useState } from 'react';
import testi from '../i18n/testi.ts';
import { salvaEApriProgetto } from '../store/azioniProgetto.ts';
import { useLinkRicevuto } from '../store/linkRicevuto.ts';
import { TestoConTermini } from '../ui/TestoConTermini.tsx';
import { fraseTolta } from './linkProgetto.ts';
import { INDIRIZZI } from './rotte.ts';

const t = testi.progetto.link.ricevuto;

/**
 * Finestra modale per il link di un progetto aperto nell'indirizzo: nome, tipo di lampada, cosa
 * manca, «Apri come nuovo progetto» o «Ignora». Se il link non si legge, spiega perché.
 */
export function FinestraLinkRicevuto() {
  const esito = useLinkRicevuto((s) => s.esito);
  const chiudi = useLinkRicevuto((s) => s.chiudi);
  const finestra = useRef<HTMLDialogElement>(null);
  const [inApertura, setInApertura] = useState(false);

  useEffect(() => {
    const d = finestra.current;
    if (!d) return;
    if (esito && !d.open) d.showModal();
    else if (!esito && d.open) d.close();
  }, [esito]);

  const apri = async () => {
    if (!esito?.ok) return;
    setInApertura(true);
    try {
      await salvaEApriProgetto(esito.progetto);
      window.location.hash = INDIRIZZI.app;
      chiudi();
    } finally {
      setInApertura(false);
    }
  };

  return (
    <dialog
      ref={finestra}
      className="pannello-progetti finestra-link"
      aria-labelledby="titolo-link-ricevuto"
      onClose={chiudi}
    >
      {esito?.ok && (
        <>
          <h2 id="titolo-link-ricevuto">{t.titolo}</h2>
          <dl className="link-riepilogo">
            <dt>{t.nome}</dt>
            <dd>{esito.progetto.meta.nome}</dd>
            <dt>{t.tipo}</dt>
            <dd>{testi.anteprima.tipi[esito.progetto.lampada.tipo]}</dd>
          </dl>
          {esito.tolti.length > 0 && (
            <>
              <h3>{t.mancanti}</h3>
              <ul className="link-tolti">
                {esito.tolti.map((v) => (
                  <li key={v.cosa}>
                    <TestoConTermini testo={fraseTolta(t.tolti, v)} />
                  </li>
                ))}
              </ul>
            </>
          )}
          <p className="nota">{t.nota}</p>
          <div className="link-azioni">
            <button
              type="button"
              className="primario"
              disabled={inApertura}
              onClick={() => void apri()}
            >
              {t.apri}
            </button>
            <button type="button" onClick={chiudi}>
              {t.ignora}
            </button>
          </div>
        </>
      )}
      {esito && !esito.ok && (
        <>
          <h2 id="titolo-link-ricevuto">{t.erroreTitolo}</h2>
          <p role="alert">{t.errori[esito.errore]}</p>
          <div className="link-azioni">
            <button type="button" onClick={chiudi}>
              {testi.progetto.link.chiudi}
            </button>
          </div>
        </>
      )}
    </dialog>
  );
}
