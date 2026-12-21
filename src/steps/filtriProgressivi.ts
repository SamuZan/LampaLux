/**
 * Filtri a tendina da scegliere uno dopo l'altro (step 3 lampadine, step 4 filamenti). Per ogni
 * tendina:
 * - `''` = non ancora scelta: le tendine successive restano nascoste;
 * - `QUALSIASI` = scelto «Tutti»: non restringe l'elenco ma fa comparire la tendina successiva;
 * - altrimenti il valore scelto.
 * Le opzioni di una tendina sono solo i valori presenti fra gli elementi che passano le tendine
 * precedenti. Funzioni pure, testate in tests/lampadine-utente.test.ts e tests/filamenti.test.ts.
 */
export const QUALSIASI = '*';

export interface DefinizioneFiltri<T, C extends string> {
  /** Tendine, nell'ordine in cui compaiono. */
  campi: readonly C[];
  /** Valore dell'elemento per una tendina. */
  valore: (elemento: T, campo: C) => string;
  /** Ordine fisso delle opzioni (es. i tipi di controllo); senza, ordine alfabetico. */
  ordine?: Partial<Record<C, readonly string[]>>;
}

export type Scelte<C extends string> = Record<C, string>;

export const scelteVuote = <C extends string>(campi: readonly C[]): Scelte<C> =>
  Object.fromEntries(campi.map((c) => [c, ''])) as Scelte<C>;

const restringe = (valore: string) => valore !== '' && valore !== QUALSIASI;

/** Elementi che passano le tendine (tutte, o solo quelle prima di `prima`). */
export function filtraScelte<T, C extends string>(
  def: DefinizioneFiltri<T, C>,
  elenco: readonly T[],
  scelte: Scelte<C>,
  prima?: C,
): T[] {
  const campi = prima === undefined ? def.campi : def.campi.slice(0, def.campi.indexOf(prima));
  return elenco.filter((el) =>
    campi.every((c) => !restringe(scelte[c]) || def.valore(el, c) === scelte[c]),
  );
}

/** Opzioni di una tendina: solo i valori presenti fra gli elementi che passano le precedenti. */
export function opzioniScelta<T, C extends string>(
  def: DefinizioneFiltri<T, C>,
  elenco: readonly T[],
  scelte: Scelte<C>,
  campo: C,
): string[] {
  const presenti = new Set(
    filtraScelte(def, elenco, scelte, campo).map((el) => def.valore(el, campo)),
  );
  const ordine = def.ordine?.[campo];
  return ordine ? ordine.filter((v) => presenti.has(v)) : [...presenti].sort();
}

/** Quante tendine mostrare: tutte quelle già scelte più la prima ancora da scegliere. */
export function tendineVisibili<C extends string>(campi: readonly C[], scelte: Scelte<C>): number {
  const daScegliere = campi.findIndex((c) => scelte[c] === '');
  return daScegliere < 0 ? campi.length : daScegliere + 1;
}

/** true quando tutte le tendine hanno una scelta (anche «Tutti»). */
export const tutteScelte = <C extends string>(campi: readonly C[], scelte: Scelte<C>) =>
  campi.every((c) => scelte[c] !== '');

/**
 * Sceglie il valore di una tendina. Quelle successive tornano «da scegliere»: le loro opzioni
 * dipendono da questa scelta e una scelta vecchia potrebbe non esistere più.
 */
export function scegli<C extends string, S extends Scelte<C>>(
  campi: readonly C[],
  scelte: S,
  campo: C,
  valore: string,
): S {
  const nuove: S = { ...scelte, [campo]: valore };
  for (const c of campi.slice(campi.indexOf(campo) + 1)) nuove[c] = '' as S[C];
  return nuove;
}
