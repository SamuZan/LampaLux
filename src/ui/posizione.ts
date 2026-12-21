/** Calcolo della posizione dei riquadri sospesi (Tooltip), separato per poterlo testare. */

export interface Rettangolo {
  top: number;
  left: number;
  width: number;
  height: number;
}

export interface Posizione {
  top: number;
  left: number;
  sopra: boolean;
}

export const MARGINE_SCHERMO = 8;
const DISTANZA = 8;

/**
 * Posiziona un riquadro largo `larghezza` e alto `altezza` sotto l'ancora, centrato, senza uscire
 * dallo schermo. Se sotto non c'è spazio ma sopra sì, lo mette sopra.
 */
export function posizionaRiquadro(
  ancora: Rettangolo,
  larghezza: number,
  altezza: number,
  schermo: { width: number; height: number },
): Posizione {
  const centro = ancora.left + ancora.width / 2;
  const maxLeft = Math.max(MARGINE_SCHERMO, schermo.width - larghezza - MARGINE_SCHERMO);
  const left = Math.min(Math.max(centro - larghezza / 2, MARGINE_SCHERMO), maxLeft);

  const sotto = ancora.top + ancora.height + DISTANZA;
  const sopra = ancora.top - DISTANZA - altezza;
  const entraSotto = sotto + altezza <= schermo.height - MARGINE_SCHERMO;
  const entraSopra = sopra >= MARGINE_SCHERMO;
  if (!entraSotto && entraSopra) return { top: sopra, left, sopra: true };
  return { top: sotto, left, sopra: false };
}
