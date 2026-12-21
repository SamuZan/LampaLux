import { LOCALE } from '../i18n/lingua.ts';
import { useEffect, useRef, useState } from 'react';
import testi from '../i18n/testi.ts';
import { formatta } from '../i18n/formatta.ts';
import { elencaProgetti, type RiepilogoProgetto } from '../store/archivio.ts';
import {
  apriProgettoSalvato,
  eliminaProgettoSalvato,
  scaricaProgettoGrezzo,
} from '../store/azioniProgetto.ts';
import { useApp } from '../store/progetto.ts';

interface PannelloProgettiProps {
  aperto: boolean;
  onChiudi: () => void;
  onMessaggio: (testo: string) => void;
}

const formatoData = new Intl.DateTimeFormat(LOCALE, { dateStyle: 'medium', timeStyle: 'short' });

// Finestra modale con l'elenco dei progetti salvati in IndexedDB.
export function PannelloProgetti({ aperto, onChiudi, onMessaggio }: PannelloProgettiProps) {
  const dialogo = useRef<HTMLDialogElement>(null);
  const idCorrente = useApp((s) => s.progetto.meta.id);
  const statoSalvataggio = useApp((s) => s.statoSalvataggio);
  const [elenco, setElenco] = useState<RiepilogoProgetto[] | null>(null);
  const [erroreArchivio, setErroreArchivio] = useState(false);

  const ricarica = () =>
    elencaProgetti().then(
      (voci) => {
        setElenco(voci);
        setErroreArchivio(false);
      },
      (errore: unknown) => {
        console.error(errore);
        setErroreArchivio(true);
      },
    );

  useEffect(() => {
    const finestra = dialogo.current;
    if (!finestra) return;
    if (aperto && !finestra.open) {
      finestra.showModal();
      void ricarica();
    } else if (!aperto && finestra.open) {
      finestra.close();
    }
  }, [aperto]);

  // Aggiorna l'elenco quando il progetto aperto viene salvato mentre la finestra è visibile.
  useEffect(() => {
    if (aperto && statoSalvataggio === 'salvato') void ricarica();
  }, [aperto, statoSalvataggio]);

  const apri = async (id: string) => {
    if (await apriProgettoSalvato(id)) onChiudi();
    else onMessaggio(testi.progetto.erroreApertura);
  };

  const elimina = async (voce: RiepilogoProgetto) => {
    if (!window.confirm(formatta(testi.progetto.confermaElimina, { nome: voce.nome }))) return;
    await eliminaProgettoSalvato(voce.id);
    await ricarica();
  };

  return (
    <dialog
      ref={dialogo}
      className="pannello-progetti"
      aria-labelledby="titolo-progetti"
      onClose={onChiudi}
    >
      <header>
        <h2 id="titolo-progetti">{testi.progetto.miei}</h2>
        <button type="button" onClick={onChiudi}>
          {testi.progetto.chiudi}
        </button>
      </header>
      <p className="nota">{testi.progetto.notaArchivio}</p>
      {erroreArchivio && <p className="errore">{testi.progetto.erroreArchivio}</p>}
      {elenco?.length === 0 && <p>{testi.progetto.nessunSalvato}</p>}
      {elenco && elenco.length > 0 && (
        <ul className="elenco-progetti">
          {elenco.map((voce) => (
            <li key={voce.id} aria-current={voce.id === idCorrente ? 'true' : undefined}>
              <div className="elenco-progetti-testo">
                <strong>{voce.nome}</strong>
                {voce.id === idCorrente && (
                  <span className="etichetta">{testi.progetto.aperto}</span>
                )}
                {!voce.apribile && (
                  <span className="etichetta etichetta--attenzione">
                    {testi.progetto.nonApribile}
                  </span>
                )}
                <small>
                  {voce.modificatoIl
                    ? formatta(testi.progetto.modificatoIl, {
                        data: formatoData.format(new Date(voce.modificatoIl)),
                      })
                    : testi.progetto.dataSconosciuta}
                </small>
                {!voce.apribile && <small>{testi.progetto.motivoNonApribile[voce.motivo]}</small>}
              </div>
              <div className="elenco-progetti-azioni">
                {voce.apribile ? (
                  <button
                    type="button"
                    onClick={() => void apri(voce.id)}
                    disabled={voce.id === idCorrente}
                  >
                    {testi.progetto.apri}
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => void scaricaProgettoGrezzo(voce.id, voce.nome)}
                  >
                    {testi.progetto.scaricaCopia}
                  </button>
                )}
                <button type="button" className="pericolo" onClick={() => void elimina(voce)}>
                  {testi.progetto.elimina}
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </dialog>
  );
}
