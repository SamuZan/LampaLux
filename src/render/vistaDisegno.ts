import type { StatoApp } from '../store/progetto.ts';
import { ID_STEP } from '../store/progetto.ts';
import { lampadinaScelta } from './luceLampadina.ts';

/**
 * Quando l'anteprima della lampada è un disegno a linee e quando è illuminata. Il disegno è la
 * vista di partenza e torna ogni volta che la lampada non può essere accesa: interruttore spento
 * o lampadina non scelta. Nello step del materiale, invece, una lampada spenta resta colorata:
 * lì si sceglie il colore della plastica.
 */
type Stato = Pick<StatoApp, 'progetto' | 'stepCorrente' | 'vistaDisegno'>;

/** C'è una lampadina e l'interruttore è acceso. */
export const puoIlluminare = ({ progetto }: Pick<StatoApp, 'progetto'>): boolean =>
  progetto.lampadina.acceso && lampadinaScelta(progetto.lampadina) !== null;

export function inDisegno(stato: Stato, vista: 'lampada' | 'stanza'): boolean {
  if (vista === 'stanza') return false;
  if (stato.vistaDisegno) return true;
  return !puoIlluminare(stato) && ID_STEP[stato.stepCorrente] !== 'materiale';
}

/** Per l'alone dietro la scena: la lampada si vede accesa. */
export function lampadaIlluminata(stato: Stato, vista: 'lampada' | 'stanza'): boolean {
  return stato.progetto.lampadina.acceso && !inDisegno(stato, vista);
}
