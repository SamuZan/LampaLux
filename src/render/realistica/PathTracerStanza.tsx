import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useRef, useState } from 'react';
import {
  Color,
  DataTexture,
  DirectionalLight,
  DoubleSide,
  FloatType,
  LinearFilter,
  Mesh,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  NearestFilter,
  NoColorSpace,
  Object3D,
  RedFormat,
  RGBAFormat,
  Scene,
  SRGBColorSpace,
  Vector3,
  type Camera,
  type Material,
  type WebGLRenderer,
} from 'three';
import {
  PhysicalSpotLight,
  ProceduralEquirectTexture,
  WebGLPathTracer,
} from 'three-gpu-pathtracer';
import { FILAMENTI } from '../../data/filamenti.ts';
import { luminanzaRelativaCielo, luminanzaZenitCdM2 } from '../../physics/cielo.ts';
import { trasmissioneVetro, type TipoVetro } from '../../physics/vetro.ts';
import { telaInPng } from '../../export/png.ts';
import { versoLuce } from '../../geometry/attaccoModulo.ts';
import { distribuzioneLampadina, trovaMateriale } from '../../steps/risultatiProgetto.ts';
import { LARGHEZZA_LINEA_MM } from '../../geometry/pattern/comune.ts';
import { useIlluminamento } from '../../store/illuminamento.ts';
import { lumenStimati } from '../../store/luce.ts';
import { useApp } from '../../store/progetto.ts';
import { aggiornaRealistica, registraCattura, useRealistica } from '../../store/realistica.ts';
import type { Progetto } from '../../store/schema.ts';
import { lampadinaScelta, luceScena } from '../luceLampadina.ts';
import { lampadinaInUso } from '../../store/alimentazione.ts';
import { daScena, inScena, type MisureStanza } from '../stanza.ts';
import type { SoleStanza } from '../useSole.ts';
import { rapportoPixel } from './capacita.ts';
import {
  esposizione,
  luminanzaRgb,
  luminanzaTipica,
  luminanzaVetroLampadina,
  materialeParalume,
  memoriaStimataMb,
  profiloIntensita,
  TEXEL_PROFILO,
  type Rgb,
} from './scenaRealistica.ts';

/**
 * Modalità «Realistica» dell'anteprima della stanza (compito 7.3), caricata solo quando serve
 * (React.lazy in ScenaStanza.tsx): three-gpu-pathtracer calcola la luce rimbalzo per rimbalzo e
 * somma campioni finché non arriva all'obiettivo scelto.
 *
 * La scena del path tracer è una copia della scena veloce: stesse geometrie (paralume con i fori
 * veri, supporto, stanza, mobili), materiali convertiti; le luci finte dell'anteprima veloce non
 * entrano. Luci vere, in unità fotometriche: lampadina = faretto con raggio (piccola sorgente
 * estesa) e profilo d'intensità della lampadina, in candele; sole = luce direzionale in lux; cielo
 * CIE = mappa d'ambiente in cd/m². Dettagli e approssimazioni: docs/fisica.md, sezione 14.
 */

const MM = 0.001;
const COLORE_NOTTE = new Color('#05070d');
/** Il cielo si scrive in kcd/m² (la texture è a mezza precisione, massimo 65504). */
const SCALA_CIELO = 1000;
const LATO_CIELO_PX = [256, 128] as const;

type Etichetta = 'paralume' | 'lampadina' | 'centroLuce' | { vetro: TipoVetro };
const etichetta = (o: Object3D) => o.userData.realistica as Etichetta | undefined;

interface ProgettoScena {
  lampada: Progetto['lampada'];
  lampadina: Progetto['lampadina'];
  materiale: Progetto['materiale'];
  paralume: Progetto['paralume'];
  stanza: Progetto['stanza'];
  cielo: Progetto['simulazione']['cielo'];
}

/** Materiale del paralume: un filamento, o una texture per zona (v = quota relativa). */
function materialeParalumeScena(p: ProgettoScena): { materiale: Material; texture: DataTexture[] } {
  const spessoreMm =
    p.paralume.parete.modalita === 'vase_mode' ? LARGHEZZA_LINEA_MM : p.paralume.parete.spessoreMm;
  const perId = (id: string | null) => {
    const trovato = id === null ? null : trovaMateriale(id, p.materiale, FILAMENTI);
    const hex = trovato?.base?.hex ?? '#f4efe6';
    if (!trovato?.fisica) {
      // Senza TD non si sa quanta luce passa: il paralume resta opaco (come nei risultati).
      const c = new Color(hex);
      return { colore: [c.r, c.g, c.b] as Rgb, trasmissione: 0 };
    }
    return materialeParalume(trovato.fisica, spessoreMm);
  };
  const fasce =
    p.materiale.zone.length < 2
      ? null
      : p.materiale.zone.map((z) => ({ ...z, m: perId(z.filamentId) }));
  const ior = 1.5;
  if (!fasce) {
    const m = perId(p.materiale.filamentId);
    return {
      materiale: new MeshPhysicalMaterial({
        color: new Color().setRGB(...m.colore),
        transmission: m.trasmissione,
        roughness: 1,
        metalness: 0,
        ior,
        thickness: 0,
        side: DoubleSide,
      }),
      texture: [],
    };
  }
  const righe = 256;
  const colori = new Uint8Array(righe * 4);
  const trasmissioni = new Uint8Array(righe * 4);
  for (let r = 0; r < righe; r++) {
    const z = (r + 0.5) / righe;
    const f = fasce.find((x) => z >= x.da && z < x.a) ?? fasce[fasce.length - 1];
    const m = f?.m ?? { colore: [1, 1, 1] as Rgb, trasmissione: 0 };
    const srgb = new Color().setRGB(...m.colore).convertLinearToSRGB();
    colori.set([srgb.r * 255, srgb.g * 255, srgb.b * 255, 255].map(Math.round), r * 4);
    const t = Math.round(m.trasmissione * 255);
    trasmissioni.set([t, t, t, 255], r * 4);
  }
  const crea = (dati: Uint8Array, spazio: typeof SRGBColorSpace | typeof NoColorSpace) => {
    const t = new DataTexture(dati, 1, righe, RGBAFormat);
    t.colorSpace = spazio;
    t.magFilter = NearestFilter;
    t.minFilter = NearestFilter;
    t.needsUpdate = true;
    return t;
  };
  const mappa = crea(colori, SRGBColorSpace);
  const mappaT = crea(trasmissioni, NoColorSpace);
  return {
    materiale: new MeshPhysicalMaterial({
      map: mappa,
      transmission: 1,
      transmissionMap: mappaT,
      roughness: 1,
      metalness: 0,
      ior,
      thickness: 0,
      side: DoubleSide,
    }),
    texture: [mappa, mappaT],
  };
}

/** Materiale del path tracer per una mesh della scena veloce, o null se non va copiata. */
function convertiMateriale(
  mesh: Mesh,
  paralume: Material,
  vetroLampadina: Material,
): Material | null {
  const tag = etichetta(mesh);
  if (tag === 'paralume') return paralume;
  if (tag === 'lampadina') return vetroLampadina;
  const sorgente = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
  // Aiuti dell'anteprima (prese invisibili, heatmap, contorni, riflessi finti): MeshBasicMaterial.
  if (!(sorgente instanceof MeshStandardMaterial)) return null;
  if (typeof tag === 'object' && 'vetro' in tag) {
    const t = trasmissioneVetro(tag.vetro);
    return new MeshPhysicalMaterial({
      color: new Color(t, t, t),
      transmission: 1,
      roughness: 0,
      metalness: 0,
      ior: 1.5,
      thickness: 0,
      side: DoubleSide,
    });
  }
  if (sorgente.transparent && sorgente.opacity === 0) return null;
  return new MeshStandardMaterial({
    color: sorgente.color.clone(),
    roughness: sorgente.roughness,
    metalness: sorgente.metalness,
    side: sorgente.side,
  });
}

interface ScenaCostruita {
  scena: Scene;
  materiali: Material[];
  texture: DataTexture[];
  triangoli: number;
  luminanzaTipica: number;
}

function costruisciScena(
  sorgente: Scene,
  p: ProgettoScena,
  sole: SoleStanza | null,
  misure: MisureStanza,
  flussoGiornoLm: number,
): ScenaCostruita {
  const scena = new Scene();
  const materiali: Material[] = [];
  const texture: DataTexture[] = [];

  const lampadina = lampadinaInUso(lampadinaScelta(p.lampadina), p.lampada);
  const lumen = lampadina ? lumenStimati(lampadina, p.lampadina) : 0;
  const lTipica = luminanzaTipica(lumen + flussoGiornoLm, {
    ...misure,
    riflettanze: {
      pareti: p.stanza.superfici.pareti.riflettanza,
      pavimento: p.stanza.superfici.pavimento.riflettanza,
      soffitto: p.stanza.superfici.soffitto.riflettanza,
    },
  });

  const { colore: hexLuce } = luceScena(lampadina, p.lampadina);
  const coloreLuce = new Color(hexLuce);
  const y = luminanzaRgb([coloreLuce.r, coloreLuce.g, coloreLuce.b]);
  if (y > 0) coloreLuce.multiplyScalar(1 / y);

  const paralume = materialeParalumeScena(p);
  texture.push(...paralume.texture);
  const vetro = new MeshStandardMaterial({
    color: '#000000',
    emissive: lumen > 0 ? coloreLuce : new Color('#000000'),
    emissiveIntensity: lumen > 0 ? luminanzaVetroLampadina(lTipica) : 0,
  });
  // La lampadina non fa ombra alla sua luce (che parte dal suo centro). Campo letto dal path
  // tracer, non dichiarato nei tipi di three.js.
  Object.assign(vetro, { castShadow: false });
  materiali.push(paralume.materiale, vetro);

  sorgente.updateMatrixWorld(true);
  let triangoli = 0;
  const centro = new Vector3();
  let trovatoCentro = false;
  sorgente.traverseVisible((o) => {
    if (etichetta(o) === 'centroLuce') {
      o.getWorldPosition(centro);
      trovatoCentro = true;
      return;
    }
    if (!(o instanceof Mesh)) return;
    const materiale = convertiMateriale(o, paralume.materiale, vetro);
    if (!materiale) return;
    if (materiale !== paralume.materiale && materiale !== vetro) materiali.push(materiale);
    const copia = new Mesh(o.geometry, materiale);
    copia.matrixAutoUpdate = false;
    copia.matrix.copy(o.matrixWorld);
    copia.matrixWorld.copy(o.matrixWorld);
    scena.add(copia);
    const g = o.geometry;
    triangoli += (g.index ? g.index.count : (g.getAttribute('position')?.count ?? 0)) / 3;
  });

  // Lampadina: faretto con raggio e profilo d'intensità su tutta la sfera (iesMap).
  if (lampadina && lumen > 0 && trovatoCentro) {
    const { distribuzione, asse } = distribuzioneLampadina(
      lampadina,
      p.paralume.attacco.posizione,
      versoLuce(p.paralume.attacco),
    );
    const profilo = profiloIntensita(distribuzione, asse);
    const mappa = new DataTexture(profilo.relativo, TEXEL_PROFILO, 1, RedFormat, FloatType);
    mappa.minFilter = LinearFilter;
    mappa.magFilter = LinearFilter;
    mappa.needsUpdate = true;
    texture.push(mappa);
    const luce = new PhysicalSpotLight(coloreLuce, profilo.massimoCdPerLm * lumen);
    luce.angle = Math.PI / 2;
    luce.penumbra = 0;
    luce.decay = 2;
    luce.distance = 0;
    luce.radius = Math.min(0.03, Math.max(0.005, ((lampadina.sizeMm?.d ?? 60) / 4) * MM));
    // Il codice di three-gpu-pathtracer 0.0.27 legge `iesMap` (i tipi dicono `iesTexture`).
    Object.assign(luce, { iesMap: mappa });
    luce.position.copy(centro);
    const [ax, ay, az] = inScena(asse);
    luce.target.position.set(centro.x + ax, centro.y + ay, centro.z + az);
    scena.add(luce, luce.target);
  }

  // Giorno: sole (lux) e cielo CIE (cd/m²); di notte fondo scuro e nessuna luce d'ambiente.
  if (sole) {
    const [x, yS, z] = inScena(sole.direzione);
    if (sole.illuminamentoNormaleLx > 0) {
      const luceSole = new DirectionalLight('#ffffff', sole.illuminamentoNormaleLx);
      luceSole.position.set(x * 10, yS * 10, z * 10);
      luceSole.target.position.set(0, 0, 0);
      scena.add(luceSole, luceSole.target);
    }
    const zenit = luminanzaZenitCdM2(p.cielo, sole.posizione.altezzaDeg);
    const cielo = new ProceduralEquirectTexture(...LATO_CIELO_PX);
    const d = new Vector3();
    cielo.generationCallback = (polare, _uv, _coord, colore) => {
      d.setFromSpherical(polare);
      const o = daScena([d.x, d.y, d.z]);
      const l = (luminanzaRelativaCielo(p.cielo, o, sole.direzione) * zenit) / SCALA_CIELO;
      colore.setRGB(l, l, l);
    };
    cielo.update();
    texture.push(cielo);
    scena.environment = cielo;
    scena.environmentIntensity = SCALA_CIELO;
    scena.background = cielo;
    scena.backgroundIntensity = SCALA_CIELO;
  } else {
    scena.background = COLORE_NOTTE;
  }
  scena.updateMatrixWorld(true);
  return { scena, materiali, texture, triangoli, luminanzaTipica: lTipica };
}

interface Smaltibile {
  dispose?: () => void;
  tex?: { dispose?: () => void };
}
interface RendererInterno {
  material: { uniforms: Record<string, { value: unknown }>; dispose: () => void };
  dispose: () => void;
}

/**
 * Libera tutta la memoria video del path tracer. `WebGLPathTracer.dispose()` (0.0.27) libera solo
 * le immagini dei campioni: BVH, attributi, materiali, luci e cielo (uniform del materiale) e il
 * renderer a bassa risoluzione resterebbero in memoria a ogni avvio della modalità realistica.
 */
function liberaPathTracer(pt: WebGLPathTracer): void {
  pt.dispose();
  const interno = pt as unknown as {
    _pathTracer: RendererInterno;
    _lowResPathTracer: RendererInterno;
    _colorBackground?: { dispose: () => void };
  };
  for (const r of [interno._pathTracer, interno._lowResPathTracer]) {
    for (const u of Object.values(r.material.uniforms)) {
      const v = u.value as Smaltibile | null;
      v?.dispose?.();
      v?.tex?.dispose?.();
    }
    r.material.dispose();
  }
  interno._lowResPathTracer.dispose();
  interno._colorBackground?.dispose();
}

/** Cambia l'esposizione del renderer e restituisce quella di prima. */
function impostaEsposizione(renderer: WebGLRenderer, valore: number): number {
  const prima = renderer.toneMappingExposure;
  renderer.toneMappingExposure = valore;
  return prima;
}

interface PathTracerStanzaProps {
  sole: SoleStanza | null;
  misure: MisureStanza;
}

export default function PathTracerStanza({ sole, misure }: PathTracerStanzaProps) {
  const gl = useThree((s) => s.gl);
  const scena = useThree((s) => s.scene);
  const camera = useThree((s) => s.camera);
  const controlli = useThree((s) => s.controls) as unknown as {
    addEventListener: (tipo: 'change', f: () => void) => void;
    removeEventListener: (tipo: 'change', f: () => void) => void;
  } | null;
  const larghezza = useThree((s) => s.size.width);
  const altezza = useThree((s) => s.size.height);
  const setDpr = useThree((s) => s.setDpr);
  const dprIniziale = useThree((s) => s.viewport.initialDpr);
  const risoluzione = useRealistica((s) => s.risoluzione);
  const tracer = useRef<WebGLPathTracer | null>(null);
  const [pronto, setPronto] = useState(false);
  const triangoli = useRef(0);
  const msPreparazione = useRef<number | null>(null);
  const tempi = useRef<{ primo: number | null; ms: number | null }>({ primo: null, ms: null });
  const ultimoAggiornamento = useRef({ campioni: -1, t: 0 });

  // Risoluzione: più pixel nella stessa tela (si vede ridotta, si salva intera).
  useEffect(() => {
    setDpr(rapportoPixel(risoluzione, larghezza, altezza, dprIniziale));
  }, [risoluzione, larghezza, altezza, dprIniziale, setDpr]);
  useEffect(() => () => setDpr(dprIniziale), [setDpr, dprIniziale]);

  // Scena e path tracer: si costruiscono una volta (ogni modifica del progetto torna a «veloce»).
  useEffect(() => {
    let annullato = false;
    const p = useApp.getState().progetto;
    const giorno = useIlluminamento.getState().risultato?.giorno;
    const flussoGiorno = sole && giorno ? giorno.lumenEntrati.cielo + giorno.lumenEntrati.sole : 0;
    const costruita = costruisciScena(
      scena,
      {
        lampada: p.lampada,
        lampadina: p.lampadina,
        materiale: p.materiale,
        paralume: p.paralume,
        stanza: p.stanza,
        cielo: p.simulazione.cielo,
      },
      sole,
      misure,
      flussoGiorno,
    );
    triangoli.current = costruita.triangoli;
    const esposizionePrima = impostaEsposizione(gl, esposizione(costruita.luminanzaTipica));

    const pt = new WebGLPathTracer(gl);
    pt.renderDelay = 0;
    pt.minSamples = 1;
    pt.fadeDuration = 0;
    pt.bounces = 6;
    pt.transmissiveBounces = 8;
    pt.multipleImportanceSampling = true;
    pt.filterGlossyFactor = 0.5;
    // Finché i campioni non ci sono si vede la scena veloce, con le sue luci.
    pt.rasterizeSceneCallback = () => gl.render(scena, camera);
    tracer.current = pt;
    aggiornaRealistica({ fase: 'preparazione', campioni: 0 });

    // BVH costruito nel thread principale (setSceneAsync vorrebbe un worker del BVH, che il
    // pre-bundling di Vite non sa servire): una pausa sola all'avvio (docs/architettura.md, «Rendering realistico»).
    // Si aspetta un fotogramma, così «Preparazione della scena…» si vede prima della pausa.
    const attesa = requestAnimationFrame(() => {
      if (annullato) return;
      try {
        const inizio = performance.now();
        pt.setScene(costruita.scena, camera as Camera);
        msPreparazione.current = performance.now() - inizio;
        tempi.current = { primo: null, ms: null };
        setPronto(true);
      } catch (errore) {
        console.error('Rendering realistico non riuscito', errore);
        aggiornaRealistica({ fase: 'errore' });
      }
    });

    return () => {
      annullato = true;
      cancelAnimationFrame(attesa);
      tracer.current = null;
      setPronto(false);
      liberaPathTracer(pt);
      costruita.materiali.forEach((m) => m.dispose());
      costruita.texture.forEach((t) => t.dispose());
      impostaEsposizione(gl, esposizionePrima);
    };
    // La scena si legge una volta all'avvio: sole e misure cambiano solo con il progetto.
  }, [gl, scena, camera, sole, misure]);

  // La camera si può muovere: il calcolo riparte dalla nuova vista.
  useEffect(() => {
    if (!controlli) return;
    const muovi = () => tracer.current?.updateCamera();
    controlli.addEventListener('change', muovi);
    return () => controlli.removeEventListener('change', muovi);
  }, [controlli]);
  useEffect(() => {
    if (pronto) tracer.current?.updateCamera();
  }, [pronto, larghezza, altezza]);

  // Immagine PNG di quello che si vede (registrata per il pulsante «Salva immagine»).
  useEffect(() => {
    if (!pronto) return;
    registraCattura(() => {
      const pt = tracer.current;
      if (pt) {
        pt.pausePathTracing = true;
        pt.renderSample();
      }
      return telaInPng(gl.domElement);
    });
    return () => registraCattura(null);
  }, [pronto, gl]);

  // Priorità 1: questo useFrame disegna al posto di react-three-fiber.
  useFrame(() => {
    const pt = tracer.current;
    if (!pt || !pronto) {
      gl.render(scena, camera);
      return;
    }
    const { obiettivo } = useRealistica.getState();
    // Immagini grandi a pezzi (tile): un campione intero a 4K bloccherebbe la GPU troppo a lungo.
    const pixel = gl.domElement.width * gl.domElement.height;
    const lato = pixel > 4e6 ? 3 : pixel > 1.5e6 ? 2 : 1;
    if (pt.tiles.x !== lato) pt.tiles.set(lato, lato);
    pt.pausePathTracing = pt.samples >= obiettivo;
    pt.renderSample();
    const campioni = Math.floor(pt.samples);
    const adesso = performance.now();
    const t = tempi.current;
    if (campioni === 0) t.primo = null;
    else if (t.primo === null) t.primo = adesso;
    // Dal primo al centesimo campione sono 99 campioni: si riporta a 100.
    else if (t.ms === null && campioni >= 100) t.ms = ((adesso - t.primo) * 100) / (campioni - 1);
    const u = ultimoAggiornamento.current;
    const fine = campioni >= obiettivo;
    if (campioni !== u.campioni && (fine || adesso - u.t > 150)) {
      u.campioni = campioni;
      u.t = adesso;
      const w = gl.domElement.width;
      const h = gl.domElement.height;
      aggiornaRealistica({
        campioni,
        fase: fine ? 'pronto' : 'calcolo',
        misura: {
          msPer100: t.ms,
          msPreparazione: msPreparazione.current,
          memoriaMb: memoriaStimataMb(w, h, triangoli.current),
          larghezzaPx: w,
          altezzaPx: h,
        },
      });
    }
  }, 1);

  return null;
}
