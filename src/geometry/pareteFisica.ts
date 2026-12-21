import type { PianoCrociera } from './attacco.ts';
import { perimetroGriglia } from './fori.ts';
import { punto, type Griglia } from './superficie.ts';
import type { Foro, PareteFisica, Punto3 } from './tipi.ts';

/**
 * Parete fisica del paralume per il calcolo della luce (src/physics/paralume.ts e gobo.ts): la
 * superficie vista dalla lampadina, a triangoli, con lo spessore di ogni triangolo e i fori.
 * Spiegazione: docs/fisica.md, «Parete fisica: fori, rilievo e attacco».
 *
 * - **Fori del pattern**: ogni triangolo della griglia si ritaglia lungo il contorno dei fori, che
 *   sulla griglia (coordinate s = indice del punto lungo il giro, t = indice dell'anello) sono
 *   poligoni convessi. I pezzi dentro un foro sono `aperti`. Il ritaglio è esatto: l'area aperta
 *   è quella dei fori portata sulla superficie interna.
 * - **Rilievo**: lo spessore di ogni triangolo è quello della parete nel suo baricentro,
 *   interpolato dai punti della griglia e arrotondato a `PASSO_SPESSORE_MM`.
 * - **Attacco**: la crociera è un disco piano sull'anello basso (o alto) della parete, attaccato ai
 *   suoi punti: mozzo e razze sono pieni, il foro centrale e gli spazi tra le razze sono aperti.
 *   Così l'anello non è più un bordo libero e la bocca coperta dalla crociera non conta due volte.
 *
 * Per il conteggio delle bocche (bordi liberi) i triangoli condividono i vertici con coordinate
 * identiche e sono orientati come la griglia. Il ritaglio lascia vertici a T lungo i bordi dei
 * pezzi: sono allineati, quindi le «bocche» che formano hanno area zero.
 */

/** Spessore arrotondato a 0,01 mm: il calcolo della luce lo riusa per ogni triangolo uguale. */
export const PASSO_SPESSORE_MM = 0.01;
/** Lati dei poligoni che approssimano mozzo e foro della crociera. */
const LATI_CERCHIO = 64;
/** Tolleranza nelle coordinate della griglia (1 = un passo della griglia). */
const EPS = 1e-12;

type Poligono = number[]; // x0, y0, x1, y1, …

interface Forma {
  /** Poligono convesso (in qualsiasi verso). */
  punti: Poligono;
  /** Il pezzo che cade dentro diventa aperto (true) o pieno (false). */
  aperto: boolean;
}

interface Pezzo {
  punti: Poligono;
  aperto: boolean;
}

const areaConSegno = (p: Poligono): number => {
  let a = 0;
  const n = p.length / 2;
  for (let k = 0; k < n; k++) {
    const q = ((k + 1) % n) * 2;
    a += (p[k * 2] ?? 0) * (p[q + 1] ?? 0) - (p[q] ?? 0) * (p[k * 2 + 1] ?? 0);
  }
  return a / 2;
};

/**
 * Divide il poligono convesso con la retta A → B: [parte a sinistra, parte a destra] (Sutherland–
 * Hodgman, le due metà insieme). I punti sulla retta vanno in entrambe. Il punto d'incrocio si
 * calcola sempre dallo stesso estremo, così due triangoli vicini ottengono lo stesso punto.
 */
function dividi(p: Poligono, ax: number, ay: number, bx: number, by: number): [Poligono, Poligono] {
  const sinistra: Poligono = [];
  const destra: Poligono = [];
  const n = p.length / 2;
  const lato = (x: number, y: number) => {
    const v = (bx - ax) * (y - ay) - (by - ay) * (x - ax);
    return Math.abs(v) < EPS ? 0 : v;
  };
  for (let k = 0; k < n; k++) {
    const px = p[k * 2] ?? 0;
    const py = p[k * 2 + 1] ?? 0;
    const q = ((k + 1) % n) * 2;
    const qx = p[q] ?? 0;
    const qy = p[q + 1] ?? 0;
    const vp = lato(px, py);
    const vq = lato(qx, qy);
    if (vp >= 0) sinistra.push(px, py);
    if (vp <= 0) destra.push(px, py);
    if ((vp > 0 && vq < 0) || (vp < 0 && vq > 0)) {
      const primoP = px < qx || (px === qx && py < qy);
      const [x0, y0, v0, x1, y1, v1] = primoP ? [px, py, vp, qx, qy, vq] : [qx, qy, vq, px, py, vp];
      const tau = v0 / (v0 - v1);
      const x = x0 + (x1 - x0) * tau;
      const y = y0 + (y1 - y0) * tau;
      sinistra.push(x, y);
      destra.push(x, y);
    }
  }
  return [sinistra, destra];
}

const valido = (p: Poligono) => p.length >= 6 && Math.abs(areaConSegno(p)) > EPS;

/**
 * Applica una forma a un pezzo: la parte dentro prende l'etichetta della forma, il resto (pezzi
 * convessi, uno per lato della forma) tiene la sua. Un pezzo che non tocca la forma resta intero.
 */
function applica(pezzo: Pezzo, forma: Forma): Pezzo[] {
  if (pezzo.aperto === forma.aperto) return [pezzo];
  const f = forma.punti;
  const n = f.length / 2;
  const antiorario = areaConSegno(f) > 0;
  let dentro = pezzo.punti;
  const fuori: Pezzo[] = [];
  for (let k = 0; k < n; k++) {
    const q = ((k + 1) % n) * 2;
    const [ax, ay, bx, by] = antiorario
      ? [f[k * 2] ?? 0, f[k * 2 + 1] ?? 0, f[q] ?? 0, f[q + 1] ?? 0]
      : [f[q] ?? 0, f[q + 1] ?? 0, f[k * 2] ?? 0, f[k * 2 + 1] ?? 0];
    const [sinistra, destra] = dividi(dentro, ax, ay, bx, by);
    if (valido(destra)) fuori.push({ punti: destra, aperto: pezzo.aperto });
    dentro = sinistra;
    if (!valido(dentro)) return [pezzo];
  }
  return [{ punti: dentro, aperto: forma.aperto }, ...fuori];
}

function rettangolo(minX: number, maxX: number, minY: number, maxY: number): Poligono {
  return [minX, minY, maxX, minY, maxX, maxY, minX, maxY];
}

const intersecano = (a: Poligono, b: Poligono) => {
  const box = (p: Poligono) => {
    let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity];
    for (let k = 0; k < p.length; k += 2) {
      x0 = Math.min(x0, p[k] ?? 0);
      x1 = Math.max(x1, p[k] ?? 0);
      y0 = Math.min(y0, p[k + 1] ?? 0);
      y1 = Math.max(y1, p[k + 1] ?? 0);
    }
    return [x0, y0, x1, y1] as const;
  };
  const [ax0, ay0, ax1, ay1] = box(a);
  const [bx0, by0, bx1, by1] = box(b);
  return ax0 < bx1 && bx0 < ax1 && ay0 < by1 && by0 < ay1;
};

/** Raccoglie i triangoli della parete fisica. */
class Costruttore {
  readonly posizioni: number[] = [];
  readonly spessori: number[] = [];
  readonly aperti: number[] = [];

  /** Triangola a ventaglio i pezzi (convessi) e li aggiunge, con la mappa coordinate → 3D. */
  aggiungi(
    pezzi: readonly Pezzo[],
    mappa: (x: number, y: number) => Punto3,
    spessore: (x: number, y: number) => number,
  ): void {
    for (const { punti: p, aperto } of pezzi) {
      const n = p.length / 2;
      const v = Array.from({ length: n }, (_, k) => mappa(p[k * 2] ?? 0, p[k * 2 + 1] ?? 0));
      for (let k = 1; k < n - 1; k++) {
        const tri = [0, k, k + 1];
        const area = areaConSegno(tri.flatMap((i) => [p[i * 2] ?? 0, p[i * 2 + 1] ?? 0]));
        if (Math.abs(area) <= EPS) continue;
        for (const i of tri) {
          const q = v[i] as Punto3;
          this.posizioni.push(q.x, q.y, q.z);
        }
        const cx = tri.reduce((s, i) => s + (p[i * 2] ?? 0), 0) / 3;
        const cy = tri.reduce((s, i) => s + (p[i * 2 + 1] ?? 0), 0) / 3;
        this.spessori.push(
          Math.max(
            PASSO_SPESSORE_MM,
            Math.round(spessore(cx, cy) / PASSO_SPESSORE_MM) * PASSO_SPESSORE_MM,
          ),
        );
        this.aperti.push(aperto ? 1 : 0);
      }
    }
  }

  risultato(): PareteFisica {
    return {
      posizioni: Float64Array.from(this.posizioni),
      spessoriMm: Float64Array.from(this.spessori),
      aperti: Uint8Array.from(this.aperti),
    };
  }
}

/**
 * Contorni dei fori sulla griglia: s = u · segmenti, t = h · (anelli − 1), come li porta sulla
 * parete src/geometry/fori.ts (la x del contorno si misura sul giro della superficie esterna).
 * s può uscire da [0, segmenti] vicino alla cucitura.
 */
export function foriSullaGriglia(
  fori: readonly Foro[],
  esterna: Griglia,
  altezzaMm: number,
): Poligono[] {
  const perimetro = perimetroGriglia(esterna);
  return fori.map((foro) => {
    const giro = perimetro(foro.h);
    return foro.contorno.flatMap((p) => [
      (foro.u + p.x / giro) * esterna.segmenti,
      (foro.h + p.y / altezzaMm) * (esterna.anelli - 1),
    ]);
  });
}

/** Spessore della parete in un punto della griglia: costante o punto per punto (rilievo). */
export type SpessoreGriglia = number | ((i: number, j: number) => number);

/**
 * Parete fisica dalla griglia della superficie (quella interna, o l'esterna in vase mode), con i
 * fori (`foriSullaGriglia`) e la crociera dell'attacco.
 */
export function pareteFisica(
  griglia: Griglia,
  spessore: SpessoreGriglia,
  fori: readonly Poligono[] = [],
  crociera: PianoCrociera | null = null,
): PareteFisica {
  const { anelli, segmenti } = griglia;
  const spessoreIn = typeof spessore === 'number' ? () => spessore : spessore;
  const costruttore = new Costruttore();

  // Fori per quadrilatero della griglia, spostati di ± segmenti se attraversano la cucitura.
  const perCella = new Map<number, Forma[]>();
  for (const foro of fori) {
    let [s0, s1, t0, t1] = [Infinity, -Infinity, Infinity, -Infinity];
    for (let k = 0; k < foro.length; k += 2) {
      s0 = Math.min(s0, foro[k] ?? 0);
      s1 = Math.max(s1, foro[k] ?? 0);
      t0 = Math.min(t0, foro[k + 1] ?? 0);
      t1 = Math.max(t1, foro[k + 1] ?? 0);
    }
    if (s1 - s0 >= segmenti) continue;
    const copie = new Map<number, Forma>();
    for (let jj = Math.floor(s0); jj <= Math.floor(s1); jj++) {
      const j = ((jj % segmenti) + segmenti) % segmenti;
      const spostamento = j - jj;
      let forma = copie.get(spostamento);
      if (!forma) {
        forma = { punti: foro.map((v, k) => (k % 2 === 0 ? v + spostamento : v)), aperto: true };
        copie.set(spostamento, forma);
      }
      for (let i = Math.max(0, Math.floor(t0)); i <= Math.min(anelli - 2, Math.floor(t1)); i++) {
        const chiave = i * segmenti + j;
        const lista = perCella.get(chiave);
        if (lista) lista.push(forma);
        else perCella.set(chiave, [forma]);
      }
    }
  }

  for (let i = 0; i < anelli - 1; i++) {
    for (let j = 0; j < segmenti; j++) {
      const a = punto(griglia, i, j);
      const b = punto(griglia, i, j + 1);
      const c = punto(griglia, i + 1, j + 1);
      const d = punto(griglia, i + 1, j);
      const sa = spessoreIn(i, j);
      const sb = spessoreIn(i, (j + 1) % segmenti);
      const sc = spessoreIn(i + 1, (j + 1) % segmenti);
      const sd = spessoreIn(i + 1, j);
      const forme = perCella.get(i * segmenti + j) ?? [];
      // Due triangoli per quadrilatero, come triangoliParete: (a, b, c) sotto la diagonale a–c
      // (y ≤ x nelle coordinate locali), (a, c, d) sopra. Dentro ogni triangolo la mappa verso
      // il 3D è lineare, quindi i bordi dei fori restano dritti. I pesi dei quattro vertici si
      // sommano sempre nello stesso ordine: un punto sul bordo tra due triangoli ha le stesse
      // coordinate da entrambe le parti.
      for (const sotto of [true, false]) {
        const pesi = (x: number, y: number) =>
          sotto ? [1 - x, x - y, y, 0] : [1 - y, 0, x, y - x];
        const mappa = (s: number, t: number): Punto3 => {
          const [wa, wb, wc, wd] = pesi(s - j, t - i) as [number, number, number, number];
          return {
            x: wa * a.x + wb * b.x + wc * c.x + wd * d.x,
            y: wa * a.y + wb * b.y + wc * c.y + wd * d.y,
            z: wa * a.z + wb * b.z + wc * c.z + wd * d.z,
          };
        };
        const spessoreIn3 = (s: number, t: number) => {
          const [wa, wb, wc, wd] = pesi(s - j, t - i) as [number, number, number, number];
          return wa * sa + wb * sb + wc * sc + wd * sd;
        };
        const triangolo = sotto ? [j, i, j + 1, i, j + 1, i + 1] : [j, i, j + 1, i + 1, j, i + 1];
        let pezzi: Pezzo[] = [{ punti: triangolo, aperto: false }];
        for (const forma of forme) {
          if (!intersecano(triangolo, forma.punti)) continue;
          pezzi = pezzi.flatMap((p) => applica(p, forma));
        }
        costruttore.aggiungi(pezzi, mappa, spessoreIn3);
      }
    }
  }

  if (crociera) aggiungiCrociera(costruttore, griglia, crociera);
  return costruttore.risultato();
}

function poligonoRegolare(raggio: number): Poligono {
  return Array.from({ length: LATI_CERCHIO }, (_, k) => {
    const a = (2 * Math.PI * k) / LATI_CERCHIO;
    return [raggio * Math.cos(a), raggio * Math.sin(a)];
  }).flat();
}

/**
 * Crociera nel piano dell'anello basso (o alto) della parete: ventaglio dal centro ai punti
 * dell'anello, nel verso opposto a quello dei triangoli della parete sullo stesso spigolo.
 */
function aggiungiCrociera(costruttore: Costruttore, griglia: Griglia, c: PianoCrociera): void {
  const anello = c.posizione === 'basso' ? 0 : griglia.anelli - 1;
  const z = punto(griglia, anello, 0).z;
  const forme: Forma[] = [];
  if (c.aerazione) {
    for (let k = 0; k < c.razze; k++) {
      const angolo = (2 * Math.PI * k) / c.razze;
      const [cos, sin] = [Math.cos(angolo), Math.sin(angolo)];
      const r = rettangolo(0, c.raggioFuoriMm, -c.larghezzaRazzaMm / 2, c.larghezzaRazzaMm / 2);
      const ruotato: Poligono = [];
      for (let q = 0; q < r.length; q += 2) {
        const x = r[q] ?? 0;
        const y = r[q + 1] ?? 0;
        ruotato.push(x * cos - y * sin, x * sin + y * cos);
      }
      forme.push({ punti: ruotato, aperto: false });
    }
    forme.push({ punti: poligonoRegolare(c.raggioCentroMm), aperto: false });
  }
  if (c.raggioForoMm > 0) forme.push({ punti: poligonoRegolare(c.raggioForoMm), aperto: true });

  const mappa = (x: number, y: number): Punto3 => ({ x, y, z });
  for (let j = 0; j < griglia.segmenti; j++) {
    const p = punto(griglia, anello, j);
    const q = punto(griglia, anello, j + 1);
    // In basso la parete percorre l'anello da j a j + 1: la crociera lo percorre al contrario.
    const triangolo =
      c.posizione === 'basso' ? [0, 0, q.x, q.y, p.x, p.y] : [0, 0, p.x, p.y, q.x, q.y];
    let pezzi: Pezzo[] = [{ punti: triangolo, aperto: c.aerazione }];
    for (const forma of forme) {
      if (!intersecano(triangolo, forma.punti)) continue;
      pezzi = pezzi.flatMap((pz) => applica(pz, forma));
    }
    costruttore.aggiungi(pezzi, mappa, () => c.spessoreMm);
  }
}
