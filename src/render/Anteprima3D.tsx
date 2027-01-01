import { Bounds, OrbitControls, useBounds } from '@react-three/drei';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type KeyboardEvent,
  type RefObject,
} from 'react';
import type { BufferGeometry, Group } from 'three';
import { LOCALE } from '../i18n/lingua.ts';
import testi from '../i18n/testi.ts';
import { formatta } from '../i18n/formatta.ts';
import { useTema } from '../app/tema.ts';
import { aperturaPerVistaDaFuori, impostaVistaDaFuori } from '../store/azioniSimulazione.ts';
import { telaInPng } from '../export/png.ts';
import { immagineGrande } from './immagineGrande.ts';
import { useIlluminamento } from '../store/illuminamento.ts';
import { registraCattura, useRealistica } from '../store/realistica.ts';
import { ID_STEP, useApp } from '../store/progetto.ts';
import { formattaNumero } from '../ui/numeri.ts';
import { LegendaLux } from '../ui/LegendaLux.tsx';
import { ambienteScena } from './ambienteScena.ts';
import { comandoDaTasto, correzioneBersaglio } from './cameraTastiera.ts';
import { CameraDaTastiera, type Controlli, type EsegueComando } from './CameraDaTastiera.tsx';
import { quotaSorgenteMm } from '../geometry/attacco.ts';
import { DisegnoLinee } from './DisegnoLinee.tsx';
import { ComandiDisegno, QuoteDisegno } from './ComandiDisegno.tsx';
import { lampadinaScelta } from './luceLampadina.ts';
import { INTENSITA_PER_RAGGIO2 } from './luceBase.ts';
import { misureLampada } from './misureLampada.ts';
import { ModelloLampada } from './ModelloLampada.tsx';
import {
  descrizioneAnteprima,
  descrizioneDisegno,
  descrizioneStanza,
  vistaPerStep,
} from './descrizioneAnteprima.ts';
import { inDisegno, lampadaIlluminata } from './vistaDisegno.ts';
import { PulsantiImmagine, RiquadroRealistica } from './ControlliRealistica.tsx';
import { ScenaStanza } from './ScenaStanza.tsx';
import { TelaPerVideo } from './TelaPerVideo.tsx';
import { scalaHeatmap } from './scalaLux.ts';
import { useGeometriaParalume } from './useGeometriaParalume.ts';
import { useSupportoLampada, type StatoSupporto } from './useSupportoLampada.ts';
import { useSpazioLibero, type StatoSpazio } from './useSpazioLibero.ts';
import { VolumeLibero, VolumeOccupato } from './VolumeLibero.tsx';
import { VistaRealtaAumentata } from './VistaRealtaAumentata.tsx';

/**
 * Anteprima 3D della lampada: paralume, base, zoccolo e stelo generati nei Web Worker della
 * geometria. Finché le geometrie non sono pronte si vedono cilindri provvisori con le stesse
 * misure. La scena è in metri: le misure della lampada (mm) si convertono qui.
 */

// Smartphone e tablet: risoluzione ridotta per non pesare sulla GPU.
const DPR: [number, number] =
  typeof window !== 'undefined' && window.matchMedia('(pointer: coarse)').matches
    ? [1, 1.5]
    : [1, 2];

// Reinquadra la lampada quando cambiano le sue dimensioni.
function Inquadra({ chiave }: { chiave: string }) {
  const bounds = useBounds();
  useEffect(() => {
    bounds.refresh().clip().fit();
  }, [bounds, chiave]);
  return null;
}

const POLARE_MAX = Math.PI * 0.55;

/**
 * Immagine PNG della vista veloce (compito 7.3): disegna la scena e legge la tela nello stesso
 * momento. In modalità realistica la cattura la registra il path tracer, col disegno a linee
 * DisegnoLinee.
 */
function CatturaVeloce({ disegno }: { disegno: boolean }) {
  const gl = useThree((s) => s.gl);
  const scena = useThree((s) => s.scene);
  const camera = useThree((s) => s.camera);
  const realistica = useRealistica((s) => s.modalita === 'realistica');
  useEffect(() => {
    if (realistica || disegno) return;
    registraCattura(() => telaInPng(immagineGrande(gl, () => gl.render(scena, camera))));
    return () => registraCattura(null);
  }, [gl, scena, camera, realistica, disegno]);
  return null;
}

/**
 * Pan solo verticale: dopo ogni movimento di OrbitControls (tasto destro, Maiusc + trascinamento,
 * due dita) il punto osservato torna sull'asse della lampada e resta tra il pavimento e la cima.
 * Camera e punto si spostano insieme, quindi la vista non ruota.
 */
function PanVerticale({ altezzaMassima }: { altezzaMassima: number }) {
  const camera = useThree((stato) => stato.camera);
  const controlli = useThree((stato) => stato.controls) as unknown as Controlli | null;
  useEffect(() => {
    if (!controlli) return;
    const correggi = () => {
      const c = correzioneBersaglio(controlli.target, altezzaMassima);
      if (c.x === 0 && c.y === 0 && c.z === 0) return;
      controlli.target.set(
        controlli.target.x + c.x,
        controlli.target.y + c.y,
        controlli.target.z + c.z,
      );
      camera.position.set(
        camera.position.x + c.x,
        camera.position.y + c.y,
        camera.position.z + c.z,
      );
    };
    controlli.addEventListener('change', correggi);
    return () => controlli.removeEventListener('change', correggi);
  }, [camera, controlli, altezzaMassima]);
  return null;
}

interface ScenaLampadaProps {
  registra: (esegui: EsegueComando | null) => void;
  /** Paralume generato nel Web Worker; finché non c'è, un cilindro provvisorio. */
  geometriaParalume: BufferGeometry | null;
  /** Base, zoccolo e stelo; finché non ci sono, cilindri provvisori. */
  supporto: StatoSupporto;
  /** Paralume semitrasparente per vedere il diffusore. */
  paralumeTrasparente: boolean;
  /** Disegno a linee con le quote (scritte nell'svg) al posto della vista illuminata. */
  disegno: boolean;
  quote: RefObject<SVGSVGElement>;
  gira: boolean;
  stira: readonly [number, number];
  /** Volume da lasciare libero intorno alla lampadina, se si vede. */
  spazio: StatoSpazio | null;
}

/** Rotazione lenta della lampada (rad/s): più svelta nel disegno, quasi ferma da accesa. */
const GIRO = { disegno: 0.32, luce: 0.16 };

const LUCE_ANTEPRIMA = { distanza: 2, ombre: true };
/** Nell'anteprima della sola lampada il cavo delle sospensioni si disegna accorciato. */
const CAVO_ANTEPRIMA_M = 0.5;
/** Nel disegno contano le misure del paralume: il cavo è appena accennato. */
const CAVO_DISEGNO_M = 0.15;

function ScenaLampada({
  registra,
  geometriaParalume,
  supporto,
  paralumeTrasparente,
  disegno,
  quote,
  gira,
  stira,
  spazio,
}: ScenaLampadaProps) {
  const lampada = useApp((s) => s.progetto.lampada);
  const paralume = useApp((s) => s.progetto.paralume);
  const acceso = useApp((s) => s.progetto.lampadina.acceso);
  const [tema] = useTema();
  // Accesa si guarda di notte, qualunque sia il tema (lo sfondo è .anteprima--notte).
  const illuminata = useApp((s) => lampadaIlluminata(s, 'lampada'));
  const ambiente = ambienteScena(illuminata ? 'dark' : tema, 'lampada', acceso);

  const scelta = useApp((s) => lampadinaScelta(s.progetto.lampadina));
  const misure = misureLampada(lampada, paralume, supporto, quotaSorgenteMm(paralume, scelta));
  const { raggio, altezza } = misure;
  // Le sospensioni pendono dal rosone: qui il fondo del paralume sta a una lunghezza di cavo
  // dalla griglia, come una lampada appoggiata.
  const sollevamento = lampada.tipo === 'sospensione' ? misure.cavo - misure.quota : 0;
  const quota = misure.quota + sollevamento;
  const raggioBase =
    lampada.tipo === 'piantana' || lampada.tipo === 'tavolo' ? lampada.base.diametroMm / 2000 : 0;
  // I pezzi arrivano dal worker dopo il cambio di tipo: allora si inquadra di nuovo.
  const pezzi = supporto.parti.map((p) => p.tipo).join();
  const dimensione = Math.max(quota + altezza, raggio * 2);

  const lampadaCheGira = useRef<Group>(null);
  useFrame((_, secondi) => {
    // Dopo una pausa (scheda in secondo piano) riparte da dov'era, senza saltare.
    if (gira && lampadaCheGira.current)
      lampadaCheGira.current.rotation.y +=
        Math.min(secondi, 0.1) * (disegno ? GIRO.disegno : GIRO.luce);
  });

  return (
    <>
      {/* Tema scuro: notte, poca luce fredda; tema chiaro: luce diffusa (ambienteScena.ts). */}
      <ambientLight color={ambiente.ambiente.colore} intensity={ambiente.ambiente.intensita} />
      <directionalLight
        color={ambiente.direzionale.colore}
        position={[1, 2, 1.5]}
        intensity={ambiente.direzionale.intensita}
      />

      {/* Nel disegno serve più spazio intorno, per le quote. */}
      <Bounds fit clip margin={disegno ? 1.6 : 1.3}>
        <Inquadra
          chiave={`${lampada.tipo}-${quota}-${altezza}-${raggio}-${raggioBase}-${pezzi}-${disegno}`}
        />
        <group ref={lampadaCheGira} position={[0, sollevamento, 0]}>
          <ModelloLampada
            misure={misure}
            geometriaParalume={geometriaParalume}
            supporto={supporto}
            luce={{ ...LUCE_ANTEPRIMA, intensita: INTENSITA_PER_RAGGIO2 * raggio ** 2 }}
            cavoDisegnatoM={disegno ? CAVO_DISEGNO_M : CAVO_ANTEPRIMA_M}
            paralumeTrasparente={paralumeTrasparente}
            stiraParalume={stira}
            paralumeNascosto={disegno && paralumeTrasparente}
          />
          {spazio && (
            <group position={[0, misure.quota, 0]}>
              <VolumeLibero
                spazio={spazio.spazio}
                occupato={spazio.occupato}
                tema={illuminata ? 'dark' : tema}
              />
              {spazio.nelParalume.map((parte, i) => (
                <VolumeOccupato key={i} parte={parte} tema={illuminata ? 'dark' : tema} />
              ))}
            </group>
          )}
          {spazio?.nellaBase.map((parte, i) => (
            <VolumeOccupato key={i} parte={parte} tema={illuminata ? 'dark' : tema} />
          ))}
        </group>
      </Bounds>

      {disegno ? (
        <DisegnoLinee
          tema={tema}
          quote={{
            svg: quote,
            misure: {
              raggio,
              altezza,
              quota,
              appoggio: lampada.tipo === 'sospensione' ? quota : 0,
              raggioBase,
            },
          }}
        />
      ) : (
        <gridHelper args={[Math.max(1, dimensione * 2), 20, ...ambiente.griglia]} />
      )}
      <OrbitControls makeDefault maxPolarAngle={POLARE_MAX} />
      <PanVerticale altezzaMassima={quota + altezza} />
      <CameraDaTastiera registra={registra} polareMax={POLARE_MAX} />
    </>
  );
}

/** A parole, quanto spazio resta intorno alla lampadina. */
function testoSpazio({ spazio, vicino, occupato, senzaPosto, alzaMm }: StatoSpazio): string {
  const t = testi.anteprima.spazio;
  if (alzaMm !== null) return formatta(t.nonCiSta, { mm: formattaNumero(alzaMm, 0) });
  if (senzaPosto) return t.senzaPosto;
  const minimo = formattaNumero(spazio.minimoMm, 0);
  if (!vicino) return formatta(t.senzaDistanza, { minimo });
  return formatta(occupato ? t.occupato : t.libero, {
    cosa: t.cosa[vicino.cosa],
    mm: formattaNumero(vicino.distanzaMm, 0),
    minimo,
  });
}

/** Il portalampada tipico è più lungo del posto che ha: la lampadina non resta al centro. */
function testoSposta({ sposta }: StatoSpazio): string | null {
  if (!sposta) return null;
  const t = testi.anteprima.spazio;
  return formatta(sposta.verso === 1 ? t.piuInAlto : t.piuInBasso, {
    mm: formattaNumero(sposta.mm, 0),
    alza: formattaNumero(Math.ceil(2 * sposta.mm), 0),
  });
}

/** Che cosa sono i volumi grigi; null se non ce ne sono. */
function testoOccupato({ nelParalume, nellaBase }: StatoSpazio): string | null {
  const t = testi.anteprima.spazio;
  const tipi = [...new Set([...nelParalume, ...nellaBase].map((o) => o.tipo))];
  if (tipi.length === 0) return null;
  const nomi = new Intl.ListFormat(LOCALE).format(tipi.map((tipo) => t.parti[tipo]));
  return formatta(t.occupatoDa, { nomi });
}

export default function Anteprima3D() {
  const lampada = useApp((s) => s.progetto.lampada);
  const paralume = useApp((s) => s.progetto.paralume);
  const acceso = useApp((s) => s.progetto.lampadina.acceso);
  const stanza = useApp((s) => s.progetto.stanza);
  const idStep = ID_STEP[useApp((s) => s.stepCorrente)] ?? 'tipo';
  const vista = vistaPerStep(idStep);
  const disegno = useApp((s) => inDisegno(s, vista));
  const quote = useRef<SVGSVGElement>(null);
  // Con «riduci movimento» la lampada parte ferma; il pulsante la fa girare comunque.
  const [gira, setGira] = useState(
    () => !window.matchMedia('(prefers-reduced-motion: reduce)').matches,
  );
  const vistaPianta = useApp((s) => s.vistaPianta);
  const impostaVistaPianta = useApp((s) => s.impostaVistaPianta);
  const pianta = vista === 'stanza' && vistaPianta;
  // Step 6 (compito 5.3c): vista da fuori, legenda e stato della heatmap.
  const passoSimulazione = idStep === 'simulazione';
  const idDaFuori = useApp((s) => s.vistaDaFuori);
  const aperturaDaFuori =
    passoSimulazione && !pianta ? (stanza.aperture.find((a) => a.id === idDaFuori) ?? null) : null;
  const realistica = useRealistica((s) => s.modalita === 'realistica') && vista === 'stanza';
  const heatmap = useApp((s) => s.progetto.simulazione.heatmap) && passoSimulazione && !realistica;
  const scalaLux = scalaHeatmap(
    useApp((s) => s.progetto.simulazione.modalita),
    useApp((s) => s.heatmapGiorno),
  );
  const lux = useIlluminamento();
  const idDescrizione = useId();
  const { geometria, misureMm, errore } = useGeometriaParalume();
  // Le misure si vedono subito, anche mentre il worker calcola la forma (un modello importato
  // tiene le sue).
  const stira: readonly [number, number] =
    misureMm && !paralume.modello
      ? [paralume.diametroMm / misureMm.diametro, paralume.altezzaMm / misureMm.altezza]
      : [1, 1];
  const supporto = useSupportoLampada();
  // Diffusore (compito 9.2c): sta dentro il paralume, che si può rendere trasparente per vederlo.
  const [vediDiffusore, setVediDiffusore] = useState(false);
  const conDiffusore = vista === 'lampada' && supporto.parti.some((p) => p.tipo === 'diffusore');
  // Volume da lasciare libero: da solo compare dove si sceglie la lampadina e quando è occupato.
  const statoSpazio = useSpazioLibero();
  const [sceltaSpazio, setSceltaSpazio] = useState<boolean | null>(null);
  const spazio =
    vista === 'lampada' &&
    statoSpazio &&
    (sceltaSpazio ?? (idStep === 'lampadina' || statoSpazio.occupato))
      ? statoSpazio
      : null;
  const esegui = useRef<EsegueComando | null>(null);
  const registra = useCallback((funzione: EsegueComando | null) => {
    esegui.current = funzione;
  }, []);

  const suTasto = (evento: KeyboardEvent<HTMLDivElement>) => {
    const comando = comandoDaTasto(evento.key);
    if (!comando || !esegui.current) return;
    evento.preventDefault();
    esegui.current(comando);
  };

  // La scena è un gruppo raggiungibile con Tab: la descrizione dice a parole cosa mostra
  // (WCAG 1.1.1) e le frecce la ruotano (WCAG 2.1.1).
  return (
    <>
      <div className="anteprima-comandi">
        {vista === 'lampada' && <ComandiDisegno gira={gira} onGira={setGira} />}
        {vista === 'stanza' && (
          <button
            type="button"
            className="anteprima-pianta"
            aria-pressed={vistaPianta}
            onClick={() => {
              impostaVistaPianta(!vistaPianta);
              impostaVistaDaFuori(null);
            }}
          >
            {testi.anteprima.pianta}
          </button>
        )}
        {vista === 'stanza' && passoSimulazione && stanza.aperture.length > 0 && (
          <button
            type="button"
            className="anteprima-pianta"
            aria-pressed={aperturaDaFuori !== null}
            onClick={() => {
              impostaVistaPianta(false);
              impostaVistaDaFuori(
                aperturaDaFuori ? null : aperturaPerVistaDaFuori(stanza.aperture),
              );
            }}
          >
            {testi.anteprima.daFuori}
          </button>
        )}
        {conDiffusore && (
          <button
            type="button"
            className="anteprima-pianta"
            aria-pressed={vediDiffusore}
            onClick={() => setVediDiffusore(!vediDiffusore)}
          >
            {testi.anteprima.vediDiffusore}
          </button>
        )}
        {vista === 'lampada' && statoSpazio && (
          <button
            type="button"
            className="anteprima-pianta anteprima-volume"
            aria-pressed={spazio !== null}
            onClick={() => setSceltaSpazio(spazio === null)}
          >
            {testi.anteprima.spazio.mostra}
          </button>
        )}
        <VistaRealtaAumentata geometriaParalume={geometria} supporto={supporto} />
        <PulsantiImmagine realisticaPossibile={vista === 'stanza' && !pianta} />
        {/* Dentro la colonna dei pulsanti: su smartphone, quando vanno a capo, resta sotto. */}
        {realistica && (
          <div className="anteprima-riga">
            <RiquadroRealistica />
          </div>
        )}
      </div>
      {spazio && (
        <p
          className={`anteprima-spazio${spazio.occupato ? ' anteprima-spazio--occupato' : ''}`}
          role="status"
        >
          {testoSpazio(spazio)}
          {testoSposta(spazio) && (
            <span className="anteprima-spazio-sposta"> {testoSposta(spazio)}</span>
          )}
          {testoOccupato(spazio) && (
            <span className="anteprima-spazio-parti"> {testoOccupato(spazio)}</span>
          )}
        </p>
      )}
      {heatmap && (
        <div className="anteprima-legenda">
          {lux.risultato ? (
            <LegendaLux aspetto="riga" scala={scalaLux} />
          ) : (
            <p role="status">
              {lux.errore
                ? testi.anteprima.heatmap.errore
                : lux.motivo
                  ? testi.passoSimulazione.risultati.luce.motivi[lux.motivo]
                  : testi.anteprima.heatmap.inCalcolo}
            </p>
          )}
        </div>
      )}
      <div
        className={`anteprima-scena${vista === 'lampada' && !disegno ? ' anteprima-scena--accende' : ''}`}
        role="group"
        tabIndex={0}
        aria-label={
          pianta
            ? testi.anteprima.etichettaPianta
            : aperturaDaFuori
              ? formatta(testi.anteprima.etichettaDaFuori, {
                  nome: formatta(testi.anteprima.nomeApertura[aperturaDaFuori.tipo], {
                    parete: testi.passoStanza.aperture.pareti[aperturaDaFuori.parete],
                  }),
                })
              : vista === 'stanza'
                ? testi.anteprima.etichettaStanza
                : disegno
                  ? testi.anteprima.disegno.etichetta
                  : testi.anteprima.etichettaScena
        }
        aria-describedby={idDescrizione}
        onKeyDown={suTasto}
      >
        {errore && (
          <p className="anteprima-errore" role="alert">
            {testi.geometria.errori[errore]}
          </p>
        )}
        <p id={idDescrizione} className="solo-lettori" aria-live="polite">
          {vista === 'stanza'
            ? descrizioneStanza(stanza, lampada, paralume, acceso)
            : disegno
              ? descrizioneDisegno(lampada, paralume)
              : descrizioneAnteprima(lampada, paralume, acceso)}
        </p>
        {/* Una tela per vista: passando dalla lampada alla stanza (o alla pianta) la camera
          riparte da capo. */}
        <Canvas
          key={pianta ? 'pianta' : aperturaDaFuori ? `fuori-${aperturaDaFuori.id}` : vista}
          dpr={DPR}
          // «percentage» = PCFShadowMap: il predefinito di r3f (PCFSoftShadowMap) non esiste più in
          // three 0.186, che lo sostituiva con PCF scrivendo un avviso in console a ogni aggiornamento.
          shadows="percentage"
          camera={{ position: [0.55, 0.45, 0.75], fov: 40, near: 0.01, far: 60 }}
          gl={{ antialias: true, alpha: true }}
          // I piani di ritaglio dei riflessi nei vetri (RiflessiVetri.tsx) servono il ritaglio locale.
          onCreated={({ gl }) => {
            gl.localClippingEnabled = true;
          }}
          aria-hidden="true"
        >
          <CatturaVeloce disegno={disegno} />
          <TelaPerVideo />
          {vista === 'stanza' ? (
            <ScenaStanza
              registra={registra}
              geometriaParalume={geometria}
              supporto={supporto}
              pianta={pianta}
            />
          ) : (
            <ScenaLampada
              registra={registra}
              geometriaParalume={geometria}
              supporto={supporto}
              paralumeTrasparente={conDiffusore && vediDiffusore}
              disegno={disegno}
              quote={quote}
              gira={gira}
              stira={stira}
              spazio={spazio}
            />
          )}
        </Canvas>
        {disegno && <QuoteDisegno ref={quote} paralume={paralume} />}
      </div>
    </>
  );
}
