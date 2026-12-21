/**
 * Controllo dell'anteprima 3D da tastiera (WCAG 2.1.1): le frecce ruotano la camera intorno alla
 * lampada, Pagina su/giù la spostano in verticale, + e − la avvicinano o allontanano. Calcolo puro sulle coordinate della camera relative
 * al punto osservato, senza dipendere da three.js, così si può testare.
 */

export type ComandoCamera =
  'sinistra' | 'destra' | 'su' | 'giu' | 'alza' | 'abbassa' | 'avvicina' | 'allontana';

export interface Vettore {
  x: number;
  y: number;
  z: number;
}

export interface LimitiCamera {
  /** Angolo massimo dalla verticale (come maxPolarAngle di OrbitControls). */
  polareMax: number;
  distanzaMin: number;
  distanzaMax: number;
}

const PASSO_ANGOLO = Math.PI / 24; // 7,5°
const FATTORE_ZOOM = 1.15;
const POLARE_MIN = 0.05;

export function comandoDaTasto(tasto: string): ComandoCamera | null {
  switch (tasto) {
    case 'ArrowLeft':
      return 'sinistra';
    case 'ArrowRight':
      return 'destra';
    case 'ArrowUp':
      return 'su';
    case 'ArrowDown':
      return 'giu';
    case 'PageUp':
      return 'alza';
    case 'PageDown':
      return 'abbassa';
    case '+':
    case '=':
      return 'avvicina';
    case '-':
    case '_':
      return 'allontana';
    default:
      return null;
  }
}

/** Nuova posizione della camera relativa al punto osservato (y verso l'alto). */
export function muoviCamera(
  offset: Vettore,
  comando: ComandoCamera,
  limiti: LimitiCamera,
): Vettore {
  let raggio = Math.hypot(offset.x, offset.y, offset.z);
  if (raggio === 0) return offset;
  let azimut = Math.atan2(offset.x, offset.z);
  let polare = Math.acos(Math.min(Math.max(offset.y / raggio, -1), 1));

  if (comando === 'sinistra') azimut -= PASSO_ANGOLO;
  if (comando === 'destra') azimut += PASSO_ANGOLO;
  if (comando === 'su') polare -= PASSO_ANGOLO;
  if (comando === 'giu') polare += PASSO_ANGOLO;
  if (comando === 'avvicina') raggio /= FATTORE_ZOOM;
  if (comando === 'allontana') raggio *= FATTORE_ZOOM;

  polare = Math.min(Math.max(polare, POLARE_MIN), limiti.polareMax);
  raggio = Math.min(Math.max(raggio, limiti.distanzaMin), limiti.distanzaMax);
  return {
    x: raggio * Math.sin(polare) * Math.sin(azimut),
    y: raggio * Math.cos(polare),
    z: raggio * Math.sin(polare) * Math.cos(azimut),
  };
}

/** Spostamento verticale per un tasto Pagina su/giù: una frazione della distanza dalla lampada. */
export const PASSO_VERTICALE = 0.1;

/**
 * Pan solo verticale: il punto osservato resta sull'asse della lampada (x = z = 0), così la
 * lampada resta centrata, e in altezza tra il pavimento e la cima. Restituisce lo spostamento da
 * applicare insieme al punto osservato e alla camera (che quindi non ruota).
 */
export function correzioneBersaglio(bersaglio: Vettore, altezzaMassima: number): Vettore {
  const y = Math.min(Math.max(bersaglio.y, 0), Math.max(altezzaMassima, 0));
  return { x: -bersaglio.x, y: y - bersaglio.y, z: -bersaglio.z };
}
