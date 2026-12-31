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
  type CSSProperties,
} from 'react';
import { MiniaturaSvg } from '../app/MiniaturaSvg.tsx';
import { PulsanteGira } from '../ui/PulsanteGira.tsx';
import { aloneLampadina } from '../render/luceLampadina.ts';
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
import stanzaGiorno from './immagini/stanza-giorno.webp';
import stanzaLux from './immagini/stanza-lux.webp';
import stanzaNotte from './immagini/stanza-notte.webp';
import './inizio.css';

/**
 * Pagina di inizio (#): vetrina 3D degli esempi, progetti salvati in questo browser, la luce nella
 * stanza e i passi del wizard. Da qui si apre o si crea un progetto, poi si va al wizard (#progetto).
 */

// Three.js arriva solo con la vetrina, dopo il primo disegno della pagina.
const VetrinaLampada = lazy(() => import('../render/VetrinaLampada.tsx'));

const t = testi.inizio;
const formatoData = new Intl.DateTimeFormat(LOCALE, { dateStyle: 'medium', timeStyle: 'short' });

/** Tempo in cui la lampada resta un disegno con le quote, prima di accendersi da sola (ms). */
const DISEGNO_MS = 2600;

/** Progetti mostrati subito; gli altri con «Mostra tutti». */
const RECENTI = 4;

/** La stessa stanza vista in tre modi: immagini prese dal passo «Simulazione» del programma. */
const VISTE = { notte: stanzaNotte, giorno: stanzaGiorno, lux: stanzaLux };
type Vista = keyof typeof VISTE;
const ID_VISTE: readonly Vista[] = ['notte', 'giorno', 'lux'];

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
  const [tutti, setTutti] = useState(false);
  const [messaggio, setMessaggio] = useState('');
  const vetrina = useRef<HTMLDivElement>(null);
  const visibile = useVisibile(vetrina);
  // null = decide la pagina: prima disegno, poi luce. Dopo il primo clic decide chi guarda.
  const [scelta, setScelta] = useState<boolean | null>(null);
  const [scattata, setScattata] = useState(false);
  const accesa = scelta ?? (scattata || !movimento);
  const [fermata, setFermata] = useState(false);
  const gira = movimento && !fermata;
  const [vista, setVista] = useState<Vista>('notte');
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

  useEffect(() => {
    if (!pronta || !movimento) return;
    const attesa = window.setTimeout(() => setScattata(true), DISEGNO_MS);
    return () => window.clearTimeout(attesa);
  }, [pronta, movimento, indice]);

  const mostraEsempio = (i: number) => {
    if (i === indice) return;
    setIndice(i);
    setScelta(null);
    setScattata(false);
  };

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
          <a href={INDIRIZZI.guida}>{testi.info.guida}</a>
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
        <section
          className={`vetrina${accesa ? ' vetrina--accesa' : ''}`}
          aria-labelledby="titolo-inizio"
        >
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
            style={{ '--alone': aloneLampadina(esempio.progetto.lampadina) } as CSSProperties}
            role="img"
            aria-label={formatta(accesa ? t.scena : t.scenaDisegno, { nome: nomeEsempio })}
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
                    accesa={accesa}
                    gira={gira}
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
            <h2 className="vetrina-nome" aria-live="polite">
              {nomeEsempio}
            </h2>
            <button type="button" onClick={() => void usaEsempio()}>
              {t.usaEsempio}
            </button>
          </div>

          {con3d && (
            <div className="vetrina-comandi">
              <button type="button" onClick={() => setScelta(!accesa)}>
                {accesa ? t.spegni : t.accendi}
              </button>
              {movimento && <PulsanteGira gira={gira} onGira={(valore) => setFermata(!valore)} />}
            </div>
          )}

          <ul className="vetrina-striscia" aria-label={t.esempi}>
            {ESEMPI.map((voce, i) => (
              <li key={voce.id}>
                <button
                  type="button"
                  aria-pressed={i === indice}
                  aria-label={formatta(t.mostra, { nome: voce.progetto.meta.nome })}
                  onClick={() => mostraEsempio(i)}
                >
                  <MiniaturaSvg esempio={voce} classe="vetrina-striscia-svg" />
                  <span aria-hidden="true">{voce.progetto.meta.nome}</span>
                </button>
              </li>
            ))}
          </ul>
        </section>

        <section
          className="inizio-sezione inizio-progetti"
          aria-labelledby="titolo-progetti-inizio"
        >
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
              {(tutti ? elenco : elenco.slice(0, RECENTI)).map((voce) => (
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
          {elenco && elenco.length > RECENTI && (
            <button type="button" className="inizio-tutti" onClick={() => setTutti(!tutti)}>
              {tutti ? t.progetti.meno : formatta(t.progetti.tutti, { totale: elenco.length })}
            </button>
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

        <section className="inizio-luce" aria-labelledby="titolo-luce">
          <div className="inizio-luce-testo">
            <h2 id="titolo-luce">{t.luce.titolo}</h2>
            <p>
              <TestoConTermini testo={t.luce.viste[vista].testo} />
            </p>
            <div className="inizio-luce-scelta" role="group" aria-label={t.luce.scelta}>
              {ID_VISTE.map((id) => (
                <button
                  key={id}
                  type="button"
                  aria-pressed={id === vista}
                  onClick={() => setVista(id)}
                >
                  {t.luce.viste[id].nome}
                </button>
              ))}
            </div>
          </div>
          <div
            className="inizio-luce-immagini"
            role="img"
            aria-label={t.luce.viste[vista].immagine}
          >
            {ID_VISTE.map((id) => (
              <img
                key={id}
                src={VISTE[id]}
                width={1046}
                height={697}
                loading="lazy"
                alt=""
                data-vista={id === vista}
              />
            ))}
          </div>
        </section>

        <section className="inizio-sezione inizio-percorso" aria-labelledby="titolo-percorso">
          <h2 id="titolo-percorso">{t.percorso.titolo}</h2>
          <ol>
            {ID_STEP.map((id) => (
              <li key={id}>
                <strong>{testi.step[id].nome}</strong>
                <span>{t.percorso.passi[id]}</span>
              </li>
            ))}
          </ol>
          <p className="inizio-guida">
            <a href={INDIRIZZI.guida}>{t.guida}</a>
          </p>
        </section>
      </main>

      <footer className="piede">
        <a href={INDIRIZZI.guida}>{testi.info.guida}</a>
        <a href={INDIRIZZI.crediti}>{testi.info.crediti}</a>
        <a href={INDIRIZZI.fonti}>{testi.info.fonti}</a>
        <VoceInstalla />
      </footer>
    </div>
  );
}
