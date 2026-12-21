import type { MeshIndicizzata } from './tipi.ts';

/**
 * Campione a gradini per la calibrazione del materiale (SPECIFICA, step 4): una fila di piastrine
 * piene affiancate, dalla più sottile alla più spessa, da stampare appoggiate sul piatto.
 * Ogni gradino è largo abbastanza da coprire il sensore di luce del telefono.
 *
 * La mesh è piccola (poche decine di vertici): si costruisce direttamente, senza manifold e senza
 * Web Worker. Millimetri, z verso l'alto, base a z = 0.
 */

/** Spessori dei gradini (mm), come nella SPECIFICA: multipli di 0,2 e di 0,4 (strato e linea). */
export const SPESSORI_CAMPIONE_MM: readonly number[] = [0.4, 0.8, 1.2, 1.6, 2.0];
/** Lato del gradino lungo la fila e profondità del campione (mm). */
export const LARGHEZZA_GRADINO_MM = 25;
export const PROFONDITA_CAMPIONE_MM = 40;

/**
 * Prisma con il profilo a gradini nel piano xz, estruso lungo y.
 * Profilo (antiorario visto da −y): i punti della base (k·L, 0) per k = 0…N, poi la cima dei gradini
 * dal più spesso al più sottile. Ogni gradino tocca i punti del vicino, così la mesh è chiusa e
 * senza giunzioni a T.
 */
export function campioneCalibrazione(
  spessoriMm: readonly number[] = SPESSORI_CAMPIONE_MM,
  larghezzaMm = LARGHEZZA_GRADINO_MM,
  profonditaMm = PROFONDITA_CAMPIONE_MM,
): MeshIndicizzata {
  const n = spessoriMm.length;
  if (n === 0 || spessoriMm.some((s, i) => !(s > 0) || (i > 0 && s <= (spessoriMm[i - 1] ?? 0))))
    throw new RangeError('Spessori del campione: positivi e crescenti');

  const profilo: [number, number][] = [];
  for (let k = 0; k <= n; k++) profilo.push([k * larghezzaMm, 0]);
  /** Indice nel profilo dell'angolo in alto a destra (dx) e a sinistra (sx) del gradino i. */
  const cimaDx: number[] = [];
  const cimaSx: number[] = [];
  for (let i = n - 1; i >= 0; i--) {
    const s = spessoriMm[i] ?? 0;
    cimaDx[i] = profilo.push([(i + 1) * larghezzaMm, s]) - 1;
    cimaSx[i] = profilo.push([i * larghezzaMm, s]) - 1;
  }

  const m = profilo.length;
  const posizioni = new Float32Array(m * 2 * 3);
  profilo.forEach(([x, z], k) => {
    posizioni.set([x, 0, z], k * 3);
    posizioni.set([x, profonditaMm, z], (m + k) * 3);
  });

  const indici: number[] = [];
  // Facce laterali: per lo spigolo p → q del profilo, normale verso l'esterno (a destra).
  for (let k = 0; k < m; k++) {
    const p = k;
    const q = (k + 1) % m;
    indici.push(p, m + q, q, p, m + p, m + q);
  }
  // Facce di testa: ogni gradino è un poligono convesso (base sx, base dx, cima dx, cima sx e,
  // dal secondo gradino, la cima del gradino prima), diviso a ventaglio dalla base destra.
  for (let i = 0; i < n; i++) {
    const poligono = [i, i + 1, cimaDx[i] ?? 0, cimaSx[i] ?? 0];
    if (i > 0) poligono.push(cimaDx[i - 1] ?? 0);
    for (let j = 2; j < poligono.length; j++) {
      const a = poligono[1] ?? 0;
      const b = poligono[j] ?? 0;
      const c = poligono[(j + 1) % poligono.length] ?? 0;
      indici.push(a, b, c); // y = 0, normale verso −y
      indici.push(m + a, m + c, m + b); // y = profondità, verso +y
    }
  }
  return { posizioni, indici: Uint32Array.from(indici) };
}
