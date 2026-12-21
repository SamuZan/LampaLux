import type { Manifold, ManifoldToplevel } from 'manifold-3d';
import { punto, puntoSullaGriglia, type Griglia } from './superficie.ts';
import type { Foro, Punto2, Punto3 } from './tipi.ts';

/**
 * Fase «pattern»: dai fori disposti sulla parete (src/geometry/pattern) ai solidi da sottrarre.
 *
 * Ogni foro diventa un prisma che segue la parete: ogni punto del contorno viene portato sulla
 * superficie esterna e allungato lungo la normale, da poco fuori della superficie esterna a poco
 * dentro quella interna. Così anche un foro grande su un paralume stretto attraversa tutta la
 * parete, senza toccare il lato opposto.
 */

/** Quanto il prisma sporge oltre le due superfici, in mm. */
export const SPORGENZA_MM = 1;
/** Lato massimo del contorno: i lati più lunghi si dividono, così il prisma segue la curva. */
const LATO_MASSIMO_MM = 2;

interface Campione {
  esterno: Punto3;
  /** Normale orizzontale verso fuori. */
  normale: Punto2;
  /** Spessore della parete lungo la normale. */
  spessore: number;
}

const lerp = (a: Punto3, b: Punto3, t: number): Punto3 => ({
  x: a.x + (b.x - a.x) * t,
  y: a.y + (b.y - a.y) * t,
  z: a.z + (b.z - a.z) * t,
});

function campiona(esterna: Griglia, interna: Griglia, u: number, h: number): Campione | null {
  const fi = Math.min(Math.max(h, 0), 1) * (esterna.anelli - 1);
  const i0 = Math.min(Math.floor(fi), esterna.anelli - 2);
  const j0 = Math.floor((((u % 1) + 1) % 1) * esterna.segmenti);
  const esterno = puntoSullaGriglia(esterna, u, h);
  const dentro = puntoSullaGriglia(interna, u, h);
  // Direzione lungo il giro: differenza tra le due colonne vicine, all'altezza del punto.
  const ti = fi - i0;
  const a = lerp(punto(esterna, i0, j0), punto(esterna, i0 + 1, j0), ti);
  const b = lerp(punto(esterna, i0, j0 + 1), punto(esterna, i0 + 1, j0 + 1), ti);
  const lunghezza = Math.hypot(b.x - a.x, b.y - a.y);
  if (lunghezza === 0) return null;
  // Normale = tangente × alto: (ty, −tx).
  const normale = { x: (b.y - a.y) / lunghezza, y: -(b.x - a.x) / lunghezza };
  const spessore = (esterno.x - dentro.x) * normale.x + (esterno.y - dentro.y) * normale.y;
  return { esterno, normale, spessore };
}

/** Lunghezza del giro di ogni anello della griglia (interpolata tra gli anelli). */
export function perimetroGriglia(g: Griglia): (h: number) => number {
  const perimetri = Array.from({ length: g.anelli }, (_, i) => {
    let somma = 0;
    for (let j = 0; j < g.segmenti; j++) {
      const a = punto(g, i, j);
      const b = punto(g, i, j + 1);
      somma += Math.hypot(b.x - a.x, b.y - a.y);
    }
    return somma;
  });
  return (h) => {
    const fi = Math.min(Math.max(h, 0), 1) * (g.anelli - 1);
    const i0 = Math.min(Math.floor(fi), g.anelli - 2);
    const t = fi - i0;
    return (perimetri[i0] ?? 0) * (1 - t) + (perimetri[i0 + 1] ?? 0) * t;
  };
}

function suddividi(contorno: readonly Punto2[]): Punto2[] {
  const risultato: Punto2[] = [];
  for (let k = 0; k < contorno.length; k++) {
    const a = contorno[k] as Punto2;
    const b = contorno[(k + 1) % contorno.length] as Punto2;
    const parti = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / LATO_MASSIMO_MM));
    for (let s = 0; s < parti; s++) {
      risultato.push({ x: a.x + ((b.x - a.x) * s) / parti, y: a.y + ((b.y - a.y) * s) / parti });
    }
  }
  return risultato;
}

/**
 * Mesh chiusa del prisma di un foro. I due tappi (dentro e fuori) seguono la parete: sono fatti di
 * anelli concentrici distanti al massimo LATO_MASSIMO_MM, altrimenti su un foro grande il tappo
 * piatto taglierebbe la parete curva e lascerebbe un'isola di materiale in mezzo al foro.
 *
 * Vertici di ogni strato: il centro, poi `anelli` copie del contorno rimpicciolite verso il centro
 * (l'ultima è il contorno vero). Il contorno è convesso e antiorario visto da fuori, quindi il
 * tappo esterno ha la normale verso fuori.
 */
function meshForo(
  foro: Foro,
  esterna: Griglia,
  interna: Griglia,
  altezzaMm: number,
  perimetroMm: number,
): { posizioni: Float32Array; indici: Uint32Array } | null {
  const contorno = suddividi(foro.contorno);
  const k = contorno.length;
  const raggio = Math.max(...contorno.map((p) => Math.hypot(p.x, p.y)));
  const anelli = Math.max(1, Math.ceil(raggio / LATO_MASSIMO_MM));
  const punti: Punto2[] = [{ x: 0, y: 0 }];
  for (let a = 1; a <= anelli; a++) {
    for (const p of contorno) punti.push({ x: (p.x * a) / anelli, y: (p.y * a) / anelli });
  }

  const perStrato = punti.length;
  const posizioni = new Float32Array(perStrato * 2 * 3);
  for (let v = 0; v < perStrato; v++) {
    const p = punti[v] as Punto2;
    const c = campiona(esterna, interna, foro.u + p.x / perimetroMm, foro.h + p.y / altezzaMm);
    if (!c) return null;
    const { esterno: e, normale: n } = c;
    const profondo = c.spessore + SPORGENZA_MM;
    posizioni.set([e.x - n.x * profondo, e.y - n.y * profondo, e.z], v * 3);
    posizioni.set([e.x + n.x * SPORGENZA_MM, e.y + n.y * SPORGENZA_MM, e.z], (perStrato + v) * 3);
  }

  // Indice del punto v dell'anello a (a = 0 è il centro) nello strato dentro / fuori.
  const D = (a: number, v: number) => (a === 0 ? 0 : 1 + (a - 1) * k + (v % k));
  const F = (a: number, v: number) => perStrato + D(a, v);
  const indici: number[] = [];
  for (let v = 0; v < k; v++) {
    indici.push(F(0, 0), F(1, v), F(1, v + 1));
    indici.push(D(0, 0), D(1, v + 1), D(1, v));
    for (let a = 1; a < anelli; a++) {
      indici.push(F(a, v), F(a + 1, v), F(a + 1, v + 1), F(a, v), F(a + 1, v + 1), F(a, v + 1));
      indici.push(D(a, v), D(a + 1, v + 1), D(a + 1, v), D(a, v), D(a, v + 1), D(a + 1, v + 1));
    }
    // Fianco del prisma.
    const b = anelli;
    indici.push(D(b, v), D(b, v + 1), F(b, v + 1), D(b, v), F(b, v + 1), F(b, v));
  }
  return { posizioni, indici: Uint32Array.from(indici) };
}

/**
 * Unione dei prismi di tutti i fori, da sottrarre alla parete, e numero di fori usati. Restituisce
 * null se non ci sono fori. Chi riceve il solido deve chiamare `.delete()`.
 */
export function solidoFori(
  wasm: ManifoldToplevel,
  fori: readonly Foro[],
  esterna: Griglia,
  interna: Griglia,
  altezzaMm: number,
): { solido: Manifold; numero: number } | null {
  const perimetro = perimetroGriglia(esterna);
  const prismi: Manifold[] = [];
  try {
    for (const foro of fori) {
      const mesh = meshForo(foro, esterna, interna, altezzaMm, perimetro(foro.h));
      if (!mesh) continue;
      const prisma = new wasm.Manifold(
        new wasm.Mesh({ numProp: 3, vertProperties: mesh.posizioni, triVerts: mesh.indici }),
      );
      // Un prisma degenere (foro su una zona piegata su sé stessa) si scarta.
      if (prisma.status() !== 'NoError' || prisma.isEmpty()) prisma.delete();
      else prismi.push(prisma);
    }
    if (prismi.length === 0) return null;
    return { solido: wasm.Manifold.union(prismi), numero: prismi.length };
  } finally {
    for (const p of prismi) p.delete();
  }
}
