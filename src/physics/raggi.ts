import type { Vec3 } from './distribuzione.ts';
import type { TriangoloParalume } from './paralume.ts';

/**
 * Raggi dal centro della lampadina contro i triangoli di una parete (paralume o diffusore): li
 * usano la cubemap del gobo (gobo.ts) e il bilancio a due strati (paralume.ts, per sapere quali
 * triangoli del paralume stanno dietro al diffusore).
 */

export const sub = (p: Vec3, q: Vec3): Vec3 => [p[0] - q[0], p[1] - q[1], p[2] - q[2]];
export const dot = (p: Vec3, q: Vec3) => p[0] * q[0] + p[1] * q[1] + p[2] * q[2];
export const cross = (p: Vec3, q: Vec3): Vec3 => [
  p[1] * q[2] - p[2] * q[1],
  p[2] * q[0] - p[0] * q[2],
  p[0] * q[1] - p[1] * q[0],
];
export const normalizza = (v: Vec3): Vec3 => {
  const l = Math.hypot(v[0], v[1], v[2]);
  return [v[0] / l, v[1] / l, v[2] / l];
};

/** Triangolo pieno pronto per il lancio dei raggi dal centro della lampadina. */
export interface Bersaglio {
  /** Vertici rispetto alla lampadina. */
  a: Vec3;
  b: Vec3;
  c: Vec3;
  /** Normale unitaria e distanza del piano dalla lampadina lungo la normale (n̂ · a). */
  normale: Vec3;
  piano: number;
  /** Verso del triangolo visto dalla lampadina (segno di a · (b × c)). */
  verso: number;
  /** Direzione del baricentro e coseno del suo raggio angolare (cono che contiene il triangolo). */
  centro: Vec3;
  cosRaggio: number;
  triangolo: TriangoloParalume;
  areaMm2: number;
}

/** Triangoli pieni visti dal punto `o` (quelli `aperto`, di taglio o degeneri non coprono nulla). */
export function bersagli(o: Vec3, triangoli: readonly TriangoloParalume[]): Bersaglio[] {
  const lista: Bersaglio[] = [];
  for (const t of triangoli) {
    if (t.aperto) continue;
    const a = sub(t.a, o);
    const b = sub(t.b, o);
    const c = sub(t.c, o);
    const nn = cross(sub(b, a), sub(c, a));
    const ln = Math.hypot(nn[0], nn[1], nn[2]);
    const verso = Math.sign(dot(a, cross(b, c)));
    if (ln === 0 || verso === 0) continue;
    const normale: Vec3 = [nn[0] / ln, nn[1] / ln, nn[2] / ln];
    const centro = normalizza([a[0] + b[0] + c[0], a[1] + b[1] + c[1], a[2] + b[2] + c[2]]);
    const cosRaggio = Math.min(...[a, b, c].map((v) => dot(centro, normalizza(v))));
    lista.push({
      a,
      b,
      c,
      normale,
      piano: dot(normale, a),
      verso,
      centro,
      cosRaggio,
      triangolo: t,
      areaMm2: ln / 2,
    });
  }
  return lista;
}

/** La direzione d (unitaria) passa dentro il triangolo? Tre prodotti misti con lo stesso segno. */
export function colpisce(t: Bersaglio, d: Vec3): boolean {
  const s = t.verso;
  return (
    dot(cross(t.a, t.b), d) * s >= 0 &&
    dot(cross(t.b, t.c), d) * s >= 0 &&
    dot(cross(t.c, t.a), d) * s >= 0
  );
}

/**
 * Triangolo più vicino colpito dalla direzione d (unitaria) e sua distanza (mm), o null se d non
 * ne incontra nessuno. Con `filtroCono` si scartano prima i triangoli il cui cono angolare non
 * contiene d (utile quando i candidati non sono già filtrati).
 */
export function primoColpito(
  candidati: readonly Bersaglio[],
  d: Vec3,
  filtroCono = false,
): { bersaglio: Bersaglio; distanza: number } | null {
  let migliore: Bersaglio | null = null;
  let distanza = Infinity;
  for (const t of candidati) {
    if (filtroCono && dot(d, t.centro) < t.cosRaggio - 1e-9) continue;
    const den = dot(t.normale, d);
    if (den === 0 || !colpisce(t, d)) continue;
    const s = t.piano / den;
    if (s > 0 && s < distanza) {
      distanza = s;
      migliore = t;
    }
  }
  return migliore ? { bersaglio: migliore, distanza } : null;
}
