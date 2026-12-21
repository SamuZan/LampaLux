/**
 * Geometria e tastiera della ruota dei colori (ColorWheel). Tonalità = angolo in senso orario
 * dall'alto (0° = rosso in alto, come il conic-gradient CSS), saturazione = distanza dal centro
 * divisa per il raggio (0 = bianco al centro, 1 = colore pieno sul bordo).
 */

export interface TonalitaSaturazione {
  /** Gradi, 0 ≤ h < 360. */
  h: number;
  /** 0–1. */
  s: number;
}

const GRADI = 180 / Math.PI;
const limita01 = (x: number) => Math.min(1, Math.max(0, x));
const giro = (h: number) => ((h % 360) + 360) % 360;

/** Punto (rispetto al centro, y verso il basso come sullo schermo) → tonalità e saturazione. */
export function coloreDaPunto(x: number, y: number, raggio: number): TonalitaSaturazione {
  const distanza = Math.hypot(x, y);
  // Al centro esatto la tonalità non è definita: si tiene 0, la saturazione è comunque 0.
  const h = distanza === 0 ? 0 : giro(Math.atan2(x, -y) * GRADI);
  return { h: Math.round(h * 10) / 10, s: limita01(distanza / raggio) };
}

/** Tonalità e saturazione → punto rispetto al centro (inversa di `coloreDaPunto`). */
export function puntoDaColore({ h, s }: TonalitaSaturazione, raggio: number) {
  const a = h / GRADI;
  return { x: s * raggio * Math.sin(a), y: -s * raggio * Math.cos(a) };
}

/** Passi della tastiera: 1° / 1%, con Maiusc 10° / 10%. */
const PASSO_H = 1;
const PASSO_S = 0.01;
const MOLTIPLICATORE_MAIUSC = 10;

/**
 * Tasto premuto sulla ruota → nuovo colore, o null se il tasto non la riguarda.
 * Sinistra/destra: tonalità (in giro, oltre 360° si riparte da 0); su/giù: saturazione;
 * Home/Fine: saturazione minima/massima.
 */
export function coloreDaTasto(
  c: TonalitaSaturazione,
  tasto: string,
  maiuscolo: boolean,
): TonalitaSaturazione | null {
  const m = maiuscolo ? MOLTIPLICATORE_MAIUSC : 1;
  // Arrotondamento ai passi, per non accumulare errori dei numeri in virgola mobile.
  const s = (valore: number) => Math.round(limita01(valore) * 100) / 100;
  switch (tasto) {
    case 'ArrowRight':
      return { ...c, h: giro(c.h + PASSO_H * m) };
    case 'ArrowLeft':
      return { ...c, h: giro(c.h - PASSO_H * m) };
    case 'ArrowUp':
      return { ...c, s: s(c.s + PASSO_S * m) };
    case 'ArrowDown':
      return { ...c, s: s(c.s - PASSO_S * m) };
    case 'Home':
      return { ...c, s: 0 };
    case 'End':
      return { ...c, s: 1 };
    default:
      return null;
  }
}

/** Indice del nome della tonalità (12 settori da 30°, centrati: 0 = rosso, 1 = arancione…). */
export const indiceTonalita = (h: number) => Math.round(giro(h) / 30) % 12;
