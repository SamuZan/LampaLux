/**
 * Accensione della lampada nella vetrina della pagina di inizio (VetrinaLampada.tsx): il livello
 * della luce sale da 0 a 1 con un breve tremolio iniziale, come una lampadina che si scalda.
 * Solo animazione, non un dato fisico. `t` è il tempo trascorso diviso la durata (0–1).
 */
export function livelloAccensione(t: number): number {
  if (t <= 0) return 0;
  if (t >= 1) return 1;
  const salita = t * t * (3 - 2 * t);
  const tremolio = t < 0.35 ? 0.35 * Math.sin(t * 60) * (0.35 - t) : 0;
  return Math.min(1, Math.max(0, salita + tremolio));
}
