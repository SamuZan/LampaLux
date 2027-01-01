import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  calcolaRisultatiProgetto,
  PASSI_CALCOLO,
  type RisultatiProgetto,
} from '../confronto/calcolaRisultati.ts';
import { calcolatoriWorker, terminaCalcolatori } from '../confronto/calcolatoriWorker.ts';
import { eAnnullato } from '../confronto/codaWorker.ts';
import { creaScheda, type RigaScheda, type Scheda } from '../export/scheda.ts';
import { formatta } from '../i18n/formatta.ts';
import testi from '../i18n/testi.ts';
import { lampadaIlluminata } from '../render/vistaDisegno.ts';
import { CampoPrezzo } from '../steps/PannelloRisultati.tsx';
import { useConfronto } from '../store/confronto.ts';
import { useApp } from '../store/progetto.ts';
import { useRealistica } from '../store/realistica.ts';
import { SourceLink } from '../ui/SourceLink.tsx';
import { TestoConTermini } from '../ui/TestoConTermini.tsx';
import './SchedaLampada.css';

/**
 * Scheda riepilogativa della lampada (compito 7.4b): un foglio A4 sopra l'app, da stampare o
 * salvare in PDF con la stampa del browser. Sta in `body`, fuori da `#root`, così in stampa si
 * nasconde tutta l'app e resta solo il foglio (SchedaLampada.css). Il foglio è sempre bianco, anche
 * con il tema scuro.
 */

const t = testi.scheda;
const costi = testi.passoSimulazione.risultati;

type Calcolo =
  | { stato: 'in_corso'; fatti: number }
  | { stato: 'pronto'; risultati: RisultatiProgetto }
  | { stato: 'errore'; messaggio: string };

/** Tutti i risultati del progetto com'è all'apertura: sotto il foglio non si può modificare. */
function useRisultati(): Calcolo {
  const [calcolo, setCalcolo] = useState<Calcolo>({ stato: 'in_corso', fatti: 0 });
  useEffect(() => {
    const controllo = new AbortController();
    calcolaRisultatiProgetto(
      useApp.getState().progetto,
      calcolatoriWorker(),
      controllo.signal,
      ({ fatti }) => {
        if (!controllo.signal.aborted) setCalcolo({ stato: 'in_corso', fatti });
      },
    )
      .then((risultati) => {
        if (controllo.signal.aborted) return;
        const errore = risultati.stampa.errore.paralume ?? risultati.stampa.errore.supporto;
        setCalcolo(
          errore
            ? { stato: 'errore', messaggio: testi.geometria.errori[errore] }
            : { stato: 'pronto', risultati },
        );
      })
      .catch((errore: unknown) => {
        if (controllo.signal.aborted || eAnnullato(errore)) return;
        console.error('Scheda riepilogativa: calcolo non riuscito', errore);
        setCalcolo({ stato: 'errore', messaggio: t.errore });
      });
    return () => {
      controllo.abort();
      // Gli stessi worker servono al confronto A/B, se è rimasto aperto («Modifica B»).
      if (!useConfronto.getState().aperto) terminaCalcolatori();
    };
  }, []);
  return calcolo;
}

/** L'anteprima com'è in questo momento (accesa al buio o disegno a linee); null senza 3D. */
function useImmagine(): { url: string; alBuio: boolean } | null {
  const [immagine, setImmagine] = useState<{ url: string; alBuio: boolean } | null>(null);
  useEffect(() => {
    let url: string | null = null;
    let valida = true;
    const alBuio = lampadaIlluminata(useApp.getState(), 'lampada');
    void useRealistica
      .getState()
      .cattura?.()
      .then(({ blob }) => {
        if (!blob || !valida) return;
        url = URL.createObjectURL(blob);
        setImmagine({ url, alBuio });
      })
      .catch((errore: unknown) => console.error('Scheda riepilogativa: immagine', errore));
    return () => {
      valida = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, []);
  return immagine;
}

const Fonti = ({ ids }: { ids: readonly string[] | undefined }) =>
  ids?.map((id) => <SourceLink key={id} id={id} />);

const Campione = ({ hex }: { hex: string | null | undefined }) =>
  hex ? (
    <span className="scheda-campione" style={{ backgroundColor: hex }} aria-hidden="true" />
  ) : null;

const Note = ({ testi: note }: { testi: readonly string[] }) =>
  note.map((nota) => (
    <p key={nota} className="scheda-nota">
      <TestoConTermini testo={nota} />
    </p>
  ));

interface ElencoProps {
  titolo: string;
  righe: readonly RigaScheda[];
  note?: readonly string[];
}

function Elenco({ titolo, righe, note = [] }: ElencoProps) {
  return (
    <section>
      <h3>{titolo}</h3>
      <dl>
        {righe.map((r) => (
          <div key={r.etichetta}>
            <dt>
              <TestoConTermini testo={r.etichetta} />
            </dt>
            <dd>
              {r.valore}
              <Fonti ids={r.sourceIds} />
            </dd>
          </div>
        ))}
      </dl>
      <Note testi={note} />
    </section>
  );
}

/** Oltre, l'elenco dei filamenti passa a tutta larghezza; oltre, il nome si scrive più piccolo. */
const FILAMENTI_IN_COLONNA = 4;
const NOME_LUNGO = 40;

export function FoglioScheda({
  scheda,
  immagine,
}: {
  scheda: Scheda;
  immagine: { url: string; alBuio: boolean } | null;
}) {
  // Con molti colori l'elenco non sta in mezza pagina: va sotto, a tutta larghezza e tutto insieme.
  const tanti = scheda.filamenti.length > FILAMENTI_IN_COLONNA;
  const filamenti = (
    <section className={`scheda-filamenti${tanti ? ' scheda-filamenti--larga' : ''}`}>
      <h3>{t.titoli.filamenti}</h3>
      <dl>
        {scheda.filamenti.map((f) => (
          <div key={`${f.uso}-${f.nome}`}>
            <dt>
              <Campione hex={f.hex} />
              <span>
                {f.nome}
                <small>{f.uso}</small>
              </span>
            </dt>
            <dd>
              {f.quantita}
              <Fonti ids={f.sourceIds} />
            </dd>
          </div>
        ))}
      </dl>
      <Note testi={scheda.noteFilamenti} />
    </section>
  );
  return (
    <article className="scheda-foglio">
      <header>
        <h2 className={scheda.nome.length > NOME_LUNGO ? 'scheda-nome--lungo' : undefined}>
          {scheda.nome}
        </h2>
        <p>{scheda.sottotitolo}</p>
      </header>

      <div className={`scheda-apertura${immagine ? '' : ' scheda-apertura--senza-immagine'}`}>
        {immagine && (
          <img
            className={immagine.alBuio ? 'scheda-immagine--buio' : undefined}
            src={immagine.url}
            alt={formatta(t.immagine, { nome: scheda.nome })}
          />
        )}
        <div>
          <Elenco titolo={t.titoli.misure} righe={scheda.misure} />
          <Elenco titolo={t.titoli.lampadina} righe={scheda.lampadina} />
        </div>
      </div>

      {scheda.inEvidenza.length > 0 && (
        <dl className="scheda-evidenza">
          {scheda.inEvidenza.map((r) => (
            <div key={r.etichetta}>
              <dt>{r.etichetta}</dt>
              <dd>
                <Campione hex={r.hex} />
                {r.valore}
              </dd>
            </div>
          ))}
        </dl>
      )}
      {scheda.motivoSenzaLuce && <Note testi={[scheda.motivoSenzaLuce]} />}

      <div className="scheda-colonne">
        <div>
          <section>
            <h3>{t.titoli.pezzi}</h3>
            <dl>
              {scheda.pezzi.map((p) => (
                <div key={p.nome}>
                  <dt>{p.nome}</dt>
                  <dd>{formatta(t.pezzi.quantita, { n: p.quantita })}</dd>
                </div>
              ))}
            </dl>
          </section>
          {!tanti && filamenti}
        </div>
        <div>
          <section>
            <h3>{t.titoli.comprare}</h3>
            <ul>
              {scheda.comprare.map((r) => (
                <li key={r.testo}>
                  <TestoConTermini testo={r.testo} />
                  <Fonti ids={r.sourceIds} />
                </li>
              ))}
            </ul>
          </section>
          <Elenco titolo={t.titoli.risultati} righe={scheda.risultati} note={scheda.noteCalore} />
        </div>
      </div>
      {tanti && filamenti}

      <footer>
        <span>{t.stime}</span>
        <span>{testi.app.nomeBreve}</span>
      </footer>
    </article>
  );
}

export default function SchedaLampada({ onChiudi }: { onChiudi: () => void }) {
  const progetto = useApp((s) => s.progetto);
  const aggiorna = useApp((s) => s.aggiornaSezione);
  const calcolo = useRisultati();
  const immagine = useImmagine();
  const finestra = useRef<HTMLDivElement>(null);
  const risultati = calcolo.stato === 'pronto' ? calcolo.risultati : null;
  const scheda = useMemo(
    () => (risultati ? creaScheda(progetto, risultati) : null),
    [progetto, risultati],
  );
  const { nome } = progetto.meta;

  // L'app sotto non riceve il focus; il pannello del glossario, che si apre sopra, sì.
  useEffect(() => {
    const prima = document.activeElement;
    const sotto = [...document.querySelectorAll('.app > :not(.pannello-glossario)')].filter(
      (e) => !e.hasAttribute('inert'),
    );
    for (const e of sotto) e.setAttribute('inert', '');
    finestra.current?.focus();
    return () => {
      for (const e of sotto) e.removeAttribute('inert');
      if (prima instanceof HTMLElement) prima.focus();
    };
  }, []);

  // Il titolo della pagina è il nome che il browser propone per il PDF.
  useEffect(() => {
    const prima = document.title;
    document.title = nome;
    return () => {
      document.title = prima;
    };
  }, [nome]);

  const { prezzoEnergiaEuroKwh, prezzoFilamentoEuroKg } = progetto.simulazione.costi;
  const cambiaCosti = (modifiche: Partial<typeof progetto.simulazione.costi>) =>
    aggiorna('simulazione', { costi: { ...progetto.simulazione.costi, ...modifiche } });

  return createPortal(
    <div
      ref={finestra}
      className="scheda"
      role="dialog"
      aria-label={formatta(t.etichetta, { nome })}
      tabIndex={-1}
      onKeyDown={(evento) => {
        if (evento.key === 'Escape') onChiudi();
      }}
    >
      <div className="scheda-comandi">
        <div className="scheda-prezzi">
          <CampoPrezzo
            etichetta={costi.filamento.prezzo}
            valore={prezzoFilamentoEuroKg}
            onCambia={(v) => cambiaCosti({ prezzoFilamentoEuroKg: v })}
          />
          <CampoPrezzo
            etichetta={costi.energia.prezzo}
            valore={prezzoEnergiaEuroKwh}
            onCambia={(v) => cambiaCosti({ prezzoEnergiaEuroKwh: v })}
          />
        </div>
        <button
          type="button"
          className="primario"
          title={t.stampaAiuto}
          disabled={!scheda}
          onClick={() => window.print()}
        >
          {t.stampa}
        </button>
        <button type="button" onClick={onChiudi}>
          {t.chiudi}
        </button>
      </div>
      {scheda ? (
        <FoglioScheda scheda={scheda} immagine={immagine} />
      ) : (
        <p className="scheda-attesa" role={calcolo.stato === 'errore' ? 'alert' : 'status'}>
          {calcolo.stato === 'errore'
            ? calcolo.messaggio
            : formatta(t.calcolo, {
                fatti: calcolo.stato === 'in_corso' ? calcolo.fatti : PASSI_CALCOLO,
                totali: PASSI_CALCOLO,
              })}
        </p>
      )}
    </div>,
    document.body,
  );
}
