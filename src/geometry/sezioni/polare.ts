import type { Punto2 } from '../tipi.ts';

/**
 * Campiona un poligono stellato (ogni raggio dal centro lo incontra una sola volta) negli n angoli
 * 2πi/n, come chiede il contratto delle sezioni: il punto i è dove la semiretta all'angolo 2πi/n
 * incontra il bordo. I vertici sono dati in coordinate polari, in senso antiorario, a partire
 * dall'angolo 0. Gli spigoli cadono esattamente su un punto se n è multiplo del numero di vertici.
 */
export function campionaPoligonoPolare(
  vertici: readonly { angolo: number; raggio: number }[],
  n: number,
): Punto2[] {
  const cartesiani = vertici.map((v) => ({
    x: v.raggio * Math.cos(v.angolo),
    y: v.raggio * Math.sin(v.angolo),
  }));
  const punti: Punto2[] = [];
  let lato = 0;
  for (let i = 0; i < n; i++) {
    const angolo = (2 * Math.PI * i) / n;
    // Il lato che contiene l'angolo: quello tra il vertice `lato` e il successivo.
    while (lato < vertici.length - 1 && (vertici[lato + 1]?.angolo ?? Infinity) <= angolo) lato++;
    const a = cartesiani[lato];
    const b = cartesiani[(lato + 1) % vertici.length];
    if (!a || !b) throw new Error('Poligono senza vertici');
    // Intersezione della semiretta (cos, sin)·r con il segmento a → b:
    // r = (a × (b − a)) / (d × (b − a)).
    const dx = Math.cos(angolo);
    const dy = Math.sin(angolo);
    const ex = b.x - a.x;
    const ey = b.y - a.y;
    const raggio = (a.x * ey - a.y * ex) / (dx * ey - dy * ex);
    punti.push({ x: raggio * dx, y: raggio * dy });
  }
  return punti;
}
