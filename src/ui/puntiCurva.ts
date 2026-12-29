import {
  MASSIMO_PUNTI,
  PUNTI_SPLINE_PREDEFINITI,
  RAGGIO_MINIMO,
  puntiOrdinati,
  raggioSpline,
} from '../geometry/profili/spline.ts';
import { raggioFianco } from '../geometry/supporto/regoleBase.ts';
import type { PuntoControllo } from '../geometry/tipi.ts';

/**
 * Regole di modifica dei punti del profilo a curva libera (EditorCurva), separate dal componente
 * per poterle provare senza browser.
 *
 * - Il primo punto resta sempre alla base (h = 0) e l'ultimo sul bordo alto (h = 1).
 * - Un punto non può superare in altezza i suoi vicini: la curva resta una funzione dell'altezza.
 * - Il raggio resta tra RAGGIO_MINIMO e 1 (1 = metà del diametro). Per la base il minimo dipende
 *   dalla quota: il fianco non può entrare in ciò che sta dentro.
 */

/** Distanza minima in altezza tra due punti vicini. */
export const DISTANZA_MINIMA = 0.02;

/**
 * Punti da mostrare: quelli salvati (ordinati, con il primo alla base e l'ultimo sul bordo alto),
 * oppure i predefiniti se sono meno di due.
 */
export function puntiIniziali(punti: readonly PuntoControllo[]): PuntoControllo[] {
  if (punti.length < 2) return [...PUNTI_SPLINE_PREDEFINITI];
  const ordinati = puntiOrdinati(punti);
  return ordinati.map((p, k) =>
    k === 0 ? { ...p, h: 0 } : k === ordinati.length - 1 ? { ...p, h: 1 } : p,
  );
}

/** Raggio tra i punti uniti con tratti dritti (fianco della base «a spigoli»). */
export const raggioSpezzata = (h: number, punti: readonly PuntoControllo[]): number =>
  raggioFianco({ punti: [...punti], raccordo: 'spigolo' }, h);

export function spostaPunto(
  punti: readonly PuntoControllo[],
  indice: number,
  verso: PuntoControllo,
  /** Raggio minimo a una quota: di solito quello della curva, più grande se dentro c'è qualcosa. */
  minimo: (h: number) => number = () => RAGGIO_MINIMO,
): PuntoControllo[] {
  const ultimo = punti.length - 1;
  const sotto = punti[indice - 1];
  const sopra = punti[indice + 1];
  let h: number;
  if (indice === 0) h = 0;
  else if (indice === ultimo) h = 1;
  else
    h = Math.min(
      Math.max(verso.h, (sotto?.h ?? 0) + DISTANZA_MINIMA),
      (sopra?.h ?? 1) - DISTANZA_MINIMA,
    );
  const r = Math.min(Math.max(verso.r, minimo(h)), 1);
  return punti.map((p, k) => (k === indice ? { h, r } : p));
}

/**
 * Aggiunge un punto. Senza posizione lo mette a metà del tratto più lungo, sulla curva attuale
 * (la forma non cambia finché non lo si sposta). Restituisce i punti e l'indice del nuovo punto,
 * oppure null se non si può (troppi punti o troppo vicino a un altro).
 */
export function aggiungiPunto(
  punti: readonly PuntoControllo[],
  posizione?: PuntoControllo,
  /** Forma attuale tra i punti: curva libera, se non è indicata. */
  raggio: (h: number, punti: readonly PuntoControllo[]) => number = raggioSpline,
  minimo: (h: number) => number = () => RAGGIO_MINIMO,
): { punti: PuntoControllo[]; indice: number } | null {
  if (punti.length >= MASSIMO_PUNTI) return null;
  let nuovo = posizione;
  if (!nuovo) {
    let migliore = 0;
    for (let k = 1; k < punti.length - 1; k++) {
      const a = (punti[k + 1]?.h ?? 0) - (punti[k]?.h ?? 0);
      const b = (punti[migliore + 1]?.h ?? 0) - (punti[migliore]?.h ?? 0);
      if (a > b) migliore = k;
    }
    const h = ((punti[migliore]?.h ?? 0) + (punti[migliore + 1]?.h ?? 1)) / 2;
    nuovo = { h, r: raggio(h, punti) };
  }
  const indice = punti.findIndex((p) => p.h > (nuovo?.h ?? 0));
  if (indice <= 0) return null;
  const sotto = punti[indice - 1] as PuntoControllo;
  const sopra = punti[indice] as PuntoControllo;
  if (nuovo.h - sotto.h < DISTANZA_MINIMA || sopra.h - nuovo.h < DISTANZA_MINIMA) return null;
  const r = Math.min(Math.max(nuovo.r, minimo(nuovo.h)), 1);
  return {
    punti: [...punti.slice(0, indice), { h: nuovo.h, r }, ...punti.slice(indice)],
    indice,
  };
}

/** Elimina un punto intermedio. Base e bordo alto non si eliminano. */
export function eliminaPunto(punti: readonly PuntoControllo[], indice: number): PuntoControllo[] {
  if (indice <= 0 || indice >= punti.length - 1) return [...punti];
  return punti.filter((_, k) => k !== indice);
}
