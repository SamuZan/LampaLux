import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Color,
  PerspectiveCamera,
  Vector3,
  DataTexture,
  DoubleSide,
  NearestFilter,
  SRGBColorSpace,
  type BufferGeometry,
  type MeshStandardMaterial,
  type PointLight,
} from 'three';
import { profiloStampa } from '../data/stampante.ts';
import { clienteGeometria } from '../geometry/cliente.ts';
import type { Progetto } from '../store/schema.ts';
import { fasceParalume, pixelFasce } from './coloreParalume.ts';
import { livelloAccensione } from './accensione.ts';
import { creaGeometriaScena } from './geometriaScena.ts';
import { quotaSorgenteMm } from '../geometry/attacco.ts';
import { lampadinaScelta, luceScena, moduloScelto } from './luceLampadina.ts';
import { lampadinaInUso } from '../store/alimentazione.ts';
import { misureLampada } from './misureLampada.ts';
import type { ParteScena } from './useSupportoLampada.ts';

/**
 * Vetrina della pagina di inizio: un esempio di Lampalux acceso, fermo, in una stanza buia che fa
 * da sfondo a tutta la parte alta della pagina; proietta le ombre dei fori sul pavimento e sulla
 * parete. Le geometrie vengono dagli
 * stessi Web Worker dell'anteprima (qualità «anteprima»), senza passare dallo store del progetto:
 * guardare un esempio non cambia il progetto aperto. Le luci sono una scala di visualizzazione,
 * come nell'anteprima 3D, non dati fisici.
 */

const MM = 0.001;
/** Fondo del paralume delle sospensioni, sopra il pavimento della vetrina (m). */
const FONDO_SOSPENSIONE_M = 0.32;
/** Tratto di cavo disegnato sopra le sospensioni (m). */
const CAVO_M = 0.9;
/** Durata dell'accensione (s). */
const ACCENSIONE_S = 1.6;
/** Distanza luce–pareti a cui vale l'intensità di base (una lampada da tavolo, m). */
const DISTANZA_RIFERIMENTO_M = 0.33;
/** Colore della stanza buia: lo stesso di --notte-vetrina in src/pages/inizio.css. */
const COLORE_NOTTE = '#16122b';

interface Geometrie {
  paralume: BufferGeometry;
  parti: ParteScena[];
  quotaParalumeMm: number | null;
}

/** Geometrie già pronte per id dell'esempio: tornando su un esempio non si ricalcola. */
const giaPronte = new Map<string, Geometrie>();

async function generaGeometrie(progetto: Progetto): Promise<Geometrie | null> {
  const stampa = profiloStampa(progetto.export.stampante);
  const modulo = moduloScelto(progetto.lampadina);
  const [paralume, supporto] = await Promise.all([
    clienteGeometria('anteprima').genera(progetto.paralume, 'anteprima', {
      dividi: progetto.export.dividiInParti,
      stampa,
      modulo,
    }),
    progetto.lampada.tipo === 'sospensione'
      ? Promise.resolve(null)
      : clienteGeometria('supporto').generaSupporto(
          progetto.lampada,
          progetto.paralume,
          'anteprima',
          stampa,
          modulo,
        ),
  ]);
  if (paralume.stato !== 'pronto') return null;
  const pronto = supporto?.stato === 'pronto' ? supporto.risultato : null;
  return {
    paralume: creaGeometriaScena(paralume.risultato),
    parti:
      pronto?.parti.map((p) => ({
        tipo: p.tipo,
        geometria: creaGeometriaScena(p),
        quoteMm: p.quoteMontaggioMm,
      })) ?? [],
    quotaParalumeMm: pronto?.quotaParalumeMm ?? null,
  };
}

/** Geometrie dell'esempio `id`; null finché il worker non risponde (o se la richiesta fallisce). */
function useGeometrieEsempio(id: string, progetto: Progetto): Geometrie | null {
  const [pronte, setPronte] = useState<{ id: string; geometrie: Geometrie } | null>(null);
  const note = giaPronte.get(id);
  useEffect(() => {
    if (giaPronte.has(id)) return;
    let attivo = true;
    void generaGeometrie(progetto).then((geometrie) => {
      if (!geometrie) return;
      giaPronte.set(id, geometrie);
      if (attivo) setPronte({ id, geometrie });
    });
    return () => {
      attivo = false;
    };
  }, [id, progetto]);
  return note ?? (pronte?.id === id ? pronte.geometrie : null);
}

function useTexturaFasce(materiale: Progetto['materiale']): DataTexture {
  const texture = useMemo(() => {
    const t = new DataTexture(pixelFasce(fasceParalume(materiale), 256), 1, 256);
    t.colorSpace = SRGBColorSpace;
    t.magFilter = NearestFilter;
    t.minFilter = NearestFilter;
    t.needsUpdate = true;
    return t;
  }, [materiale]);
  useEffect(() => () => texture.dispose(), [texture]);
  return texture;
}

/** Campo visivo verticale della camera (gradi). */
const FOV = 32;
/** Direzione da cui si guarda la lampada: un po' di lato e dall'alto, fissa. */
const DIREZIONE_CAMERA = new Vector3(0.55, 0.32, 1).normalize();
/** Frazione dell'altezza della tela occupata dalla lampada. */
const RIEMPIMENTO = 0.36;
/** Su schermi larghi la lampada si sposta a destra del centro (frazione della larghezza). */
const SPOSTAMENTO_LARGO = 0.2;
const LARGHEZZA_SPOSTAMENTO_PX = 900;

/** Distanza della camera perché la lampada (ingombro `dimensione`, m) riempia la tela. */
function distanzaCamera(dimensione: number): number {
  return dimensione / 2 / Math.tan(((FOV / 2) * Math.PI) / 180) / RIEMPIMENTO;
}

/**
 * Camera fissa puntata sul centro della lampada. Su schermi larghi la scena sta dietro al testo:
 * con `setViewOffset` l'immagine scorre verso destra senza cambiare prospettiva.
 */
function Inquadra({ centro, distanza }: { centro: number; distanza: number }) {
  const camera = useThree((s) => s.camera);
  const { width, height } = useThree((s) => s.size);
  useEffect(() => {
    const bersaglio = new Vector3(0, centro, 0);
    camera.position.copy(DIREZIONE_CAMERA).multiplyScalar(distanza).add(bersaglio);
    camera.lookAt(bersaglio);
    if (!(camera instanceof PerspectiveCamera)) return;
    const spostamento = width >= LARGHEZZA_SPOSTAMENTO_PX ? SPOSTAMENTO_LARGO : 0;
    camera.setViewOffset(width, height, -spostamento * width, 0, width, height);
    camera.updateProjectionMatrix();
  }, [camera, centro, distanza, width, height]);
  return null;
}

interface LampadaProps {
  id: string;
  progetto: Progetto;
  geometrie: Geometrie;
  /** false con «riduci movimento»: la lampada è subito accesa. */
  movimento: boolean;
}

function Lampada({ id, progetto, geometrie, movimento }: LampadaProps) {
  const { lampada, paralume, materiale } = progetto;
  const fasce = useTexturaFasce(materiale);
  const { colore, fattore } = useMemo(() => {
    const stato = { ...progetto.lampadina, acceso: true };
    return luceScena(lampadinaInUso(lampadinaScelta(stato), lampada), stato);
  }, [progetto.lampadina, lampada]);
  const misure = misureLampada(
    lampada,
    paralume,
    { ...geometrie, avvisi: [] },
    quotaSorgenteMm(paralume, moduloScelto(progetto.lampadina)),
  );
  const sospensione = lampada.tipo === 'sospensione';
  const quota = sospensione ? FONDO_SOSPENSIONE_M : misure.quota;
  const centro = quota + misure.altezza / 2;
  const centroLuce = quota + misure.centroLuce - misure.quota;
  // La parete di fondo segue la misura della lampada, così le ombre dei fori restano leggibili.
  const distanzaParete = misure.raggio + Math.max(0.25, misure.altezza * 0.6);
  // Pavimento e parete più lontani (piantane, sospensioni) ricevono la luce con il quadrato della
  // distanza: si compensa, così ogni esempio si vede acceso allo stesso modo.
  const distanza = Math.max(centro, distanzaParete);
  const compenso = Math.min(25, Math.max(1, (distanza / DISTANZA_RIFERIMENTO_M) ** 2));
  const intensita = 0.55 * Math.max(0.6, fattore) * compenso;
  // Ingombro da inquadrare: tutta la lampada appoggiata, solo il paralume per le sospensioni.
  const dimensione = sospensione
    ? Math.max(misure.altezza, misure.raggio * 2)
    : Math.max(quota + misure.altezza, misure.raggio * 2);
  const centroInquadratura = sospensione ? centro : dimensione / 2;
  const distanzaVista = distanzaCamera(dimensione);

  const luce = useRef<PointLight>(null);
  const materialeParalume = useRef<MeshStandardMaterial>(null);
  const inizio = useRef<number | null>(null);

  // Ogni esempio si accende da capo.
  useEffect(() => {
    inizio.current = null;
  }, [id]);

  useFrame(({ clock }) => {
    if (inizio.current === null) inizio.current = clock.elapsedTime;
    const livello = movimento
      ? livelloAccensione((clock.elapsedTime - inizio.current) / ACCENSIONE_S)
      : 1;
    if (luce.current) luce.current.intensity = intensita * livello;
    if (materialeParalume.current) materialeParalume.current.emissiveIntensity = 0.55 * livello;
  });

  return (
    <>
      {/* La nebbia fonde la stanza con il fondo della pagina, alla misura della lampada. */}
      <fog attach="fog" args={[COLORE_NOTTE, distanzaVista * 1.05, distanzaVista * 3]} />
      <Inquadra centro={centroInquadratura} distanza={distanzaVista} />
      <group>
        <mesh position={[0, quota, 0]} geometry={geometrie.paralume} castShadow>
          <meshStandardMaterial
            ref={materialeParalume}
            map={fasce}
            emissiveMap={fasce}
            emissive={new Color(colore)}
            emissiveIntensity={0}
            side={DoubleSide}
            roughness={0.8}
          />
        </mesh>
        {geometrie.parti.flatMap((parte) =>
          parte.quoteMm.map((quotaParte, copia) => (
            <mesh
              key={`${parte.tipo}-${copia}`}
              position={[0, quotaParte * MM, 0]}
              geometry={parte.geometria}
              castShadow
              receiveShadow
            >
              <meshStandardMaterial color="#8d8499" roughness={0.6} />
            </mesh>
          )),
        )}
      </group>
      {sospensione && (
        <mesh position={[0, quota + misure.altezza + CAVO_M / 2, 0]}>
          <cylinderGeometry args={[0.002, 0.002, CAVO_M, 8]} />
          <meshStandardMaterial color="#2b2540" />
        </mesh>
      )}
      <pointLight
        ref={luce}
        color={colore}
        position={[0, centroLuce, 0]}
        intensity={0}
        distance={6}
        castShadow
        shadow-mapSize={[1024, 1024]}
        shadow-bias={-0.002}
        shadow-camera-near={0.01}
      />
      <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <circleGeometry args={[6, 64]} />
        <meshStandardMaterial color="#2c2643" roughness={0.95} />
      </mesh>
      <mesh position={[0, 3, -distanzaParete]} receiveShadow>
        <planeGeometry args={[12, 6]} />
        <meshStandardMaterial color="#2c2643" roughness={0.95} />
      </mesh>
    </>
  );
}

interface VetrinaLampadaProps {
  id: string;
  progetto: Progetto;
  /** false con «riduci movimento»: niente accensione graduale. */
  movimento: boolean;
  /** false quando la vetrina è fuori dallo schermo: la scena smette di disegnare. */
  visibile: boolean;
  /** Avvisa quando l'esempio corrente è pronto da guardare (geometria arrivata). */
  onPronta: (pronta: boolean) => void;
}

export default function VetrinaLampada({
  id,
  progetto,
  movimento,
  visibile,
  onPronta,
}: VetrinaLampadaProps) {
  const geometrie = useGeometrieEsempio(id, progetto);
  const pronta = geometrie !== null;
  useEffect(() => onPronta(pronta), [pronta, onPronta]);
  return (
    <Canvas
      dpr={[1, 1.75]}
      shadows="percentage"
      frameloop={visibile ? 'always' : 'never'}
      camera={{ position: [0.85, 0.5, 1.15], fov: FOV, near: 0.01, far: 60 }}
      gl={{ antialias: true, alpha: true }}
      aria-hidden="true"
    >
      <ambientLight color="#8f86c9" intensity={0.35} />
      <directionalLight color="#a9a0e0" position={[-1.5, 2, 1]} intensity={0.25} />
      {geometrie && (
        <Lampada id={id} progetto={progetto} geometrie={geometrie} movimento={movimento} />
      )}
    </Canvas>
  );
}
