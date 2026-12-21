/**
 * Stabilità della lampada montata (SPECIFICA, step 1): baricentro dalle masse delle parti e
 * inclinazione oltre la quale si ribalta. Funzioni pure, in millimetri e grammi, z verso l'alto,
 * origine al centro del pavimento sotto la lampada.
 *
 * Modello: corpo rigido appoggiato su un pavimento piano. Inclinando la lampada intorno a un lato
 * dell'impronta (il contorno convesso dei punti d'appoggio), si ribalta quando la verticale del
 * baricentro supera quel lato: angolo critico = atan(d / h), con d = distanza in pianta del
 * baricentro dal lato e h = sua altezza. Vale il lato più vicino.
 */

export type Punto2 = readonly [number, number];
export type Punto3 = readonly [number, number, number];

export interface Massa {
  grammi: number;
  baricentroMm: Punto3;
}

/**
 * Soglie dell'avviso (scelte di progetto, motivate in docs/architettura.md, «Stabilità della lampada»): sotto
 * 15° avviso giallo, sotto 8° rosso.
 */
export const SOGLIA_ATTENZIONE_GRADI = 15;
export const SOGLIA_PROBLEMA_GRADI = 8;

export type LivelloStabilita = 'stabile' | 'attenzione' | 'problema';

/** Volume (mm³) e baricentro (mm) di una mesh chiusa con le facce orientate verso l'esterno. */
export function proprietaSolido(
  posizioni: ArrayLike<number>,
  indici: ArrayLike<number>,
): { volumeMm3: number; baricentroMm: Punto3 } {
  // Somma dei tetraedri (origine, a, b, c) con segno: volume 6V = a·(b×c), baricentro (a+b+c)/4.
  let v6 = 0;
  let sx = 0;
  let sy = 0;
  let sz = 0;
  const p = (i: number, k: number) => posizioni[(indici[i] ?? 0) * 3 + k] ?? 0;
  for (let t = 0; t + 2 < indici.length; t += 3) {
    const ax = p(t, 0),
      ay = p(t, 1),
      az = p(t, 2);
    const bx = p(t + 1, 0),
      by = p(t + 1, 1),
      bz = p(t + 1, 2);
    const cx = p(t + 2, 0),
      cy = p(t + 2, 1),
      cz = p(t + 2, 2);
    const d = ax * (by * cz - bz * cy) - ay * (bx * cz - bz * cx) + az * (bx * cy - by * cx);
    v6 += d;
    sx += d * (ax + bx + cx);
    sy += d * (ay + by + cy);
    sz += d * (az + bz + cz);
  }
  if (v6 === 0) return { volumeMm3: 0, baricentroMm: [0, 0, 0] };
  return { volumeMm3: v6 / 6, baricentroMm: [sx / (4 * v6), sy / (4 * v6), sz / (4 * v6)] };
}

/** Massa totale e baricentro di più masse. */
export function sommaMasse(masse: readonly Massa[]): Massa {
  let g = 0;
  let x = 0;
  let y = 0;
  let z = 0;
  for (const m of masse) {
    g += m.grammi;
    x += m.grammi * m.baricentroMm[0];
    y += m.grammi * m.baricentroMm[1];
    z += m.grammi * m.baricentroMm[2];
  }
  return g > 0
    ? { grammi: g, baricentroMm: [x / g, y / g, z / g] }
    : { grammi: 0, baricentroMm: [0, 0, 0] };
}

/** Contorno convesso in senso antiorario (catena monotona di Andrew). */
export function inviluppoConvesso(punti: readonly Punto2[]): Punto2[] {
  const ordinati = [...punti].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  if (ordinati.length < 3) return ordinati;
  const croce = (o: Punto2, a: Punto2, b: Punto2) =>
    (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const giro = (lista: Punto2[]) => {
    const h: Punto2[] = [];
    for (const p of lista) {
      for (;;) {
        const o = h[h.length - 2];
        const a = h[h.length - 1];
        if (!o || !a || croce(o, a, p) > 1e-9) break;
        h.pop();
      }
      h.push(p);
    }
    h.pop();
    return h;
  };
  return [...giro(ordinati), ...giro([...ordinati].reverse())];
}

/**
 * Impronta d'appoggio della lampada montata: contorno convesso dei vertici più bassi (entro
 * `tolleranzaMm` dal punto più basso) di tutte le parti, ognuna alle sue quote di montaggio.
 */
export function improntaAppoggio(
  parti: readonly { posizioni: ArrayLike<number>; quoteMontaggioMm: readonly number[] }[],
  tolleranzaMm = 0.05,
): Punto2[] {
  let zMin = Infinity;
  for (const parte of parti) {
    for (const q of parte.quoteMontaggioMm) {
      for (let k = 2; k < parte.posizioni.length; k += 3) {
        zMin = Math.min(zMin, (parte.posizioni[k] ?? 0) + q);
      }
    }
  }
  const punti: Punto2[] = [];
  for (const parte of parti) {
    for (const q of parte.quoteMontaggioMm) {
      for (let k = 0; k + 2 < parte.posizioni.length; k += 3) {
        if ((parte.posizioni[k + 2] ?? 0) + q <= zMin + tolleranzaMm) {
          punti.push([parte.posizioni[k] ?? 0, parte.posizioni[k + 1] ?? 0]);
        }
      }
    }
  }
  return inviluppoConvesso(punti);
}

/**
 * Inclinazione (gradi) oltre la quale la lampada si ribalta: atan(d / h) sul lato dell'impronta più
 * vicino al baricentro. Negativa se il baricentro cade già fuori dall'impronta; 0 senza impronta.
 */
export function angoloCriticoGradi(baricentroMm: Punto3, impronta: readonly Punto2[]): number {
  if (impronta.length < 3) return 0;
  const [gx, gy, h] = baricentroMm;
  let d = Infinity;
  for (let i = 0; i < impronta.length; i++) {
    const a = impronta[i];
    const b = impronta[(i + 1) % impronta.length];
    if (!a || !b) continue;
    const lx = b[0] - a[0];
    const ly = b[1] - a[1];
    const l = Math.hypot(lx, ly);
    if (l === 0) continue;
    // Contorno antiorario: l'interno sta a sinistra di ogni lato (distanza con segno positiva).
    d = Math.min(d, (lx * (gy - a[1]) - ly * (gx - a[0])) / l);
  }
  if (!Number.isFinite(d)) return 0;
  return (Math.atan2(d, Math.max(h, 0)) * 180) / Math.PI;
}

export function livelloStabilita(angoloGradi: number): LivelloStabilita {
  if (angoloGradi < SOGLIA_PROBLEMA_GRADI) return 'problema';
  if (angoloGradi < SOGLIA_ATTENZIONE_GRADI) return 'attenzione';
  return 'stabile';
}

function scala2(p: Punto2, k: number): Punto2 {
  return [p[0] * k, p[1] * k];
}

/**
 * Diametro (o lato) minimo della base perché l'inclinazione critica arrivi a `sogliaGradi`.
 * La base si ingrandisce in pianta con la stessa forma e altezza: la sua massa cresce col quadrato
 * del diametro, il suo baricentro e l'impronta si allargano in proporzione. Il resto non cambia.
 * Restituisce il diametro attuale se basta già, null se nemmeno `massimoMm` basta.
 */
export function diametroBaseMinimo(
  fisse: readonly Massa[],
  base: Massa,
  impronta: readonly Punto2[],
  diametroMm: number,
  massimoMm: number,
  sogliaGradi = SOGLIA_ATTENZIONE_GRADI,
  passoMm = 5,
): number | null {
  const angolo = (d: number) => {
    const k = d / diametroMm;
    const [bx, by, bz] = base.baricentroMm;
    const g = sommaMasse([
      ...fisse,
      { grammi: base.grammi * k * k, baricentroMm: [bx * k, by * k, bz] },
    ]);
    return angoloCriticoGradi(
      g.baricentroMm,
      impronta.map((p) => scala2(p, k)),
    );
  };
  if (angolo(diametroMm) >= sogliaGradi) return diametroMm;
  if (angolo(massimoMm) < sogliaGradi) return null;
  let basso = diametroMm;
  let alto = massimoMm;
  for (let i = 0; i < 40; i++) {
    const medio = (basso + alto) / 2;
    if (angolo(medio) >= sogliaGradi) alto = medio;
    else basso = medio;
  }
  return Math.min(massimoMm, Math.ceil(alto / passoMm) * passoMm);
}

/**
 * Grammi di sabbia (nel baricentro della cavità) perché l'inclinazione critica arrivi a
 * `sogliaGradi`: 0 se basta già, null se nemmeno la cavità piena (`capacitaG`) basta.
 * Arrotondati per eccesso a 10 g.
 */
export function sabbiaNecessaria(
  masse: readonly Massa[],
  baricentroSabbiaMm: Punto3,
  impronta: readonly Punto2[],
  capacitaG: number,
  sogliaGradi = SOGLIA_ATTENZIONE_GRADI,
): number | null {
  const angolo = (g: number) =>
    angoloCriticoGradi(
      sommaMasse([...masse, { grammi: g, baricentroMm: baricentroSabbiaMm }]).baricentroMm,
      impronta,
    );
  if (angolo(0) >= sogliaGradi) return 0;
  if (angolo(capacitaG) < sogliaGradi) return null;
  let basso = 0;
  let alto = capacitaG;
  for (let i = 0; i < 40; i++) {
    const medio = (basso + alto) / 2;
    if (angolo(medio) >= sogliaGradi) alto = medio;
    else basso = medio;
  }
  return Math.min(capacitaG, Math.ceil(alto / 10) * 10);
}
