import { LOCALE } from '../i18n/lingua.ts';
import { useEffect, useRef, useState } from 'react';
import testi from '../i18n/testi.ts';
import { formatta } from '../i18n/formatta.ts';
import { elencaProgetti, type RiepilogoProgetto } from '../store/archivio.ts';
import { useApp } from '../store/progetto.ts';
import { candidatiB, type ProgettoApribile } from './valoriConfronto.ts';

const t = testi.confronto.vista.scelta;
const formatoData = new Intl.DateTimeFormat(LOCALE, { dateStyle: 'medium', timeStyle: 'short' });

interface FinestraSceltaBProps {
  onScelto: (id: string) => void;
  onChiudi: () => void;
}

/**
 * «Confronta…»: sceglie il progetto B tra quelli salvati, prima le varianti del progetto aperto.
 * Si monta solo mentre è aperta (come FinestraLinkProgetto): ogni apertura rilegge l'archivio.
 */
export function FinestraSceltaB({ onScelto, onChiudi }: FinestraSceltaBProps) {
  const finestra = useRef<HTMLDialogElement>(null);
  const idA = useApp((s) => s.progetto.meta.id);
  const nomeA = useApp((s) => s.progetto.meta.nome);
  const [elenco, setElenco] = useState<RiepilogoProgetto[] | null>(null);
  const [errore, setErrore] = useState(false);

  useEffect(() => {
    const d = finestra.current;
    if (d && !d.open) d.showModal();
    let valido = true;
    elencaProgetti().then(
      (voci) => {
        if (valido) setElenco(voci);
      },
      (e: unknown) => {
        console.error(e);
        if (valido) setErrore(true);
      },
    );
    return () => {
      valido = false;
    };
  }, []);

  const { varianti, altri } = candidatiB(elenco ?? [], idA);
  const gruppo = (titolo: string, voci: ProgettoApribile[]) =>
    voci.length > 0 && (
      <section>
        <h3>{titolo}</h3>
        <ul className="elenco-progetti">
          {voci.map((voce) => (
            <li key={voce.id}>
              <div className="elenco-progetti-testo">
                <strong>{voce.nome}</strong>
                <small>
                  {formatta(testi.progetto.modificatoIl, {
                    data: formatoData.format(new Date(voce.modificatoIl)),
                  })}
                </small>
              </div>
              <div className="elenco-progetti-azioni">
                <button type="button" className="primario" onClick={() => onScelto(voce.id)}>
                  {t.scegli}
                </button>
              </div>
            </li>
          ))}
        </ul>
      </section>
    );

  return (
    <dialog
      ref={finestra}
      className="pannello-progetti finestra-scelta-b"
      aria-labelledby="titolo-scelta-b"
      onClose={onChiudi}
    >
      <header>
        <h2 id="titolo-scelta-b">{formatta(t.titolo, { nome: nomeA })}</h2>
        <button type="button" onClick={onChiudi}>
          {testi.progetto.chiudi}
        </button>
      </header>
      {errore && <p className="errore">{testi.confronto.errori.archivio}</p>}
      {!elenco && !errore && <p>{t.caricamento}</p>}
      {elenco && varianti.length + altri.length === 0 && <p>{t.vuoto}</p>}
      {gruppo(t.varianti, varianti)}
      {gruppo(t.altri, altri)}
    </dialog>
  );
}
