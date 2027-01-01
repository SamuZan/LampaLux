import { lazy, Suspense, useEffect, useRef, useSyncExternalStore, type CSSProperties } from 'react';
import testi from '../i18n/testi.ts';
import { Protezione3D } from '../render/Protezione3D.tsx';
import { avviaAutosalvataggio } from '../store/autosalvataggio.ts';
import { ripristinaUltimoProgetto } from '../store/azioniProgetto.ts';
import { ricordaPasso } from '../store/passoRicordato.ts';
import { useGalleria } from '../store/galleria.ts';
import { controllaLinkNellIndirizzo } from '../store/linkRicevuto.ts';
import { FinestraLinkRicevuto } from './FinestraLinkRicevuto.tsx';
import { useControlloIsole } from './useControlloIsole.ts';
import { useRicalcoloOmbra } from './useRicalcoloOmbra.ts';
import { ID_STEP, useApp } from '../store/progetto.ts';
import { INDIRIZZI, leggiRotta } from './rotte.ts';
import { PannelloGlossario } from '../ui/PannelloGlossario.tsx';
import { BarraAvanzamento } from './BarraAvanzamento.tsx';
import { COMPONENTI_STEP } from './elencoStep.ts';
import { Intestazione } from './Intestazione.tsx';
import { VoceInstalla } from './VoceInstalla.tsx';
import { SceltaLingua } from '../ui/SceltaLingua.tsx';
import { AvvisoModificaB } from './AvvisoModificaB.tsx';
import { NavigazioneStep } from './NavigazioneStep.tsx';
import { NotaAnteprima } from './NotaAnteprima.tsx';
import { AvvisoAggiornamento } from '../ui/AvvisoAggiornamento.tsx';
import { useColoreBarra } from './tema.ts';
import './app.css';
import '../ui/ui.css';
import './notteEDisegno.css';
import { vistaPerStep } from '../render/descrizioneAnteprima.ts';
import { aloneLampadina } from '../render/luceLampadina.ts';
import { lampadaIlluminata } from '../render/vistaDisegno.ts';

// Pagine informative: caricate solo quando servono (Crediti include il testo di tutte le licenze).
const Guida = lazy(() => import('../pages/Guida.tsx'));
const Crediti = lazy(() => import('../pages/Crediti.tsx'));
const FontiDati = lazy(() => import('../pages/FontiDati.tsx'));
const Installa = lazy(() => import('../pages/Installa.tsx'));

// Confronto A/B: porta con sé la fisica, i worker del confronto e il canvas delle anteprime.
const VistaConfronto = lazy(() => import('./VistaConfronto.tsx'));

// Pagina di inizio (#): vetrina degli esempi e progetti salvati.
const Inizio = lazy(() => import('../pages/Inizio.tsx'));

// Galleria di esempi: i progetti di esempio (con l'immagine della litofania) si caricano solo
// quando la finestra si apre.
const GalleriaEsempi = lazy(() => import('./GalleriaEsempi.tsx'));

// Three.js è pesante: l'anteprima si carica a parte, così il wizard compare subito.
const Anteprima3D = lazy(() => import('../render/Anteprima3D.tsx'));

// Pagina degli esempi dei componenti (#esempi-ui): solo in sviluppo, esclusa dalla build.
const EsempiUI = import.meta.env.DEV ? lazy(() => import('../pages/EsempiUI.tsx')) : null;

function iscrivitiHash(avvisa: () => void) {
  window.addEventListener('hashchange', avvisa);
  return () => window.removeEventListener('hashchange', avvisa);
}
const leggiHash = () => window.location.hash;

export function App() {
  const stepCorrente = useApp((s) => s.stepCorrente);
  const vistaPianta = useApp((s) => s.vistaPianta);
  const daFuori = useApp(
    (s) => !s.vistaPianta && s.progetto.stanza.aperture.some((a) => a.id === s.vistaDaFuori),
  );
  const idStep = ID_STEP[stepCorrente] ?? 'tipo';
  const lampadaAccesa = useApp((s) => lampadaIlluminata(s, vistaPerStep(idStep)));
  const alone = { '--alone': useApp((s) => aloneLampadina(s.progetto.lampadina)) } as CSSProperties;
  const Step = COMPONENTI_STEP[idStep];
  const pannello = useRef<HTMLElement>(null);
  const primoRender = useRef(true);
  const galleriaAperta = useGalleria((s) => s.aperta);
  const rotta = leggiRotta(useSyncExternalStore(iscrivitiHash, leggiHash));
  useColoreBarra(rotta.pagina === 'inizio');

  useEffect(() => {
    // L'ultimo progetto si riapre subito: serve a chi ricarica la pagina dentro il wizard
    // (#progetto). La pagina di inizio lascia comunque scegliere un altro progetto.
    void ripristinaUltimoProgetto();
    const nonRicordare = ricordaPasso();
    const nonSalvare = avviaAutosalvataggio();
    return () => {
      nonRicordare();
      nonSalvare();
    };
  }, []);

  // Link di un progetto (#progetto=1.…, src/app/linkProgetto.ts): non è una pagina. Si toglie
  // dall'indirizzo e si propone l'apertura, anche se arriva con l'app già aperta.
  useEffect(() => {
    controllaLinkNellIndirizzo();
    const suHash = () => {
      controllaLinkNellIndirizzo();
    };
    window.addEventListener('hashchange', suHash);
    return () => window.removeEventListener('hashchange', suHash);
  }, []);
  // Isole sospese del paralume, cercate in un worker a parte mentre si crea il modello.
  useControlloIsole();
  // Maschera di «Ricrea un'ombra», ricalcolata alla fine del gesto (anche dallo step 5).
  useRicalcoloOmbra();

  // Cambiando step, il pannello torna in cima e riceve il focus (utile da tastiera e lettori di schermo).
  useEffect(() => {
    if (primoRender.current) {
      primoRender.current = false;
      return;
    }
    const elemento = pannello.current;
    if (!elemento) return;
    elemento.scrollTo({ top: 0 });
    // Telefono e tablet: scorre la pagina, non il pannello. Se il suo inizio è finito dietro
    // l'anteprima fissa (scroll-padding in app.css), ci si torna; altrimenti la pagina sta ferma.
    const margine = parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop);
    if (elemento.getBoundingClientRect().top < margine) elemento.scrollIntoView();
    elemento.focus({ preventScroll: true });
  }, [stepCorrente]);

  if (rotta.pagina !== 'app' && (rotta.pagina !== 'esempi' || EsempiUI)) {
    return (
      <>
        <Suspense fallback={<p className="anteprima-attesa">{testi.app.caricamento}</p>}>
          {rotta.pagina === 'inizio' && <Inizio />}
          {rotta.pagina === 'guida' && <Guida parte={rotta.parte} />}
          {rotta.pagina === 'crediti' && <Crediti />}
          {rotta.pagina === 'fonti' && <FontiDati idFonte={rotta.idFonte} />}
          {rotta.pagina === 'installa' && <Installa />}
          {rotta.pagina === 'confronto' && <VistaConfronto />}
          {rotta.pagina === 'esempi' && EsempiUI && <EsempiUI />}
          <PannelloGlossario />
        </Suspense>
        {/* Pagine senza intestazione: la lingua resta in alto a destra. */}
        <SceltaLingua className="pulsante-lingua--fisso" />
        {/* Fuori dal Suspense: avviso e link ricevuto compaiono anche mentre una pagina si carica. */}
        <AvvisoAggiornamento />
        <FinestraLinkRicevuto />
      </>
    );
  }

  return (
    <div className="app">
      <Intestazione />
      <AvvisoModificaB />
      <BarraAvanzamento />
      <div className="area-lavoro">
        <section
          className={`anteprima${lampadaAccesa ? '' : ' anteprima--spenta'}${
            lampadaAccesa && vistaPerStep(idStep) === 'lampada' ? ' anteprima--notte' : ''
          }`}
          style={alone}
          aria-label={testi.anteprima.titolo}
        >
          <Protezione3D>
            <Suspense fallback={<p className="anteprima-attesa">{testi.anteprima.caricamento}</p>}>
              <Anteprima3D />
            </Suspense>
          </Protezione3D>
          <NotaAnteprima
            testo={`${testi.anteprima.provvisoria} ${
              vistaPerStep(idStep) !== 'stanza'
                ? testi.anteprima.aiuto
                : vistaPianta
                  ? testi.anteprima.aiutoPianta
                  : daFuori && idStep === 'simulazione'
                    ? testi.anteprima.aiutoDaFuori
                    : testi.anteprima.aiutoStanza
            }`}
          />
        </section>
        <main className="pannello" ref={pannello} tabIndex={-1}>
          <Step />
          <NavigazioneStep />
        </main>
      </div>
      <footer className="piede">
        <a href={INDIRIZZI.guida}>{testi.info.guida}</a>
        <a href={INDIRIZZI.crediti}>{testi.info.crediti}</a>
        <a href={INDIRIZZI.fonti}>{testi.info.fonti}</a>
        <VoceInstalla />
      </footer>
      {galleriaAperta && (
        <Suspense fallback={null}>
          <GalleriaEsempi />
        </Suspense>
      )}
      <PannelloGlossario />
      <AvvisoAggiornamento />
      <FinestraLinkRicevuto />
    </div>
  );
}
