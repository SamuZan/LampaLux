import { LOCALE } from '../i18n/lingua.ts';
import {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type ChangeEvent,
  type RefObject,
} from 'react';
import { MiniaturaSvg } from '../app/MiniaturaSvg.tsx';
import { Protezione3D } from '../render/Protezione3D.tsx';
import { INDIRIZZI } from '../app/rotte.ts';
import { useTema } from '../app/tema.ts';
import { VoceInstalla } from '../app/VoceInstalla.tsx';
import testi from '../i18n/testi.ts';
import { formatta } from '../i18n/formatta.ts';
import { elencaProgetti, type RiepilogoProgetto } from '../store/archivio.ts';
import {
  salvaEApriProgetto,
  apriProgettoSalvato,
  creaNuovoProgetto,
  eliminaProgettoSalvato,
  importaFileProgetto,
  messaggioErrore,
  scaricaProgettoGrezzo,
} from '../store/azioniProgetto.ts';
import { ESEMPI, progettoDaEsempio } from '../store/esempi.ts';
import { ID_STEP } from '../store/progetto.ts';
import { TestoConTermini } from '../ui/TestoConTermini.tsx';
import './inizio.css';

/**
 * Pagina di inizio (#): vetrina 3D degli esempi, progetti salvati in questo browser e i passi del
 * wizard. Da qui si apre o si crea un progetto, poi si va al wizard (#progetto).
 */

// Three.js arriva solo con la vetrina, dopo il primo disegno della pagina.
const VetrinaLampada = lazy(() => import('../render/VetrinaLampada.tsx'));

const t = testi.inizio;
const formatoData = new Intl.DateTimeFormat(LOCALE, { dateStyle: 'medium', timeStyle: 'short' });

function descrizioneEsempio(id: string): string {
  return (testi.galleria.descrizioni as Record<string, string | undefined>)[id] ?? '';
}

const QUERY_MOVIMENTO = '(prefers-reduced-motion: reduce)';
function iscriviMovimento(avvisa: () => void) {
  const media = window.matchMedia(QUERY_MOVIMENTO);
  media.addEventListener('change', avvisa);
  return () => media.removeEventListener('change', avvisa);
}
const movimentoConsentito = () => !window.matchMedia(QUERY_MOVIMENTO).matches;

/** WebGL 2 disponibile? Senza, la vetrina mostra la sagoma SVG dell'esempio. */
function supporta3d(): boolean {
  try {
    return document.createElement('canvas').getContext('webgl2') !== null;
  } catch {
    return false;
  }
}

/** true finché l'elemento è almeno in parte sullo schermo: fuori, la scena 3D si ferma. */
function useVisibile(elemento: RefObject<HTMLElement | null>): boolean {
  const [visibile, setVisibile] = useState(true);
  useEffect(() => {
    const nodo = elemento.current;
    if (!nodo || typeof IntersectionObserver === 'undefined') return;
    const osservatore = new IntersectionObserver(([voce]) =>
      setVisibile(voce?.isIntersecting ?? true),
    );
    osservatore.observe(nodo);
    return () => osservatore.disconnect();
  }, [elemento]);
  return visibile;
}

const vaiAlProgetto = () => {
  window.location.hash = INDIRIZZI.app;
};

export default function Inizio() {
  const [tema, cambiaTema] = useTema();
  const movimento = useSyncExternalStore(iscriviMovimento, movimentoConsentito);
  // Torna falso se WebGL cede dopo il controllo iniziale (Protezione3D): resta la sagoma.
  const [con3d, setCon3d] = useState(supporta3d);
  const [indice, setIndice] = useState(0);
  const [pronta, setPronta] = useState(false);
  const [elenco, setElenco] = useState<RiepilogoProgetto[] | null>(null);
  const [messaggio, setMessaggio] = useState('');
  const vetrina = useRef<HTMLDivElement>(null);
  const visibile = useVisibile(vetrina);
  const sceltaFile = useRef<HTMLInputElement>(null);
  const esempio = ESEMPI[indice] ?? ESEMPI[0];

  const ricarica = useCallback(
    () =>
      elencaProgetti().then(setElenco, (errore: unknown) => {
        console.error(errore);
        setMessaggio(testi.progetto.erroreArchivio);
        setElenco([]);
      }),
    [],
  );
  useEffect(() => {
    void ricarica();
  }, [ricarica]);

  // Cambiando esempio la vetrina resta sull'ultimo pronto finché il nuovo non arriva.
  const suPronta = useCallback((valore: boolean) => setPronta(valore), []);

  const ultimo = elenco?.find((voce) => voce.apribile);

  const nuovo = async () => {
    await creaNuovoProgetto();
    vaiAlProgetto();
  };

  const apri = async (id: string) => {
    if (await apriProgettoSalvato(id)) vaiAlProgetto();
    else setMessaggio(testi.progetto.erroreApertura);
  };

  const usaEsempio = async () => {
    if (!esempio) return;
    await salvaEApriProgetto(progettoDaEsempio(esempio));
    vaiAlProgetto();
  };

  const elimina = async (voce: RiepilogoProgetto) => {
    if (!window.confirm(formatta(testi.progetto.confermaElimina, { nome: voce.nome }))) return;
    await eliminaProgettoSalvato(voce.id);
    await ricarica();
  };

  const suFileScelto = async (evento: ChangeEvent<HTMLInputElement>) => {
    const file = evento.target.files?.[0];
    evento.target.value = '';
    if (!file) return;
    const esito = await importaFileProgetto(file);
    if (esito.ok) {
      vaiAlProgetto();
      return;
    }
    setMessaggio(messaggioErrore(esito));
    if (esito.dettagli.length > 0) console.warn(esito.dettagli);
  };

  if (!esempio) return null;
  const nomeEsempio = esempio.progetto.meta.nome;

  return (
    <div className="inizio">
      <header className="inizio-barra">
        <span className="inizio-marchio">{testi.app.titolo}</span>
        <nav aria-label={testi.info.navigazione} className="inizio-barra-link">
          <a href={INDIRIZZI.crediti}>{testi.info.crediti}</a>
          <a href={INDIRIZZI.fonti}>{testi.info.fonti}</a>
          <VoceInstalla />
        </nav>
        <button
          type="button"
          className="pulsante-tema"
          aria-pressed={tema === 'dark'}
          title={testi.tema.aiuto}
          onClick={cambiaTema}
        >
          <span aria-hidden="true">{tema === 'dark' ? '☾' : '☀'}</span>
          <span className="solo-lettori">{testi.tema.scuro}</span>
        </button>
      </header>

      <main>
        <section className="vetrina" aria-labelledby="titolo-inizio">
          <div className="vetrina-testo">
            <h1 id="titolo-inizio" className="vetrina-titolo">
              <span>{t.titoloRiga1}</span> <span>{t.titoloRiga2}</span>
            </h1>
            <p className="vetrina-sottotitolo">{t.sottotitolo}</p>
            <div className="vetrina-azioni">
              <button type="button" className="primario" onClick={() => void nuovo()}>
                {t.nuovo}
              </button>
              {ultimo && (
                <button type="button" onClick={() => void apri(ultimo.id)}>
                  {formatta(t.riprendi, { nome: ultimo.nome })}
                </button>
              )}
            </div>
          </div>

          <div
            className={`vetrina-scena${pronta ? ' vetrina-scena--pronta' : ''}`}
            ref={vetrina}
            role="img"
            aria-label={formatta(t.scena, { nome: nomeEsempio })}
          >
            {/* Sagoma dell'esempio: subito visibile, poi si spegne quando arriva il 3D. */}
            <div className="vetrina-sagoma" aria-hidden="true">
              <MiniaturaSvg esempio={esempio} classe="vetrina-sagoma-svg" />
            </div>
            {con3d && (
              <Protezione3D
                onErrore={() => {
                  // La scena può essersi già detta pronta: senza questo la sagoma resta spenta.
                  setPronta(false);
                  setCon3d(false);
                }}
              >
                <Suspense fallback={null}>
                  <VetrinaLampada
                    id={esempio.id}
                    progetto={esempio.progetto}
                    movimento={movimento}
                    visibile={visibile}
                    onPronta={suPronta}
                  />
                </Suspense>
              </Protezione3D>
            )}
            <p className="vetrina-stato" role="status">
              {!con3d ? t.senza3d : pronta ? '' : t.accensione}
            </p>
          </div>

          <div className="vetrina-esempio">
            <p className="vetrina-contatore">
              {formatta(t.esempio, { numero: indice + 1, totale: ESEMPI.length })}
            </p>
            <h2 className="vetrina-nome" aria-live="polite">
              {nomeEsempio}
            </h2>
            <p className="vetrina-descrizione">
              <TestoConTermini testo={descrizioneEsempio(esempio.id)} />
            </p>
            <button type="button" onClick={() => void usaEsempio()}>
              {t.usaEsempio}
            </button>
          </div>

          <ul className="vetrina-striscia" aria-label={t.esempi}>
            {ESEMPI.map((voce, i) => (
              <li key={voce.id}>
                <button
                  type="button"
                  aria-pressed={i === indice}
                  aria-label={formatta(t.mostra, { nome: voce.progetto.meta.nome })}
                  onClick={() => setIndice(i)}
                >
                  <MiniaturaSvg esempio={voce} classe="vetrina-striscia-svg" />
                  <span aria-hidden="true">{voce.progetto.meta.nome}</span>
                </button>
              </li>
            ))}
          </ul>
        </section>

        <section className="inizio-funzioni" aria-labelledby="titolo-funzioni">
          <h2 id="titolo-funzioni">{t.funzioni.titolo}</h2>
          <p className="nota">{t.funzioni.intro}</p>
          <ul>
            {t.funzioni.voci.map((voce) => (
              <li key={voce.titolo}>
                <h3>{voce.titolo}</h3>
                <p>
                  <TestoConTermini testo={voce.testo} />
                </p>
              </li>
            ))}
          </ul>
        </section>

        <div className="inizio-contenuto">
          <section className="inizio-progetti" aria-labelledby="titolo-progetti-inizio">
            <h2 id="titolo-progetti-inizio">{t.progetti.titolo}</h2>
            <p className="nota">{t.progetti.nota}</p>
            {messaggio && (
              <p className="errore" role="alert">
                {messaggio}
              </p>
            )}
            {elenco?.length === 0 && <p>{t.progetti.vuoto}</p>}
            {elenco && elenco.length > 0 && (
              <ul className="inizio-elenco">
                {elenco.map((voce) => (
                  <li key={voce.id}>
                    <div className="inizio-elenco-testo">
                      <strong>{voce.nome}</strong>
                      <small>
                        {voce.modificatoIl
                          ? formatta(testi.progetto.modificatoIl, {
                              data: formatoData.format(new Date(voce.modificatoIl)),
                            })
                          : testi.progetto.dataSconosciuta}
                      </small>
                      {!voce.apribile && (
                        <small className="inizio-elenco-avviso">
                          {testi.progetto.nonApribile}:{' '}
                          {testi.progetto.motivoNonApribile[voce.motivo]}
                        </small>
                      )}
                    </div>
                    {voce.apribile ? (
                      <button type="button" onClick={() => void apri(voce.id)}>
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
                    <button
                      type="button"
                      className="pericolo"
                      aria-label={`${testi.progetto.elimina}: ${voce.nome}`}
                      onClick={() => void elimina(voce)}
                    >
                      {testi.progetto.elimina}
                    </button>
                  </li>
                ))}
              </ul>
            )}
            <p className="inizio-importa">
              <button type="button" onClick={() => sceltaFile.current?.click()}>
                {t.progetti.importa}
              </button>
              <small>{t.progetti.importaAiuto}</small>
              <input
                ref={sceltaFile}
                type="file"
                accept=".json,application/json"
                hidden
                onChange={(evento) => void suFileScelto(evento)}
              />
            </p>
          </section>

          <section className="inizio-percorso" aria-labelledby="titolo-percorso">
            <h2 id="titolo-percorso">{t.percorso.titolo}</h2>
            <p className="nota">{t.percorso.intro}</p>
            <ol>
              {ID_STEP.map((id) => (
                <li key={id}>
                  <strong>{testi.step[id].nome}</strong>
                  <span>{t.percorso.passi[id]}</span>
                </li>
              ))}
            </ol>
          </section>
        </div>
      </main>

      <footer className="piede">
        <a href={INDIRIZZI.crediti}>{testi.info.crediti}</a>
        <a href={INDIRIZZI.fonti}>{testi.info.fonti}</a>
        <VoceInstalla />
      </footer>
    </div>
  );
}
