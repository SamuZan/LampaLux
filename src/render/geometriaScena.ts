import { BufferAttribute, BufferGeometry } from 'three';
import type { MeshIndicizzata } from '../geometry/tipi.ts';
import { uvAltezza } from './coloreParalume.ts';

/**
 * Dalla mesh del generatore (millimetri, z verso l'alto, come negli STL) alla scena Three.js
 * (metri, y verso l'alto). La trasformazione (x, y, z) → (x, z, −y) è una rotazione: mantiene il
 * verso dei triangoli, quindi le normali restano rivolte verso l'esterno.
 */
export function posizioniPerScena(posizioni: Float32Array): Float32Array {
  const scena = new Float32Array(posizioni.length);
  for (let k = 0; k < posizioni.length; k += 3) {
    scena[k] = (posizioni[k] ?? 0) / 1000;
    scena[k + 1] = (posizioni[k + 2] ?? 0) / 1000;
    scena[k + 2] = -(posizioni[k + 1] ?? 0) / 1000;
  }
  return scena;
}

/** Geometria per la scena; uv con v = quota relativa, per la texture a fasce del paralume. */
export function creaGeometriaScena(mesh: MeshIndicizzata): BufferGeometry {
  const geometria = new BufferGeometry();
  const posizioni = posizioniPerScena(mesh.posizioni);
  geometria.setAttribute('position', new BufferAttribute(posizioni, 3));
  geometria.setAttribute('uv', new BufferAttribute(uvAltezza(posizioni), 2));
  geometria.setIndex(new BufferAttribute(mesh.indici, 1));
  geometria.computeVertexNormals();
  geometria.computeBoundingBox();
  return geometria;
}

/** Oltre questo angolo tra due facce lo spigolo resta vivo. */
const SPIGOLO_VIVO_DEG = 40;

/**
 * Base, zoccolo, stelo e gli altri pezzi pieni. Nella mesh del generatore i vertici sono condivisi:
 * con le normali medie la luce «cola» oltre gli spigoli, seguendo la forma dei triangoli. Qui ogni
 * angolo di triangolo fa la media solo con le facce vicine meno inclinate di SPIGOLO_VIVO_DEG.
 */
export function creaGeometriaParte(mesh: MeshIndicizzata): BufferGeometry {
  const { indici } = mesh;
  const p = posizioniPerScena(mesh.posizioni);
  const facce = indici.length / 3;
  // Normali delle facce, lunghe quanto il doppio dell'area: le facce grandi pesano di più.
  const normali = new Float64Array(facce * 3);
  const lunghezze = new Float64Array(facce);
  /** Facce di ogni vertice: da inizio[v] a inizio[v + 1] in `vicine`. */
  const inizio = new Uint32Array(p.length / 3 + 1);
  for (let f = 0; f < facce; f++) {
    const [a, b, c] = [0, 1, 2].map((k) => (indici[f * 3 + k] ?? 0) * 3) as [
      number,
      number,
      number,
    ];
    const v = (i: number, k: number) => p[i + k] ?? 0;
    const [ux, uy, uz] = [v(b, 0) - v(a, 0), v(b, 1) - v(a, 1), v(b, 2) - v(a, 2)];
    const [wx, wy, wz] = [v(c, 0) - v(a, 0), v(c, 1) - v(a, 1), v(c, 2) - v(a, 2)];
    const n = [uy * wz - uz * wy, uz * wx - ux * wz, ux * wy - uy * wx] as const;
    normali.set(n, f * 3);
    lunghezze[f] = Math.hypot(...n);
    for (const i of [a, b, c]) inizio[i / 3 + 1] = (inizio[i / 3 + 1] ?? 0) + 1;
  }
  for (let v = 1; v < inizio.length; v++) inizio[v] = (inizio[v] ?? 0) + (inizio[v - 1] ?? 0);
  const vicine = new Uint32Array(indici.length);
  const posto = inizio.slice();
  indici.forEach((v, i) => {
    const q = posto[v] ?? 0;
    vicine[q] = Math.floor(i / 3);
    posto[v] = q + 1;
  });

  const posizioni = new Float32Array(indici.length * 3);
  const uscita = new Float32Array(indici.length * 3);
  const soglia = Math.cos((SPIGOLO_VIVO_DEG * Math.PI) / 180);
  const n = (f: number, k: number) => normali[f * 3 + k] ?? 0;
  indici.forEach((v, i) => {
    const f = Math.floor(i / 3);
    let [x, y, z] = [0, 0, 0];
    for (let q = inizio[v] ?? 0; q < (inizio[v + 1] ?? 0); q++) {
      const g = vicine[q] ?? 0;
      const scalare = n(f, 0) * n(g, 0) + n(f, 1) * n(g, 1) + n(f, 2) * n(g, 2);
      if (g !== f && scalare < soglia * (lunghezze[f] ?? 0) * (lunghezze[g] ?? 0)) continue;
      x += n(g, 0);
      y += n(g, 1);
      z += n(g, 2);
    }
    const l = Math.hypot(x, y, z) || 1;
    uscita.set([x / l, y / l, z / l], i * 3);
    posizioni.set(p.subarray(v * 3, v * 3 + 3), i * 3);
  });
  const geometria = new BufferGeometry();
  geometria.setAttribute('position', new BufferAttribute(posizioni, 3));
  geometria.setAttribute('normal', new BufferAttribute(uscita, 3));
  geometria.computeBoundingBox();
  return geometria;
}
