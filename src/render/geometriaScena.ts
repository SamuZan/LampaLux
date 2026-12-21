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
