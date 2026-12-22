import type { MappaGrigi } from '../../tipi.ts';

/** Quarti di giro in senso orario, in gradi. */
export type Rotazione = 0 | 90 | 180 | 270;

/** Riquadro in frazioni 0-1 dell'immagine; `x` da sinistra, `y` dall'alto. */
export interface Ritaglio {
  x: number;
  y: number;
  larghezza: number;
  altezza: number;
  /** Tiene il quadrato più grande al centro del riquadro. */
  quadrato: boolean;
}

/** Riquadro in pixel interi. */
export interface AreaPixel {
  x: number;
  y: number;
  larghezza: number;
  altezza: number;
}

/** Nuova mappa i cui pixel si leggono dall'originale all'indice `da(colonna, riga)`. */
function ricomponi(
  mappa: MappaGrigi,
  larghezza: number,
  altezza: number,
  da: (colonna: number, riga: number) => number,
): MappaGrigi {
  const valori = new Float32Array(larghezza * altezza);
  for (let r = 0; r < altezza; r++)
    for (let c = 0; c < larghezza; c++) valori[r * larghezza + c] = mappa.valori[da(c, r)] ?? 0;
  return { larghezza, altezza, valori };
}

export function ruota(mappa: MappaGrigi, rotazione: Rotazione): MappaGrigi {
  const { larghezza: l, altezza: a } = mappa;
  switch (rotazione) {
    case 0:
      return mappa;
    case 90:
      return ricomponi(mappa, a, l, (c, r) => (a - 1 - c) * l + r);
    case 180:
      return ricomponi(mappa, l, a, (c, r) => (a - 1 - r) * l + (l - 1 - c));
    case 270:
      return ricomponi(mappa, a, l, (c, r) => c * l + (l - 1 - r));
  }
}

/** Posizione e lunghezza in pixel di un lato del riquadro: almeno 1 pixel, mai fuori. */
function lato(inizio: number, lunghezza: number, n: number): [number, number] {
  const pixel = Math.min(Math.max(Math.round(lunghezza * n), 1), n);
  return [Math.min(Math.max(Math.round(inizio * n), 0), n - pixel), pixel];
}

/** Il riquadro davvero ritagliato da un'immagine di `l` × `a` pixel, anche per disegnarlo. */
export function areaRitaglio(l: number, a: number, ritaglio: Ritaglio): AreaPixel {
  const [x, larghezza] = lato(ritaglio.x, ritaglio.larghezza, l);
  const [y, altezza] = lato(ritaglio.y, ritaglio.altezza, a);
  if (!ritaglio.quadrato) return { x, y, larghezza, altezza };
  const q = Math.min(larghezza, altezza);
  return {
    x: x + Math.floor((larghezza - q) / 2),
    y: y + Math.floor((altezza - q) / 2),
    larghezza: q,
    altezza: q,
  };
}

export function ritaglia(mappa: MappaGrigi, ritaglio: Ritaglio): MappaGrigi {
  const { larghezza: l, altezza: a } = mappa;
  const area = areaRitaglio(l, a, ritaglio);
  if (area.larghezza === l && area.altezza === a) return mappa;
  return ricomponi(mappa, area.larghezza, area.altezza, (c, r) => (area.y + r) * l + area.x + c);
}
