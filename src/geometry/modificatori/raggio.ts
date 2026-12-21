import type { Punto3 } from '../tipi.ts';

/**
 * Sposta un punto lungo la direzione orizzontale dall'asse, di `delta` mm. Il raggio non scende
 * sotto il 10% di quello di partenza: un'onda più ampia del paralume non lo ribalta.
 */
export function spostaRadialmente(punto: Punto3, delta: number): Punto3 {
  const r = Math.hypot(punto.x, punto.y);
  if (r === 0) return punto;
  const fattore = Math.max(0.1 * r, r + delta) / r;
  return { x: punto.x * fattore, y: punto.y * fattore, z: punto.z };
}
