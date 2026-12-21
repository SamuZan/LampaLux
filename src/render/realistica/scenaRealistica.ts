import { convertRgbToLrgb, convertXyz65ToRgb } from 'culori/fn';
import { xyzDaSpettro, type Xyz } from '../../physics/colore.ts';
import type { Distribuzione, Vec3 } from '../../physics/distribuzione.ts';
import type { MaterialeParete } from '../../physics/paralume.ts';
import { bilancioPareteDiffusa } from '../../physics/parete.ts';
import { filtraPerBande, N_CAMPIONI, type Bande } from '../../physics/spettro.ts';

/**
 * Dati della scena del rendering realistico (compito 7.3), senza three.js: materiale del
 * paralume, profilo d'intensità della lampadina ed esposizione. Le approssimazioni sono spiegate
 * in docs/fisica.md, sezione 14 «Rendering realistico». Unità come nel resto della scena:
 * metri, lumen, candele, lux, cd/m².
 */

export type Rgb = [number, number, number];

const SPETTRO_PIATTO: readonly number[] = new Array<number>(N_CAMPIONI).fill(1);

/** RGB lineare (sRGB, D65) di un tristimolo. */
function rgbLineare({ X, Y, Z }: Xyz): Rgb {
  const c = convertRgbToLrgb(convertXyz65ToRgb({ x: X, y: Y, z: Z }));
  return [c.r, c.g, c.b];
}

const RGB_PIATTO = rgbLineare(xyzDaSpettro(SPETTRO_PIATTO));
const Y_PIATTO = xyzDaSpettro(SPETTRO_PIATTO).Y;

/** Luminanza relativa di un colore RGB lineare (coefficienti Y della matrice sRGB). */
export const luminanzaRgb = ([r, g, b]: Rgb) => 0.2126 * r + 0.7152 * g + 0.0722 * b;

/**
 * Filtro per banda → colore RGB lineare e fattore visivo (pesato con V(λ)), per luce bianca a
 * spettro piatto. Ogni canale si divide per quello del bianco piatto: un filtro uguale in tutte
 * le bande dà un grigio neutro.
 */
export function coloreFiltro(fattori: Bande): { rgb: Rgb; visivo: number } {
  const xyz = xyzDaSpettro(filtraPerBande(SPETTRO_PIATTO, fattori));
  const rgb = rgbLineare(xyz).map((c, k) =>
    Math.min(1, Math.max(0, c / (RGB_PIATTO[k] ?? 1))),
  ) as Rgb;
  return { rgb, visivo: xyz.Y / Y_PIATTO };
}

export interface MaterialeRealistico {
  /** Tinta della luce che attraversa la parete (RGB lineare, canale più forte = 1). */
  colore: Rgb;
  /**
   * `transmission` del materiale del path tracer: probabilità che un raggio passi ogni faccia.
   * Scelta in modo che due facce (interna ed esterna) lascino passare `trasmittanza`.
   */
  trasmissione: number;
  /** Trasmittanza visiva della parete per luce diffusa (fisica di src/physics/parete.ts). */
  trasmittanza: number;
  /** Riflettanza visiva della parete per luce diffusa, per confronto (documentazione e test). */
  riflettanza: number;
}

/**
 * Trasmittanza che il path tracer (three-gpu-pathtracer 0.0.27, `attenuateHit`) dà a un raggio
 * d'ombra che attraversa le due facce della parete: passa ogni faccia con probabilità t, ed entrando
 * prende il colore mescolato 1 − t + t·colore. Con Y la luminanza del colore: t²·(1 − t + t·Y).
 */
export const trasmittanzaPathTracer = (t: number, luminanzaColore: number) =>
  t * t * (1 - t + t * luminanzaColore);

/**
 * Materiale del paralume per il path tracer, dalla stessa fisica dei risultati: bilancio della
 * parete per luce diffusa (Kubelka-Munk con Fresnel, `bilancioPareteDiffusa`), per banda.
 * Approssimazione: superficie sottile, ruvida (diffusione), che lascia passare la luce con la
 * tinta del filamento; la trasmittanza complessiva è quella fisica. La riflessione del path
 * tracer (1 − t, stessa tinta) non è calibrata sulla riflettanza fisica.
 */
export function materialeParalume(
  fisica: MaterialeParete,
  spessoreMm: number,
): MaterialeRealistico {
  const n = fisica.indiceRifrazione;
  const bilanci = fisica.alphaPerMm.map((alpha, k) =>
    bilancioPareteDiffusa(n, alpha, spessoreMm, fisica.riflettanzaInfinita[k] ?? 0),
  );
  const trasmesso = coloreFiltro(bilanci.map((b) => b.trasmessa));
  const riflesso = coloreFiltro(bilanci.map((b) => b.riflessa));
  const massimo = Math.max(...trasmesso.rgb);
  const colore: Rgb = massimo > 0 ? (trasmesso.rgb.map((c) => c / massimo) as Rgb) : [0, 0, 0];
  const y = luminanzaRgb(colore);
  const obiettivo = trasmesso.visivo;
  // Bisezione: trasmittanzaPathTracer cresce con t finché il colore non è molto scuro; si cerca
  // il primo t che arriva all'obiettivo (o il massimo, se l'obiettivo non si raggiunge).
  let basso = 0;
  let alto = 1;
  for (let i = 0; i < 40; i++) {
    const medio = (basso + alto) / 2;
    if (trasmittanzaPathTracer(medio, y) < obiettivo) basso = medio;
    else alto = medio;
  }
  return {
    colore,
    trasmissione: y > 0 ? (basso + alto) / 2 : 0,
    trasmittanza: obiettivo,
    riflettanza: riflesso.visivo,
  };
}

/** Texel del profilo d'intensità (come la texture di IESLoader di three.js: 1° per texel). */
export const TEXEL_PROFILO = 180;
const AZIMUT_PROFILO = 16;

/** Due versori perpendicolari all'asse (e tra loro). */
function basePerpendicolare([ax, ay, az]: Vec3): [Vec3, Vec3] {
  const riferimento: Vec3 = Math.abs(az) < 0.9 ? [0, 0, 1] : [1, 0, 0];
  const u: Vec3 = [
    ay * riferimento[2] - az * riferimento[1],
    az * riferimento[0] - ax * riferimento[2],
    ax * riferimento[1] - ay * riferimento[0],
  ];
  const lu = Math.hypot(...u);
  const uu: Vec3 = [u[0] / lu, u[1] / lu, u[2] / lu];
  const v: Vec3 = [ay * uu[2] - az * uu[1], az * uu[0] - ax * uu[2], ax * uu[1] - ay * uu[0]];
  return [uu, v];
}

/**
 * Profilo d'intensità della lampadina attorno al suo asse per la luce del path tracer (faretto
 * con `iesMap`): `relativo[i]` è l'intensità a γ = (i + ½)° dall'asse divisa per il massimo,
 * media su più azimut (una lampadina da un file IES non simmetrico diventa simmetrica).
 * `massimoCdPerLm` × lumen = intensità della luce (cd).
 */
export function profiloIntensita(
  distribuzione: Distribuzione,
  asse: Vec3,
): { relativo: Float32Array; massimoCdPerLm: number } {
  const [u, v] = basePerpendicolare(asse);
  const valori = new Float32Array(TEXEL_PROFILO);
  for (let i = 0; i < TEXEL_PROFILO; i++) {
    const gamma = (((i + 0.5) / TEXEL_PROFILO) * Math.PI) as number;
    const [cg, sg] = [Math.cos(gamma), Math.sin(gamma)];
    let somma = 0;
    for (let j = 0; j < AZIMUT_PROFILO; j++) {
      const phi = (j / AZIMUT_PROFILO) * 2 * Math.PI;
      const [cp, sp] = [Math.cos(phi), Math.sin(phi)];
      const d: Vec3 = [
        asse[0] * cg + (u[0] * cp + v[0] * sp) * sg,
        asse[1] * cg + (u[1] * cp + v[1] * sp) * sg,
        asse[2] * cg + (u[2] * cp + v[2] * sp) * sg,
      ];
      somma += distribuzione(d);
    }
    valori[i] = somma / AZIMUT_PROFILO;
  }
  let massimo = 0;
  for (const x of valori) massimo = Math.max(massimo, x);
  if (massimo > 0) for (let i = 0; i < valori.length; i++) valori[i] = (valori[i] ?? 0) / massimo;
  return { relativo: valori, massimoCdPerLm: massimo };
}

/** Flusso (lm per lumen della lampadina) del profilo: ∫ I dΩ, per controllare la normalizzazione. */
export function flussoProfilo(relativo: Float32Array, massimoCdPerLm: number): number {
  let somma = 0;
  const passo = Math.PI / relativo.length;
  for (let i = 0; i < relativo.length; i++) {
    const gamma = (i + 0.5) * passo;
    somma += (relativo[i] ?? 0) * 2 * Math.PI * Math.sin(gamma) * passo;
  }
  return somma * massimoCdPerLm;
}

export interface SuperficiEsposizione {
  larghezzaM: number;
  profonditaM: number;
  altezzaM: number;
  riflettanze: { pareti: number; pavimento: number; soffitto: number };
}

/**
 * Luminanza tipica delle superfici della stanza (cd/m²) con il flusso che vi entra: formula della
 * sfera integratrice, E = Φ / (A·(1 − ρ̄)), L = ρ̄·E/π, con ρ̄ media delle riflettanze pesata con le
 * aree. Serve solo a scegliere l'esposizione dell'immagine, non è un risultato.
 */
export function luminanzaTipica(flussoLm: number, s: SuperficiEsposizione): number {
  const pavimento = s.larghezzaM * s.profonditaM;
  const pareti = 2 * (s.larghezzaM + s.profonditaM) * s.altezzaM;
  const area = 2 * pavimento + pareti;
  if (!(area > 0) || !(flussoLm > 0)) return 0;
  const rho =
    (pareti * s.riflettanze.pareti +
      pavimento * (s.riflettanze.pavimento + s.riflettanze.soffitto)) /
    area;
  const r = Math.min(0.95, Math.max(0.05, rho));
  return (r * flussoLm) / (Math.PI * area * (1 - r));
}

/**
 * Chiave dell'esposizione: la luminanza tipica diventa questo valore prima della curva di tono
 * (ACES di three.js). Scelta visiva, non un dato: con 0,5 le pareti chiare restano sotto il bianco.
 */
export const CHIAVE_ESPOSIZIONE = 0.5;
/** Luminanza usata quando non entra luce (lampada spenta di notte): immagine quasi nera. */
const LUMINANZA_MINIMA = 0.05;

/** `toneMappingExposure` del renderer per la luminanza tipica della scena. */
export function esposizione(luminanzaCdM2: number): number {
  return CHIAVE_ESPOSIZIONE / Math.max(LUMINANZA_MINIMA, luminanzaCdM2);
}

/**
 * Luminanza (cd/m²) che rende la lampadina visibile come un oggetto bianco abbagliante senza farne
 * una sorgente di luce in più: il suo vetro emette `volte` la luminanza tipica (la luce vera è il
 * faretto del path tracer; un vetro con la luminanza fisica darebbe puntini luminosi sparsi).
 */
export function luminanzaVetroLampadina(luminanzaTipicaCdM2: number, volte = 20): number {
  return volte * Math.max(LUMINANZA_MINIMA, luminanzaTipicaCdM2);
}

/** Memoria video stimata (MB): accumulo dei campioni (RGBA float, ×2) e dati della scena. */
export function memoriaStimataMb(
  larghezzaPx: number,
  altezzaPx: number,
  triangoli: number,
): number {
  const accumulo = larghezzaPx * altezzaPx * 16 * 2;
  // Per triangolo: 3 vertici × 5 attributi in texture RGBA float (16 byte) + nodi del BVH (~64 byte).
  const scena = triangoli * (3 * 5 * 16 + 64);
  return (accumulo + scena) / (1024 * 1024);
}
