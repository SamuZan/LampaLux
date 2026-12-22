import { areaRitaglio, type Ritaglio } from '../geometry/texture/editor/ritaglio.ts';

/**
 * Gesti sul riquadro di ritaglio dell'editor delle texture (compito 13.5b): funzioni pure, in
 * frazioni 0-1 dell'immagine già girata. `proporzione` è larghezza / altezza dell'immagine in
 * pixel. Un riquadro `quadrato` è sempre quadrato in pixel, quindi coincide con quello ritagliato.
 */

/** Lato minimo del riquadro, in frazione dell'immagine. */
export const LATO_MINIMO = 0.05;

export const ANGOLI = ['alto-sinistra', 'alto-destra', 'basso-sinistra', 'basso-destra'] as const;
export type Angolo = (typeof ANGOLI)[number];

const limita = (v: number, min: number, max: number) => Math.max(min, Math.min(v, max));

/** Riporta il riquadro dentro l'immagine senza cambiarne le misure. */
export function sposta(r: Ritaglio, dx: number, dy: number): Ritaglio {
  return {
    ...r,
    x: limita(r.x + dx, 0, 1 - r.larghezza),
    y: limita(r.y + dy, 0, 1 - r.altezza),
  };
}

/** Porta un angolo in (x, y) tenendo fermo quello opposto. */
export function ridimensiona(
  r: Ritaglio,
  angolo: Angolo,
  x: number,
  y: number,
  proporzione: number,
): Ritaglio {
  const sinistra = angolo.endsWith('sinistra');
  const alto = angolo.startsWith('alto');
  const fissoX = sinistra ? r.x + r.larghezza : r.x;
  const fissoY = alto ? r.y + r.altezza : r.y;
  const spazioX = sinistra ? fissoX : 1 - fissoX;
  const spazioY = alto ? fissoY : 1 - fissoY;
  let larghezza = sinistra ? fissoX - x : x - fissoX;
  let altezza = alto ? fissoY - y : y - fissoY;
  if (r.quadrato) {
    const minimo = Math.max(LATO_MINIMO, LATO_MINIMO / proporzione);
    larghezza = Math.max(larghezza, altezza / proporzione, minimo);
    larghezza = Math.min(larghezza, spazioX, spazioY / proporzione);
    altezza = larghezza * proporzione;
  } else {
    larghezza = Math.min(Math.max(larghezza, LATO_MINIMO), spazioX);
    altezza = Math.min(Math.max(altezza, LATO_MINIMO), spazioY);
  }
  return sposta(
    {
      ...r,
      x: sinistra ? fissoX - larghezza : fissoX,
      y: alto ? fissoY - altezza : fissoY,
      larghezza,
      altezza,
    },
    0,
    0,
  );
}

/** Larghezza massima del riquadro: tutta l'immagine, o il suo quadrato più grande. */
export const larghezzaMassima = (quadrato: boolean, proporzione: number) =>
  quadrato ? Math.min(1, 1 / proporzione) : 1;

/** Cambia le misure tenendo fermo il centro, finché sta nell'immagine. */
export function conMisure(
  r: Ritaglio,
  misure: { larghezza?: number; altezza?: number },
  proporzione: number,
): Ritaglio {
  const larghezza = limita(
    misure.larghezza ?? r.larghezza,
    LATO_MINIMO,
    larghezzaMassima(r.quadrato, proporzione),
  );
  const altezza = r.quadrato
    ? Math.min(1, larghezza * proporzione)
    : limita(misure.altezza ?? r.altezza, LATO_MINIMO, 1);
  return sposta(
    { ...r, larghezza, altezza },
    (r.larghezza - larghezza) / 2,
    (r.altezza - altezza) / 2,
  );
}

/** Il quadrato più grande al centro del riquadro. */
export function rendiQuadrato(r: Ritaglio, larghezzaPx: number, altezzaPx: number): Ritaglio {
  const area = areaRitaglio(larghezzaPx, altezzaPx, { ...r, quadrato: true });
  return {
    x: area.x / larghezzaPx,
    y: area.y / altezzaPx,
    larghezza: area.larghezza / larghezzaPx,
    altezza: area.altezza / altezzaPx,
    quadrato: true,
  };
}

/** Il riquadro segue l'immagine quando gira di 90° in senso orario. */
export const giraRiquadro = (r: Ritaglio): Ritaglio =>
  sposta(
    { ...r, x: 1 - r.y - r.altezza, y: r.x, larghezza: r.altezza, altezza: r.larghezza },
    0,
    0,
  );
