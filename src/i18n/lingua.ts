/**
 * Lingua dell'interfaccia. Si sceglie una volta all'avvio: la scelta salvata nel browser o, se
 * manca, la lingua del browser (italiano se è italiano, altrimenti inglese). Fuori dal browser
 * (test in Node) vale l'italiano, la lingua di riferimento dei testi.
 *
 * Cambiare lingua salva la scelta e ricarica la pagina: i testi sono letti in molti moduli già al
 * caricamento, e ricaricare è l'unico modo di aggiornarli tutti insieme. Prima si salva il progetto.
 */

export const LINGUE = ['it', 'en'] as const;
export type Lingua = (typeof LINGUE)[number];

const CHIAVE = 'lampalux-lingua';

/** Locale per Intl (numeri, date, ordinamento). en-GB: date giorno/mese, come in italiano. */
const LOCALI: Record<Lingua, string> = { it: 'it-IT', en: 'en-GB' };

function eLingua(valore: unknown): valore is Lingua {
  return typeof valore === 'string' && (LINGUE as readonly string[]).includes(valore);
}

function linguaIniziale(): Lingua {
  if (typeof window === 'undefined') return 'it';
  try {
    const salvata = window.localStorage.getItem(CHIAVE);
    if (eLingua(salvata)) return salvata;
  } catch {
    // Memoria locale bloccata: si usa la lingua del browser.
  }
  return navigator.language.toLowerCase().startsWith('it') ? 'it' : 'en';
}

export const LINGUA: Lingua = linguaIniziale();
export const LOCALE: string = LOCALI[LINGUA];

/** Salva la lingua scelta e ricarica la pagina, dopo aver salvato le modifiche in sospeso. */
export async function cambiaLingua(lingua: Lingua, primaDiRicaricare: () => Promise<void>) {
  if (lingua === LINGUA) return;
  try {
    window.localStorage.setItem(CHIAVE, lingua);
  } catch {
    // Senza memoria locale la scelta non resta: si ricarica comunque, ma tornerebbe la lingua
    // del browser. Meglio non ricaricare a vuoto.
    return;
  }
  await primaDiRicaricare();
  window.location.reload();
}
