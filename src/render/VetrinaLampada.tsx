import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef, useState, type RefObject } from 'react';
import {
  Color,
  PerspectiveCamera,
  Vector3,
  DataTexture,
  DoubleSide,
  NearestFilter,
  SRGBColorSpace,
  type BufferGeometry,
  type Group,
  type MeshStandardMaterial,
  type PointLight,
} from 'three';
import { profiloStampa } from '../data/stampante.ts';
import { clienteGeometria } from '../geometry/cliente.ts';
import type { Progetto } from '../store/schema.ts';
import { fasceParalume, pixelFasce } from './coloreParalume.ts';
import { livelloAccensione } from './accensione.ts';
import { QuoteDisegno } from './ComandiDisegno.tsx';
import { DisegnoLinee } from './DisegnoLinee.tsx';
import { creaGeometriaParte, creaGeometriaScena } from './geometriaScena.ts';
import { quotaSorgenteMm } from '../geometry/attacco.ts';
import { coloreBagliore, lampadinaScelta, luceScena, moduloScelto } from './luceLampadina.ts';
import { lampadinaInUso } from '../store/alimentazione.ts';
import { BAGLIORE_PARALUME } from './luceParete.ts';
import { biasOmbra } from './luceBase.ts';
import { MaterialeBase } from './MaterialeBase.tsx';
import { MaterialeParalume } from './MaterialeParalume.tsx';
import { misureLampada } from './misureLampada.ts';
import type { ParteScena } from './useSupportoLampada.ts';

/**
 * Vetrina della pagina di inizio: un esempio di Lampalux che gira piano. Spento è un disegno a
 * linee con le quote; acceso sta in una stanza buia, dietro a tutta la parte alta della pagina, e
 * proietta le ombre dei fori sul pavimento e sulla parete. Le geometrie vengono dagli
 * stessi Web Worker dell'anteprima (qualità «anteprima»), senza passare dallo store del progetto:
 * guardare un esempio non cambia il progetto aperto. Le luci sono una scala di visualizzazione,
 * come nell'anteprima 3D, non dati fisici.
 */

const MM = 0.001;
/** Fondo del paralume delle sospensioni, sopra il pavimento della vetrina (m). */
const FONDO_SOSPENSIONE_M = 0.32;
/** Fin dove arriva la luce della lampadina (m). */
const PORTATA_LUCE_M = 6;
/** Tratto di cavo disegnato sopra le sospensioni (m). */
const CAVO_M = 0.9;
/** Rotazione della lampada (rad/s): con la luce accesa girano anche le ombre. */
const GIRO = 0.22;
/** Durata dell'accensione (s). */
const ACCENSIONE_S = 1.6;
/** Distanza luce–pareti a cui vale l'intensità di base (una lampada da tavolo, m). */
const DISTANZA_RIFERIMENTO_M = 0.33;
/** Colore della stanza buia: lo stesso di --sfondo, di notte, in src/app/app.css. */
const COLORE_NOTTE = '#0b0b0d';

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
        geometria: creaGeometriaParte(p),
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
/** … e un po' in alto, per lasciare spazio ai comandi (frazione dell'altezza). */
const RIALZO_LARGO = 0.07;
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
    const largo = width >= LARGHEZZA_SPOSTAMENTO_PX;
    const x = largo ? -SPOSTAMENTO_LARGO * width : 0;
    camera.setViewOffset(width, height, x, largo ? RIALZO_LARGO * height : 0, width, height);
    camera.updateProjectionMatrix();
  }, [camera, centro, distanza, width, height]);
  return null;
}

interface LampadaProps {
  progetto: Progetto;
  geometrie: Geometrie;
  accesa: boolean;
  gira: boolean;
  /** false con «riduci movimento»: si accende di colpo. */
  movimento: boolean;
  svg: RefObject<SVGSVGElement>;
}

function Lampada({ progetto, geometrie, accesa, gira, movimento, svg }: LampadaProps) {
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
    quotaSorgenteMm(paralume, lampadinaScelta(progetto.lampadina)),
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
  /** Materiali dei pezzi: ricevono la luce della parete, che si accende insieme alla lampada. */
  const materialiPezzi = useRef(new Set<MeshStandardMaterial>());
  const coloreParete = useMemo(
    () => new Color(coloreBagliore(colore)).multiply(new Color(fasceParalume(materiale)[0]?.hex)),
    [colore, materiale],
  );
  const corpo = useRef<Group>(null);
  const trascorso = useRef(0);

  useFrame((_, secondi) => {
    // Dopo una pausa (vetrina fuori dallo schermo) riparte da dov'era, senza saltare.
    const passo = Math.min(secondi, 0.1);
    if (gira && corpo.current) corpo.current.rotation.y += passo * GIRO;
    trascorso.current = accesa ? trascorso.current + passo : 0;
    const livello = movimento ? livelloAccensione(trascorso.current / ACCENSIONE_S) : 1;
    if (luce.current) luce.current.intensity = intensita * livello;
    if (materialeParalume.current)
      materialeParalume.current.emissiveIntensity = BAGLIORE_PARALUME * livello;
    for (const m of materialiPezzi.current) m.emissiveIntensity = BAGLIORE_PARALUME * livello;
  });

  return (
    <>
      {/* La nebbia fonde la stanza con il fondo della pagina, alla misura della lampada. */}
      <fog attach="fog" args={[COLORE_NOTTE, distanzaVista * 1.05, distanzaVista * 3]} />
      <Inquadra centro={centroInquadratura} distanza={distanzaVista} />
      <group ref={corpo}>
        <mesh position={[0, quota, 0]} geometry={geometrie.paralume} castShadow>
          <MaterialeParalume
            ref={materialeParalume}
            geometria={geometrie.paralume}
            parete={paralume.parete}
            materiale={progetto.materiale}
            quotaLuce={misure.centroLuce - misure.quota}
            raggio={misure.raggio}
            map={fasce}
            emissiveMap={fasce}
            emissive={coloreBagliore(colore)}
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
              <MaterialeBase
                ref={(m) => {
                  if (m) materialiPezzi.current.add(m);
                  else materialiPezzi.current.clear();
                }}
                color="#7d7a76"
                roughness={0.6}
                emissive={coloreParete}
                emissiveIntensity={0}
                raggio={misure.raggio}
                altezza={misure.altezza}
                fondo={quota - quotaParte * MM}
              />
            </mesh>
          )),
        )}
      </group>
      {sospensione && (
        <mesh position={[0, quota + misure.altezza + CAVO_M / 2, 0]}>
          <cylinderGeometry args={[0.002, 0.002, CAVO_M, 8]} />
          <meshStandardMaterial color="#3a3a3e" />
        </mesh>
      )}
      <pointLight
        ref={luce}
        color={colore}
        position={[0, centroLuce, 0]}
        intensity={0}
        distance={PORTATA_LUCE_M}
        castShadow
        shadow-mapSize={[1024, 1024]}
        shadow-bias={biasOmbra(PORTATA_LUCE_M)}
        shadow-camera-near={0.01}
      />
      {!accesa && (
        <DisegnoLinee
          tema="dark"
          quote={{
            svg,
            misure: {
              raggio: misure.raggio,
              altezza: misure.altezza,
              quota,
              appoggio: sospensione ? quota : 0,
              raggioBase:
                lampada.tipo === 'piantana' || lampada.tipo === 'tavolo'
                  ? (lampada.base.diametroMm / 2) * MM
                  : 0,
            },
          }}
        />
      )}
      <mesh visible={accesa} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <circleGeometry args={[6, 64]} />
        <meshStandardMaterial color="#29292b" roughness={0.95} />
      </mesh>
      <mesh visible={accesa} position={[0, 3, -distanzaParete]} receiveShadow>
        <planeGeometry args={[12, 6]} />
        <meshStandardMaterial color="#29292b" roughness={0.95} />
      </mesh>
    </>
  );
}

interface VetrinaLampadaProps {
  id: string;
  progetto: Progetto;
  /** Accesa nella stanza buia, oppure disegno a linee con le quote. */
  accesa: boolean;
  gira: boolean;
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
  accesa,
  gira,
  movimento,
  visibile,
  onPronta,
}: VetrinaLampadaProps) {
  const geometrie = useGeometrieEsempio(id, progetto);
  const pronta = geometrie !== null;
  useEffect(() => onPronta(pronta), [pronta, onPronta]);
  const svg = useRef<SVGSVGElement>(null);
  return (
    <>
      <Canvas
        dpr={[1, 1.75]}
        shadows="percentage"
        frameloop={visibile ? 'always' : 'never'}
        camera={{ position: [0.85, 0.5, 1.15], fov: FOV, near: 0.01, far: 60 }}
        gl={{ antialias: true, alpha: true }}
        aria-hidden="true"
      >
        <ambientLight color="#b9bcc6" intensity={0.2} />
        <directionalLight color="#c9cedb" position={[-1.5, 2, 1]} intensity={0.25} />
        {geometrie && (
          <Lampada
            key={id}
            progetto={progetto}
            geometrie={geometrie}
            accesa={accesa}
            gira={gira}
            movimento={movimento}
            svg={svg}
          />
        )}
      </Canvas>
      {pronta && !accesa && <QuoteDisegno ref={svg} paralume={progetto.paralume} />}
    </>
  );
}
