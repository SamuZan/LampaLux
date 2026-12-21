import type { Vec3 } from '../physics/distribuzione.ts';
import { larghezzaPenombraMm, texelDaDirezione, type MappaTrasmissione } from '../physics/gobo.ts';
import type { MaterialeParete } from '../physics/paralume.ts';
import { bilancioParete } from '../physics/parete.ts';
import { N_BANDE } from '../physics/spettro.ts';
import { sistemaParete, type MisureStanza, type Parete } from '../render/stanza.ts';
import { perimetroGriglia } from './fori.ts';
import { risolviParametri } from './parametri.ts';
import { FORO_MINIMO_MM, LARGHEZZA_LINEA_MM, margine } from './pattern/comune.ts';
import { immagine as patternImmagine } from './pattern/immagine.ts';
import { QUALITA, REGISTRI } from './pipeline.ts';
import { superficieInterna } from './spessore.ts';
import { puntoSullaGriglia, superficieEsterna } from './superficie.ts';
import type {
  CodiceAvviso,
  DefinizioneParametro,
  MappaGrigi,
  ParametriParalume,
  Punto3,
} from './tipi.ts';

/**
 * «Ricrea l'ombra» (compito 8.5a): dall'immagine che l'utente vuole vedere su una parete della
 * stanza alla maschera dei fori del paralume.
 *
 * La maschera sta nello spazio del paralume sviluppato, come l'immagine del pattern «immagine»
 * (src/geometry/pattern/immagine.ts): colonna = u lungo il giro (con la misura dell'indice dei
 * punti dell'anello), riga 0 = bordo alto della fascia tra i margini del pattern. 1 = foro,
 * 0 = parete piena. Diventa `pattern.immagineDataUrl`: geometria, stampabilità, gobo e lux non
 * cambiano. Metodo e limiti in docs/fisica.md, sezione 16.
 *
 * Funzioni pure: girano nel worker della geometria e nei test in Node.
 */

export type ParametriOmbra = NonNullable<ParametriParalume['pattern']['ombra']>;

/** Dove sta la lampada nella stanza (m), con le stesse misure della luce della scena. */
export interface ScenaOmbra {
  stanza: MisureStanza;
  /** Centro della lampadina nella stanza (come `centroLampadaM` di src/confronto/calcolaRisultati.ts). */
  centroLampadaM: Vec3;
  /** Rotazione della lampada attorno alla verticale (`stanza.lampada.rotazioneDeg`). */
  rotazioneDeg: number;
  /** Diametro della lampadina (`sizeMm.d` del database); null = non dichiarato. */
  diametroLampadinaMm: number | null;
}

export type AvvisoOmbra =
  | 'ombra_immagine_mancante'
  | 'ombra_margini'
  | 'ombra_fuori_parete'
  | 'ombra_nessun_foro'
  | 'ombra_penombra'
  | 'ombra_lampadina_sconosciuta'
  | 'ombra_ponti'
  | 'ombra_isole'
  | 'ombra_oltre_bordo';

export interface RisultatoOmbra {
  /** 1 = foro, 0 = parete piena (riga 0 = bordo alto della fascia). */
  maschera: MappaGrigi;
  /** 1 dove la maschera ha un ponte aggiunto (per evidenziarli nell'anteprima). */
  ponti: Uint8Array;
  numeroPonti: number;
  /** Isole lasciate senza ponte (con `ponti: false`). */
  isole: number;
  /** Larghezza della penombra sulla parete (mediana sulle celle che la vedono); null = non stimata. */
  penombraMm: number | null;
  /** Distanze mediane lungo i raggi che arrivano nell'immagine. */
  distanzaParalumeMm: number | null;
  distanzaPareteMm: number | null;
  /** Frazione della parte chiara dell'immagine che la penombra cambia (0–1). */
  dettagliPersi: number;
  avvisi: AvvisoOmbra[];
}

// ── Parametri (scelte di progetto, non dati tecnici) ─────────────────────────

/** Risoluzione della maschera: 4 pixel per mm, così la costola minima (0,8 mm) è di 3 pixel. */
export const PIXEL_PER_MM = 4;
/** Lato massimo della maschera (pixel). */
export const LATO_MASSIMO_MASCHERA = 2048;
/** Oltre questa frazione della parte chiara cambiata dalla penombra si avvisa. */
export const SOGLIA_DETTAGLI_PERSI = 0.1;
/** Sotto questo rapporto foro/parete l'ombra sulla parete si distingue poco. */
export const SOGLIA_CONTRASTO = 3;
/** Isole più piccole di un foro minimo (mm²): non si disegnano, diventano foro. */
export const AREA_ISOLA_MINIMA_MM2 = FORO_MINIMO_MM * FORO_MINIMO_MM;

export const PARAMETRI_OMBRA: Record<
  'soglia' | 'costolaMinimaMm' | 'larghezzaPontiMm',
  DefinizioneParametro
> = {
  soglia: {
    chiave: 'soglia',
    predefinito: 0.5,
    min: 0.05,
    max: 0.95,
    passo: 0.05,
    unita: 'rapporto',
  },
  costolaMinimaMm: {
    chiave: 'costolaMinimaMm',
    predefinito: 2 * LARGHEZZA_LINEA_MM,
    min: 2 * LARGHEZZA_LINEA_MM,
    max: 5,
    passo: 0.1,
    unita: 'mm',
  },
  larghezzaPontiMm: {
    chiave: 'larghezzaPontiMm',
    predefinito: 3 * LARGHEZZA_LINEA_MM,
    min: 2 * LARGHEZZA_LINEA_MM,
    max: 5,
    passo: 0.1,
    unita: 'mm',
  },
};

/** Larghezza dell'immagine sulla parete (m). */
export const LIMITI_LARGHEZZA_M = { predefinito: 1, min: 0.1, max: 10, passo: 0.05 } as const;

/** Parametri iniziali: immagine larga 1 m sulla parete scelta, centrata davanti alla lampada. */
export function ombraPredefinita(
  scena: Pick<ScenaOmbra, 'stanza' | 'centroLampadaM'>,
  parete: Parete = 'posteriore',
): ParametriOmbra {
  const s = sistemaParete(parete, scena.stanza.larghezzaM, scena.stanza.profonditaM);
  const [x, y, z] = scena.centroLampadaM;
  const u = (x - s.origine[0]) * s.direzione[0] + (y - s.origine[1]) * s.direzione[1];
  return {
    parete,
    centroM: { u: Math.min(Math.max(u, 0), s.lunghezza), v: Math.max(0, z) },
    larghezzaM: LIMITI_LARGHEZZA_M.predefinito,
    soglia: PARAMETRI_OMBRA.soglia.predefinito,
    immagineDataUrl: null,
    costolaMinimaMm: PARAMETRI_OMBRA.costolaMinimaMm.predefinito,
    ponti: true,
    larghezzaPontiMm: PARAMETRI_OMBRA.larghezzaPontiMm.predefinito,
  };
}

// ── 1. Superficie media della parete ─────────────────────────────────────────

export interface SuperficieMedia {
  /** Punto a metà spessore (mm, sistema del paralume): u lungo il giro, h 0 = base, 1 = bordo alto. */
  punto(u: number, h: number): Punto3;
  /** Giro della superficie esterna all'altezza h (la stessa misura dei fori del pattern). */
  perimetroMm(h: number): number;
}

/**
 * Superficie a metà spessore della parete, dalla stessa pipeline della geometria (profilo,
 * sezione, modificatori, spessore) alla qualità di stampa. In vase mode è la superficie esterna.
 */
export function superficieMedia(paralume: ParametriParalume): SuperficieMedia {
  const avvisi = new Set<CodiceAvviso>();
  const esterna = superficieEsterna(paralume, REGISTRI, QUALITA.stampa, avvisi);
  const interna =
    paralume.parete.modalita === 'spessore'
      ? superficieInterna(esterna, paralume.parete.spessoreMm, avvisi)
      : esterna;
  return {
    punto(u, h) {
      const e = puntoSullaGriglia(esterna, u, h);
      const i = puntoSullaGriglia(interna, u, h);
      return { x: (e.x + i.x) / 2, y: (e.y + i.y) / 2, z: (e.z + i.z) / 2 };
    },
    perimetroMm: perimetroGriglia(esterna),
  };
}

/** Punto sulla superficie media: u lungo il giro (0–1), v in altezza (0 = base, 1 = bordo alto). */
export function puntoSuperficie(paralume: ParametriParalume, u: number, v: number): Punto3 {
  return superficieMedia(paralume).punto(u, v);
}

// ── 2. Proiezione dalla lampadina alla parete ────────────────────────────────

export interface PuntoParete {
  /** Coordinate sulla parete (m): u da sinistra vista dall'interno, v dal pavimento. */
  u: number;
  v: number;
  /** Distanza lampadina → parete lungo il raggio (mm). */
  distanzaPareteMm: number;
  /** Distanza lampadina → punto del paralume (mm). */
  distanzaParalumeMm: number;
}

/**
 * Raggio dal centro della lampadina (sull'asse, a metà altezza del paralume, come la luce della
 * scena) attraverso il punto `p` del paralume, portato nella stanza con la rotazione della
 * lampada (antioraria vista dall'alto, come illuminamento.ts), fino al piano della parete. null se
 * il raggio va dall'altra parte o arriva su pavimento, soffitto o un'altra parete (la stanza è una
 * scatola convessa: se il punto sul piano cade fuori dalla parete, il raggio esce altrove).
 */
export function proiettaSullaParete(
  p: Punto3,
  altezzaParalumeMm: number,
  scena: ScenaOmbra,
  parete: Parete,
): PuntoParete | null {
  const dx = p.x;
  const dy = p.y;
  const dz = p.z - altezzaParalumeMm / 2;
  const lp = Math.hypot(dx, dy, dz);
  if (lp === 0) return null;
  const a = (scena.rotazioneDeg * Math.PI) / 180;
  const rx = Math.cos(a) * dx - Math.sin(a) * dy;
  const ry = Math.sin(a) * dx + Math.cos(a) * dy;
  const { stanza } = scena;
  const s = sistemaParete(parete, stanza.larghezzaM, stanza.profonditaM);
  const [cx, cy, cz] = scena.centroLampadaM;
  // Distanza della lampadina dal piano (verso l'interno è positiva) e avvicinamento per mm di raggio.
  const distanza = ((cx - s.origine[0]) * s.normale[0] + (cy - s.origine[1]) * s.normale[1]) * 1000;
  const verso = rx * s.normale[0] + ry * s.normale[1];
  if (distanza <= 0 || verso >= 0) return null;
  const t = -distanza / verso;
  const hx = cx + (rx * t) / 1000;
  const hy = cy + (ry * t) / 1000;
  const v = cz + (dz * t) / 1000;
  const u = (hx - s.origine[0]) * s.direzione[0] + (hy - s.origine[1]) * s.direzione[1];
  if (u < 0 || u > s.lunghezza || v < 0 || v > stanza.altezzaM) return null;
  return { u, v, distanzaPareteMm: t * lp, distanzaParalumeMm: lp };
}

/** Punti dei bordi (alto e basso) del paralume proiettati per controllare l'immagine. */
const CAMPIONI_BORDO = 128;

/**
 * Vero se una parte del rettangolo dell'immagine sta oltre la proiezione del bordo alto o basso del
 * paralume (compito 8.5b): lì la luce esce dall'apertura senza passare dalla parete, e nessun foro
 * può disegnarci un'ombra. Si proiettano i due bordi sulla parete: dentro la larghezza
 * dell'immagine, il bordo alto non deve cadere sotto il lato alto dell'immagine, né il bordo basso
 * sopra il lato basso. Se il raggio di un bordo non arriva sulla parete (va sul soffitto o sul
 * pavimento), da quella parte l'immagine è tutta dentro.
 */
export function oltreIlBordo(
  superficie: SuperficieMedia,
  altezzaParalumeMm: number,
  scena: ScenaOmbra,
  parete: Parete,
  sinistra: number,
  alto: number,
  larghezzaM: number,
  altezzaM: number,
): boolean {
  const basso = alto - altezzaM;
  for (let k = 0; k < CAMPIONI_BORDO; k++) {
    const u = (k + 0.5) / CAMPIONI_BORDO;
    for (const h of [0, 1]) {
      const sulla = proiettaSullaParete(superficie.punto(u, h), altezzaParalumeMm, scena, parete);
      if (!sulla || sulla.u < sinistra || sulla.u > sinistra + larghezzaM) continue;
      if (h === 1 ? sulla.v < alto : sulla.v > basso) return true;
    }
  }
  return false;
}

// ── 3. Penombra: sfocatura dell'immagine ────────────────────────────────────

/** Media mobile lungo le righe (orizzontale) o le colonne, con nero fuori dall'immagine. */
function mediaMobile(
  valori: Float32Array,
  l: number,
  a: number,
  raggio: number,
  orizzontale: boolean,
): Float32Array {
  const fuori = new Float32Array(valori.length);
  const lunghezza = orizzontale ? l : a;
  const linee = orizzontale ? a : l;
  const passo = orizzontale ? 1 : l;
  const finestra = 2 * raggio + 1;
  for (let k = 0; k < linee; k++) {
    const base = orizzontale ? k * l : k;
    let somma = 0;
    for (let i = 0; i <= Math.min(raggio, lunghezza - 1); i++)
      somma += valori[base + i * passo] ?? 0;
    for (let i = 0; i < lunghezza; i++) {
      fuori[base + i * passo] = somma / finestra;
      const entra = i + raggio + 1;
      const esce = i - raggio;
      if (entra < lunghezza) somma += valori[base + entra * passo] ?? 0;
      if (esce >= 0) somma -= valori[base + esce * passo] ?? 0;
    }
  }
  return fuori;
}

/**
 * Sfocatura di larghezza `larghezzaPx`: tre medie mobili per direzione (quasi una gaussiana) con
 * la stessa varianza di una media mobile larga `larghezzaPx`, cioè di una rampa di quella
 * larghezza su un bordo dritto. Fuori dall'immagine la parete è al buio.
 */
export function sfoca(mappa: MappaGrigi, larghezzaPx: number): MappaGrigi {
  const raggio = Math.round((larghezzaPx / Math.sqrt(3) - 1) / 2);
  if (!(raggio >= 1)) return mappa;
  let v = mappa.valori;
  for (let k = 0; k < 3; k++) v = mediaMobile(v, mappa.larghezza, mappa.altezza, raggio, true);
  for (let k = 0; k < 3; k++) v = mediaMobile(v, mappa.larghezza, mappa.altezza, raggio, false);
  return { larghezza: mappa.larghezza, altezza: mappa.altezza, valori: v };
}

/** Lettura bilineare senza ripetizione; fuori dall'immagine 0 (buio). x, y in pixel. */
function leggi(m: MappaGrigi, x: number, y: number): number {
  const { larghezza: l, altezza: a, valori } = m;
  if (x < 0 || y < 0 || x > l || y > a) return 0;
  const fx = Math.min(Math.max(x - 0.5, 0), l - 1);
  const fy = Math.min(Math.max(y - 0.5, 0), a - 1);
  const x0 = Math.min(Math.floor(fx), l - 1);
  const y0 = Math.min(Math.floor(fy), a - 1);
  const x1 = Math.min(x0 + 1, l - 1);
  const y1 = Math.min(y0 + 1, a - 1);
  const tx = fx - x0;
  const ty = fy - y0;
  const at = (c: number, r: number) => valori[r * l + c] ?? 0;
  return (
    (at(x0, y0) * (1 - tx) + at(x1, y0) * tx) * (1 - ty) +
    (at(x0, y1) * (1 - tx) + at(x1, y1) * tx) * ty
  );
}

// ── 4. Morfologia sulla maschera ────────────────────────────────────────────

/**
 * Misure della maschera: `sx[r]` mm per pixel lungo il giro alla riga r (cambia con il raggio del
 * profilo), `sy` mm per pixel in altezza. Le colonne si richiudono (cucitura u = 0/1); sopra e
 * sotto la maschera ci sono i margini pieni del pattern.
 */
export interface MetricaMaschera {
  larghezza: number;
  altezza: number;
  sx: Float64Array;
  sy: number;
}

/**
 * Dilatazione con un disco di raggio `raggioMm` (in mm veri, quindi un'ellisse in pixel). `fuori`
 * = valore delle righe oltre i bordi (1 per la parete piena: i margini).
 */
export function dilata(
  m: Uint8Array,
  met: MetricaMaschera,
  raggioMm: number,
  fuori: 0 | 1,
): Uint8Array {
  const { larghezza: L, altezza: A, sx, sy } = met;
  const ry = Math.floor(raggioMm / sy);
  const risultato = new Uint8Array(m.length);
  for (let r = 0; r < A; r++) {
    const sxr = sx[r] ?? 1;
    const offset: [number, number][] = [];
    const rx = Math.floor(raggioMm / sxr);
    for (let dy = -ry; dy <= ry; dy++) {
      for (let dx = -rx; dx <= rx; dx++) {
        if ((dx * sxr) ** 2 + (dy * sy) ** 2 <= raggioMm ** 2 + 1e-9) offset.push([dx, dy]);
      }
    }
    for (let c = 0; c < L; c++) {
      let acceso = 0;
      for (const [dx, dy] of offset) {
        const rr = r + dy;
        if (rr < 0 || rr >= A) {
          if (fuori) {
            acceso = 1;
            break;
          }
          continue;
        }
        if (m[rr * L + ((((c + dx) % L) + L) % L)]) {
          acceso = 1;
          break;
        }
      }
      risultato[r * L + c] = acceso;
    }
  }
  return risultato;
}

const negato = (m: Uint8Array) => m.map((v) => (v ? 0 : 1));
const oppure = (a: Uint8Array, b: Uint8Array) => a.map((v, k) => (v || b[k] ? 1 : 0));

export function erodi(m: Uint8Array, met: MetricaMaschera, raggioMm: number, fuori: 0 | 1) {
  return negato(dilata(negato(m), met, raggioMm, fuori ? 0 : 1));
}

/** Apertura: toglie le parti più strette di 2 · raggio. */
export function apri(m: Uint8Array, met: MetricaMaschera, raggioMm: number, fuori: 0 | 1) {
  return dilata(erodi(m, met, raggioMm, fuori), met, raggioMm, fuori);
}

/**
 * Componenti connesse della parete piena (4 vicini: due pixel che si toccano solo in diagonale non
 * reggono), con la cucitura continua. Etichetta 0 = parete collegata ai margini (in alto o in
 * basso); 1…n = isole; −1 = foro.
 */
export function componentiParete(
  luce: Uint8Array,
  met: MetricaMaschera,
): { etichette: Int32Array; isole: number; areeMm2: number[] } {
  const { larghezza: L, altezza: A, sx, sy } = met;
  const etichette = new Int32Array(luce.length).fill(-2);
  const areeMm2: number[] = [0];
  const coda = new Int32Array(luce.length);
  let isole = 0;
  const visita = (inizio: number, etichetta: number) => {
    let testa = 0;
    let fine = 0;
    coda[fine++] = inizio;
    etichette[inizio] = etichetta;
    let area = 0;
    while (testa < fine) {
      const p = coda[testa++] ?? 0;
      const r = Math.floor(p / L);
      const c = p - r * L;
      area += (sx[r] ?? 0) * sy;
      const vicini = [
        r * L + ((c + 1) % L),
        r * L + ((c - 1 + L) % L),
        r > 0 ? p - L : -1,
        r < A - 1 ? p + L : -1,
      ];
      for (const q of vicini) {
        if (q >= 0 && !luce[q] && etichette[q] === -2) {
          etichette[q] = etichetta;
          coda[fine++] = q;
        }
      }
    }
    return area;
  };
  // Prima la parete che tocca i margini, poi le isole.
  for (let c = 0; c < L; c++) {
    for (const p of [c, (A - 1) * L + c]) {
      if (!luce[p] && etichette[p] === -2) areeMm2[0] = (areeMm2[0] ?? 0) + visita(p, 0);
    }
  }
  for (let p = 0; p < luce.length; p++) {
    if (luce[p]) etichette[p] = -1;
    else if (etichette[p] === -2) {
      isole++;
      areeMm2.push(visita(p, isole));
    }
  }
  return { etichette, isole, areeMm2 };
}

/** Coda con priorità minima (heap binario) per Dijkstra. */
class Coda {
  private chiavi: number[] = [];
  private valori: number[] = [];
  get vuota() {
    return this.chiavi.length === 0;
  }
  metti(chiave: number, valore: number) {
    const { chiavi, valori } = this;
    let i = chiavi.length;
    chiavi.push(chiave);
    valori.push(valore);
    while (i > 0) {
      const g = (i - 1) >> 1;
      if ((chiavi[g] ?? 0) <= chiave) break;
      chiavi[i] = chiavi[g] ?? 0;
      valori[i] = valori[g] ?? 0;
      i = g;
    }
    chiavi[i] = chiave;
    valori[i] = valore;
  }
  togli(): [number, number] {
    const { chiavi, valori } = this;
    const primo: [number, number] = [chiavi[0] ?? 0, valori[0] ?? 0];
    const k = chiavi.pop() ?? 0;
    const v = valori.pop() ?? 0;
    const n = chiavi.length;
    if (n > 0) {
      let i = 0;
      for (;;) {
        const a = 2 * i + 1;
        const b = a + 1;
        let m = i;
        let km = k;
        if (a < n && (chiavi[a] ?? 0) < km) {
          m = a;
          km = chiavi[a] ?? 0;
        }
        if (b < n && (chiavi[b] ?? 0) < km) m = b;
        if (m === i) break;
        chiavi[i] = chiavi[m] ?? 0;
        valori[i] = valori[m] ?? 0;
        i = m;
      }
      chiavi[i] = k;
      valori[i] = v;
    }
    return primo;
  }
}

/**
 * Ponti per le isole: distanze (in mm veri) dalla parete più vicina attraverso i fori, da tutte le
 * componenti insieme (Dijkstra, 8 vicini); poi, tra due componenti, il collegamento più corto
 * passa per la coppia di pixel vicini con etichette diverse e somma delle distanze minima. Un
 * albero minimo (Kruskal) sceglie i collegamenti che uniscono ogni isola al resto della parete
 * con la lunghezza totale più piccola: un ponte per isola. Restituisce i pixel dei percorsi.
 */
function percorsiPonti(
  luce: Uint8Array,
  met: MetricaMaschera,
  etichette: Int32Array,
  isole: number,
): { pixel: Uint8Array; numero: number } {
  const { larghezza: L, altezza: A, sx, sy } = met;
  const n = luce.length;
  const distanza = new Float64Array(n).fill(Infinity);
  const etichetta = new Int32Array(n).fill(-1);
  const genitore = new Int32Array(n).fill(-1);
  const coda = new Coda();
  for (let p = 0; p < n; p++) {
    const e = etichette[p] ?? -1;
    if (e >= 0) {
      distanza[p] = 0;
      etichetta[p] = e;
      coda.metti(0, p);
    } else {
      // Un foro nella prima o nell'ultima riga tocca il margine pieno.
      const r = Math.floor(p / L);
      if (r === 0 || r === A - 1) {
        distanza[p] = sy / 2;
        etichetta[p] = 0;
        coda.metti(sy / 2, p);
      }
    }
  }
  const passo = (r: number, rr: number, dx: number, dy: number) =>
    Math.hypot(dx * (((sx[r] ?? 0) + (sx[rr] ?? 0)) / 2), dy * sy);
  const vicini = (p: number, f: (q: number, costo: number) => void) => {
    const r = Math.floor(p / L);
    const c = p - r * L;
    for (let dy = -1; dy <= 1; dy++) {
      const rr = r + dy;
      if (rr < 0 || rr >= A) continue;
      for (let dx = -1; dx <= 1; dx++) {
        if (dx === 0 && dy === 0) continue;
        f(rr * L + ((((c + dx) % L) + L) % L), passo(r, rr, dx, dy));
      }
    }
  };
  while (!coda.vuota) {
    const [d, p] = coda.togli();
    if (d > (distanza[p] ?? 0)) continue;
    vicini(p, (q, costo) => {
      if (!luce[q]) return;
      const nd = d + costo;
      if (nd < (distanza[q] ?? Infinity)) {
        distanza[q] = nd;
        etichetta[q] = etichetta[p] ?? -1;
        genitore[q] = p;
        coda.metti(nd, q);
      }
    });
  }
  // Collegamento più corto per ogni coppia di componenti.
  const migliori = new Map<number, { costo: number; a: number; b: number; p: number; q: number }>();
  for (let p = 0; p < n; p++) {
    const ep = etichetta[p] ?? -1;
    if (ep < 0) continue;
    vicini(p, (q, costo) => {
      const eq = etichetta[q] ?? -1;
      if (eq < 0 || eq <= ep) return;
      const totale = (distanza[p] ?? 0) + (distanza[q] ?? 0) + costo;
      const chiave = ep * (isole + 1) + eq;
      const prima = migliori.get(chiave);
      if (!prima || totale < prima.costo)
        migliori.set(chiave, { costo: totale, a: ep, b: eq, p, q });
    });
  }
  const padre = Array.from({ length: isole + 1 }, (_, k) => k);
  const radice = (k: number): number => {
    while (padre[k] !== k) {
      const g = padre[k] ?? k;
      padre[k] = padre[g] ?? g;
      k = g;
    }
    return k;
  };
  const pixel = new Uint8Array(n);
  const segna = (inizio: number) => {
    for (let x = inizio; x >= 0; x = genitore[x] ?? -1) {
      if (luce[x]) pixel[x] = 1;
    }
  };
  let numero = 0;
  for (const l of [...migliori.values()].sort((x, y) => x.costo - y.costo)) {
    const ra = radice(l.a);
    const rb = radice(l.b);
    if (ra === rb) continue;
    padre[ra] = rb;
    numero++;
    segna(l.p);
    segna(l.q);
  }
  return { pixel, numero };
}

// ── Maschera completa ────────────────────────────────────────────────────────

/** Mediana (array modificato). */
function mediana(valori: number[]): number | null {
  if (valori.length === 0) return null;
  valori.sort((a, b) => a - b);
  return valori[Math.floor(valori.length / 2)] ?? null;
}

/**
 * Maschera dei fori del paralume per l'ombra `ombra` dell'immagine `bersaglio` (MappaGrigi, riga 0
 * in alto, chiaro = luce). Passi (docs/fisica.md, sezione 16): proiezione inversa di ogni cella,
 * immagine sfocata dalla penombra, soglia, costole sottili ingrossate, fori piccoli tolti, isole
 * piccole tolte, ponti per le altre, di nuovo fori piccoli tolti.
 */
export function ricreaOmbra(
  paralume: ParametriParalume,
  scena: ScenaOmbra,
  ombra: ParametriOmbra,
  bersaglio: MappaGrigi | null,
): RisultatoOmbra {
  const avvisi = new Set<AvvisoOmbra>();
  const H = paralume.altezzaMm;
  const valoriPattern = risolviParametri(patternImmagine.parametri, paralume.pattern.parametri);
  const m = valoriPattern[margine.chiave] ?? margine.predefinito;
  const fascia = H - 2 * m;
  const vuoto = (larghezza: number, altezza: number): RisultatoOmbra => ({
    maschera: { larghezza, altezza, valori: new Float32Array(larghezza * altezza) },
    ponti: new Uint8Array(larghezza * altezza),
    numeroPonti: 0,
    isole: 0,
    penombraMm: null,
    distanzaParalumeMm: null,
    distanzaPareteMm: null,
    dettagliPersi: 0,
    avvisi: [...avvisi],
  });
  if (!(fascia > 0)) {
    avvisi.add('ombra_margini');
    return vuoto(8, 1);
  }
  const superficie = superficieMedia(paralume);
  let perimetroMassimo = 0;
  for (let k = 0; k <= 32; k++) {
    perimetroMassimo = Math.max(perimetroMassimo, superficie.perimetroMm(k / 32));
  }
  const scala = Math.min(
    PIXEL_PER_MM,
    LATO_MASSIMO_MASCHERA / perimetroMassimo,
    LATO_MASSIMO_MASCHERA / fascia,
  );
  const L = Math.max(16, Math.round(perimetroMassimo * scala));
  const A = Math.max(4, Math.round(fascia * scala));
  if (!bersaglio) {
    avvisi.add('ombra_immagine_mancante');
    avvisi.add('ombra_nessun_foro');
    return vuoto(L, A);
  }
  const altezzaRiga = (r: number) => (m + (1 - (r + 0.5) / A) * fascia) / H;
  const met: MetricaMaschera = {
    larghezza: L,
    altezza: A,
    sx: Float64Array.from({ length: A }, (_, r) => superficie.perimetroMm(altezzaRiga(r)) / L),
    sy: fascia / A,
  };

  // Rettangolo dell'immagine sulla parete (m).
  const larghezzaM = ombra.larghezzaM;
  const altezzaM = (larghezzaM * bersaglio.altezza) / bersaglio.larghezza;
  const sinistra = ombra.centroM.u - larghezzaM / 2;
  const alto = ombra.centroM.v + altezzaM / 2;

  // 2. Proiezione inversa: per ogni cella, dove cade sull'immagine (in pixel); NaN = parete piena.
  const xImg = new Float32Array(L * A).fill(Number.NaN);
  const yImg = new Float32Array(L * A).fill(Number.NaN);
  const penombre: number[] = [];
  const distanzeParalume: number[] = [];
  const distanzePareti: number[] = [];
  for (let r = 0; r < A; r++) {
    const h = altezzaRiga(r);
    for (let c = 0; c < L; c++) {
      const punto = superficie.punto((c + 0.5) / L, h);
      const sulla = proiettaSullaParete(punto, H, scena, ombra.parete);
      if (!sulla) continue;
      const x = ((sulla.u - sinistra) / larghezzaM) * bersaglio.larghezza;
      const y = ((alto - sulla.v) / altezzaM) * bersaglio.altezza;
      if (x < 0 || y < 0 || x > bersaglio.larghezza || y > bersaglio.altezza) continue;
      xImg[r * L + c] = x;
      yImg[r * L + c] = y;
      distanzeParalume.push(sulla.distanzaParalumeMm);
      distanzePareti.push(sulla.distanzaPareteMm);
      if (scena.diametroLampadinaMm !== null) {
        penombre.push(
          larghezzaPenombraMm(
            scena.diametroLampadinaMm,
            sulla.distanzaPareteMm,
            sulla.distanzaParalumeMm,
          ),
        );
      }
    }
  }
  if (distanzeParalume.length === 0) avvisi.add('ombra_fuori_parete');
  if (oltreIlBordo(superficie, H, scena, ombra.parete, sinistra, alto, larghezzaM, altezzaM))
    avvisi.add('ombra_oltre_bordo');

  // 3. Penombra: l'immagine si sfoca della larghezza della penombra prima di campionarla.
  if (scena.diametroLampadinaMm === null) avvisi.add('ombra_lampadina_sconosciuta');
  const penombraMm = mediana(penombre);
  const pixelPerMm = bersaglio.larghezza / (larghezzaM * 1000);
  const sfocata = penombraMm ? sfoca(bersaglio, penombraMm * pixelPerMm) : bersaglio;
  let chiari = 0;
  let cambiati = 0;
  for (let k = 0; k < bersaglio.valori.length; k++) {
    const prima = (bersaglio.valori[k] ?? 0) >= ombra.soglia;
    const dopo = (sfocata.valori[k] ?? 0) >= ombra.soglia;
    if (prima) chiari++;
    if (prima !== dopo) cambiati++;
  }
  const dettagliPersi = chiari > 0 ? cambiati / chiari : 0;
  if (dettagliPersi > SOGLIA_DETTAGLI_PERSI) avvisi.add('ombra_penombra');

  // Soglia: chiaro = foro.
  let luce: Uint8Array = new Uint8Array(L * A);
  for (let k = 0; k < luce.length; k++) {
    const x = xImg[k] ?? Number.NaN;
    if (!Number.isNaN(x) && leggi(sfocata, x, yImg[k] ?? 0) >= ombra.soglia) luce[k] = 1;
  }

  // 4. Stampabilità. Costole più sottili del minimo: le parti di parete che un'apertura con il
  // disco della costola toglierebbe si ingrossano di mezza costola per lato.
  const costola = Math.max(ombra.costolaMinimaMm, PARAMETRI_OMBRA.costolaMinimaMm.min);
  const parete = negato(luce);
  const pareteLarga = apri(parete, met, costola / 2, 1);
  const sottili = parete.map((v, k) => (v && !pareteLarga[k] ? 1 : 0));
  luce = negato(oppure(parete, dilata(sottili, met, costola / 2, 0)));
  // Fori più piccoli del minimo tolti.
  luce = apri(luce, met, FORO_MINIMO_MM / 2, 0);

  // Isole: le più piccole di un foro minimo diventano foro, le altre si collegano con un ponte.
  let componenti = componentiParete(luce, met);
  let piccole = 0;
  for (let p = 0; p < luce.length; p++) {
    const e = componenti.etichette[p] ?? -1;
    if (e > 0 && (componenti.areeMm2[e] ?? 0) < AREA_ISOLA_MINIMA_MM2) {
      luce[p] = 1;
      piccole++;
    }
  }
  if (piccole > 0) componenti = componentiParete(luce, met);
  let ponti: Uint8Array = new Uint8Array(L * A);
  let numeroPonti = 0;
  let isole = 0;
  if (componenti.isole > 0) {
    if (ombra.ponti) {
      const percorsi = percorsiPonti(luce, met, componenti.etichette, componenti.isole);
      const larghezzaPonti = Math.max(ombra.larghezzaPontiMm, PARAMETRI_OMBRA.larghezzaPontiMm.min);
      ponti = dilata(percorsi.pixel, met, larghezzaPonti / 2, 0).map((v, k) =>
        v && luce[k] ? 1 : 0,
      );
      numeroPonti = percorsi.numero;
      luce = luce.map((v, k) => (v && !ponti[k] ? 1 : 0));
      // I ponti possono lasciare ritagli di foro troppo piccoli.
      luce = apri(luce, met, FORO_MINIMO_MM / 2, 0);
      ponti = ponti.map((v, k) => (v && !luce[k] ? 1 : 0));
      if (numeroPonti > 0) avvisi.add('ombra_ponti');
    } else {
      isole = componenti.isole;
      avvisi.add('ombra_isole');
    }
  }

  const valori = Float32Array.from(luce);
  if (!valori.some((v) => v > 0)) avvisi.add('ombra_nessun_foro');
  return {
    maschera: { larghezza: L, altezza: A, valori },
    ponti,
    numeroPonti,
    isole,
    penombraMm,
    distanzaParalumeMm: mediana(distanzeParalume),
    distanzaPareteMm: mediana(distanzePareti),
    dettagliPersi,
    avvisi: [...avvisi],
  };
}

// ── 5. Contrasto atteso ──────────────────────────────────────────────────────

/**
 * Trasmissione diretta della parete piena a incidenza normale, pesata con le quote dei lumen per
 * banda (`quotaLumenPerBanda` della lampadina): la luce che la parete lascia passare dove non c'è
 * un foro. Usa il bilancio della parete della fisica (Fresnel + Kubelka-Munk), in sola lettura.
 */
export function trasmissioneParete(
  materiale: MaterialeParete,
  spessoreMm: number,
  quoteBande: readonly number[],
): number {
  let somma = 0;
  let pesi = 0;
  for (let b = 0; b < N_BANDE; b++) {
    const q = quoteBande[b] ?? 0;
    somma +=
      q *
      bilancioParete(
        materiale.indiceRifrazione,
        materiale.alphaPerMm[b] ?? 0,
        spessoreMm,
        0,
        materiale.riflettanzaInfinita[b] ?? 0,
      ).trasmessa;
    pesi += q;
  }
  return pesi > 0 ? somma / pesi : 0;
}

/**
 * Contrasto atteso sulla parete della stanza: luce dove c'è un foro (la lampadina nuda) divisa
 * per la luce dove c'è parete piena (trasmissione T). I rimbalzi dentro il paralume e nella stanza
 * aggiungono luce uniforme e lo abbassano ancora: è un limite superiore.
 */
export function contrastoAtteso(trasmissione: number): number {
  return trasmissione > 0 ? 1 / trasmissione : Number.POSITIVE_INFINITY;
}

export const contrastoBasso = (contrasto: number) => contrasto < SOGLIA_CONTRASTO;

// ── 6. Confronto con l'ombra simulata ────────────────────────────────────────

/**
 * Ombra simulata sul rettangolo dell'immagine: per ogni pixel, il valore della cubemap del gobo
 * (src/physics/gobo.ts) nella direzione lampadina → punto, portata nel sistema del paralume (si
 * toglie la rotazione della lampada), con le bande pesate da `quoteBande` (uniformi se mancano).
 * È l'intensità rispetto alla lampadina nuda: l'inverso del quadrato e l'inclinazione sulla parete
 * non ci sono, così si confronta solo il disegno. Fuori dalla parete 0.
 */
export function ombraSimulata(
  mappa: MappaTrasmissione,
  scena: ScenaOmbra,
  ombra: Pick<ParametriOmbra, 'parete' | 'centroM' | 'larghezzaM'>,
  larghezza: number,
  altezza: number,
  quoteBande: readonly number[] = new Array<number>(N_BANDE).fill(1 / N_BANDE),
): MappaGrigi {
  const { stanza } = scena;
  const s = sistemaParete(ombra.parete, stanza.larghezzaM, stanza.profonditaM);
  const altezzaM = (ombra.larghezzaM * altezza) / larghezza;
  const a = (-scena.rotazioneDeg * Math.PI) / 180;
  const [cx, cy, cz] = scena.centroLampadaM;
  const valori = new Float32Array(larghezza * altezza);
  for (let y = 0; y < altezza; y++) {
    const v = ombra.centroM.v + altezzaM / 2 - ((y + 0.5) / altezza) * altezzaM;
    for (let x = 0; x < larghezza; x++) {
      const u = ombra.centroM.u - ombra.larghezzaM / 2 + ((x + 0.5) / larghezza) * ombra.larghezzaM;
      if (u < 0 || u > s.lunghezza || v < 0 || v > stanza.altezzaM) continue;
      const dx = s.origine[0] + s.direzione[0] * u - cx;
      const dy = s.origine[1] + s.direzione[1] * u - cy;
      const d: Vec3 = [
        Math.cos(a) * dx - Math.sin(a) * dy,
        Math.sin(a) * dx + Math.cos(a) * dy,
        v - cz,
      ];
      const t = texelDaDirezione(d, mappa.lato);
      const base = ((t.faccia * mappa.lato + t.riga) * mappa.lato + t.colonna) * N_BANDE;
      let somma = 0;
      for (let b = 0; b < N_BANDE; b++)
        somma += (quoteBande[b] ?? 0) * (mappa.bande[base + b] ?? 0);
      valori[y * larghezza + x] = somma;
    }
  }
  return { larghezza, altezza, valori };
}

/** Lato delle immagini ridotte del confronto. */
export const LATO_CONFRONTO = 32;

/** Immagine ridotta a lato × lato: media di 4 × 4 letture bilineari per cella. */
function riduci(m: MappaGrigi, lato: number): Float64Array {
  const fuori = new Float64Array(lato * lato);
  const N = 4;
  for (let r = 0; r < lato; r++) {
    for (let c = 0; c < lato; c++) {
      let somma = 0;
      for (let i = 0; i < N; i++) {
        for (let j = 0; j < N; j++) {
          const x = ((c + (j + 0.5) / N) / lato) * m.larghezza;
          const y = ((r + (i + 0.5) / N) / lato) * m.altezza;
          somma += leggi(m, x, y);
        }
      }
      fuori[r * lato + c] = somma / (N * N);
    }
  }
  return fuori;
}

/**
 * Somiglianza tra l'immagine bersaglio e l'ombra simulata, entrambe sul rettangolo della parete:
 * correlazione di Pearson sulle immagini ridotte a LATO_CONFRONTO × LATO_CONFRONTO, cioè con media
 * 0 e varianza 1 (la luminosità totale e il contrasto non contano, conta il disegno). 0–1: sotto
 * zero (disegni opposti) vale 0; un'immagine uniforme dà 0. Indicativa.
 */
export function confrontaOmbra(bersaglio: MappaGrigi, simulata: MappaGrigi): number {
  const a = riduci(bersaglio, LATO_CONFRONTO);
  const b = riduci(simulata, LATO_CONFRONTO);
  const n = a.length;
  const ma = a.reduce((s, v) => s + v, 0) / n;
  const mb = b.reduce((s, v) => s + v, 0) / n;
  let ab = 0;
  let aa = 0;
  let bb = 0;
  for (let k = 0; k < n; k++) {
    const da = (a[k] ?? 0) - ma;
    const db = (b[k] ?? 0) - mb;
    ab += da * db;
    aa += da * da;
    bb += db * db;
  }
  if (aa < 1e-12 || bb < 1e-12) return 0;
  return Math.max(0, ab / Math.sqrt(aa * bb));
}

/**
 * Contrasto misurato sull'ombra simulata: luce media dove il bersaglio è chiaro divisa per quella
 * dove è scuro. Con i rimbalzi della cubemap, quindi più vicino al vero di `contrastoAtteso`.
 */
export function contrastoSimulato(
  bersaglio: MappaGrigi,
  simulata: MappaGrigi,
  soglia: number,
): number | null {
  const a = riduci(bersaglio, LATO_CONFRONTO);
  const b = riduci(simulata, LATO_CONFRONTO);
  let chiaro = 0;
  let nChiaro = 0;
  let scuro = 0;
  let nScuro = 0;
  a.forEach((v, k) => {
    if (v >= soglia) {
      chiaro += b[k] ?? 0;
      nChiaro++;
    } else {
      scuro += b[k] ?? 0;
      nScuro++;
    }
  });
  if (nChiaro === 0 || nScuro === 0) return null;
  const mediaScuro = scuro / nScuro;
  return mediaScuro > 0 ? chiaro / nChiaro / mediaScuro : Number.POSITIVE_INFINITY;
}
