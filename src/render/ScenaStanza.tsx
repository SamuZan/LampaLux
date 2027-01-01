import { OrbitControls, OrthographicCamera } from '@react-three/drei';
import { useFrame, useThree, type ThreeEvent } from '@react-three/fiber';
import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import {
  BufferAttribute,
  BufferGeometry,
  Color,
  DoubleSide,
  LinearSRGBColorSpace,
  MeshBasicMaterial,
  Plane,
  Shape,
  ShapeGeometry,
  Vector3,
} from 'three';
import { aggiornaArredo, rotazioneDopoScatti, spostaLampada } from '../store/azioniStanza.ts';
import { useTema } from '../app/tema.ts';
import { useIlluminamento } from '../store/illuminamento.ts';
import { ID_STEP, useApp } from '../store/progetto.ts';
import { ambienteScena } from './ambienteScena.ts';
import { CameraDaTastiera, type Controlli, type EsegueComando } from './CameraDaTastiera.tsx';
import { GoboContesto } from './goboParalume.ts';
import { HeatmapStanza } from './HeatmapStanza.tsx';
import { scalaHeatmap } from './scalaLux.ts';
import { inquadraturaDaFuori } from './notte.ts';
import { RiflessiVetri } from './RiflessiVetri.tsx';
import { MaterialeGobo } from './MaterialeGobo.tsx';
import { quotaSorgenteMm } from '../geometry/attacco.ts';
import { lampadinaScelta } from './luceLampadina.ts';
import { misureLampada } from './misureLampada.ts';
import { ModelloLampada } from './ModelloLampada.tsx';
import {
  albedoSuperficie,
  angoloPiano,
  partiArredo,
  quotaBaseArredo,
  daScena,
  direzioneAzimut,
  inquadraturaPianta,
  inScena,
  limitaApertura,
  limitaArredo,
  pannelliOscurante,
  pannelliParete,
  posizioneLampada,
  quadPavimento,
  quadSoffitto,
  quadSuParete,
  raggioIngombroLampada,
  rettangoloApertura,
  SCOSTAMENTO_TAPPARELLA_M,
  SCOSTAMENTO_TENDA_M,
  sistemaParete,
  type Apertura,
  type Arredo,
  type Punto3,
  type MisureStanza,
  type Stanza,
} from './stanza.ts';
import { useGoboParalume } from './useGoboParalume.ts';
import { useMappaParalume } from './useMappaParalume.ts';
import { SoleContesto } from './luceSole.ts';
import { useSoleStanza, useUniformiSole, type SoleStanza } from './useSole.ts';
import { useIlluminamentoStanza } from './useIlluminamentoStanza.ts';
import type { StatoSupporto } from './useSupportoLampada.ts';
import { PARETI } from '../store/schema.ts';
import { useRealistica } from '../store/realistica.ts';

// Path tracer (compito 7.3): caricato solo alla prima richiesta della modalità realistica.
const PathTracerStanza = lazy(() => import('./realistica/PathTracerStanza.tsx'));

/**
 * Stanza 3D (compito 5.1): pavimento, soffitto e pareti con i buchi di finestre e porte, vetri,
 * tende e tapparelle, porte aperte o chiuse, arredi a blocchi e la lampada, che si sposta
 * trascinandola. Le facce sono rivolte verso l'interno: le pareti tra la camera e la stanza non
 * si disegnano, così da fuori si guarda dentro come in una casa delle bambole.
 *
 * La luce della lampada passa dal gobo del paralume (compito 5.3a, useGoboParalume.ts): tutti i
 * materiali della stanza sono `MaterialeGobo`. L'intensità della luce 3D è una scala di
 * visualizzazione; i lux calcolati (5.3b) si vedono nello step 6 con la heatmap, insieme ai
 * riflessi nei vetri e alla vista da fuori (5.3c).
 */

const RAD = Math.PI / 180;
const POLARE_MAX = Math.PI * 0.49;
const LUCE_STANZA = { intensita: 2.5, distanza: 0, ombre: true };
/**
 * Intensità della luce del sole nella scena per 100 000 lx fuori: scala di visualizzazione, come
 * quella della lampada (i lux veri sono quelli calcolati).
 */
const SOLE_PER_100_KLX = 3;
const SPESSORE_PORTA_M = 0.04;
const RAGGIO_PRESA_MINIMO_M = 0.15;

/** Aspetto degli elementi senza riflettanza nel progetto: solo per riconoscerli nella scena. */
const COLORE_ARREDO: Record<Arredo['tipo'], string> = {
  tavolo: '#8a6f55',
  scrivania: '#8a6f55',
  divano: '#6b7a8f',
  letto: '#d8d2c4',
  poltrona: '#7d6b8f',
  sedia: '#8a6f55',
  armadio: '#9b7b5c',
  mobile_basso: '#6f5a47',
  televisione: '#3d3a36',
  blocco: '#9a9a9a',
};
const COLORE_SCHERMO = '#15181d';
const COLORE_PORTA = '#a68a6d';
const COLORE_TENDA = '#e9dfcf';
const COLORE_TAPPARELLA = '#8c8c8c';
const COLORE_VETRO = '#9fc3e6';

/** Geometria di un gruppo di quadrilateri (angoli in coordinate della stanza, antiorari dal lato visibile). */
function geometriaQuad(quad: Punto3[][]): BufferGeometry {
  const posizioni = new Float32Array(quad.length * 18);
  quad.forEach((angoli, i) => {
    const [a, b, c, d] = angoli.map(inScena);
    [a, b, c, a, c, d].forEach((p, k) => posizioni.set(p ?? [0, 0, 0], i * 18 + k * 3));
  });
  const geometria = new BufferGeometry();
  geometria.setAttribute('position', new BufferAttribute(posizioni, 3));
  geometria.computeVertexNormals();
  return geometria;
}

function useGeometria(quad: Punto3[][]): BufferGeometry {
  const geometria = useMemo(() => geometriaQuad(quad), [quad]);
  useEffect(() => () => geometria.dispose(), [geometria]);
  return geometria;
}

function useColoreSuperficie(superficie: Stanza['superfici']['pareti']): Color {
  return useMemo(() => {
    const [r, g, b] = albedoSuperficie(superficie.colore, superficie.riflettanza);
    return new Color().setRGB(r, g, b, LinearSRGBColorSpace);
  }, [superficie.colore, superficie.riflettanza]);
}

function Superficie({
  quad,
  superficie,
}: {
  quad: Punto3[][];
  superficie: Stanza['superfici']['pareti'];
}) {
  const geometria = useGeometria(quad);
  const colore = useColoreSuperficie(superficie);
  return (
    <mesh geometry={geometria} receiveShadow>
      <MaterialeGobo color={colore} roughness={0.9} />
    </mesh>
  );
}

interface InvolucroProps {
  misure: MisureStanza;
  superfici: Stanza['superfici'];
  aperture: Apertura[];
}

function Involucro({ misure, superfici, aperture }: InvolucroProps) {
  const pareti = useMemo(
    () =>
      PARETI.flatMap((parete) => {
        const s = sistemaParete(parete, misure.larghezzaM, misure.profonditaM);
        const buchi = aperture.filter((a) => a.parete === parete).map(rettangoloApertura);
        return pannelliParete(s.lunghezza, misure.altezzaM, buchi).map((r) => quadSuParete(s, r));
      }),
    [misure, aperture],
  );
  const pavimento = useMemo(() => [quadPavimento(misure)], [misure]);
  const soffitto = useMemo(() => [quadSoffitto(misure)], [misure]);
  return (
    <>
      <Superficie quad={pareti} superficie={superfici.pareti} />
      <Superficie quad={pavimento} superficie={superfici.pavimento} />
      <Superficie quad={soffitto} superficie={superfici.soffitto} />
    </>
  );
}

function PannelliApertura({ misure, apertura }: { misure: MisureStanza; apertura: Apertura }) {
  const { larghezzaM: l, profonditaM: p } = misure;
  const { quadVetro, quadOscurante } = useMemo(() => {
    const s = sistemaParete(apertura.parete, l, p);
    const r = rettangoloApertura(apertura);
    const scostamento =
      apertura.oscurante.tipo === 'tenda' ? SCOSTAMENTO_TENDA_M : SCOSTAMENTO_TAPPARELLA_M;
    return {
      quadVetro:
        apertura.vetro === 'nessuno' || apertura.tipo === 'porta' ? [] : [quadSuParete(s, r)],
      // Le parti dell'oscurante sono in coordinate dell'apertura: si spostano sulla parete.
      quadOscurante: pannelliOscurante(apertura).map((o) =>
        quadSuParete(
          s,
          { u0: r.u0 + o.u0, u1: r.u0 + o.u1, v0: r.v0 + o.v0, v1: r.v0 + o.v1 },
          scostamento,
        ),
      ),
    };
  }, [apertura, l, p]);
  const geometriaVetro = useGeometria(quadVetro);
  const geometriaOscurante = useGeometria(quadOscurante);

  return (
    <>
      {quadVetro.length > 0 && (
        // Aspetto soltanto: la trasmissione del vetro entra nei calcoli con il compito 5.3.
        <mesh geometry={geometriaVetro} userData={{ realistica: { vetro: apertura.vetro } }}>
          <MaterialeGobo
            color={COLORE_VETRO}
            transparent
            opacity={0.18}
            roughness={0.05}
            metalness={0.1}
            side={DoubleSide}
            depthWrite={false}
          />
        </mesh>
      )}
      {quadOscurante.length > 0 && (
        <mesh geometry={geometriaOscurante} castShadow receiveShadow>
          <MaterialeGobo
            color={apertura.oscurante.tipo === 'tenda' ? COLORE_TENDA : COLORE_TAPPARELLA}
            roughness={0.95}
            side={DoubleSide}
          />
        </mesh>
      )}
      {apertura.tipo === 'porta' && <AntaPorta misure={misure} apertura={apertura} />}
    </>
  );
}

/** Anta della porta, incernierata sul bordo sinistro: chiusa nel piano della parete, aperta a 90° verso l'interno. */
function AntaPorta({ misure, apertura }: { misure: MisureStanza; apertura: Apertura }) {
  const s = sistemaParete(apertura.parete, misure.larghezzaM, misure.profonditaM);
  const cerniera = inScena([
    s.origine[0] + s.direzione[0] * apertura.posizioneM,
    s.origine[1] + s.direzione[1] * apertura.posizioneM,
    0,
  ]);
  const angolo = angoloPiano(apertura.aperta ? s.normale : s.direzione);
  const conVetro = apertura.vetro !== 'nessuno';
  return (
    <group position={cerniera} rotation={[0, angolo, 0]}>
      <mesh
        position={[apertura.larghezzaM / 2, apertura.altezzaM / 2, 0]}
        castShadow={!conVetro}
        receiveShadow
        userData={conVetro ? { realistica: { vetro: apertura.vetro } } : {}}
      >
        <boxGeometry args={[apertura.larghezzaM, apertura.altezzaM, SPESSORE_PORTA_M]} />
        <MaterialeGobo
          color={conVetro ? COLORE_VETRO : COLORE_PORTA}
          transparent={conVetro}
          opacity={conVetro ? 0.35 : 1}
          roughness={0.7}
        />
      </mesh>
    </group>
  );
}

/** Gestori del puntatore da mettere sul gruppo che si trascina. */
interface GestoriTrascinamento {
  onPointerDown: (e: ThreeEvent<PointerEvent>) => void;
  onPointerMove: (e: ThreeEvent<PointerEvent>) => void;
  onPointerUp: (e: ThreeEvent<PointerEvent>) => void;
  onPointerCancel: (e: ThreeEvent<PointerEvent>) => void;
  onPointerOver: (e: ThreeEvent<PointerEvent>) => void;
  onPointerOut: (e: ThreeEvent<PointerEvent>) => void;
}

/**
 * Trascinamento sul piano orizzontale del punto toccato, comune a lampada e mobili: mentre si
 * trascina la camera resta ferma e `sposta` riceve il nuovo centro in coordinate della stanza
 * (x, y in metri). `origine` è il centro dell'oggetto nella scena, già traslato.
 *
 * Tenendo premuto l'oggetto, la rotellina del mouse lo ruota: `ruota` riceve gli scatti
 * (positivi = rotellina in avanti = antiorario visto dall'alto). Lo zoom della camera intanto è
 * fermo, perché i controlli sono disattivati.
 */
function useTrascinamento(
  origine: Vector3,
  spostamento: Punto3,
  sposta: (xM: number, yM: number) => void,
  ruota: (passi: number) => void,
): { gestori: GestoriTrascinamento; sopra: boolean } {
  const leggiStato = useThree((s) => s.get);
  const tela = useThree((s) => s.gl.domElement);
  const suRotella = useRef<((e: WheelEvent) => void) | null>(null);
  const staccaRotella = () => {
    if (suRotella.current) tela.removeEventListener('wheel', suRotella.current);
    suRotella.current = null;
  };
  const [sopra, setSopra] = useState(false);
  const trascinamento = useRef<{ piano: Plane; scarto: Vector3 } | null>(null);
  const punto = useMemo(() => new Vector3(), []);
  const abilitaControlli = (attivi: boolean) => {
    const controlli = leggiStato().controls as unknown as Controlli | null;
    if (controlli) controlli.enabled = attivi;
  };

  useEffect(
    () => () => {
      document.body.style.cursor = '';
      if (suRotella.current) tela.removeEventListener('wheel', suRotella.current);
    },
    [tela],
  );

  const finisci = (e: ThreeEvent<PointerEvent>) => {
    if (!trascinamento.current) return;
    (e.target as Element).releasePointerCapture(e.pointerId);
    trascinamento.current = null;
    staccaRotella();
    abilitaControlli(true);
    document.body.style.cursor = sopra ? 'grab' : '';
  };

  return {
    sopra,
    gestori: {
      onPointerDown: (e) => {
        // Solo il tasto sinistro (o un dito) sposta l'oggetto: il destro e quello centrale
        // restano alla camera (spostamento della vista e zoom), anche sopra un mobile.
        if (e.button !== 0) return;
        e.stopPropagation();
        (e.target as Element).setPointerCapture(e.pointerId);
        const piano = new Plane(new Vector3(0, 1, 0), -e.point.y);
        trascinamento.current = { piano, scarto: origine.clone().sub(e.point) };
        abilitaControlli(false);
        document.body.style.cursor = 'grabbing';
        staccaRotella();
        suRotella.current = (evento: WheelEvent) => {
          // La pagina non deve scorrere mentre si ruota l'oggetto.
          evento.preventDefault();
          if (evento.deltaY !== 0) ruota(evento.deltaY < 0 ? 1 : -1);
        };
        tela.addEventListener('wheel', suRotella.current, { passive: false });
      },
      onPointerMove: (e) => {
        const t = trascinamento.current;
        if (!t || !e.ray.intersectPlane(t.piano, punto)) return;
        e.stopPropagation();
        const [xM, yM] = daScena([
          punto.x + t.scarto.x - spostamento[0],
          0,
          punto.z + t.scarto.z - spostamento[2],
        ]);
        sposta(xM, yM);
      },
      onPointerUp: finisci,
      onPointerCancel: finisci,
      onPointerOver: (e) => {
        // Solo l'oggetto più vicino reagisce (la lampada sopra un tavolo vince sul tavolo).
        e.stopPropagation();
        setSopra(true);
        if (!trascinamento.current) document.body.style.cursor = 'grab';
      },
      onPointerOut: () => {
        setSopra(false);
        if (!trascinamento.current) document.body.style.cursor = '';
      },
    },
  };
}

interface BloccoArredoProps {
  arredo: Arredo;
  spostamento: Punto3;
  /** Quota della base (m): 0 sul pavimento, il piano del mobile per una televisione. */
  quotaM: number;
}

function BloccoArredo({ arredo, spostamento, quotaM }: BloccoArredoProps) {
  const [x, y, z] = inScena([arredo.xM, arredo.yM, quotaM]);
  const origine = new Vector3(x + spostamento[0], y + spostamento[1], z + spostamento[2]);
  const { gestori, sopra } = useTrascinamento(
    origine,
    spostamento,
    (xM, yM) => aggiornaArredo(arredo.id, { xM, yM }),
    (passi) => {
      // Letto dallo store: più scatti di fila prima di un nuovo render si sommano.
      const attuale = useApp.getState().progetto.stanza.arredi.find((a) => a.id === arredo.id);
      if (attuale) {
        aggiornaArredo(arredo.id, {
          rotazioneDeg: rotazioneDopoScatti(attuale.rotazioneDeg, passi),
        });
      }
    },
  );
  const schiarisci = (c: string) => (sopra ? new Color(c).offsetHSL(0, 0, 0.08) : c);
  const colori = {
    struttura: schiarisci(COLORE_ARREDO[arredo.tipo]),
    schermo: schiarisci(COLORE_SCHERMO),
  };
  // BloccoArredo sta nel gruppo già traslato: la posizione è quella nella stanza.
  return (
    <group position={[x, y, z]} rotation={[0, arredo.rotazioneDeg * RAD, 0]} {...gestori}>
      {partiArredo(arredo).map((parte, i) => (
        <mesh key={i} position={parte.centro} castShadow receiveShadow>
          <boxGeometry args={[...parte.misure]} />
          <MaterialeGobo
            color={colori[parte.materiale]}
            roughness={parte.materiale === 'schermo' ? 0.3 : 0.8}
          />
        </mesh>
      ))}
    </group>
  );
}

interface LampadaTrascinabileProps {
  stanza: Stanza;
  geometriaParalume: BufferGeometry | null;
  supporto: StatoSupporto;
  /** Traslazione della stanza nella scena (la stanza è centrata sull'origine). */
  spostamento: Punto3;
}

/**
 * La lampada nella stanza. Si sposta trascinandola: il punto toccato scorre su un piano
 * orizzontale alla sua quota e la lampada lo segue, restando dentro le pareti; la quota si
 * ricalcola (pavimento, piano di un arredo, soffitto per le sospensioni).
 */
function LampadaTrascinabile({
  stanza,
  geometriaParalume,
  supporto,
  spostamento,
}: LampadaTrascinabileProps) {
  const lampada = useApp((s) => s.progetto.lampada);
  const paralume = useApp((s) => s.progetto.paralume);
  const scelta = useApp((s) => lampadinaScelta(s.progetto.lampadina));
  const misure = misureLampada(lampada, paralume, supporto, quotaSorgenteMm(paralume, scelta));
  const raggio = raggioIngombroLampada(lampada, paralume);
  const posizione = posizioneLampada(stanza, lampada.tipo, raggio);
  const raggioPresa = Math.max(raggio, RAGGIO_PRESA_MINIMO_M);
  const fondoPresa = Math.min(misure.quota, 0);
  const cimaPresa = Math.max(misure.quota + misure.altezza, 0);

  const [x, y, z] = inScena([posizione.xM, posizione.yM, posizione.zM]);
  const origine = new Vector3(x + spostamento[0], y + spostamento[1], z + spostamento[2]);
  // Stesso calcolo dei campi numerici dello step 5 (quota ricalcolata, dentro le pareti).
  const { gestori, sopra } = useTrascinamento(
    origine,
    spostamento,
    (xM, yM) => spostaLampada({ xM, yM }),
    (passi) =>
      spostaLampada({
        rotazioneDeg: rotazioneDopoScatti(
          useApp.getState().progetto.stanza.lampada.rotazioneDeg,
          passi,
        ),
      }),
  );

  return (
    <group position={origine} rotation={[0, stanza.lampada.rotazioneDeg * RAD, 0]} {...gestori}>
      <ModelloLampada
        misure={misure}
        geometriaParalume={geometriaParalume}
        supporto={supporto}
        luce={LUCE_STANZA}
      />
      {/* Presa invisibile intorno a tutta la lampada: anche una lampada piccola si afferra bene. */}
      <mesh position={[0, (fondoPresa + cimaPresa) / 2, 0]}>
        <cylinderGeometry
          args={[raggioPresa, raggioPresa, Math.max(cimaPresa - fondoPresa, 0.01), 16]}
        />
        <meshBasicMaterial transparent opacity={0} depthWrite={false} />
      </mesh>
      {/* Ingombro sul piano di appoggio: segnala che la lampada si può trascinare. */}
      {lampada.tipo !== 'sospensione' && (
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.002, 0]}>
          <ringGeometry args={[raggio, raggio + 0.02, 48]} />
          <meshBasicMaterial color={sopra ? '#ffc542' : '#c9b48a'} transparent opacity={0.8} />
        </mesh>
      )}
    </group>
  );
}

interface ScenaStanzaProps {
  registra: (esegui: EsegueComando | null) => void;
  geometriaParalume: BufferGeometry | null;
  supporto: StatoSupporto;
  /** Vista in pianta dall'alto (camera ortogonale, muri segnati sopra le pareti). */
  pianta: boolean;
}

/** Inquadra la stanza da davanti e dall'alto quando ne cambiano le misure. */
function InquadraStanza({ misure }: { misure: MisureStanza }) {
  const camera = useThree((s) => s.camera);
  const controlli = useThree((s) => s.controls) as unknown as Controlli | null;
  const { larghezzaM: l, profonditaM: p, altezzaM: h } = misure;
  useEffect(() => {
    if (!controlli) return;
    const diagonale = Math.hypot(l, p, h);
    controlli.target.set(0, h * 0.35, 0);
    camera.position.set(l * 0.35, h * 0.35 + diagonale * 0.75, diagonale * 1.05);
    camera.lookAt(controlli.target);
    controlli.update();
  }, [camera, controlli, l, p, h]);
  return null;
}

const COLORE_EVIDENZA = '#ffc542';
const COLORE_NORD = '#e5484d';
const LATO_CORNICE_M = 0.035;

/**
 * Orientamento (step 5, sezione aperta): contorno luminoso sulla parete frontale e freccia rossa
 * sul pavimento verso il nord. La parete frontale di solito non si disegna (è tra la camera e la
 * stanza), per questo è una cornice di barre e non un colore sulla parete. Pulsa piano, tranne
 * con «riduci movimento».
 */
function EvidenzaOrientamento({
  misure,
  orientamentoNordDeg,
}: {
  misure: MisureStanza;
  orientamentoNordDeg: number;
}) {
  const { larghezzaM: l, profonditaM: p, altezzaM: h } = misure;
  // Materiali delle quattro barre: pulsano insieme.
  const materiali = useRef<(MeshBasicMaterial | null)[]>([]);
  const ferma = useMemo(
    () =>
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches,
    [],
  );
  useFrame(({ clock }) => {
    if (ferma) return;
    const opacita = 0.65 + 0.35 * Math.sin(clock.elapsedTime * 3);
    for (const m of materiali.current) if (m) m.opacity = opacita;
  });

  // Cornice della parete frontale (y = 0): due barre orizzontali e due verticali.
  const barre: { centro: Punto3; misure: Punto3 }[] = [
    { centro: [l / 2, 0, LATO_CORNICE_M / 2], misure: [l, LATO_CORNICE_M, LATO_CORNICE_M] },
    { centro: [l / 2, 0, h - LATO_CORNICE_M / 2], misure: [l, LATO_CORNICE_M, LATO_CORNICE_M] },
    { centro: [LATO_CORNICE_M / 2, 0, h / 2], misure: [LATO_CORNICE_M, LATO_CORNICE_M, h] },
    { centro: [l - LATO_CORNICE_M / 2, 0, h / 2], misure: [LATO_CORNICE_M, LATO_CORNICE_M, h] },
  ];

  // Freccia del nord al centro del pavimento, lunga un terzo del lato più corto.
  const lunghezza = Math.min(l, p) / 3;
  const [nx, ny] = direzioneAzimut(orientamentoNordDeg, 0);
  const freccia = useMemo(() => {
    const forma = new Shape();
    const s = lunghezza * 0.08;
    forma.moveTo(-lunghezza / 2, -s);
    forma.lineTo(lunghezza / 2 - lunghezza * 0.25, -s);
    forma.lineTo(lunghezza / 2 - lunghezza * 0.25, -s * 3);
    forma.lineTo(lunghezza / 2, 0);
    forma.lineTo(lunghezza / 2 - lunghezza * 0.25, s * 3);
    forma.lineTo(lunghezza / 2 - lunghezza * 0.25, s);
    forma.lineTo(-lunghezza / 2, s);
    forma.closePath();
    return new ShapeGeometry(forma);
  }, [lunghezza]);
  useEffect(() => () => freccia.dispose(), [freccia]);

  return (
    <>
      {barre.map((b, i) => (
        <mesh key={i} position={inScena(b.centro)}>
          <boxGeometry args={[b.misure[0], b.misure[2], b.misure[1]]} />
          <meshBasicMaterial
            ref={(m: MeshBasicMaterial | null) => {
              materiali.current[i] = m;
            }}
            color={COLORE_EVIDENZA}
            transparent
            toneMapped={false}
          />
        </mesh>
      ))}
      {/* La forma è nel piano xy della stanza: ruotata di −90° su x si stende sul pavimento. */}
      <group position={inScena([l / 2, p / 2, 0.005])} rotation={[0, Math.atan2(ny, nx), 0]}>
        {/* Disegnata sopra tutto: si vede anche se al centro c'è un letto o un tavolo. */}
        <mesh geometry={freccia} rotation={[-Math.PI / 2, 0, 0]} renderOrder={10}>
          <meshBasicMaterial
            color={COLORE_NORD}
            toneMapped={false}
            side={DoubleSide}
            depthTest={false}
            transparent
            opacity={0.9}
          />
        </mesh>
      </group>
    </>
  );
}

const SPESSORE_MURO_PIANTA_M = 0.1;
const COLORE_MURO_PIANTA = '#d5d9e6';

/**
 * Vista in pianta: da sopra le pareti si vedono di taglio (e il soffitto, rivolto verso il basso,
 * non si disegna), quindi i muri si segnano con una striscia sopra la loro cima, con finestre e
 * porte nei loro colori. Materiale senza luce: la pianta resta leggibile anche al buio.
 */
function MuriPianta({ misure, aperture }: { misure: MisureStanza; aperture: Apertura[] }) {
  const strisce = PARETI.flatMap((parete) => {
    const s = sistemaParete(parete, misure.larghezzaM, misure.profonditaM);
    const striscia = (u0: number, u1: number, colore: string, chiave: string, sopra: number) => {
      const u = (u0 + u1) / 2;
      const meta = SPESSORE_MURO_PIANTA_M / 2;
      const centro = inScena([
        s.origine[0] + s.direzione[0] * u - s.normale[0] * meta,
        s.origine[1] + s.direzione[1] * u - s.normale[1] * meta,
        misure.altezzaM + sopra,
      ]);
      return { chiave, centro, lunghezza: u1 - u0, angolo: angoloPiano(s.direzione), colore };
    };
    return [
      // Il muro sporge di uno spessore oltre gli angoli, così gli angoli restano chiusi.
      striscia(
        -SPESSORE_MURO_PIANTA_M,
        s.lunghezza + SPESSORE_MURO_PIANTA_M,
        COLORE_MURO_PIANTA,
        parete,
        0.01,
      ),
      ...aperture
        .filter((a) => a.parete === parete)
        .map((a) =>
          striscia(
            a.posizioneM,
            a.posizioneM + a.larghezzaM,
            a.tipo === 'porta' ? COLORE_PORTA : COLORE_VETRO,
            a.id,
            // Finestre e porte appena sopra il muro, così si vedono.
            0.02,
          ),
        ),
    ];
  });
  return (
    <>
      {strisce.map((st) => (
        <mesh key={st.chiave} position={st.centro} rotation={[0, st.angolo, 0]}>
          <boxGeometry args={[st.lunghezza, 0.005, SPESSORE_MURO_PIANTA_M]} />
          <meshBasicMaterial color={st.colore} />
        </mesh>
      ))}
    </>
  );
}

/**
 * Camera ortogonale dall'alto, con la parete frontale in basso e tutta la stanza inquadrata
 * fuori dal pulsante in alto e dalla nota in basso. Niente rotazione: solo spostamento e zoom.
 */
function CameraPianta({ misure }: { misure: MisureStanza }) {
  const larghezza = useThree((s) => s.size.width);
  const altezza = useThree((s) => s.size.height);
  const { zoom, scostamentoM } = inquadraturaPianta(misure, larghezza, altezza);
  // Camera e punto osservato sulla stessa verticale: la vista resta perfettamente dall'alto.
  return (
    <>
      <OrthographicCamera
        makeDefault
        position={[0, misure.altezzaM + 10, scostamentoM]}
        up={[0, 0, -1]}
        zoom={zoom}
        near={0.1}
        far={60}
      />
      <OrbitControls
        makeDefault
        target={[0, 0, scostamentoM]}
        enableRotate={false}
        minZoom={zoom / 4}
        maxZoom={zoom * 8}
      />
    </>
  );
}

const COLORE_FACCIATA = '#5d6372';

/**
 * Vista da fuori: le pareti viste dall'esterno (con i buchi di finestre e porte) e il tetto. Le
 * superfici della stanza sono rivolte verso l'interno e da fuori non si vedono: senza facciate la
 * stanza sembrerebbe aperta. Non ricevono la luce della lampada (il gobo vale per l'interno).
 */
function Facciate({ misure, aperture }: { misure: MisureStanza; aperture: Apertura[] }) {
  const quad = useMemo(() => {
    const pareti = PARETI.flatMap((parete) => {
      const s = sistemaParete(parete, misure.larghezzaM, misure.profonditaM);
      const buchi = aperture.filter((a) => a.parete === parete).map(rettangoloApertura);
      return pannelliParete(s.lunghezza, misure.altezzaM, buchi).map((r) => quadSuParete(s, r));
    });
    // Stessi rettangoli con l'ordine degli angoli invertito: la faccia guarda fuori.
    return [...pareti, quadSoffitto(misure)].map(([a, b, c, d]) =>
      [a, d, c, b].filter((p): p is Punto3 => p !== undefined),
    );
  }, [misure, aperture]);
  const geometria = useGeometria(quad);
  return (
    <mesh geometry={geometria} receiveShadow>
      <meshStandardMaterial color={COLORE_FACCIATA} roughness={0.95} />
    </mesh>
  );
}

/** Camera fuori dall'apertura, rivolta verso il suo centro (vista da fuori). */
function InquadraDaFuori({
  apertura,
  misure,
  spostamento,
}: {
  apertura: Apertura;
  misure: MisureStanza;
  spostamento: Punto3;
}) {
  const camera = useThree((s) => s.camera);
  const controlli = useThree((s) => s.controls) as unknown as Controlli | null;
  const [sx, sy, sz] = spostamento;
  useEffect(() => {
    if (!controlli) return;
    const { camera: c, bersaglio: b } = inquadraturaDaFuori(apertura, misure);
    controlli.target.set(b[0] + sx, b[1] + sy, b[2] + sz);
    camera.position.set(c[0] + sx, c[1] + sy, c[2] + sz);
    camera.lookAt(controlli.target);
    controlli.update();
  }, [camera, controlli, apertura, misure, sx, sy, sz]);
  return null;
}

export function ScenaStanza({ registra, geometriaParalume, supporto, pianta }: ScenaStanzaProps) {
  const stanza = useApp((s) => s.progetto.stanza);
  const acceso = useApp((s) => s.progetto.lampadina.acceso);
  const evidenzia = useApp((s) => s.evidenziaOrientamento);
  const lampada = useApp((s) => s.progetto.lampada);
  const paralume = useApp((s) => s.progetto.paralume);
  const simulazione = useApp((s) => s.progetto.simulazione);
  const passoSimulazione = ID_STEP[useApp((s) => s.stepCorrente)] === 'simulazione';
  const heatmapSu = useApp((s) => s.heatmapSu);
  const heatmapGiorno = useApp((s) => s.heatmapGiorno);
  const idDaFuori = useApp((s) => s.vistaDaFuori);
  const risultatoLux = useIlluminamento((s) => s.risultato);
  const [tema] = useTema();
  const { larghezzaM, profonditaM, altezzaM } = stanza;
  // Dipendono solo da aperture, arredi e misure: spostare la lampada non le ricalcola.
  const misure = useMemo(
    () => ({ larghezzaM, profonditaM, altezzaM }),
    [larghezzaM, profonditaM, altezzaM],
  );
  const aperture = useMemo(
    () => stanza.aperture.map((a) => limitaApertura(a, misure)),
    [stanza.aperture, misure],
  );
  const arredi = useMemo(
    () => stanza.arredi.map((a) => limitaArredo(a, misure)),
    [stanza.arredi, misure],
  );
  const spostamento: Punto3 = [-stanza.larghezzaM / 2, 0, stanza.profonditaM / 2];
  const mappaParalume = useMappaParalume();
  const gobo = useGoboParalume(stanza.lampada.rotazioneDeg, mappaParalume);
  useIlluminamentoStanza(passoSimulazione, mappaParalume, supporto);

  // Step 6: heatmap, riflessi di notte e vista da fuori (compito 5.3c).
  const aperturaDaFuori =
    passoSimulazione && !pianta ? (aperture.find((a) => a.id === idDaFuori) ?? null) : null;
  const mostraHeatmap = passoSimulazione && simulazione.heatmap && risultatoLux !== null;
  const mostraRiflessi = passoSimulazione && simulazione.modalita === 'notte' && acceso;
  const scelta = useApp((s) => lampadinaScelta(s.progetto.lampadina));
  const misureLamp = misureLampada(lampada, paralume, supporto, quotaSorgenteMm(paralume, scelta));
  const posLampada = posizioneLampada(
    stanza,
    lampada.tipo,
    raggioIngombroLampada(lampada, paralume),
  );

  // Sole di giorno (compito 6.1a): luce direzionale che passa da finestre e porte.
  const sole = useSoleStanza(passoSimulazione, misure);
  const uniformiSole = useUniformiSole(
    sole,
    misure,
    spostamento,
    [posLampada.xM, posLampada.yM, posLampada.zM + misureLamp.centroLuce],
    stanza.lampada.rotazioneDeg,
  );
  const giorno = passoSimulazione && simulazione.modalita === 'giorno';
  const ambiente = ambienteScena(tema, 'stanza', acceso, giorno);
  const realistica = useRealistica((s) => s.modalita === 'realistica') && !pianta;

  return (
    <GoboContesto.Provider value={gobo.uniformi}>
      <SoleContesto.Provider value={uniformiSole}>
        {/* Tema scuro: notte, luce fredda dalle finestre; tema chiaro: luce diffusa (ambienteScena.ts). */}
        <ambientLight color={ambiente.ambiente.colore} intensity={ambiente.ambiente.intensita} />
        {sole && sole.illuminamentoNormaleLx > 0 ? (
          <LuceSole sole={sole} misure={misure} />
        ) : (
          <directionalLight
            color={ambiente.direzionale.colore}
            position={[2, 4, 3]}
            intensity={ambiente.direzionale.intensita}
          />
        )}

        <group position={spostamento}>
          <Involucro misure={misure} superfici={stanza.superfici} aperture={aperture} />
          {aperture.map((a) => (
            <PannelliApertura key={a.id} misure={misure} apertura={a} />
          ))}
          {arredi.map((a) => (
            <BloccoArredo
              key={a.id}
              arredo={a}
              spostamento={spostamento}
              quotaM={quotaBaseArredo(a, { ...misure, arredi })}
            />
          ))}
          {pianta && <MuriPianta misure={misure} aperture={aperture} />}
          {aperturaDaFuori && <Facciate misure={misure} aperture={aperture} />}
          {mostraHeatmap && (
            <HeatmapStanza
              risultato={risultatoLux}
              misure={misure}
              su={heatmapSu}
              scala={scalaHeatmap(simulazione.modalita, heatmapGiorno)}
              altezzaPianoLavoroM={simulazione.altezzaPianoLavoroM}
            />
          )}
          {mostraRiflessi && (
            <RiflessiVetri
              aperture={aperture}
              misure={misure}
              posizioneLampada={[posLampada.xM, posLampada.yM, posLampada.zM]}
              rotazioneDeg={stanza.lampada.rotazioneDeg}
              misureLampada={misureLamp}
              geometriaParalume={geometriaParalume}
              spostamento={spostamento}
            />
          )}
          {evidenzia && (
            <EvidenzaOrientamento
              misure={misure}
              orientamentoNordDeg={stanza.geo.orientamentoNordDeg}
            />
          )}
        </group>
        <LampadaTrascinabile
          stanza={stanza}
          geometriaParalume={geometriaParalume}
          supporto={supporto}
          spostamento={spostamento}
        />

        {pianta ? (
          // Pianta: niente rotazione, solo spostamento della vista e zoom. La tastiera non muove
          // questa camera: posizioni di lampada e mobili si scrivono anche nei campi dello step 5.
          <>
            <CameraPianta misure={misure} />
          </>
        ) : (
          <>
            <OrbitControls
              makeDefault
              maxPolarAngle={POLARE_MAX}
              maxDistance={25}
              minDistance={0.3}
            />
            {aperturaDaFuori ? (
              <InquadraDaFuori
                apertura={aperturaDaFuori}
                misure={misure}
                spostamento={spostamento}
              />
            ) : (
              <InquadraStanza misure={misure} />
            )}
            <CameraDaTastiera registra={registra} polareMax={POLARE_MAX} />
          </>
        )}
        {realistica && (
          <Suspense fallback={null}>
            <PathTracerStanza sole={sole} misure={misure} />
          </Suspense>
        )}
      </SoleContesto.Provider>
    </GoboContesto.Provider>
  );
}

/**
 * Luce direzionale del sole, puntata sul centro del pavimento (origine della scena), con le ombre
 * di arredi e lampada. Pareti e soffitto non fanno ombra nella shadow map: quello che il sole
 * raggiunge lo decide lo shader (sole.glsl), con la trasmissione di ogni apertura.
 */
function LuceSole({ sole, misure }: { sole: SoleStanza; misure: MisureStanza }) {
  const diagonale = Math.hypot(misure.larghezzaM, misure.profonditaM, misure.altezzaM);
  const [x, y, z] = inScena(sole.direzione);
  const distanza = 2 * diagonale;
  return (
    <directionalLight
      color="#ffffff"
      position={[x * distanza, y * distanza, z * distanza]}
      intensity={(SOLE_PER_100_KLX * sole.illuminamentoNormaleLx) / 100000}
      castShadow
      shadow-mapSize={[2048, 2048]}
      shadow-bias={-0.0005}
      shadow-camera-left={-diagonale}
      shadow-camera-right={diagonale}
      shadow-camera-top={diagonale}
      shadow-camera-bottom={-diagonale}
      shadow-camera-near={0.1}
      shadow-camera-far={4 * diagonale}
    />
  );
}
