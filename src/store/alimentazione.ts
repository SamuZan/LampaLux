import type { Lampadina } from '../data/schemaLampadina.ts';
import type { Alimentazione, Progetto } from './schema.ts';

/**
 * Lampada a filo o a batteria (compito 14.4a): con quali alimentazioni funziona una lampadina, quanti
 * lumen dà e come si accende. Funzioni pure, usate prima di chiamare src/physics.
 */

type Lampada = Pick<Progetto['lampada'], 'tipo' | 'alimentazione'>;

/** La sospensione pende dal suo cavo: la scelta «a batteria» resta salvata, ma lì non vale. */
export const alimentazioneInUso = ({ tipo, alimentazione }: Lampada): Alimentazione['tipo'] =>
  tipo === 'sospensione' ? 'filo' : alimentazione.tipo;

/** Alimentazioni con cui la lampadina funziona, dalla preferita. */
export function alimentazioniLampadina(l: Lampadina): Alimentazione['tipo'][] {
  if (!l.ricaricabile) return ['filo'];
  // Se si ricarica solo dalla presa USB, il cavo di rete della lampada non le serve.
  return l.ricaricabile.ricarica === 'usb'
    ? ['lampadina_ricaricabile']
    : ['lampadina_ricaricabile', 'filo'];
}

/** Lampadina con il flusso che dà davvero con l'alimentazione scelta. */
export function lampadinaInUso<L extends Lampadina | null>(l: L, lampada: Lampada): L {
  const lumen = l?.ricaricabile?.lumenABatteria;
  return l && lumen && alimentazioneInUso(lampada) === 'lampadina_ricaricabile'
    ? { ...l, lumen }
    : l;
}

/** true se la simulazione a batteria usa i lumen a rete, perché quelli a batteria non si conoscono. */
export const lumenABatteriaIgnoti = (l: Lampadina, lampada: Lampada): boolean =>
  alimentazioneInUso(lampada) === 'lampadina_ricaricabile' &&
  l.ricaricabile !== null &&
  l.ricaricabile.lumenABatteria === null;

export type ModoAccensione = 'telecomando' | 'app' | 'pulsante' | 'interruttore';

/** Come si accende la lampada, dai dati della lampadina: la base non ha pulsanti. */
export function modiAccensione(l: Lampadina, lampada: Lampada): ModoAccensione[] {
  const modi: ModoAccensione[] = [];
  if (l.ricaricabile?.telecomando) modi.push('telecomando');
  if (l.smart) modi.push('app');
  if (modi.length > 0) return modi;
  return [alimentazioneInUso(lampada) === 'lampadina_ricaricabile' ? 'pulsante' : 'interruttore'];
}
