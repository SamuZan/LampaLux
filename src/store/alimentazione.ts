import type { AlimentazioneSorgente, Lampadina } from '../data/schemaLampadina.ts';
import type { Alimentazione, Progetto } from './schema.ts';

/**
 * Lampada a filo o a batteria (compito 14.4a): con quali alimentazioni funziona una lampadina, quanti
 * lumen dà e come si accende. Funzioni pure, usate prima di chiamare src/physics.
 */

type Lampada = Pick<Progetto['lampada'], 'tipo' | 'alimentazione'>;

/** La sospensione pende dal suo cavo: la scelta «a batteria» resta salvata, ma lì non vale. */
export const alimentazioneInUso = ({ tipo, alimentazione }: Lampada): Alimentazione['tipo'] =>
  tipo === 'sospensione' ? 'filo' : alimentazione.tipo;

/**
 * Cosa alimenta la luce, per tutte le lampadine (compito 14.4b): unico posto che legge i campi della
 * scheda. `batteria` = solo la sua batteria interna, perché l'attacco la regge e basta.
 */
export function alimentazioneLuce(l: Lampadina): AlimentazioneSorgente | { tipo: 'batteria' } {
  if (l.modulo) {
    const { alimentazione, driver } = l.modulo;
    // Con il driver esterno il kit, com'è venduto, va alla rete anche se al disco arrivano 5 V.
    return alimentazione.tipo === 'bassa_tensione' &&
      alimentazione.volt === 5 &&
      driver.tipo === 'integrato'
      ? { tipo: 'usb_5V', correnteMa: null, comando: null }
      : { tipo: 'rete_230V' };
  }
  // Se si ricarica solo dalla presa USB, il cavo di rete della lampada non le serve.
  if (l.ricaricabile?.ricarica === 'usb') return { tipo: 'batteria' };
  return l.alimentazione ?? { tipo: 'rete_230V' };
}

/** Alimentazioni con cui la lampadina funziona, dalla preferita. */
export function alimentazioniLampadina(l: Lampadina): Alimentazione['tipo'][] {
  switch (alimentazioneLuce(l).tipo) {
    case 'usb_5V':
      return ['power_bank'];
    case 'batteria':
      return ['lampadina_ricaricabile'];
    case 'rete_230V':
      return l.ricaricabile ? ['lampadina_ricaricabile', 'filo'] : ['filo'];
  }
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
