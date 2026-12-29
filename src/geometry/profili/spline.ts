import type { DefinizioneProfilo, PuntoControllo } from '../tipi.ts';

/**
 * Profilo a curva libera: il raggio passa per i punti di controllo che l'utente trascina
 * nell'interfaccia (src/ui/EditorCurva.tsx).
 *
 * Interpolazione cubica di Hermite monotona (Fritsch–Carlson): la curva passa per tutti i punti,
 * è liscia e tra due punti non va mai oltre i loro valori. Con una spline cubica classica la curva
 * potrebbe «sbordare» sopra il raggio massimo o sotto zero tra due punti vicini.
 *
 * - I punti sono ordinati per altezza; se il primo non è a h = 0 o l'ultimo non è a h = 1, il
 *   raggio resta costante fino al bordo.
 * - Il raggio è limitato tra RAGGIO_MINIMO e 1: il diametro del paralume resta il massimo.
 * - Con meno di due punti si usano PUNTI_SPLINE_PREDEFINITI.
 */

export const RAGGIO_MINIMO = 0.05;
export const MASSIMO_PUNTI = 12;

export const PUNTI_SPLINE_PREDEFINITI: readonly PuntoControllo[] = [
  { h: 0, r: 0.6 },
  { h: 0.35, r: 1 },
  { h: 0.75, r: 0.8 },
  { h: 1, r: 0.55 },
];

const limitaRaggio = (r: number) => Math.min(Math.max(r, RAGGIO_MINIMO), 1);

/** Punti validi, ordinati per altezza, senza altezze ripetute. */
export function puntiOrdinati(punti: readonly PuntoControllo[]): PuntoControllo[] {
  const validi = punti
    .filter((p) => Number.isFinite(p.h) && Number.isFinite(p.r))
    .map((p) => ({ h: Math.min(Math.max(p.h, 0), 1), r: limitaRaggio(p.r) }))
    .sort((a, b) => a.h - b.h)
    .filter((p, i, tutti) => i === 0 || p.h > (tutti[i - 1]?.h ?? -1));
  return validi.length >= 2 ? validi : [...PUNTI_SPLINE_PREDEFINITI];
}

/** Pendenze nei punti secondo Fritsch–Carlson (curva monotona tra punti consecutivi). */
function pendenze(p: readonly PuntoControllo[]): number[] {
  const n = p.length;
  const delta: number[] = [];
  for (let k = 0; k < n - 1; k++) {
    const a = p[k] as PuntoControllo;
    const b = p[k + 1] as PuntoControllo;
    delta.push((b.r - a.r) / (b.h - a.h));
  }
  const m: number[] = [];
  for (let k = 0; k < n; k++) {
    const prima = delta[k - 1];
    const dopo = delta[k];
    if (prima === undefined) m.push(dopo ?? 0);
    else if (dopo === undefined) m.push(prima);
    // Massimo o minimo locale: tangente orizzontale.
    else if (prima * dopo <= 0) m.push(0);
    else m.push((prima + dopo) / 2);
  }
  for (let k = 0; k < n - 1; k++) {
    const d = delta[k] ?? 0;
    if (d === 0) {
      m[k] = 0;
      m[k + 1] = 0;
      continue;
    }
    const alfa = (m[k] ?? 0) / d;
    const beta = (m[k + 1] ?? 0) / d;
    const s = alfa * alfa + beta * beta;
    if (s > 9) {
      const tau = 3 / Math.sqrt(s);
      m[k] = tau * alfa * d;
      m[k + 1] = tau * beta * d;
    }
  }
  return m;
}

/** Raggio relativo all'altezza h (0–1) della curva che passa per `punti`. */
export function raggioSpline(h: number, punti: readonly PuntoControllo[]): number {
  const p = puntiOrdinati(punti);
  const primo = p[0] as PuntoControllo;
  const ultimo = p[p.length - 1] as PuntoControllo;
  if (h <= primo.h) return primo.r;
  if (h >= ultimo.h) return ultimo.r;
  const m = pendenze(p);
  let k = 0;
  while (k < p.length - 2 && h > (p[k + 1] as PuntoControllo).h) k++;
  const a = p[k] as PuntoControllo;
  const b = p[k + 1] as PuntoControllo;
  const dh = b.h - a.h;
  const t = (h - a.h) / dh;
  const t2 = t * t;
  const t3 = t2 * t;
  const r =
    (2 * t3 - 3 * t2 + 1) * a.r +
    (t3 - 2 * t2 + t) * dh * (m[k] ?? 0) +
    (-2 * t3 + 3 * t2) * b.r +
    (t3 - t2) * dh * (m[k + 1] ?? 0);
  return limitaRaggio(r);
}

/** Per ogni tratto tra due punti, la pendenza dr/dh minima e massima della curva (esatta). */
export function pendenzeEstreme(punti: readonly PuntoControllo[]): { min: number; max: number }[] {
  const p = puntiOrdinati(punti);
  const m = pendenze(p);
  return p.slice(1).map((b, k) => {
    const a = p[k] as PuntoControllo;
    const [m0, m1] = [m[k] ?? 0, m[k + 1] ?? 0];
    const d = (b.r - a.r) / (b.h - a.h);
    // Derivata della cubica di Hermite: A·t² + B·t + m0, con il vertice in −B / 2A.
    const A = 3 * (m0 + m1 - 2 * d);
    const B = 6 * d - 4 * m0 - 2 * m1;
    const valori = [m0, m1];
    const t = A === 0 ? -1 : -B / (2 * A);
    if (t > 0 && t < 1) valori.push(A * t * t + B * t + m0);
    return { min: Math.min(...valori), max: Math.max(...valori) };
  });
}

export const spline: DefinizioneProfilo = {
  id: 'spline',
  parametri: [],
  lineare: false,
  raggio: (h, _valori, punti) => raggioSpline(h, punti),
};
