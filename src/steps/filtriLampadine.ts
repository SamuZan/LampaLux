import { CONTROLLI, type Lampadina } from '../data/schemaLampadina.ts';
import testi from '../i18n/testi.ts';
import {
  filtraScelte,
  opzioniScelta,
  scegli,
  tendineVisibili as visibili,
  tutteScelte,
  type DefinizioneFiltri,
  type Scelte,
} from './filtriProgressivi.ts';

export { QUALSIASI } from './filtriProgressivi.ts';

/**
 * Filtri dell'elenco delle lampadine (SPECIFICA, step 3), da scegliere uno dopo l'altro:
 * produttore → attacco → tipo di controllo → smart → lumen. Le regole delle tendine sono in
 * filtriProgressivi.ts; qui ci sono solo i campi delle lampadine e i cursori dei lumen.
 */

/** Tendine dei filtri, nell'ordine in cui compaiono. */
export const ORDINE_FILTRI = ['brand', 'base', 'control', 'smart'] as const;
export type CampoFiltro = (typeof ORDINE_FILTRI)[number];

export interface FiltriLampadine extends Scelte<CampoFiltro> {
  lumenMin: number;
  lumenMax: number;
}

const DEFINIZIONE: DefinizioneFiltri<Lampadina, CampoFiltro> = {
  campi: ORDINE_FILTRI,
  // Smart come «si» / «no».
  valore: (l, campo) => (campo === 'smart' ? (l.smart ? 'si' : 'no') : l[campo]),
  ordine: { control: CONTROLLI, smart: ['si', 'no'] },
};

/** Nome dell'attacco da mostrare: il kit LED con il suo nome («Kit LED piatto»), gli altri col codice. */
export const etichettaAttacco = (base: Lampadina['base']): string =>
  base === 'MODULO_LED' ? testi.passoForma.attacco.tipi.MODULO_LED : base;

/** Limite superiore del filtro dei lumen: il massimo dell'elenco, arrotondato in su a 100 lm. */
export const lumenMassimi = (elenco: readonly Lampadina[]) =>
  Math.ceil(Math.max(100, ...elenco.map((l) => l.lumen)) / 100) * 100;

export const filtriVuoti = (): FiltriLampadine => ({
  brand: '',
  base: '',
  control: '',
  smart: '',
  lumenMin: 0,
  // Senza limite superiore: anche una lampadina aggiunta dopo, più potente, resta visibile.
  lumenMax: Number.POSITIVE_INFINITY,
});

export function filtraLampadine<L extends Lampadina>(
  elenco: readonly L[],
  f: FiltriLampadine,
): L[] {
  return filtraScelte(DEFINIZIONE, elenco, f).filter(
    (l) => l.lumen >= f.lumenMin && l.lumen <= f.lumenMax,
  );
}

/** Opzioni di una tendina: produttore e attacco in ordine alfabetico, controllo come `CONTROLLI`. */
export const opzioniFiltro = (
  elenco: readonly Lampadina[],
  f: FiltriLampadine,
  campo: CampoFiltro,
): string[] => opzioniScelta(DEFINIZIONE, elenco, f, campo);

export const tendineVisibili = (f: FiltriLampadine) => visibili(ORDINE_FILTRI, f);

/** I cursori dei lumen compaiono dopo l'ultima tendina. */
export const lumenVisibili = (f: FiltriLampadine) => tutteScelte(ORDINE_FILTRI, f);

/**
 * Criterio dell'elenco «Lampadine trovate»: compare quando è scelto il produttore (anche «Tutti»).
 * Prima non si mostra nulla, per non partire da un elenco lungo.
 */
export const elencoVisibile = (f: FiltriLampadine) => f.brand !== '';

/** Sceglie il valore di una tendina; le successive tornano da scegliere e i lumen senza limiti. */
export function scegliFiltro(
  f: FiltriLampadine,
  campo: CampoFiltro,
  valore: string,
): FiltriLampadine {
  const { lumenMin, lumenMax } = filtriVuoti();
  return { ...scegli(ORDINE_FILTRI, f, campo, valore), lumenMin, lumenMax };
}
