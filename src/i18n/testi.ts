import en from './en.json';
import it from './it.json';
import { LINGUA, type Lingua } from './lingua.ts';

/**
 * Testi dell'interfaccia nella lingua scelta. it.json è il riferimento: en.json deve avere le
 * stesse chiavi (lo controllano il tipo qui sotto e tests/lingue.test.ts).
 */
export type Testi = typeof it;

const PER_LINGUA: Record<Lingua, Testi> = { it, en };

const testi: Testi = PER_LINGUA[LINGUA];
export default testi;

/** Testi del selettore di lingua, presi dalla lingua di destinazione («Switch to English»). */
export function testiLingua(lingua: Lingua): Testi['lingua'] {
  return PER_LINGUA[lingua].lingua;
}
