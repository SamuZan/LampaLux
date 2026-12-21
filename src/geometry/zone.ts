import type { Manifold } from 'manifold-3d';
import type { VolumeZona } from './tipi.ts';

/**
 * Zone colore come volumi separati (compito 7.1c): il solido si taglia con piani orizzontali alle
 * quote dei confini, dal basso. Ogni tratto è un solido manifold a sé: lo slicer lo stampa con il
 * filamento del suo tratto. I tratti vuoti (un pezzo tutto sopra o tutto sotto un confine) non ci
 * sono.
 *
 * `confiniMm`: quote dei confini in mm, nelle coordinate del solido, crescenti. Il tratto k sta
 * tra il confine k − 1 e il confine k (il primo dal fondo, l'ultimo fino in cima).
 */
export function tagliaInZone(
  solido: Manifold,
  confiniMm: readonly number[],
  tieni: (m: Manifold) => Manifold,
): VolumeZona[] {
  const volumi: VolumeZona[] = [];
  const aggiungi = (parte: Manifold, tratto: number) => {
    if (parte.isEmpty()) return;
    const mesh = parte.getMesh();
    volumi.push({
      tratto,
      posizioni: Float32Array.from(mesh.vertProperties),
      indici: Uint32Array.from(mesh.triVerts),
      volumeMm3: parte.volume(),
    });
  };
  let resto = solido;
  confiniMm.forEach((quota, k) => {
    // splitByPlane: prima la parte dal lato della normale (sopra), poi quella sotto.
    const [sopra, sotto] = resto.splitByPlane([0, 0, 1], quota);
    tieni(sopra);
    tieni(sotto);
    aggiungi(sotto, k);
    resto = sopra;
  });
  aggiungi(resto, confiniMm.length);
  return volumi;
}

/** Quote in mm dei confini, date come frazioni dell'altezza del solido (come `materiale.zone`). */
export function confiniInMm(solido: Manifold, frazioni: readonly number[]): number[] {
  const { min, max } = solido.boundingBox();
  const zMin = min[2] ?? 0;
  const altezza = (max[2] ?? 0) - zMin;
  return [...frazioni].sort((a, b) => a - b).map((f) => zMin + f * altezza);
}
