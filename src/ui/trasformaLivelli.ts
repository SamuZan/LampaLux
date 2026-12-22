import type { Sviluppo } from '../geometry/livelli.ts';
import { limitaLivello, LIMITI_LIVELLO } from '../store/azioniLivelli.ts';
import type { LivelloPosizionato } from '../store/schema.ts';

/**
 * Trasformazioni dei livelli del rilievo per l'editor 2D (EditorLivelli.tsx): spostare,
 * ridimensionare da un angolo, ruotare, pizzicare con due dita. Funzioni pure, testate in
 * tests/editor-livelli.test.ts.
 *
 * Si lavora in mm sul paralume sviluppato, con y verso l'alto: X = u · giro, Y = v · altezza.
 * Così le rotazioni sono quelle vere (come in src/geometry/livelli.ts) e un livello ruotato non
 * si deforma. Ogni risultato passa da `limitaLivello`, quindi resta nei limiti dello schema.
 */

export interface PuntoMm {
  x: number;
  y: number;
}

const RAD = Math.PI / 180;

/** Centro e misure del livello in mm. */
export function geometriaMm(livello: LivelloPosizionato, s: Sviluppo) {
  return {
    cx: livello.u * s.giroMm,
    cy: livello.v * s.altezzaMm,
    w: livello.larghezza * s.giroMm,
    h: livello.altezza * s.altezzaMm,
  };
}

/** Da coordinate del livello (centro, assi ruotati) a coordinate del paralume. */
export function localeAMondo(livello: LivelloPosizionato, s: Sviluppo, p: PuntoMm): PuntoMm {
  const { cx, cy } = geometriaMm(livello, s);
  const c = Math.cos(livello.rotazioneDeg * RAD);
  const n = Math.sin(livello.rotazioneDeg * RAD);
  return { x: cx + p.x * c - p.y * n, y: cy + p.x * n + p.y * c };
}

/** Il contrario di `localeAMondo`. */
export function mondoALocale(livello: LivelloPosizionato, s: Sviluppo, p: PuntoMm): PuntoMm {
  const { cx, cy } = geometriaMm(livello, s);
  const c = Math.cos(livello.rotazioneDeg * RAD);
  const n = Math.sin(livello.rotazioneDeg * RAD);
  const dx = p.x - cx;
  const dy = p.y - cy;
  return { x: dx * c + dy * n, y: -dx * n + dy * c };
}

/** Livello con centro, misure in mm e rotazione dati (poi riportato nei limiti). */
function conGeometria<L extends LivelloPosizionato>(
  livello: L,
  s: Sviluppo,
  g: { cx: number; cy: number; w: number; h: number; rotazioneDeg?: number },
): L {
  return limitaLivello({
    ...livello,
    u: g.cx / s.giroMm,
    v: g.cy / s.altezzaMm,
    larghezza: g.w / s.giroMm,
    altezza: g.h / s.altezzaMm,
    rotazioneDeg: g.rotazioneDeg ?? livello.rotazioneDeg,
  });
}

/** Testi: con le proporzioni bloccate anche le lettere crescono dello stesso fattore. */
function conLettereScalate<L extends LivelloPosizionato>(livello: L, fattore: number): L {
  if (livello.tipo !== 'testo') return livello;
  return { ...livello, dimensioneMm: livello.dimensioneMm * fattore };
}

/** Sposta di (dx, dy) mm; lungo il giro si passa la cucitura e si ricompare dall'altra parte. */
export function spostaDi<L extends LivelloPosizionato>(
  livello: L,
  s: Sviluppo,
  dx: number,
  dy: number,
): L {
  const g = geometriaMm(livello, s);
  return conGeometria(livello, s, { ...g, cx: g.cx + dx, cy: g.cy + dy });
}

/** Misure minime in mm (quelle di LIMITI_LIVELLO). */
const minimi = (s: Sviluppo) => ({
  w: LIMITI_LIVELLO.larghezza.min * s.giroMm,
  h: LIMITI_LIVELLO.altezza.min * s.altezzaMm,
});

/** Scala intorno al centro dello stesso fattore in larghezza e in altezza (+ e −, pizzico). */
export function scalaDi<L extends LivelloPosizionato>(livello: L, s: Sviluppo, fattore: number): L {
  const g = geometriaMm(livello, s);
  const min = minimi(s);
  const f = Math.max(fattore, min.w / g.w, min.h / g.h);
  return conLettereScalate(conGeometria(livello, s, { ...g, w: g.w * f, h: g.h * f }), f);
}

/**
 * Ridimensiona trascinando l'angolo (sx, sy) (±1: destra/sinistra, alto/basso nel livello):
 * l'angolo opposto resta fermo. Con `bloccate` il rapporto tra le misure in mm non cambia e il
 * puntatore si proietta sulla diagonale; i testi bloccati scalano anche le lettere.
 */
export function ridimensionaDaAngolo<L extends LivelloPosizionato>(
  iniziale: L,
  s: Sviluppo,
  angolo: { sx: number; sy: number },
  puntatore: PuntoMm,
  bloccate: boolean,
): L {
  const g = geometriaMm(iniziale, s);
  const min = minimi(s);
  const fermo = { x: (-angolo.sx * g.w) / 2, y: (-angolo.sy * g.h) / 2 };
  const p = mondoALocale(iniziale, s, puntatore);
  const dx = angolo.sx * (p.x - fermo.x);
  const dy = angolo.sy * (p.y - fermo.y);
  let w: number;
  let h: number;
  let fattore = 1;
  if (bloccate) {
    fattore = Math.max((dx * g.w + dy * g.h) / (g.w * g.w + g.h * g.h), min.w / g.w, min.h / g.h);
    w = g.w * fattore;
    h = g.h * fattore;
  } else {
    w = Math.max(dx, min.w);
    h = Math.max(dy, min.h);
  }
  const centro = localeAMondo(iniziale, s, {
    x: fermo.x + (angolo.sx * w) / 2,
    y: fermo.y + (angolo.sy * h) / 2,
  });
  const risultato = conGeometria(iniziale, s, { cx: centro.x, cy: centro.y, w, h });
  return bloccate ? conLettereScalate(risultato, fattore) : risultato;
}

/** Arrotonda l'angolo a multipli di `passo` gradi (Maiusc mentre si ruota). */
export const agganciaAngolo = (gradi: number, passo: number) => Math.round(gradi / passo) * passo;

/** Ruota il livello in modo che la maniglia (sopra il centro) punti verso il puntatore. */
export function ruotaVerso<L extends LivelloPosizionato>(
  livello: L,
  s: Sviluppo,
  puntatore: PuntoMm,
  passoAggancio?: number,
): L {
  const { cx, cy } = geometriaMm(livello, s);
  const gradi = Math.atan2(puntatore.y - cy, puntatore.x - cx) / RAD - 90;
  const rotazioneDeg = passoAggancio ? agganciaAngolo(gradi, passoAggancio) : gradi;
  return limitaLivello({ ...livello, rotazioneDeg });
}

export function ruotaDi<L extends LivelloPosizionato>(livello: L, gradi: number): L {
  return limitaLivello({ ...livello, rotazioneDeg: livello.rotazioneDeg + gradi });
}

/**
 * Due dita: da (a0, b0) a (a, b). Il livello segue le dita come una foto: si sposta con il punto
 * medio, scala con la distanza e ruota con l'angolo tra le due dita (proporzioni sempre bloccate).
 */
export function pizzica<L extends LivelloPosizionato>(
  iniziale: L,
  s: Sviluppo,
  da: readonly [PuntoMm, PuntoMm],
  a: readonly [PuntoMm, PuntoMm],
): L {
  const g = geometriaMm(iniziale, s);
  const min = minimi(s);
  const distanza = (p: readonly [PuntoMm, PuntoMm]) => Math.hypot(p[1].x - p[0].x, p[1].y - p[0].y);
  const direzione = (p: readonly [PuntoMm, PuntoMm]) =>
    Math.atan2(p[1].y - p[0].y, p[1].x - p[0].x);
  const medio = (p: readonly [PuntoMm, PuntoMm]) => ({
    x: (p[0].x + p[1].x) / 2,
    y: (p[0].y + p[1].y) / 2,
  });
  const d0 = distanza(da);
  if (d0 < 1e-6) return iniziale;
  const f = Math.max(distanza(a) / d0, min.w / g.w, min.h / g.h);
  const giro = direzione(a) - direzione(da);
  const m0 = medio(da);
  const m = medio(a);
  // Il centro ruota e scala intorno al punto medio, che segue le dita.
  const vx = (g.cx - m0.x) * f;
  const vy = (g.cy - m0.y) * f;
  const cx = m.x + vx * Math.cos(giro) - vy * Math.sin(giro);
  const cy = m.y + vx * Math.sin(giro) + vy * Math.cos(giro);
  const risultato = conGeometria(iniziale, s, {
    cx,
    cy,
    w: g.w * f,
    h: g.h * f,
    rotazioneDeg: iniziale.rotazioneDeg + giro / RAD,
  });
  return conLettereScalate(risultato, f);
}

/**
 * Nuove misure da un campo numerico (in mm). Con le proporzioni bloccate l'altra misura segue
 * nello stesso rapporto e le lettere dei testi scalano.
 */
export function conMisura<L extends LivelloPosizionato>(
  livello: L,
  s: Sviluppo,
  lato: 'larghezza' | 'altezza',
  mm: number,
): L {
  const g = geometriaMm(livello, s);
  const attuale = lato === 'larghezza' ? g.w : g.h;
  if (livello.proporzioniBloccate) return scalaDi(livello, s, mm / attuale);
  return conGeometria(livello, s, { ...g, [lato === 'larghezza' ? 'w' : 'h']: mm });
}

/** Margine intorno al testo, in multipli dell'altezza delle lettere. */
const MARGINE_TESTO = 0.15;

/**
 * Rettangolo che contiene il testo, dato il rapporto tra la riga più lunga e l'altezza delle
 * lettere (misurato con `measureText`, vedi EditorLivelli). Centro e rotazione non cambiano.
 */
export function adattaAlTesto<L extends LivelloPosizionato>(
  livello: L,
  s: Sviluppo,
  rigaPiuLungaSuCorpo: number,
): L {
  if (livello.tipo !== 'testo') return livello;
  const g = geometriaMm(livello, s);
  const corpo = livello.dimensioneMm;
  const righe = livello.contenuto.split('\n').length;
  const w = (Math.max(rigaPiuLungaSuCorpo, 0.5) + 2 * MARGINE_TESTO) * corpo;
  const h = (1 + (righe - 1) * livello.interlinea + 2 * MARGINE_TESTO) * corpo;
  return conGeometria(livello, s, { ...g, w, h });
}

/**
 * Misure di un'immagine nuova: alta come metà del paralume con le sue proporzioni, ridotta se non
 * entra nel giro. Restituisce le frazioni `larghezza` e `altezza`.
 */
export function misureImmagineNuova(
  s: Sviluppo,
  pxLarghezza: number,
  pxAltezza: number,
): { larghezza: number; altezza: number } {
  const rapporto = pxLarghezza > 0 && pxAltezza > 0 ? pxLarghezza / pxAltezza : 1;
  let h = s.altezzaMm * 0.5;
  let w = h * rapporto;
  if (w > s.giroMm * 0.9) {
    w = s.giroMm * 0.9;
    h = w / rapporto;
  }
  return { larghezza: w / s.giroMm, altezza: h / s.altezzaMm };
}
