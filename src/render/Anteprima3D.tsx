import { Bounds, OrbitControls, useBounds } from '@react-three/drei';
import { Canvas, useThree } from '@react-three/fiber';
import { useCallback, useEffect, useId, useRef, useState, type KeyboardEvent } from 'react';
import type { BufferGeometry } from 'three';
import testi from '../i18n/testi.ts';
import { formatta } from '../i18n/formatta.ts';
import { useTema } from '../app/tema.ts';
import { aperturaPerVistaDaFuori, impostaVistaDaFuori } from '../store/azioniSimulazione.ts';
import { telaInPng } from '../export/png.ts';
import { useIlluminamento } from '../store/illuminamento.ts';
import { registraCattura, useRealistica } from '../store/realistica.ts';
import { ID_STEP, useApp } from '../store/progetto.ts';
import { LegendaLux } from '../ui/LegendaLux.tsx';
import { ambienteScena } from './ambienteScena.ts';
import { comandoDaTasto, correzioneBersaglio } from './cameraTastiera.ts';
import { CameraDaTastiera, type Controlli, type EsegueComando } from './CameraDaTastiera.tsx';
import { quotaSorgenteMm } from '../geometry/attacco.ts';
import { moduloScelto } from './luceLampadina.ts';
import { misureLampada } from './misureLampada.ts';
import { ModelloLampada } from './ModelloLampada.tsx';
import { descrizioneAnteprima, descrizioneStanza, vistaPerStep } from './descrizioneAnteprima.ts';
import { PulsantiImmagine, RiquadroRealistica } from './ControlliRealistica.tsx';
import { ScenaStanza } from './ScenaStanza.tsx';
import { TelaPerVideo } from './TelaPerVideo.tsx';
import { scalaHeatmap } from './scalaLux.ts';
import { useGeometriaParalume } from './useGeometriaParalume.ts';
import { useSupportoLampada, type StatoSupporto } from './useSupportoLampada.ts';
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
 * momento. In modalità realistica la cattura la registra il path tracer.
 */
function CatturaVeloce() {
  const gl = useThree((s) => s.gl);
  const scena = useThree((s) => s.scene);
  const camera = useThree((s) => s.camera);
  const realistica = useRealistica((s) => s.modalita === 'realistica');
  useEffect(() => {
    if (realistica) return;
    registraCattura(() => {
      gl.render(scena, camera);
      return telaInPng(gl.domElement);
    });
    return () => registraCattura(null);
  }, [gl, scena, camera, realistica]);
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
}

const LUCE_ANTEPRIMA = { intensita: 0.8, distanza: 2, ombre: false };
/** Nell'anteprima della sola lampada il cavo delle sospensioni si disegna accorciato. */
const CAVO_ANTEPRIMA_M = 0.5;

function ScenaLampada({
  registra,
  geometriaParalume,
  supporto,
  paralumeTrasparente,
}: ScenaLampadaProps) {
  const lampada = useApp((s) => s.progetto.lampada);
  const paralume = useApp((s) => s.progetto.paralume);
  const acceso = useApp((s) => s.progetto.lampadina.acceso);
  const [tema] = useTema();
  const ambiente = ambienteScena(tema, 'lampada', acceso);

  const modulo = useApp((s) => moduloScelto(s.progetto.lampadina));
  const misure = misureLampada(lampada, paralume, supporto, quotaSorgenteMm(paralume, modulo));
  const { raggio, altezza } = misure;
  // Le sospensioni pendono dal rosone: qui il fondo del paralume sta a una lunghezza di cavo
  // dalla griglia, come una lampada appoggiata.
  const sollevamento = lampada.tipo === 'sospensione' ? misure.cavo - misure.quota : 0;
  const quota = misure.quota + sollevamento;
  const dimensione = Math.max(quota + altezza, raggio * 2);

  return (
    <>
      {/* Tema scuro: notte, poca luce fredda; tema chiaro: luce diffusa (ambienteScena.ts). */}
      <ambientLight color={ambiente.ambiente.colore} intensity={ambiente.ambiente.intensita} />
      <directionalLight
        color={ambiente.direzionale.colore}
        position={[1, 2, 1.5]}
        intensity={ambiente.direzionale.intensita}
      />

      <Bounds fit clip margin={1.3}>
        <Inquadra chiave={`${lampada.tipo}-${quota}-${altezza}-${raggio}`} />
        <group position={[0, sollevamento, 0]}>
          <ModelloLampada
            misure={misure}
            geometriaParalume={geometriaParalume}
            supporto={supporto}
            luce={LUCE_ANTEPRIMA}
            cavoDisegnatoM={CAVO_ANTEPRIMA_M}
            paralumeTrasparente={paralumeTrasparente}
          />
        </group>
      </Bounds>

      <gridHelper args={[Math.max(1, dimensione * 2), 20, ...ambiente.griglia]} />
      <OrbitControls makeDefault maxPolarAngle={POLARE_MAX} />
      <PanVerticale altezzaMassima={quota + altezza} />
      <CameraDaTastiera registra={registra} polareMax={POLARE_MAX} />
    </>
  );
}

export default function Anteprima3D() {
  const lampada = useApp((s) => s.progetto.lampada);
  const paralume = useApp((s) => s.progetto.paralume);
  const acceso = useApp((s) => s.progetto.lampadina.acceso);
  const stanza = useApp((s) => s.progetto.stanza);
  const idStep = ID_STEP[useApp((s) => s.stepCorrente)] ?? 'tipo';
  const vista = vistaPerStep(idStep);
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
  const { geometria, errore } = useGeometriaParalume();
  const supporto = useSupportoLampada();
  // Diffusore (compito 9.2c): sta dentro il paralume, che si può rendere trasparente per vederlo.
  const [vediDiffusore, setVediDiffusore] = useState(false);
  const conDiffusore = vista === 'lampada' && supporto.parti.some((p) => p.tipo === 'diffusore');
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
        <VistaRealtaAumentata geometriaParalume={geometria} supporto={supporto} />
        <PulsantiImmagine realisticaPossibile={vista === 'stanza' && !pianta} />
        {/* Dentro la colonna dei pulsanti: su smartphone, quando vanno a capo, resta sotto. */}
        {realistica && <RiquadroRealistica />}
      </div>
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
        className="anteprima-scena"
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
            : descrizioneAnteprima(lampada, paralume, acceso)}
        </p>
        {/* Una tela per vista: passando dalla lampada alla stanza (o alla pianta) la camera
          riparte da capo. */}
        <Canvas
          key={pianta ? 'pianta' : aperturaDaFuori ? `fuori-${aperturaDaFuori.id}` : vista}
          dpr={DPR}
          // «percentage» = PCFShadowMap: il predefinito di r3f (PCFSoftShadowMap) non esiste più in
          // three 0.186, che lo sostituiva con PCF scrivendo un avviso in console a ogni aggiornamento.
          shadows={vista === 'stanza' ? 'percentage' : false}
          camera={{ position: [0.55, 0.45, 0.75], fov: 40, near: 0.01, far: 60 }}
          gl={{ antialias: true, alpha: true }}
          // I piani di ritaglio dei riflessi nei vetri (RiflessiVetri.tsx) servono il ritaglio locale.
          onCreated={({ gl }) => {
            gl.localClippingEnabled = true;
          }}
          aria-hidden="true"
        >
          <CatturaVeloce />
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
            />
          )}
        </Canvas>
      </div>
    </>
  );
}
