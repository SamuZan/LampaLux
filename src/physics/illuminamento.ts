import {
  fattoreLuceDiurna,
  illuminamentoOrizzontaleRelativo,
  luminanzaRelativaCielo,
  type Cielo,
} from './cielo.ts';
import { illuminamentoPuntiformeLux, type Distribuzione, type Vec3 } from './distribuzione.ts';
import {
  angoloSolidoTexel,
  direzioneTexel,
  N_FACCE,
  texelDaDirezione,
  type MappaTrasmissione,
} from './gobo.ts';
import { luxSoleDiretto, passaggiSole, type AperturaSole } from './sole.ts';
import { N_BANDE, type Bande } from './spettro.ts';
import { trasmissioneVetro } from './vetro.ts';

/**
 * Illuminamento della stanza (compito 5.3b): luce diretta della lampada più le interriflessioni
 * con una radiosity semplificata. Di giorno (compito 6.1b) si aggiungono la luce del cielo e del
 * sole che entra dalle aperture e il fattore di luce diurna (cielo coperto CIE). Spiegazione: docs/fisica.md, «Illuminamento
 * della stanza». Funzioni pure; nell'app girano nel Web Worker `illuminamento.worker.ts`.
 *
 * Sistema della stanza (metri), lo stesso di src/render/stanza.ts: origine nell'angolo
 * frontale-sinistro del pavimento, x verso la parete destra, y verso la posteriore, z in alto.
 * La stanza è una scatola vuota: gli arredi non fanno ombra e non riflettono (limite).
 *
 * Coordinate (u, v) di ogni superficie, **assolute** (non quelle viste dall'interno dello step 5):
 * pavimento, soffitto e piano di lavoro u = x, v = y; pareti frontale (y = 0) e posteriore
 * (y = profondità) u = x, v = z; pareti sinistra (x = 0) e destra (x = larghezza) u = y, v = z.
 */

export const PARETI_STANZA = ['frontale', 'destra', 'posteriore', 'sinistra'] as const;
export type PareteStanza = (typeof PARETI_STANZA)[number];
export const SUPERFICI_STANZA = ['pavimento', 'soffitto', ...PARETI_STANZA] as const;
export type SuperficieStanza = (typeof SUPERFICI_STANZA)[number];

/**
 * Finestra o porta aperta: rettangolo sulla parete (coordinate assolute, vedi sopra) da cui la
 * luce esce dalla stanza. `riflettanza` è la parte della luce che arriva sull'apertura e torna
 * dentro (vetro, tenda); il resto esce. Una porta chiusa non è un'apertura: è parete.
 */
export interface AperturaStanza {
  id: string;
  parete: PareteStanza;
  u0M: number;
  u1M: number;
  z0M: number;
  z1M: number;
  riflettanza: number;
}

/**
 * La lampada vista dalla stanza. L'intensità nella direzione d (sistema del paralume) è
 * Φ / 4π · Σ_b quota_b · G_b(d), con G la cubemap di trasmissione (gobo.ts) e le quote dei lumen
 * per banda della lampadina (`quotaLumenPerBanda`): la cubemap contiene già la distribuzione della
 * lampadina e le perdite del paralume. Per una lampadina senza paralume: `mappaDaDistribuzione`.
 */
export interface SorgenteStanza {
  /** Centro della lampadina nella stanza (m). */
  posizioneM: Vec3;
  /** Rotazione della lampada attorno alla verticale (come `stanza.lampada.rotazioneDeg`). */
  rotazioneDeg: number;
  /** Lumen emessi dalla lampadina (prima del paralume). */
  flussoLm: number;
  mappa: MappaTrasmissione;
  quoteBande: Bande;
}

/**
 * Cielo e sole in questo momento (compito 6.1b). Le luminanze sono assolute: L = Lz · L/Lz
 * (src/physics/cielo.ts).
 */
export interface CieloAdesso {
  cielo: Cielo;
  /** Versore verso il sole nel sistema della stanza (`direzioneSoleStanza`). */
  direzioneSole: Vec3;
  /** Luminanza del cielo allo zenit (cd/m², `luminanzaZenitCdM2`); 0 di notte. */
  luminanzaZenitCdM2: number;
  /** Illuminamento del sole perpendicolare ai raggi (lx, `illuminamentoSoleNormale`); 0 se coperto. */
  illuminamentoSoleNormaleLx: number;
}

/**
 * Luce del giorno. `aperture` sono le parti da cui entra la luce di fuori, come per il sole
 * (`apertureSole` in src/render/ingressoStanza.ts: parte non coperta dall'oscurante, con il vetro).
 * Il fattore di luce diurna si calcola sempre (non dipende da luogo e ora); `adesso` = null quando
 * la posizione del sole non si conosce (luogo non impostato): allora niente luce del giorno nei lux.
 */
export interface IngressoGiorno {
  aperture: readonly AperturaSole[];
  adesso: CieloAdesso | null;
}

export interface IngressoIlluminamento {
  misure: { larghezzaM: number; profonditaM: number; altezzaM: number };
  /** Riflettanze luminose (0–1) del progetto. */
  riflettanze: { pareti: number; soffitto: number; pavimento: number };
  aperture: readonly AperturaStanza[];
  /** La lampada; null se non illumina (di giorno con la lampada spenta). */
  sorgente: SorgenteStanza | null;
  /** Luce del giorno (compito 6.1b); assente o null di notte. */
  giorno?: IngressoGiorno | null;
  /** Altezza del piano di lavoro dal pavimento (`simulazione.altezzaPianoLavoroM`). */
  altezzaPianoLavoroM: number;
  /** Passo delle griglie dei risultati (m). Predefinito 0,1 m. */
  passoGrigliaM?: number;
  /** Lato delle celle della radiosity (m). Predefinito: circa 1200 celle in tutta la stanza. */
  latoCellaM?: number;
  /**
   * Volumi occupati dal corpo della lampada (base, paralume): i punti delle griglie orizzontali
   * (pavimento, piano di lavoro) che cadono dentro sono `escluso`. Lì la luce non arriva (c'è la
   * lampada) e la sorgente è troppo vicina perché valga la legge dell'inverso del quadrato.
   * Non bloccano la luce (limite).
   */
  ingombri?: readonly IngombroLampada[];
  /**
   * Quote degli occhi dal pavimento (m) a cui calcolare l'illuminamento verticale (compito 8.4,
   * src/data/presets/circadiano.json). Le quote fuori dalla stanza si saltano. Predefinito: nessuna.
   */
  altezzeOcchiM?: readonly number[];
}

/** Cilindro verticale occupato da una parte della lampada (sistema della stanza, metri). */
export interface IngombroLampada {
  xM: number;
  yM: number;
  raggioM: number;
  /** Quote del fondo e della cima. */
  z0M: number;
  z1M: number;
}

/**
 * Tolleranza in quota (m) per decidere se un piano orizzontale taglia un ingombro: una lampada
 * appoggiata sul pavimento (z0 = 0) o su un tavolo alla quota del piano di lavoro lo copre.
 */
const TOLLERANZA_QUOTA_INGOMBRO_M = 0.005;

/**
 * Griglia regolare di punti su una superficie: nU × nV celle uguali, punto al centro di ogni cella,
 * valori riga per riga (indice iv · nU + iu), u e v come in cima al file.
 */
export interface GrigliaLux {
  nU: number;
  nV: number;
  /** Lunghezze della superficie lungo u e v (m). */
  lunghezzaUM: number;
  lunghezzaVM: number;
  /** Illuminamento totale (lux: lampada + luce del giorno) e sola componente diretta della lampada. */
  lux: Float32Array;
  luxDiretti: Float32Array;
  /** Parte della luce del giorno (cielo + sole, diretta + riflessa) in `lux`; null senza `adesso`. */
  luxGiorno: Float32Array | null;
  /** Fattore di luce diurna (%) con il cielo coperto CIE; null di notte. */
  fattoreLuceDiurna: Float32Array | null;
  /**
   * 1 se il punto è da escludere da statistiche e heatmap: sulle pareti se cade su un'apertura, sul
   * pavimento e sul piano di lavoro se è dentro l'ingombro della lampada. null se non ce ne sono.
   */
  escluso: Uint8Array | null;
}

/**
 * Illuminamento verticale all'altezza degli occhi (compito 8.4): griglia orizzontale alla quota
 * `altezzaM`, con u = x e v = y come il pavimento. In ogni punto si guarda in orizzontale nella
 * direzione più luminosa tra i quattro lati della stanza e la lampada (caso più stimolante).
 */
export interface LuxOcchi {
  altezzaM: number;
  nU: number;
  nV: number;
  lunghezzaUM: number;
  lunghezzaVM: number;
  /** Parte della lampada (diretta + riflessa), lx. */
  luxLampada: Float32Array;
  /** Parte della luce del giorno (cielo + sole), lx; null senza `adesso`. */
  luxGiorno: Float32Array | null;
  /** 1 se il punto è dentro l'ingombro della lampada; null se nessun ingombro taglia la quota. */
  escluso: Uint8Array | null;
}

export interface FlussoSuperficie {
  /** Lumen che arrivano sulla superficie direttamente dalla lampada e in totale. */
  direttoLm: number;
  totaleLm: number;
  areaM2: number;
}

/** Luce del giorno nel suo insieme (compito 6.1b). */
export interface RisultatoGiorno {
  /** Illuminamento orizzontale fuori, su un piano libero: cielo, sole e totale (lx). */
  esternoOrizzontaleLx: { cielo: number; sole: number; totale: number };
  /** Lumen che entrano dalle aperture: dal cielo e dal sole diretto. */
  lumenEntrati: { cielo: number; sole: number };
  /** Lumen del giorno assorbiti dalle superfici e usciti di nuovo dalle aperture. */
  lumenAssorbiti: number;
  lumenUsciti: number;
}

export interface RisultatoIlluminamento {
  pavimento: GrigliaLux;
  pianoLavoro: GrigliaLux;
  pareti: Record<PareteStanza, GrigliaLux>;
  /** Flusso arrivato su ogni superficie (aperture comprese per le pareti). */
  superfici: Record<SuperficieStanza, FlussoSuperficie>;
  /** Lumen che escono da ogni apertura, nell'ordine dell'ingresso. */
  aperture: { id: string; lumenUsciti: number; lumenIncidenti: number }[];
  /**
   * Bilancio: emessi = assorbiti + usciti + nonDistribuiti. `emessiLm` è ciò che esce dal
   * paralume; `nonDistribuitiLm` la luce riflessa dopo l'ultimo rimbalzo calcolato.
   */
  bilancio: {
    emessiLm: number;
    assorbitiLm: number;
    uscitiLm: number;
    nonDistribuitiLm: number;
    rimbalzi: number;
  };
  /** Luce del giorno attuale; null di notte o senza `adesso`. Il bilancio sopra è solo della lampada. */
  giorno: RisultatoGiorno | null;
  /** Una griglia per ogni quota di `altezzeOcchiM` dentro la stanza, nello stesso ordine. */
  occhi: LuxOcchi[];
}

// ── Costanti numeriche (scelte di calcolo, non dati) ───────────────────────

const PASSO_GRIGLIA_M = 0.1;
/** Passo delle griglie degli occhi (m): ogni punto guarda in 5 direzioni, quindi più largo. */
const PASSO_OCCHI_M = 0.25;
const CELLE_OBIETTIVO = 1200;
const LATO_CELLA_MINIMO_M = 0.05;
/** Direzioni dell'emisfero per i fattori di vista delle celle (lato²) e per i punti (lato²). */
const LATO_EMISFERO_CELLE = 32;
const LATO_EMISFERO_PUNTI = 16;
/** Texel per lato della cubemap usata per mandare la luce diretta sulle celle (almeno). */
const LATO_DIRETTA = 128;
const MAX_RIMBALZI = 500;
/** Ci si ferma quando un rimbalzo porta meno di questa frazione della luce emessa. */
const TOLLERANZA_RIMBALZI = 1e-7;

// ── Geometria della scatola ─────────────────────────────────────────────────

const PAV = 0;
const SOF = 1;
const FRO = 2;
const DES = 3;
const POS = 4;
const SIN = 5;
const INDICE_PARETE: Record<PareteStanza, number> = {
  frontale: FRO,
  destra: DES,
  posteriore: POS,
  sinistra: SIN,
};

interface Scatola {
  l: number;
  p: number;
  h: number;
}

/** Terna (asse u, asse v, normale verso l'interno) di ogni superficie: tutte unitarie e ortogonali. */
const TERNA: readonly (readonly [Vec3, Vec3, Vec3])[] = [
  [
    [1, 0, 0],
    [0, 1, 0],
    [0, 0, 1],
  ],
  [
    [1, 0, 0],
    [0, 1, 0],
    [0, 0, -1],
  ],
  [
    [1, 0, 0],
    [0, 0, 1],
    [0, 1, 0],
  ],
  [
    [0, 1, 0],
    [0, 0, 1],
    [-1, 0, 0],
  ],
  [
    [1, 0, 0],
    [0, 0, 1],
    [0, -1, 0],
  ],
  [
    [0, 1, 0],
    [0, 0, 1],
    [1, 0, 0],
  ],
];

function lunghezzeSuperficie(s: number, b: Scatola): [number, number] {
  if (s === PAV || s === SOF) return [b.l, b.p];
  if (s === FRO || s === POS) return [b.l, b.h];
  return [b.p, b.h];
}

function puntoSuperficie(s: number, u: number, v: number, b: Scatola): Vec3 {
  switch (s) {
    case PAV:
      return [u, v, 0];
    case SOF:
      return [u, v, b.h];
    case FRO:
      return [u, 0, v];
    case POS:
      return [u, b.p, v];
    case SIN:
      return [0, u, v];
    default:
      return [b.l, u, v];
  }
}

/** Dove esce dalla scatola il raggio p + t·d (p dentro): superficie e coordinate (u, v). */
interface Uscita {
  s: number;
  u: number;
  v: number;
}

function esce(b: Scatola, p: Vec3, d: Vec3, out: Uscita): void {
  let t = Infinity;
  let s = PAV;
  if (d[0] > 0) {
    t = (b.l - p[0]) / d[0];
    s = DES;
  } else if (d[0] < 0) {
    t = -p[0] / d[0];
    s = SIN;
  }
  if (d[1] > 0) {
    const ty = (b.p - p[1]) / d[1];
    if (ty < t) [t, s] = [ty, POS];
  } else if (d[1] < 0) {
    const ty = -p[1] / d[1];
    if (ty < t) [t, s] = [ty, FRO];
  }
  if (d[2] > 0) {
    const tz = (b.h - p[2]) / d[2];
    if (tz < t) [t, s] = [tz, SOF];
  } else if (d[2] < 0) {
    const tz = -p[2] / d[2];
    if (tz < t) [t, s] = [tz, PAV];
  }
  const x = p[0] + t * d[0];
  const y = p[1] + t * d[1];
  const z = p[2] + t * d[2];
  out.s = s;
  if (s === PAV || s === SOF) {
    out.u = x;
    out.v = y;
  } else if (s === FRO || s === POS) {
    out.u = x;
    out.v = z;
  } else {
    out.u = y;
    out.v = z;
  }
}

/**
 * Direzioni dell'emisfero (sistema locale, z = normale) distribuite secondo cos θ: celle uguali in
 * (r², φ), un raggio al centro di ogni cella. Con questa scelta il fattore di vista verso una
 * superficie è la frazione di raggi che la colpisce, e la somma su tutta la stanza è 1.
 */
function emisferoCoseno(lato: number): Vec3[] {
  const lista: Vec3[] = [];
  for (let i = 0; i < lato; i++) {
    for (let j = 0; j < lato; j++) {
      const r2 = (i + 0.5) / lato;
      const phi = (2 * Math.PI * (j + 0.5)) / lato;
      const r = Math.sqrt(r2);
      lista.push([r * Math.cos(phi), r * Math.sin(phi), Math.sqrt(1 - r2)]);
    }
  }
  return lista;
}

const inTerna = ([a, b, c]: Vec3, [tu, tv, n]: readonly [Vec3, Vec3, Vec3]): Vec3 => [
  a * tu[0] + b * tv[0] + c * n[0],
  a * tu[1] + b * tv[1] + c * n[1],
  a * tu[2] + b * tv[2] + c * n[2],
];

// ── Celle della radiosity ───────────────────────────────────────────────────

interface Celle {
  n: number;
  /** Per superficie: indice della prima cella e bordi delle celle lungo u e v. */
  inizio: number[];
  bordiU: number[][];
  bordiV: number[][];
  superficie: Uint8Array;
  centro: Vec3[];
  area: Float64Array;
  riflettanza: Float64Array;
  /** Indice dell'apertura o −1. */
  apertura: Int32Array;
}

/** Bordi uniformi lungo [0, lunghezza] più i bordi delle aperture, ordinati e senza doppioni. */
function bordi(lunghezza: number, lato: number, extra: readonly number[]): number[] {
  const n = Math.max(1, Math.ceil(lunghezza / lato - 1e-9));
  const tutti = Array.from({ length: n + 1 }, (_, i) => (i * lunghezza) / n);
  for (const e of extra) if (e > 0 && e < lunghezza) tutti.push(e);
  tutti.sort((a, b) => a - b);
  const unici: number[] = [];
  for (const x of tutti) {
    const ultimo = unici[unici.length - 1];
    if (ultimo === undefined || x - ultimo > 1e-9) unici.push(x);
  }
  // L'ultimo bordo resta esattamente la lunghezza.
  unici[unici.length - 1] = lunghezza;
  return unici;
}

function creaCelle(
  b: Scatola,
  riflettanze: IngressoIlluminamento['riflettanze'],
  aperture: readonly AperturaStanza[],
  lato: number,
): Celle {
  const inizio: number[] = [];
  const bordiU: number[][] = [];
  const bordiV: number[][] = [];
  const superficie: number[] = [];
  const centro: Vec3[] = [];
  const area: number[] = [];
  const riflettanza: number[] = [];
  const apertura: number[] = [];
  for (let s = 0; s < 6; s++) {
    const [lu, lv] = lunghezzeSuperficie(s, b);
    const proprie = aperture
      .map((a, k) => ({ a, k }))
      .filter(({ a }) => INDICE_PARETE[a.parete] === s);
    const bu = bordi(
      lu,
      lato,
      proprie.flatMap(({ a }) => [a.u0M, a.u1M]),
    );
    const bv = bordi(
      lv,
      lato,
      proprie.flatMap(({ a }) => [a.z0M, a.z1M]),
    );
    inizio.push(superficie.length);
    bordiU.push(bu);
    bordiV.push(bv);
    const rho =
      s === PAV ? riflettanze.pavimento : s === SOF ? riflettanze.soffitto : riflettanze.pareti;
    for (let i = 0; i + 1 < bu.length; i++) {
      for (let j = 0; j + 1 < bv.length; j++) {
        const u0 = bu[i] ?? 0;
        const u1 = bu[i + 1] ?? 0;
        const v0 = bv[j] ?? 0;
        const v1 = bv[j + 1] ?? 0;
        const uc = (u0 + u1) / 2;
        const vc = (v0 + v1) / 2;
        const ap = proprie.find(({ a }) => uc > a.u0M && uc < a.u1M && vc > a.z0M && vc < a.z1M);
        superficie.push(s);
        centro.push(puntoSuperficie(s, uc, vc, b));
        area.push((u1 - u0) * (v1 - v0));
        riflettanza.push(ap ? ap.a.riflettanza : rho);
        apertura.push(ap ? ap.k : -1);
      }
    }
  }
  return {
    n: superficie.length,
    inizio,
    bordiU,
    bordiV,
    superficie: Uint8Array.from(superficie),
    centro,
    area: Float64Array.from(area),
    riflettanza: Float64Array.from(riflettanza),
    apertura: Int32Array.from(apertura),
  };
}

/** Indice dell'intervallo [bordi[i], bordi[i+1]) che contiene x (ricerca binaria, ai limiti si ferma). */
function intervallo(bordiOrdinati: readonly number[], x: number): number {
  let lo = 0;
  let hi = bordiOrdinati.length - 2;
  while (lo < hi) {
    const m = (lo + hi + 1) >> 1;
    if ((bordiOrdinati[m] ?? 0) <= x) lo = m;
    else hi = m - 1;
  }
  return lo;
}

function cellaDi(c: Celle, uscita: Uscita): number {
  const bu = c.bordiU[uscita.s] ?? [];
  const bv = c.bordiV[uscita.s] ?? [];
  return (
    (c.inizio[uscita.s] ?? 0) +
    intervallo(bu, uscita.u) * (bv.length - 1) +
    intervallo(bv, uscita.v)
  );
}

/**
 * Fattori di vista tra le celle (righe sparse): dal centro di ogni cella si lanciano i raggi
 * dell'emisfero e si conta dove escono. Ogni riga somma a 1 (la stanza è chiusa), quindi la luce
 * riflessa da una cella si ridistribuisce tutta: l'energia si conserva per costruzione.
 */
function fattoriVista(
  b: Scatola,
  c: Celle,
): { inizio: Int32Array; colonna: Int32Array; peso: Float32Array } {
  const direzioni = emisferoCoseno(LATO_EMISFERO_CELLE);
  const peso1 = 1 / direzioni.length;
  const inizio = new Int32Array(c.n + 1);
  const colonne: number[] = [];
  const pesi: number[] = [];
  const conta = new Float64Array(c.n);
  const toccate: number[] = [];
  const uscita: Uscita = { s: 0, u: 0, v: 0 };
  for (let i = 0; i < c.n; i++) {
    const terna = TERNA[c.superficie[i] ?? 0] ?? TERNA[0];
    const p = c.centro[i] ?? [0, 0, 0];
    if (!terna) continue;
    for (const dl of direzioni) {
      esce(b, p, inTerna(dl, terna), uscita);
      const j = cellaDi(c, uscita);
      if ((conta[j] ?? 0) === 0) toccate.push(j);
      conta[j] = (conta[j] ?? 0) + peso1;
    }
    for (const j of toccate) {
      colonne.push(j);
      pesi.push(conta[j] ?? 0);
      conta[j] = 0;
    }
    toccate.length = 0;
    inizio[i + 1] = colonne.length;
  }
  return { inizio, colonna: Int32Array.from(colonne), peso: Float32Array.from(pesi) };
}

// ── Sorgente ────────────────────────────────────────────────────────────────

/**
 * Cubemap per una lampadina senza paralume: G = 4π·D(d) in ogni banda (la stessa grandezza di
 * `mappaTrasmissione`), così la distribuzione di distribuzione.ts entra nel calcolo della stanza.
 */
export function mappaDaDistribuzione(
  distribuzione: Distribuzione,
  lato: number,
): MappaTrasmissione {
  if (!Number.isInteger(lato) || lato < 1) throw new RangeError(`Lato non valido: ${lato}`);
  const bande = new Float32Array(N_FACCE * lato * lato * N_BANDE);
  for (let f = 0; f < N_FACCE; f++) {
    for (let r = 0; r < lato; r++) {
      for (let c = 0; c < lato; c++) {
        const g = 4 * Math.PI * distribuzione(direzioneTexel(f, c, r, lato));
        const k = (f * lato + r) * lato + c;
        bande.fill(g, k * N_BANDE, (k + 1) * N_BANDE);
      }
    }
  }
  return { lato, bande };
}

/** Intensità relativa (Σ quota·G) di ogni texel della mappa. */
function intensitaTexel(mappa: MappaTrasmissione, quote: Bande): Float64Array {
  const n = N_FACCE * mappa.lato * mappa.lato;
  const g = new Float64Array(n);
  for (let k = 0; k < n; k++) {
    let somma = 0;
    for (let b = 0; b < N_BANDE; b++)
      somma += (quote[b] ?? 0) * (mappa.bande[k * N_BANDE + b] ?? 0);
    g[k] = somma;
  }
  return g;
}

/** Rotazione attorno alla verticale: dal paralume alla stanza (angolo a) o indietro (−a). */
const ruota = ([x, y, z]: Vec3, cos: number, sin: number): Vec3 => [
  cos * x - sin * y,
  sin * x + cos * y,
  z,
];

// ── Luce del giorno ─────────────────────────────────────────────────────────

/** Lato massimo dei pezzi delle aperture per la luce diretta del cielo nei punti (m). */
const LATO_PEZZO_CIELO_M = 0.1;
/** Al massimo tanti pezzi per lato di ogni apertura (oltre, i pezzi diventano più grandi). */
const PEZZI_PER_LATO_MAX = 16;
/** Un pezzo più vicino al punto di tanti lati si divide ancora in 4 × 4. */
const DISTANZA_SUDDIVISIONE = 3;
/** Raggi del sole per lato di ogni pezzo (luce diretta del sole sulle celle). */
const RAGGI_SOLE_PER_LATO = 4;

/** Pezzo rettangolare di un'apertura, coordinate assolute (u, v) sulla parete `s`. */
interface Pezzo {
  s: number;
  u0: number;
  u1: number;
  v0: number;
  v1: number;
  vetro: AperturaSole['vetro'];
}

function pezziAperture(aperture: readonly AperturaSole[]): Pezzo[] {
  return aperture.flatMap((a) => {
    const s = INDICE_PARETE[a.parete];
    const nU = Math.min(
      PEZZI_PER_LATO_MAX,
      Math.max(1, Math.ceil((a.u1M - a.u0M) / LATO_PEZZO_CIELO_M - 1e-9)),
    );
    const nV = Math.min(
      PEZZI_PER_LATO_MAX,
      Math.max(1, Math.ceil((a.z1M - a.z0M) / LATO_PEZZO_CIELO_M - 1e-9)),
    );
    const lista: Pezzo[] = [];
    for (let i = 0; i < nU; i++) {
      for (let j = 0; j < nV; j++) {
        lista.push({
          s,
          u0: a.u0M + ((a.u1M - a.u0M) * i) / nU,
          u1: a.u0M + ((a.u1M - a.u0M) * (i + 1)) / nU,
          v0: a.z0M + ((a.z1M - a.z0M) * j) / nV,
          v1: a.z0M + ((a.z1M - a.z0M) * (j + 1)) / nV,
          vetro: a.vetro,
        });
      }
    }
    return lista;
  });
}

/** Luminanza del cielo verso `o`: adesso (cd/m², assoluta) e cielo coperto con Lz = 1. */
interface Cieli {
  adesso: (o: Vec3) => number;
  coperto: (o: Vec3) => number;
}

function cieli(adesso: CieloAdesso | null): Cieli {
  const lz = adesso?.luminanzaZenitCdM2 ?? 0;
  return {
    adesso:
      adesso && lz > 0
        ? (o) => lz * luminanzaRelativaCielo(adesso.cielo, o, adesso.direzioneSole)
        : () => 0,
    coperto: (o) => luminanzaRelativaCielo('coperto', o, null),
  };
}

// ── Calcolo ─────────────────────────────────────────────────────────────────

function controlla(ingresso: IngressoIlluminamento): void {
  const { misure: m, sorgente: s, riflettanze: r } = ingresso;
  for (const v of [m.larghezzaM, m.profonditaM, m.altezzaM])
    if (!(v > 0) || !Number.isFinite(v)) throw new RangeError('Misure della stanza non valide');
  if (s) {
    const [x, y, z] = s.posizioneM;
    if (!(x > 0 && x < m.larghezzaM && y > 0 && y < m.profonditaM && z > 0 && z < m.altezzaM))
      throw new RangeError('La lampadina deve stare dentro la stanza');
    if (!(s.flussoLm >= 0) || !Number.isFinite(s.flussoLm))
      throw new RangeError('Flusso non valido');
    if (s.quoteBande.length !== N_BANDE) throw new RangeError('Quote per banda non valide');
    if (s.mappa.bande.length !== N_FACCE * s.mappa.lato * s.mappa.lato * N_BANDE)
      throw new RangeError('Cubemap non valida');
  }
  const frazione = (v: number) => v >= 0 && v <= 1;
  if (![r.pareti, r.soffitto, r.pavimento].every(frazione))
    throw new RangeError('Riflettanza fuori da 0–1');
  const h = ingresso.altezzaPianoLavoroM;
  if (!(h >= 0 && h < m.altezzaM)) throw new RangeError('Piano di lavoro fuori dalla stanza');
  for (const a of ingresso.aperture) {
    if (!(a.u1M > a.u0M && a.z1M > a.z0M) || !frazione(a.riflettanza))
      throw new RangeError(`Apertura non valida: ${a.id}`);
  }
  for (const c of ingresso.ingombri ?? []) {
    const finiti = [c.xM, c.yM, c.raggioM, c.z0M, c.z1M].every(Number.isFinite);
    if (!finiti || !(c.raggioM > 0) || !(c.z1M >= c.z0M))
      throw new RangeError('Ingombro della lampada non valido');
  }
  const giorno = ingresso.giorno;
  if (giorno) {
    for (const a of giorno.aperture) {
      const lunga =
        a.parete === 'frontale' || a.parete === 'posteriore' ? m.larghezzaM : m.profonditaM;
      const dentro =
        a.u1M > a.u0M &&
        a.z1M > a.z0M &&
        a.u0M >= -1e-9 &&
        a.u1M <= lunga + 1e-9 &&
        a.z0M >= -1e-9 &&
        a.z1M <= m.altezzaM + 1e-9;
      if (!dentro) throw new RangeError(`Apertura per la luce del giorno non valida: ${a.id}`);
    }
    const ad = giorno.adesso;
    if (ad) {
      const lunghezza = Math.hypot(...ad.direzioneSole);
      if (!(Math.abs(lunghezza - 1) < 1e-6)) throw new RangeError('Direzione del sole non valida');
      const valori = [ad.luminanzaZenitCdM2, ad.illuminamentoSoleNormaleLx];
      if (!valori.every((v) => v >= 0 && Number.isFinite(v)))
        throw new RangeError('Luce del giorno non valida');
    }
  }
}

/**
 * Illuminamento della stanza:
 *
 * 1. **Diretta sulle celle**: la luce della lampada si manda lungo le direzioni di una cubemap fine
 *    (texel della mappa suddivisi), ognuna con il suo angolo solido esatto, e si somma sulla cella
 *    colpita. La somma su tutte le celle è esattamente il flusso uscito dal paralume. Di giorno
 *    ogni pezzo delle aperture manda dentro la luce del cielo lungo i raggi dell'emisfero pesati
 *    con cos θ (flusso A·π·L·T/N per raggio, L la luminanza del cielo nella direzione opposta, T il
 *    vetro all'angolo del raggio) e la luce del sole lungo la direzione dei raggi (En·T·cos θ·A).
 * 2. **Interriflessioni** (radiosity semplificata, superfici lambertiane): ogni cella rimanda la
 *    frazione ρ della luce che riceve, distribuita sulle altre con i fattori di vista
 *    (`fattoriVista`); si ripete finché la luce rimbalzata diventa trascurabile. Le aperture
 *    rimandano la loro `riflettanza` e lasciano uscire il resto. Lampada, giorno attuale e cielo
 *    coperto unitario (per il fattore di luce diurna) rimbalzano separatamente sugli stessi fattori.
 * 3. **Griglie**: in ogni punto E = E_diretto + E_indiretto. Il diretto della lampada è l'inverso del
 *    quadrato × coseno, E = I(d)·cos θ / r² (`illuminamentoPuntiformeLux`), con I dalla cubemap; il
 *    diretto del cielo è Σ L·T·cos θ·dω sui pezzi delle aperture (dω = A·cos θ_a / r²), quello del
 *    sole `luxSoleDiretto`; l'indiretto è la media, sui raggi dell'emisfero pesati con cos θ,
 *    dell'exitanza ρH/A delle celle viste (per una superficie lambertiana E = ∫ L cos θ dω = media
 *    di M sui raggi pesati).
 */
export function calcolaIlluminamento(ingresso: IngressoIlluminamento): RisultatoIlluminamento {
  controlla(ingresso);
  const { misure, sorgente, aperture } = ingresso;
  const giorno = ingresso.giorno ?? null;
  const adesso = giorno?.adesso ?? null;
  const b: Scatola = { l: misure.larghezzaM, p: misure.profonditaM, h: misure.altezzaM };
  const areaTotale = 2 * (b.l * b.p + b.l * b.h + b.p * b.h);
  const lato =
    ingresso.latoCellaM ?? Math.max(LATO_CELLA_MINIMO_M, Math.sqrt(areaTotale / CELLE_OBIETTIVO));
  const passo = ingresso.passoGrigliaM ?? PASSO_GRIGLIA_M;
  if (!(lato > 0) || !(passo > 0)) throw new RangeError('Passo non valido');

  const celle = creaCelle(b, ingresso.riflettanze, aperture, lato);
  const uscita: Uscita = { s: 0, u: 0, v: 0 };

  // 1a. Lampada: ogni texel fine eredita il valore del texel della mappa che lo contiene.
  const diretto = new Float64Array(celle.n);
  const a = ((sorgente?.rotazioneDeg ?? 0) * Math.PI) / 180;
  const cosA = Math.cos(a);
  const sinA = Math.sin(a);
  const g = sorgente ? intensitaTexel(sorgente.mappa, sorgente.quoteBande) : null;
  const phi4pi = (sorgente?.flussoLm ?? 0) / (4 * Math.PI);
  if (sorgente && g) {
    const { mappa } = sorgente;
    const k = Math.max(1, Math.ceil(LATO_DIRETTA / mappa.lato));
    const latoFine = mappa.lato * k;
    for (let f = 0; f < N_FACCE; f++) {
      for (let r = 0; r < latoFine; r++) {
        for (let c = 0; c < latoFine; c++) {
          const genitore = (f * mappa.lato + Math.floor(r / k)) * mappa.lato + Math.floor(c / k);
          const flusso = phi4pi * (g[genitore] ?? 0) * angoloSolidoTexel(c, r, latoFine);
          if (flusso === 0) continue;
          const d = ruota(direzioneTexel(f, c, r, latoFine), cosA, sinA);
          esce(b, sorgente.posizioneM, d, uscita);
          const i = cellaDi(celle, uscita);
          diretto[i] = (diretto[i] ?? 0) + flusso;
        }
      }
    }
  }

  // 1b. Giorno: cielo (adesso e coperto unitario) e sole dai pezzi delle aperture.
  const pezzi = giorno ? pezziAperture(giorno.aperture) : [];
  const luminanze = cieli(adesso);
  const direttoGiorno = new Float64Array(celle.n);
  const direttoCoperto = new Float64Array(celle.n);
  let lumenCielo = 0;
  let lumenSole = 0;
  if (giorno) {
    const raggi = emisferoCoseno(LATO_EMISFERO_CELLE);
    for (const pz of pezzi) {
      const terna = TERNA[pz.s];
      if (!terna) continue;
      const area = (pz.u1 - pz.u0) * (pz.v1 - pz.v0);
      const centro = puntoSuperficie(pz.s, (pz.u0 + pz.u1) / 2, (pz.v0 + pz.v1) / 2, b);
      const base = (area * Math.PI) / raggi.length;
      for (const dl of raggi) {
        const w = inTerna(dl, terna);
        // Verso il cielo si guarda nella direzione opposta al raggio che entra.
        const o: Vec3 = [-w[0], -w[1], -w[2]];
        if (o[2] <= 0) continue;
        const t = base * trasmissioneVetro(pz.vetro, dl[2]);
        if (t === 0) continue;
        esce(b, centro, w, uscita);
        const i = cellaDi(celle, uscita);
        const fAdesso = t * luminanze.adesso(o);
        direttoGiorno[i] = (direttoGiorno[i] ?? 0) + fAdesso;
        direttoCoperto[i] = (direttoCoperto[i] ?? 0) + t * luminanze.coperto(o);
        lumenCielo += fAdesso;
      }
    }
    const d = adesso?.direzioneSole;
    const en = adesso?.illuminamentoSoleNormaleLx ?? 0;
    if (d && en > 0 && d[2] > 0) {
      const dentro: Vec3 = [-d[0], -d[1], -d[2]];
      const n = RAGGI_SOLE_PER_LATO;
      for (const pz of pezzi) {
        const nIn = TERNA[pz.s]?.[2];
        if (!nIn) continue;
        const cos = -(nIn[0] * d[0] + nIn[1] * d[1] + nIn[2] * d[2]);
        if (cos <= 0) continue;
        const area = (pz.u1 - pz.u0) * (pz.v1 - pz.v0);
        const flusso = (en * trasmissioneVetro(pz.vetro, cos) * cos * area) / (n * n);
        if (flusso === 0) continue;
        for (let i = 0; i < n; i++) {
          for (let j = 0; j < n; j++) {
            const u = pz.u0 + ((i + 0.5) * (pz.u1 - pz.u0)) / n;
            const v = pz.v0 + ((j + 0.5) * (pz.v1 - pz.v0)) / n;
            esce(b, puntoSuperficie(pz.s, u, v, b), dentro, uscita);
            const c = cellaDi(celle, uscita);
            direttoGiorno[c] = (direttoGiorno[c] ?? 0) + flusso;
            lumenSole += flusso;
          }
        }
      }
    }
  }

  // 2. Rimbalzi: si «spara» la luce non ancora riflessa finché resta qualcosa.
  const vista = fattoriVista(b, celle);
  const rimbalza = (iniziale: Float64Array) => {
    const incidente = Float64Array.from(iniziale);
    let daSparare = Float64Array.from(iniziale);
    const totaleIniziale = iniziale.reduce((s, v) => s + v, 0);
    let rimbalzi = 0;
    while (rimbalzi < MAX_RIMBALZI) {
      const nuova = new Float64Array(celle.n);
      let totale = 0;
      for (let j = 0; j < celle.n; j++) {
        const riflessa = (celle.riflettanza[j] ?? 0) * (daSparare[j] ?? 0);
        if (riflessa === 0) continue;
        const fine = vista.inizio[j + 1] ?? 0;
        for (let e = vista.inizio[j] ?? 0; e < fine; e++) {
          const i = vista.colonna[e] ?? 0;
          const q = riflessa * (vista.peso[e] ?? 0);
          nuova[i] = (nuova[i] ?? 0) + q;
          totale += q;
        }
      }
      if (totale === 0) break;
      rimbalzi++;
      for (let i = 0; i < celle.n; i++) incidente[i] = (incidente[i] ?? 0) + (nuova[i] ?? 0);
      daSparare = nuova;
      if (totale <= TOLLERANZA_RIMBALZI * totaleIniziale) break;
    }
    const exitanza = new Float64Array(celle.n);
    for (let i = 0; i < celle.n; i++)
      exitanza[i] = ((celle.riflettanza[i] ?? 0) * (incidente[i] ?? 0)) / (celle.area[i] ?? 1);
    return { incidente, ultimo: daSparare, rimbalzi, exitanza, totaleIniziale };
  };
  const lampada = rimbalza(diretto);
  const giornoRimbalzi = adesso ? rimbalza(direttoGiorno) : null;
  const copertoRimbalzi = giorno ? rimbalza(direttoCoperto) : null;

  // Bilancio, flussi per superficie e per apertura (lampada); luce del giorno assorbita e uscita.
  let assorbiti = 0;
  let usciti = 0;
  let nonDistribuiti = 0;
  let assorbitiGiorno = 0;
  let uscitiGiorno = 0;
  const flussoAperture = aperture.map((ap) => ({ id: ap.id, lumenUsciti: 0, lumenIncidenti: 0 }));
  const superfici = Object.fromEntries(
    SUPERFICI_STANZA.map((nome, s) => {
      const [lu, lv] = lunghezzeSuperficie(s, b);
      return [nome, { direttoLm: 0, totaleLm: 0, areaM2: lu * lv }];
    }),
  ) as Record<SuperficieStanza, FlussoSuperficie>;
  for (let i = 0; i < celle.n; i++) {
    const h = lampada.incidente[i] ?? 0;
    const rho = celle.riflettanza[i] ?? 0;
    const perso = (1 - rho) * h;
    const ap = celle.apertura[i] ?? -1;
    const voce = flussoAperture[ap];
    if (voce) {
      voce.lumenUsciti += perso;
      voce.lumenIncidenti += h;
      usciti += perso;
    } else assorbiti += perso;
    // L'ultimo rimbalzo è arrivato (conta in H, e la sua parte 1 − ρ è già assorbita o uscita) ma
    // la sua parte riflessa non è stata ridistribuita: Σ D = Σ (1 − ρ)·H + Σ ρ·ultimo, esatto.
    nonDistribuiti += rho * (lampada.ultimo[i] ?? 0);
    const nome = SUPERFICI_STANZA[celle.superficie[i] ?? 0] ?? 'pavimento';
    superfici[nome].direttoLm += diretto[i] ?? 0;
    superfici[nome].totaleLm += h;
    if (giornoRimbalzi) {
      const pg = (1 - rho) * (giornoRimbalzi.incidente[i] ?? 0);
      if (voce) uscitiGiorno += pg;
      else assorbitiGiorno += pg;
    }
  }

  // 3. Griglie.
  const pos = sorgente?.posizioneM ?? [0, 0, 0];
  const raggiPunti = emisferoCoseno(LATO_EMISFERO_PUNTI);
  const intensitaCd = (d: Vec3): number => {
    if (!sorgente || !g) return 0;
    const { mappa } = sorgente;
    const t = texelDaDirezione(ruota(d, cosA, -sinA), mappa.lato);
    return phi4pi * (g[(t.faccia * mappa.lato + t.riga) * mappa.lato + t.colonna] ?? 0);
  };
  const passaggi =
    adesso && giorno && adesso.illuminamentoSoleNormaleLx > 0
      ? passaggiSole(giorno.aperture, adesso.direzioneSole)
      : null;
  /** [lampada diretta, lampada riflessa, giorno, cielo coperto unitario] nel punto in esame. */
  const valori = new Float64Array(4);
  /** Luce diretta del cielo (adesso, coperto unitario) dal pezzo (u0..u1, v0..v1) della parete. */
  const cieloDaPezzo = (
    p: Vec3,
    n: Vec3,
    pz: Pezzo,
    u0: number,
    u1: number,
    v0: number,
    v1: number,
    suddividi: boolean,
  ): void => {
    const c = puntoSuperficie(pz.s, (u0 + u1) / 2, (v0 + v1) / 2, b);
    const dx = c[0] - p[0];
    const dy = c[1] - p[1];
    const dz = c[2] - p[2];
    const d2 = dx * dx + dy * dy + dz * dz;
    const latoPezzo = Math.max(u1 - u0, v1 - v0);
    if (suddividi && d2 < (DISTANZA_SUDDIVISIONE * latoPezzo) ** 2) {
      for (let i = 0; i < 4; i++) {
        for (let j = 0; j < 4; j++) {
          const su0 = u0 + ((u1 - u0) * i) / 4;
          const su1 = u0 + ((u1 - u0) * (i + 1)) / 4;
          const sv0 = v0 + ((v1 - v0) * j) / 4;
          const sv1 = v0 + ((v1 - v0) * (j + 1)) / 4;
          cieloDaPezzo(p, n, pz, su0, su1, sv0, sv1, false);
        }
      }
      return;
    }
    if (d2 < 1e-12) return;
    const dist = Math.sqrt(d2);
    const w: Vec3 = [dx / dist, dy / dist, dz / dist];
    if (w[2] <= 0) return; // dal punto si vede il terreno: nero
    const cosRic = w[0] * n[0] + w[1] * n[1] + w[2] * n[2];
    if (cosRic <= 0) return;
    const nIn = TERNA[pz.s]?.[2] ?? [0, 0, 1];
    const cosAp = -(w[0] * nIn[0] + w[1] * nIn[1] + w[2] * nIn[2]);
    if (cosAp <= 0) return;
    const dOmega = ((u1 - u0) * (v1 - v0) * cosAp) / d2;
    const t = trasmissioneVetro(pz.vetro, cosAp) * cosRic * dOmega;
    valori[2] = (valori[2] ?? 0) + t * luminanze.adesso(w);
    valori[3] = (valori[3] ?? 0) + t * luminanze.coperto(w);
  };
  const valuta = (p: Vec3, terna: readonly [Vec3, Vec3, Vec3]): void => {
    valori.fill(0);
    const n = terna[2];
    if (sorgente) {
      const dx = p[0] - pos[0];
      const dy = p[1] - pos[1];
      const dz = p[2] - pos[2];
      const dist = Math.hypot(dx, dy, dz);
      if (dist > 1e-9) {
        const d: Vec3 = [dx / dist, dy / dist, dz / dist];
        // Coseno tra la normale e la direzione verso la lampada (−d).
        const cos = -(d[0] * n[0] + d[1] * n[1] + d[2] * n[2]);
        if (cos > 0) valori[0] = illuminamentoPuntiformeLux(intensitaCd(d), dist, cos);
      }
    }
    for (const pz of pezzi) cieloDaPezzo(p, n, pz, pz.u0, pz.u1, pz.v0, pz.v1, true);
    if (passaggi && adesso) {
      const sole = luxSoleDiretto(
        p,
        n,
        adesso.direzioneSole,
        adesso.illuminamentoSoleNormaleLx,
        passaggi,
        misure,
      );
      valori[2] = (valori[2] ?? 0) + sole;
    }
    let lampadaRiflessa = 0;
    let giornoRiflesso = 0;
    let copertoRiflesso = 0;
    for (const dl of raggiPunti) {
      esce(b, p, inTerna(dl, terna), uscita);
      const c = cellaDi(celle, uscita);
      lampadaRiflessa += lampada.exitanza[c] ?? 0;
      if (giornoRimbalzi) giornoRiflesso += giornoRimbalzi.exitanza[c] ?? 0;
      if (copertoRimbalzi) copertoRiflesso += copertoRimbalzi.exitanza[c] ?? 0;
    }
    valori[1] = lampadaRiflessa / raggiPunti.length;
    valori[2] = (valori[2] ?? 0) + giornoRiflesso / raggiPunti.length;
    valori[3] = (valori[3] ?? 0) + copertoRiflesso / raggiPunti.length;
  };
  const griglia = (
    s: number,
    terna: readonly [Vec3, Vec3, Vec3],
    punto: (u: number, v: number) => Vec3,
    escludi: ((u: number, v: number) => boolean) | null,
  ): GrigliaLux => {
    const [lu, lv] = lunghezzeSuperficie(s, b);
    const nU = Math.max(1, Math.round(lu / passo));
    const nV = Math.max(1, Math.round(lv / passo));
    const lux = new Float32Array(nU * nV);
    const luxDiretti = new Float32Array(nU * nV);
    const luxGiorno = adesso ? new Float32Array(nU * nV) : null;
    const fld = giorno ? new Float32Array(nU * nV) : null;
    const maschera = escludi ? new Uint8Array(nU * nV) : null;
    for (let iv = 0; iv < nV; iv++) {
      for (let iu = 0; iu < nU; iu++) {
        const u = ((iu + 0.5) * lu) / nU;
        const v = ((iv + 0.5) * lv) / nV;
        valuta(punto(u, v), terna);
        const k2 = iv * nU + iu;
        const ed = valori[0] ?? 0;
        const eg = adesso ? (valori[2] ?? 0) : 0;
        luxDiretti[k2] = ed;
        lux[k2] = ed + (valori[1] ?? 0) + eg;
        if (luxGiorno) luxGiorno[k2] = eg;
        if (fld) fld[k2] = fattoreLuceDiurna(valori[3] ?? 0);
        if (maschera && escludi?.(u, v)) maschera[k2] = 1;
      }
    }
    return {
      nU,
      nV,
      lunghezzaUM: lu,
      lunghezzaVM: lv,
      lux,
      luxDiretti,
      luxGiorno,
      fattoreLuceDiurna: fld,
      escluso: maschera,
    };
  };
  const ternaDi = (s: number) =>
    TERNA[s] ?? [
      [1, 0, 0],
      [0, 1, 0],
      [0, 0, 1],
    ];
  const hPiano = ingresso.altezzaPianoLavoroM;
  /** Punti di un piano orizzontale alla quota z dentro un ingombro; null se nessuno lo taglia. */
  const sottoLampada = (z: number): ((u: number, v: number) => boolean) | null => {
    const tagliati = (ingresso.ingombri ?? []).filter(
      (c) => z >= c.z0M - TOLLERANZA_QUOTA_INGOMBRO_M && z <= c.z1M + TOLLERANZA_QUOTA_INGOMBRO_M,
    );
    if (tagliati.length === 0) return null;
    return (u, v) => tagliati.some((c) => Math.hypot(u - c.xM, v - c.yM) < c.raggioM);
  };
  const pareti = Object.fromEntries(
    PARETI_STANZA.map((nome) => {
      const s = INDICE_PARETE[nome];
      const proprie = aperture.filter((ap) => ap.parete === nome);
      return [
        nome,
        griglia(
          s,
          ternaDi(s),
          (u, v) => puntoSuperficie(s, u, v, b),
          (u, v) => proprie.some((ap) => u > ap.u0M && u < ap.u1M && v > ap.z0M && v < ap.z1M),
        ),
      ];
    }),
  ) as Record<PareteStanza, GrigliaLux>;

  let risultatoGiorno: RisultatoGiorno | null = null;
  if (adesso) {
    const cieloFuori =
      adesso.luminanzaZenitCdM2 *
      illuminamentoOrizzontaleRelativo(adesso.cielo, adesso.direzioneSole);
    const soleFuori = adesso.illuminamentoSoleNormaleLx * Math.max(0, adesso.direzioneSole[2]);
    risultatoGiorno = {
      esternoOrizzontaleLx: { cielo: cieloFuori, sole: soleFuori, totale: cieloFuori + soleFuori },
      lumenEntrati: { cielo: lumenCielo, sole: lumenSole },
      lumenAssorbiti: assorbitiGiorno,
      lumenUsciti: uscitiGiorno,
    };
  }

  /** Terna di un piano verticale con la normale orizzontale `n` (verso cui si guarda). */
  const ternaVerticale = (n: Vec3): readonly [Vec3, Vec3, Vec3] => [[-n[1], n[0], 0], [0, 0, 1], n];
  const direzioniFisse: Vec3[] = [
    [1, 0, 0],
    [-1, 0, 0],
    [0, 1, 0],
    [0, -1, 0],
  ];
  const grigliaOcchi = (z: number): LuxOcchi => {
    const nU = Math.max(1, Math.round(b.l / PASSO_OCCHI_M));
    const nV = Math.max(1, Math.round(b.p / PASSO_OCCHI_M));
    const luxLampada = new Float32Array(nU * nV);
    const luxGiorno = adesso ? new Float32Array(nU * nV) : null;
    const escludi = sottoLampada(z);
    const maschera = escludi ? new Uint8Array(nU * nV) : null;
    for (let iv = 0; iv < nV; iv++) {
      for (let iu = 0; iu < nU; iu++) {
        const u = ((iu + 0.5) * b.l) / nU;
        const v = ((iv + 0.5) * b.p) / nV;
        const p: Vec3 = [u, v, z];
        const direzioni = [...direzioniFisse];
        const hx = pos[0] - u;
        const hy = pos[1] - v;
        const h = Math.hypot(hx, hy);
        if (sorgente && h > 1e-6) direzioni.push([hx / h, hy / h, 0]);
        let migliore = -1;
        let lampadaMigliore = 0;
        let giornoMigliore = 0;
        for (const n of direzioni) {
          valuta(p, ternaVerticale(n));
          const el = (valori[0] ?? 0) + (valori[1] ?? 0);
          const eg = adesso ? (valori[2] ?? 0) : 0;
          if (el + eg > migliore) {
            migliore = el + eg;
            lampadaMigliore = el;
            giornoMigliore = eg;
          }
        }
        const k2 = iv * nU + iu;
        luxLampada[k2] = lampadaMigliore;
        if (luxGiorno) luxGiorno[k2] = giornoMigliore;
        if (maschera && escludi?.(u, v)) maschera[k2] = 1;
      }
    }
    return {
      altezzaM: z,
      nU,
      nV,
      lunghezzaUM: b.l,
      lunghezzaVM: b.p,
      luxLampada,
      luxGiorno,
      escluso: maschera,
    };
  };
  const occhi = (ingresso.altezzeOcchiM ?? []).filter((z) => z > 0 && z < b.h).map(grigliaOcchi);

  return {
    pavimento: griglia(PAV, ternaDi(PAV), (u, v) => [u, v, 0], sottoLampada(0)),
    pianoLavoro: griglia(PAV, ternaDi(PAV), (u, v) => [u, v, hPiano], sottoLampada(hPiano)),
    pareti,
    superfici,
    aperture: flussoAperture,
    bilancio: {
      emessiLm: lampada.totaleIniziale,
      assorbitiLm: assorbiti,
      uscitiLm: usciti,
      nonDistribuitiLm: nonDistribuiti,
      rimbalzi: lampada.rimbalzi,
    },
    giorno: risultatoGiorno,
    occhi,
  };
}
