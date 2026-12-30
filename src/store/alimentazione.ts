import { POWER_BANK, type PowerBank } from '../data/powerbank.ts';
import type { AlimentazioneSorgente, Lampadina } from '../data/schemaLampadina.ts';
import type { Alimentazione, DatiPowerBank, Progetto } from './schema.ts';

/**
 * Lampada a filo o a batteria (compito 14.4a): con quali alimentazioni funziona una lampadina, quanti
 * lumen dà e come si accende. Funzioni pure, usate prima di chiamare src/physics.
 */

type Lampada = Pick<Progetto['lampada'], 'tipo' | 'alimentazione'>;

/** La sospensione pende dal suo cavo: la scelta «a batteria» resta salvata, ma lì non vale. */
export const alimentazioneInUso = ({ tipo, alimentazione }: Lampada): Alimentazione['tipo'] =>
  tipo === 'sospensione' ? 'filo' : alimentazione.tipo;

/** Dati di un modello del database, nella forma salvata nel progetto. */
export const datiPowerBank = (p: PowerBank): DatiPowerBank => ({
  misureMm: { ...p.misureMm },
  massaG: p.massaG,
  energia: p.capacitaNominaleMah,
});

/** Il più corto dell'elenco: è quello che entra più facilmente nella base. */
export const POWER_BANK_PREDEFINITO: PowerBank = POWER_BANK.reduce((a, b) =>
  b.misureMm.l < a.misureMm.l ? b : a,
);

/** Modello del database con questi dati; null se l'utente ha scritto le misure del suo. */
export const modelloPowerBank = (dati: DatiPowerBank): PowerBank | null =>
  POWER_BANK.find(
    ({ misureMm: m, massaG, capacitaNominaleMah }) =>
      m.l === dati.misureMm.l &&
      m.w === dati.misureMm.w &&
      m.h === dati.misureMm.h &&
      massaG === dati.massaG &&
      capacitaNominaleMah === dati.energia,
  ) ?? null;

/**
 * Modifica di `lampada` per cambiare alimentazione: il power bank scelto resta da parte e si ritrova
 * tornando indietro. Ogni pulsante che cambia alimentazione passa da qui.
 */
export function passaA(
  { alimentazione, powerBank }: Pick<Progetto['lampada'], 'alimentazione' | 'powerBank'>,
  tipo: Alimentazione['tipo'],
): Pick<Progetto['lampada'], 'alimentazione' | 'powerBank'> {
  let ultimo = powerBank;
  if (alimentazione.tipo === 'power_bank') {
    const { misureMm, massaG, energia } = alimentazione;
    ultimo = { misureMm, massaG, energia };
  }
  return {
    alimentazione:
      tipo === 'power_bank'
        ? { tipo, ...(ultimo ?? datiPowerBank(POWER_BANK_PREDEFINITO)) }
        : { tipo },
    powerBank: ultimo,
  };
}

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

/** Elenco dello step 3 ristretto alle luci per un'alimentazione a batteria. */
export type FiltroAlimentazione = Exclude<Alimentazione['tipo'], 'filo'>;

/** Corrente a 5 V chiesta dalla luce (mA): quella dichiarata, altrimenti watt ÷ 5 V. */
export function correnteUsbMa(l: Lampadina): number {
  const a = alimentazioneLuce(l);
  return (a.tipo === 'usb_5V' ? a.correnteMa : null) ?? (l.watt / 5) * 1000;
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

export type ModoAccensione =
  | 'telecomando'
  | 'app'
  | 'pulsante'
  | 'interruttore'
  | 'telecomando_usb'
  | 'tasti_cavo'
  | 'power_bank'
  | 'usb_ignoto';

/** Come si accende la lampada, dai dati della lampadina: la base non ha pulsanti. */
export function modiAccensione(l: Lampadina, lampada: Lampada): ModoAccensione[] {
  const modi: ModoAccensione[] = [];
  if (l.ricaricabile?.telecomando) modi.push('telecomando');
  if (l.smart) modi.push('app');
  const luce = alimentazioneLuce(l);
  if (luce.tipo === 'usb_5V') {
    if (luce.comando === 'telecomando') modi.push('telecomando_usb');
    if (luce.comando === 'cavo') modi.push('tasti_cavo');
    // Senza un comando suo, o se la scheda non lo dice, resta il power bank.
    if (modi.length === 0) modi.push(luce.comando === 'nessuno' ? 'power_bank' : 'usb_ignoto');
  }
  if (modi.length > 0) return modi;
  return [alimentazioneInUso(lampada) === 'lampadina_ricaricabile' ? 'pulsante' : 'interruttore'];
}
