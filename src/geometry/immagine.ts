import type { MappaGrigi } from './tipi.ts';

/**
 * Lettura di una MappaGrigi con interpolazione bilineare.
 * `u` va da 0 (bordo sinistro) a 1 (bordo destro) e si ripete, perché l'immagine fa il giro del
 * paralume; `v` va da 0 (in alto) a 1 (in basso) ed è limitato ai bordi.
 */
export function grigio(mappa: MappaGrigi, u: number, v: number): number {
  const { larghezza: l, altezza: a, valori } = mappa;
  const x = (((u % 1) + 1) % 1) * l - 0.5;
  const y = Math.min(Math.max(v, 0), 1) * a - 0.5;
  const x0 = Math.floor(x);
  const y0 = Math.min(Math.max(Math.floor(y), 0), a - 1);
  const y1 = Math.min(y0 + 1, a - 1);
  const fx = x - x0;
  const fy = Math.min(Math.max(y - y0, 0), 1);
  const colonna = (c: number) => ((c % l) + l) % l;
  const at = (c: number, r: number) => valori[r * l + colonna(c)] ?? 0;
  const sopra = at(x0, y0) * (1 - fx) + at(x0 + 1, y0) * fx;
  const sotto = at(x0, y1) * (1 - fx) + at(x0 + 1, y1) * fx;
  return sopra * (1 - fy) + sotto * fy;
}

/**
 * Da pixel RGBA (come quelli di ImageData) a MappaGrigi. Il grigio è la media dei tre canali: le
 * immagini previste sono già in scala di grigi, dove i canali sono uguali. Le parti trasparenti
 * contano come `trasparente`: bianco (1) per il paralume, 0 per le texture, dove il nero è liscio.
 */
export function mappaDaRgba(
  rgba: Uint8ClampedArray,
  larghezza: number,
  altezza: number,
  trasparente: 0 | 1 = 1,
): MappaGrigi {
  const valori = new Float32Array(larghezza * altezza);
  for (let k = 0; k < valori.length; k++) {
    const r = rgba[k * 4] ?? 0;
    const g = rgba[k * 4 + 1] ?? 0;
    const b = rgba[k * 4 + 2] ?? 0;
    const alfa = (rgba[k * 4 + 3] ?? 255) / 255;
    valori[k] = ((r + g + b) / 765) * alfa + trasparente * (1 - alfa);
  }
  return { larghezza, altezza, valori };
}
