import type { Vec3 } from './distribuzione.ts';
import type { MaterialeParete, TriangoloParalume } from './paralume.ts';
import { bilancioParete } from './parete.ts';
import { N_BANDE } from './spettro.ts';

/**
 * Ombra del paralume proiettata dal sole (compito 6.1a). Spiegazione: docs/fisica.md, «Sole».
 *
 * Il sole è una luce direzionale: i suoi raggi sono paralleli. Si proietta la parete del paralume
 * su un piano perpendicolare ai raggi che passa per `centroMm` (il centro della lampadina) e, per
 * ogni texel della mappa, si moltiplicano le trasmissioni del primo passaggio T(θ) (parete.ts,
 * stessa fisica della cubemap del 5.3a) di tutti i triangoli pieni attraversati dal raggio: di
 * solito due, entrata e uscita. Fori e bocche lasciano passare tutto. La luce che la parete
 * diffonde dopo averla attraversata non si aggiunge: la mappa dice quanta luce del sole resta nel
 * raggio, come un'ombra colorata.
 *
 * Funzione pura; sistema del paralume (mm, z in alto). Un punto q sta nel texel di coordinate
 * s = (q − centro)·asseS / raggio, t = (q − centro)·asseT / raggio, entrambe in [−1, 1]; colonna
 * dalla s, riga dalla t.
 */

export interface MappaOmbraSole {
  lato: number;
  /** Semilato del quadrato coperto dalla mappa sul piano (mm). */
  raggioMm: number;
  /** Assi del piano (versori perpendicolari tra loro e ai raggi). */
  asseS: Vec3;
  asseT: Vec3;
  /** Trasmissione per banda: indice (riga · lato + colonna) · N_BANDE + banda; 1 = nessuna ombra. */
  bande: Float32Array;
}

const dot = (p: Vec3, q: Vec3) => p[0] * q[0] + p[1] * q[1] + p[2] * q[2];
const sub = (p: Vec3, q: Vec3): Vec3 => [p[0] - q[0], p[1] - q[1], p[2] - q[2]];
const cross = (p: Vec3, q: Vec3): Vec3 => [
  p[1] * q[2] - p[2] * q[1],
  p[2] * q[0] - p[0] * q[2],
  p[0] * q[1] - p[1] * q[0],
];
const normalizza = (v: Vec3): Vec3 => {
  const l = Math.hypot(v[0], v[1], v[2]);
  return [v[0] / l, v[1] / l, v[2] / l];
};

/** Assi del piano perpendicolare alla direzione `d` (unitaria): asseS orizzontale se possibile. */
export function assiPiano(d: Vec3): [Vec3, Vec3] {
  const s = Math.abs(d[2]) < 0.999 ? normalizza(cross([0, 0, 1], d)) : ([1, 0, 0] as Vec3);
  return [s, cross(d, s)];
}

/** Passo degli angoli d'incidenza per riusare i bilanci della parete (gradi): scelta di calcolo. */
const PASSO_ANGOLO_DEG = 0.25;

/**
 * Mappa dell'ombra del paralume per il sole nella direzione `versoSole` (unitaria, dal paralume
 * verso il sole, nel sistema del paralume).
 */
export function mappaOmbraSole(
  triangoli: readonly TriangoloParalume[],
  materiali: readonly MaterialeParete[],
  versoSole: Vec3,
  centroMm: Vec3,
  lato: number,
): MappaOmbraSole {
  if (!Number.isInteger(lato) || lato < 1) throw new RangeError(`Lato non valido: ${lato}`);
  const d = normalizza(versoSole);
  const [asseS, asseT] = assiPiano(d);
  const piano = (v: Vec3): [number, number] => {
    const r = sub(v, centroMm);
    return [dot(r, asseS), dot(r, asseT)];
  };

  let raggioMm = 0;
  for (const t of triangoli) {
    for (const v of [t.a, t.b, t.c]) raggioMm = Math.max(raggioMm, Math.hypot(...piano(v)));
  }
  raggioMm = Math.max(1, raggioMm * 1.01);

  const bande = new Float32Array(lato * lato * N_BANDE).fill(1);
  // Coordinate in pixel: i centri dei texel cadono sugli interi.
  const pixel = (v: Vec3): [number, number] => {
    const [s, t] = piano(v);
    return [((s / raggioMm + 1) / 2) * lato - 0.5, ((t / raggioMm + 1) / 2) * lato - 0.5];
  };
  const cache = new Map<string, number[]>();

  for (const tri of triangoli) {
    if (tri.aperto) continue;
    const m = materiali[tri.materiale];
    if (!m) throw new RangeError(`Materiale ${tri.materiale} inesistente`);
    const nn = cross(sub(tri.b, tri.a), sub(tri.c, tri.a));
    const ln = Math.hypot(nn[0], nn[1], nn[2]);
    if (ln === 0) continue;
    const cos = Math.min(1, Math.abs(dot(nn, d)) / ln);
    if (cos < 1e-9) continue;
    const gradi =
      Math.round(Math.acos(cos) / (Math.PI / 180) / PASSO_ANGOLO_DEG) * PASSO_ANGOLO_DEG;
    const chiave = `${tri.materiale}|${tri.spessoreMm}|${gradi}`;
    let trasmissione = cache.get(chiave);
    if (!trasmissione) {
      trasmissione = Array.from(
        { length: N_BANDE },
        (_, b) =>
          bilancioParete(
            m.indiceRifrazione,
            m.alphaPerMm[b] ?? 0,
            tri.spessoreMm,
            (gradi * Math.PI) / 180,
            m.riflettanzaInfinita[b] ?? 0,
          ).trasmessa,
      );
      cache.set(chiave, trasmissione);
    }

    const p0 = pixel(tri.a);
    let p1 = pixel(tri.b);
    let p2 = pixel(tri.c);
    const area = (p1[0] - p0[0]) * (p2[1] - p0[1]) - (p1[1] - p0[1]) * (p2[0] - p0[0]);
    if (area === 0) continue;
    if (area < 0) [p1, p2] = [p2, p1];
    const lati = [
      [p0, p1],
      [p1, p2],
      [p2, p0],
    ] as const;
    const c0 = Math.max(0, Math.ceil(Math.min(p0[0], p1[0], p2[0])));
    const c1 = Math.min(lato - 1, Math.floor(Math.max(p0[0], p1[0], p2[0])));
    const r0 = Math.max(0, Math.ceil(Math.min(p0[1], p1[1], p2[1])));
    const r1 = Math.min(lato - 1, Math.floor(Math.max(p0[1], p1[1], p2[1])));
    for (let r = r0; r <= r1; r++) {
      for (let c = c0; c <= c1; c++) {
        // Regola dei lati: un texel esattamente su un lato comune conta per un solo triangolo.
        const dentro = lati.every(([a, b]) => {
          const dx = b[0] - a[0];
          const dy = b[1] - a[1];
          const e = dx * (r - a[1]) - dy * (c - a[0]);
          return e > 0 || (e === 0 && (dy > 0 || (dy === 0 && dx < 0)));
        });
        if (!dentro) continue;
        const k = (r * lato + c) * N_BANDE;
        for (let b = 0; b < N_BANDE; b++)
          bande[k + b] = (bande[k + b] ?? 1) * (trasmissione[b] ?? 0);
      }
    }
  }
  return { lato, raggioMm, asseS, asseT, bande };
}
