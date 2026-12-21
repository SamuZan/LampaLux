import { lazy, Suspense, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { formatta } from '../i18n/formatta.ts';
import testi from '../i18n/testi.ts';
import {
  chiudiConfronto,
  ricalcolaConfronto,
  scambia,
  tieniVersione,
  useConfronto,
  type SceltaVersione,
  type StatoCalcolo,
  type Versione,
} from '../store/confronto.ts';
import { useApp } from '../store/progetto.ts';
import { Interruttore } from '../ui/Interruttore.tsx';
import { Richiudibile } from '../ui/Richiudibile.tsx';
import { SceltaOpzioni } from '../ui/SceltaOpzioni.tsx';
import { TestoConTermini } from '../ui/TestoConTermini.tsx';
import { Warning } from '../ui/Warning.tsx';
import { confrontaCon, iniziaModificaB, useModificaB } from './azioniConfronto.ts';
import { CosaCambia } from './CosaCambia.tsx';
import { FinestraSceltaB } from './FinestraSceltaB.tsx';
import { INDIRIZZI } from './rotte.ts';
import { TabellaConfronto } from './TabellaConfronto.tsx';
import './VistaConfronto.css';
import { Protezione3D } from '../render/Protezione3D.tsx';

const AnteprimeConfronto = lazy(() => import('./AnteprimeConfronto.tsx'));

const t = testi.confronto;
const v = t.vista;

/** Larghezza da cui A e B stanno affiancate (docs/architettura.md, «Confronto A/B»). */
const QUERY_LARGO = '(min-width: 768px)';

function iscriviLargo(avvisa: () => void) {
  const media = window.matchMedia(QUERY_LARGO);
  media.addEventListener('change', avvisa);
  return () => media.removeEventListener('change', avvisa);
}
const leggiLargo = () => window.matchMedia(QUERY_LARGO).matches;

/**
 * La vista si può smontare e rimontare subito (StrictMode, ritorno da «Modifica B»): il confronto
 * si chiude solo se dopo un giro nessuna vista è montata e non si sta modificando B.
 */
let vistaMontate = 0;

function Avanzamento({ quale, calcolo }: { quale: Versione; calcolo: StatoCalcolo }) {
  if (calcolo.stato !== 'in_corso') return null;
  const { fatti, totali } = calcolo.avanzamento;
  const testo = formatta(v.avanzamento, {
    quale: v.nomi[quale],
    fatti: String(fatti),
    totali: String(totali),
  });
  return (
    <div className="confronto-avanzamento">
      <span>{testo}</span>
      <div
        className="confronto-avanzamento-barra"
        role="progressbar"
        aria-label={testo}
        aria-valuemin={0}
        aria-valuemax={totali}
        aria-valuenow={fatti}
      >
        <span style={{ width: `${(100 * fatti) / Math.max(1, totali)}%` }} />
      </div>
    </div>
  );
}

function FinestraConferma({
  scelta,
  onFatto,
  onAnnulla,
}: {
  scelta: SceltaVersione;
  onFatto: (esito: 'fatto' | 'cambiato' | 'errore') => void;
  onAnnulla: () => void;
}) {
  const finestra = useRef<HTMLDialogElement>(null);
  const [inCorso, setInCorso] = useState(false);
  useEffect(() => {
    const d = finestra.current;
    if (d && !d.open) d.showModal();
  }, []);
  const conferma = async () => {
    setInCorso(true);
    try {
      onFatto((await scelta.conferma()) ? 'fatto' : 'cambiato');
    } catch (errore) {
      console.error('Confronto: cancellazione non riuscita', errore);
      onFatto('errore');
    }
  };
  return (
    <dialog
      ref={finestra}
      className="pannello-progetti finestra-conferma"
      aria-labelledby="titolo-conferma-tieni"
      aria-describedby="testo-conferma-tieni"
      onClose={onAnnulla}
    >
      <h2 id="titolo-conferma-tieni">
        {formatta(v.conferma.titolo, { nome: scelta.tenuto.nome })}
      </h2>
      <p id="testo-conferma-tieni">
        {formatta(v.conferma.testo, { nome: scelta.daCancellare.nome })}
      </p>
      <div className="link-azioni">
        {/* Il pulsante sicuro riceve il focus: Invio per errore non cancella niente. */}
        <button type="button" autoFocus onClick={onAnnulla} disabled={inCorso}>
          {v.conferma.annulla}
        </button>
        <button
          type="button"
          className="pericolo"
          onClick={() => void conferma()}
          disabled={inCorso}
        >
          {formatta(v.conferma.cancella, { nome: scelta.daCancellare.nome })}
        </button>
      </div>
    </dialog>
  );
}

/**
 * Vista del confronto A/B (compito 8.3b, rotta #confronto): anteprime, tabella dei risultati,
 * «Cosa cambia» e le azioni. A è il progetto aperto; B viene dallo store del confronto. Si carica
 * in modo pigro: porta con sé lo store del confronto, la fisica e il canvas.
 */
export default function VistaConfronto() {
  const progettoA = useApp((s) => s.progetto);
  const { progettoB, risultatiA, risultatiB, calcoloA, calcoloB, errore } = useConfronto();
  const largo = useSyncExternalStore(iscriviLargo, leggiLargo);
  const [mostrato, setMostrato] = useState<Versione>('a');
  const [nascondiUguali, setNascondiUguali] = useState(false);
  const [sceltaAperta, setSceltaAperta] = useState(false);
  const [conferma, setConferma] = useState<SceltaVersione | null>(null);
  const [messaggio, setMessaggio] = useState('');
  const [occupato, setOccupato] = useState(false);

  useEffect(() => {
    vistaMontate++;
    // Tornando da «Modifica B» (o da un'altra pagina) B si rilegge e si ricalcola ciò che è cambiato.
    if (useConfronto.getState().progettoB) void ricalcolaConfronto();
    return () => {
      vistaMontate--;
      setTimeout(() => {
        if (vistaMontate === 0 && useModificaB.getState().idB === null) chiudiConfronto();
      });
    };
  }, []);

  const esegui = async (azione: () => Promise<void>) => {
    setOccupato(true);
    setMessaggio('');
    try {
      await azione();
    } catch (e) {
      console.error('Confronto: operazione non riuscita', e);
      setMessaggio(v.errori.operazione);
    } finally {
      setOccupato(false);
    }
  };

  const chiudi = () => {
    chiudiConfronto();
    window.location.hash = INDIRIZZI.app;
  };

  const modificaB = () =>
    esegui(async () => {
      if (!progettoB) return;
      const idB = progettoB.meta.id;
      if (await scambia()) iniziaModificaB(idB);
    });

  const fineConferma = (esito: 'fatto' | 'cambiato' | 'errore') => {
    setConferma(null);
    if (esito === 'fatto') window.location.hash = INDIRIZZI.app;
    else setMessaggio(esito === 'cambiato' ? v.conferma.cambiato : v.conferma.errore);
  };

  // B valido solo se diverso da A (dopo un ricaricamento A può essere cambiato).
  const b = progettoB && progettoB.meta.id !== progettoA.meta.id ? progettoB : null;
  const latoA = { quale: 'a' as const, progetto: progettoA, risultati: risultatiA };
  const latoB = b ? { quale: 'b' as const, progetto: b, risultati: risultatiB } : null;
  const entrambiPronti = calcoloA.stato === 'pronto' && calcoloB.stato === 'pronto';
  const erroreCalcolo = calcoloA.stato === 'errore' || calcoloB.stato === 'errore';

  return (
    <div className="confronto">
      <header className="confronto-testata">
        <h1>{v.titolo}</h1>
        <p>
          <TestoConTermini testo={v.introduzione} />
        </p>
        <ul className="confronto-nomi">
          <li>
            <span className="confronto-segno">{v.nomi.a}</span> {progettoA.meta.nome}
          </li>
          {b && (
            <li>
              <span className="confronto-segno confronto-segno--b">{v.nomi.b}</span> {b.meta.nome}
            </li>
          )}
        </ul>
      </header>

      {errore && (
        <Warning livello="problema">
          <p>{t.errori[errore]}</p>
        </Warning>
      )}
      {messaggio && (
        <Warning livello="problema">
          <p>{messaggio}</p>
        </Warning>
      )}

      {!b && (
        <section className="confronto-vuoto">
          <p>{v.scelta.nessunB}</p>
          <button type="button" className="primario" onClick={() => setSceltaAperta(true)}>
            {v.pulsanti.scegliAltro}
          </button>
        </section>
      )}

      {b && latoB && (
        <>
          <section className="confronto-sezione" aria-labelledby="titolo-anteprime">
            <h2 id="titolo-anteprime">{v.anteprime.titolo}</h2>
            {!largo && (
              <SceltaOpzioni
                legenda={v.anteprime.mostrato}
                aspetto="compatta"
                valore={mostrato}
                onCambia={setMostrato}
                opzioni={[
                  {
                    valore: 'a',
                    etichetta: formatta(v.progetto, { quale: v.nomi.a, nome: progettoA.meta.nome }),
                  },
                  {
                    valore: 'b',
                    etichetta: formatta(v.progetto, { quale: v.nomi.b, nome: b.meta.nome }),
                  },
                ]}
              />
            )}
            <Protezione3D classe="nota">
              <Suspense fallback={<p className="nota">{v.anteprime.attesa}</p>}>
                <AnteprimeConfronto
                  // Passando da due viste a una (o viceversa) il canvas riparte da capo: le View di
                  // drei non si risistemano da sole quando ne sparisce una.
                  key={largo ? 'affiancate' : 'una'}
                  lati={largo ? [latoA, latoB] : [mostrato === 'a' ? latoA : latoB]}
                  tutti={[latoA, latoB]}
                />
              </Suspense>
            </Protezione3D>
            <p className="nota">{v.anteprime.aiuto}</p>
          </section>

          <section className="confronto-sezione" aria-labelledby="titolo-risultati">
            <h2 id="titolo-risultati">{v.risultati}</h2>
            <Avanzamento quale="a" calcolo={calcoloA} />
            <Avanzamento quale="b" calcolo={calcoloB} />
            <p className="solo-lettori" aria-live="polite">
              {entrambiPronti ? v.pronto : ''}
            </p>
            {erroreCalcolo && (
              <Warning livello="problema">
                <p>{t.errori.calcolo}</p>
                <button type="button" onClick={() => void ricalcolaConfronto()}>
                  {v.pulsanti.riprova}
                </button>
              </Warning>
            )}
            <p className="nota">
              <TestoConTermini testo={v.nota} />
            </p>
            <Interruttore
              etichetta={v.nascondiUguali}
              aiuto={v.nascondiUgualiAiuto}
              attivo={nascondiUguali}
              onCambia={setNascondiUguali}
            />
            <TabellaConfronto a={latoA} b={latoB} nascondiUguali={nascondiUguali} />
          </section>

          <section className="confronto-sezione" aria-labelledby="titolo-cosa-cambia">
            <Richiudibile
              titolo={<span id="titolo-cosa-cambia">{v.cosaCambia}</span>}
              livello={3}
              apertoIniziale
            >
              <CosaCambia a={progettoA} b={b} />
            </Richiudibile>
          </section>
        </>
      )}

      <div className="confronto-azioni">
        {b && (
          <>
            <button type="button" onClick={() => void modificaB()} disabled={occupato}>
              {v.pulsanti.modificaB}
            </button>
            <button
              type="button"
              onClick={() =>
                void esegui(async () => {
                  await scambia();
                })
              }
              disabled={occupato}
            >
              {v.pulsanti.scambia}
            </button>
            <button
              type="button"
              onClick={() => setConferma(tieniVersione('a'))}
              disabled={occupato}
            >
              {v.pulsanti.tieniA}
            </button>
            <button
              type="button"
              onClick={() => setConferma(tieniVersione('b'))}
              disabled={occupato}
            >
              {v.pulsanti.tieniB}
            </button>
            <button type="button" onClick={() => setSceltaAperta(true)} disabled={occupato}>
              {v.pulsanti.scegliAltro}
            </button>
          </>
        )}
        <button type="button" className="primario" onClick={chiudi}>
          {v.pulsanti.chiudi}
        </button>
      </div>

      {sceltaAperta && (
        <FinestraSceltaB
          onChiudi={() => setSceltaAperta(false)}
          onScelto={(id) => {
            setSceltaAperta(false);
            void esegui(() => confrontaCon(id));
          }}
        />
      )}
      {conferma && (
        <FinestraConferma
          scelta={conferma}
          onFatto={fineConferma}
          onAnnulla={() => setConferma(null)}
        />
      )}
    </div>
  );
}
