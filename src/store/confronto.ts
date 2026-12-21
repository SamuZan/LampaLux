import { create } from 'zustand';
import {
  calcolaRisultatiProgetto,
  firmaProgetto,
  type Avanzamento,
  type Calcolatori,
  type RisultatiProgetto,
} from '../confronto/calcolaRisultati.ts';
import { calcolatoriWorker, terminaCalcolatori } from '../confronto/calcolatoriWorker.ts';
import { eAnnullato, Semaforo } from '../confronto/codaWorker.ts';
import { formatta } from '../i18n/formatta.ts';
import testi from '../i18n/testi.ts';
import {
  caricaProgetto,
  eliminaProgetto,
  ricordaUltimoProgetto,
  salvaProgetto,
} from './archivio.ts';
import { salvaSubito } from './autosalvataggio.ts';
import { nuovoId } from './predefiniti.ts';
import { useApp } from './progetto.ts';
import type { Progetto } from './schema.ts';

/**
 * Confronto A/B (compito 8.3a). A è sempre il progetto aperto nel wizard; B è un altro progetto
 * dell'archivio (di solito creato con «Duplica come variante B»). I risultati si calcolano con
 * `calcolaRisultatiProgetto`, al massimo due calcoli insieme, e ogni calcolo si annulla quando il
 * suo progetto cambia (per esempio scegliendo un altro B). Stato dell'interfaccia: non salvato.
 */

export type StatoCalcolo =
  | { stato: 'fermo' }
  | { stato: 'in_corso'; avanzamento: Avanzamento }
  | { stato: 'pronto' }
  | { stato: 'errore'; dettagli: string };

/** Errori del confronto (testi in it.json → `confronto.errori`). */
export type ErroreConfronto = 'non_trovato' | 'stesso_progetto' | 'archivio';

export type Versione = 'a' | 'b';

export interface StatoConfronto {
  aperto: boolean;
  /** Il progetto B, come letto dall'archivio. */
  progettoB: Progetto | null;
  risultatiA: RisultatiProgetto | null;
  risultatiB: RisultatiProgetto | null;
  calcoloA: StatoCalcolo;
  calcoloB: StatoCalcolo;
  errore: ErroreConfronto | null;
}

const iniziale: StatoConfronto = {
  aperto: false,
  progettoB: null,
  risultatiA: null,
  risultatiB: null,
  calcoloA: { stato: 'fermo' },
  calcoloB: { stato: 'fermo' },
  errore: null,
};

export const useConfronto = create<StatoConfronto>()(() => iniziale);

const set = (modifiche: Partial<StatoConfronto>) => useConfronto.setState(modifiche);
const chiaveRisultati = { a: 'risultatiA', b: 'risultatiB' } as const;
const chiaveCalcolo = { a: 'calcoloA', b: 'calcoloB' } as const;

// ── Calcoli ─────────────────────────────────────────────────────────────────

/** Due calcoli alla volta al massimo: A e B insieme, un terzo aspetta (annullabile). */
const semaforo = new Semaforo(2);

let fornitore: { calcolatori: () => Calcolatori; termina: () => void } = {
  calcolatori: calcolatoriWorker,
  termina: terminaCalcolatori,
};

/** Per i test: calcolatori finti (null = i Web Worker dell'app). */
export function impostaCalcolatori(calcolatori: Calcolatori | null): void {
  fornitore = calcolatori
    ? { calcolatori: () => calcolatori, termina: () => {} }
    : { calcolatori: calcolatoriWorker, termina: terminaCalcolatori };
}

/** Calcolo in corso per ogni versione, con la firma del progetto che sta calcolando. */
const inCorso: Partial<Record<Versione, { controllo: AbortController; firma: string }>> = {};

function annulla(quale: Versione): void {
  inCorso[quale]?.controllo.abort();
  inCorso[quale] = undefined;
}

/**
 * Fa in modo che i risultati di `quale` siano quelli di `p`: non fa niente se ci sono già o si
 * stanno calcolando; altrimenti annulla il calcolo vecchio e ne avvia uno nuovo.
 */
function assicura(quale: Versione, p: Progetto): void {
  const firma = firmaProgetto(p);
  const stato = useConfronto.getState();
  if (inCorso[quale]?.firma === firma) return;
  if (stato[chiaveRisultati[quale]]?.firma === firma && !inCorso[quale]) return;
  annulla(quale);
  const controllo = new AbortController();
  const voce = { controllo, firma };
  inCorso[quale] = voce;
  const attuale = () => inCorso[quale] === voce;
  set({
    [chiaveRisultati[quale]]: null,
    [chiaveCalcolo[quale]]: { stato: 'in_corso', avanzamento: { fatti: 0, totali: 1 } },
  });
  const calcolatori = fornitore.calcolatori();
  void semaforo
    .esegui(
      () =>
        calcolaRisultatiProgetto(p, calcolatori, controllo.signal, (avanzamento) => {
          if (attuale()) set({ [chiaveCalcolo[quale]]: { stato: 'in_corso', avanzamento } });
        }),
      controllo.signal,
    )
    .then((risultati) => {
      if (!attuale()) return;
      inCorso[quale] = undefined;
      set({ [chiaveRisultati[quale]]: risultati, [chiaveCalcolo[quale]]: { stato: 'pronto' } });
    })
    .catch((errore: unknown) => {
      if (eAnnullato(errore) || !attuale()) return;
      inCorso[quale] = undefined;
      console.error('Confronto: calcolo non riuscito', errore);
      set({ [chiaveCalcolo[quale]]: { stato: 'errore', dettagli: String(errore) } });
    });
}

/** Ricalcola ciò che non corrisponde più ai progetti attuali (A aperto, B dello store). */
function aggiornaCalcoli(): void {
  const { progettoB } = useConfronto.getState();
  assicura('a', useApp.getState().progetto);
  if (progettoB) assicura('b', progettoB);
}

// ── Azioni ──────────────────────────────────────────────────────────────────

/**
 * Salva subito il progetto aperto, anche se è nuovo e non ancora modificato: il confronto e
 * «Tieni A / Tieni B» lavorano su progetti dell'archivio.
 */
async function salvaAperto(): Promise<Progetto> {
  await salvaSubito();
  const { progetto, statoSalvataggio, impostaStatoSalvataggio } = useApp.getState();
  if (statoSalvataggio === 'nuovo') {
    await salvaProgetto(progetto);
    impostaStatoSalvataggio('salvato');
  }
  return useApp.getState().progetto;
}

/** Numero dell'ultima scelta di B: una lettura lenta dell'archivio non sovrascrive la più nuova. */
let generazione = 0;

const LUNGHEZZA_MASSIMA_NOME = 120;

/** Copia di `a` come variante B: id nuovo, nome «<nome> – B», `meta.variante.di` = id di A. */
export function creaVarianteB(a: Progetto, adesso: Date = new Date()): Progetto {
  const istante = adesso.toISOString();
  const suffisso = formatta(testi.confronto.nomeVariante, { nome: '' });
  const nome = formatta(testi.confronto.nomeVariante, {
    nome: a.meta.nome.slice(0, LUNGHEZZA_MASSIMA_NOME - suffisso.length).trim(),
  });
  return {
    ...structuredClone(a),
    meta: {
      id: nuovoId(),
      nome,
      creatoIl: istante,
      modificatoIl: istante,
      variante: { di: a.meta.id },
    },
  };
}

/**
 * «Duplica come variante B»: salva il progetto aperto, ne salva una copia come B e apre il
 * confronto. A resta aperto nel wizard (e resta l'ultimo progetto aperto). Restituisce B.
 */
export async function duplicaComeVarianteB(): Promise<Progetto> {
  const a = await salvaAperto();
  const b = creaVarianteB(a);
  await salvaProgetto(b);
  // salvaProgetto ricorda B come ultimo progetto: quello aperto resta A.
  await ricordaUltimoProgetto(a.meta.id);
  generazione++;
  set({ aperto: true, progettoB: b, errore: null });
  aggiornaCalcoli();
  return b;
}

/**
 * Confronta il progetto aperto con un altro progetto dell'archivio. Un calcolo di un B
 * precedente viene annullato. Restituisce false (con `errore`) se B non si può aprire.
 */
export async function apriConfronto(idB: string): Promise<boolean> {
  const mia = ++generazione;
  set({ aperto: true, errore: null });
  if (idB === useApp.getState().progetto.meta.id) {
    set({ errore: 'stesso_progetto' });
    return false;
  }
  let b: Progetto | null;
  try {
    b = await caricaProgetto(idB);
  } catch (errore) {
    console.error('Confronto: archivio non leggibile', errore);
    if (mia === generazione) set({ errore: 'archivio' });
    return false;
  }
  if (mia !== generazione) return false;
  if (!b) {
    set({ errore: 'non_trovato' });
    return false;
  }
  set({ progettoB: b });
  aggiornaCalcoli();
  return true;
}

/**
 * Rilegge B dall'archivio (per esempio dopo averlo modificato) e ricalcola ciò che è cambiato,
 * anche A se è stato modificato nel frattempo.
 */
export async function ricalcolaConfronto(): Promise<void> {
  const { progettoB } = useConfronto.getState();
  if (progettoB) {
    await apriConfronto(progettoB.meta.id);
    return;
  }
  aggiornaCalcoli();
}

/** Chiude il confronto: annulla i calcoli, ferma i worker del confronto, dimentica B. */
export function chiudiConfronto(): void {
  generazione++;
  annulla('a');
  annulla('b');
  fornitore.termina();
  useConfronto.setState(iniziale);
}

/**
 * «Scambia»: B diventa il progetto aperto nel wizard e A diventa B. I risultati già pronti si
 * scambiano senza ricalcolare; i calcoli in corso ripartono dal lato giusto.
 */
export async function scambia(): Promise<boolean> {
  const { progettoB } = useConfronto.getState();
  if (!progettoB) return false;
  const a = await salvaAperto();
  // Revisione R8: se A non si è salvato, aprire B al suo posto ne perderebbe le modifiche.
  if (useApp.getState().statoSalvataggio === 'errore') {
    set({ errore: 'archivio' });
    return false;
  }
  let b: Progetto | null;
  try {
    b = await caricaProgetto(progettoB.meta.id);
  } catch (errore) {
    console.error('Confronto: archivio non leggibile', errore);
    set({ errore: 'archivio' });
    return false;
  }
  if (!b) {
    set({ errore: 'non_trovato' });
    return false;
  }
  generazione++;
  annulla('a');
  annulla('b');
  useApp.getState().apriProgetto(b, 'salvato');
  await ricordaUltimoProgetto(b.meta.id);
  const s = useConfronto.getState();
  set({
    progettoB: a,
    risultatiA: s.risultatiB,
    risultatiB: s.risultatiA,
    calcoloA: s.calcoloB.stato === 'pronto' ? s.calcoloB : { stato: 'fermo' },
    calcoloB: s.calcoloA.stato === 'pronto' ? s.calcoloA : { stato: 'fermo' },
    errore: null,
  });
  aggiornaCalcoli();
  return true;
}

export interface SceltaVersione {
  /** Il progetto che resta. */
  tenuto: { id: string; nome: string };
  /** Il progetto che `conferma` cancellerà dall'archivio. */
  daCancellare: { id: string; nome: string };
  /**
   * Da chiamare solo dopo la conferma dell'utente: apre il progetto tenuto (se è B), cancella
   * l'altro e chiude il confronto. Restituisce false, senza cancellare niente, se nel frattempo il
   * confronto è cambiato (altro A o altro B) o B non c'è più.
   */
  conferma: () => Promise<boolean>;
}

/**
 * «Tieni A» / «Tieni B». **Non cancella niente**: dice quale progetto verrà cancellato e
 * restituisce `conferma`, che l'interfaccia chiama dopo la finestra di conferma. null se il
 * confronto non è aperto.
 */
export function tieniVersione(quale: Versione): SceltaVersione | null {
  const { progettoB } = useConfronto.getState();
  if (!progettoB) return null;
  const a = useApp.getState().progetto;
  const idA = a.meta.id;
  const idB = progettoB.meta.id;
  const [tenuto, cancellato] = quale === 'a' ? [a, progettoB] : [progettoB, a];
  const voce = (p: Progetto) => ({ id: p.meta.id, nome: p.meta.nome });
  return {
    tenuto: voce(tenuto),
    daCancellare: voce(cancellato),
    conferma: async () => {
      if (
        useApp.getState().progetto.meta.id !== idA ||
        useConfronto.getState().progettoB?.meta.id !== idB
      )
        return false;
      if (quale === 'b') {
        await salvaSubito();
        const b = await caricaProgetto(idB);
        if (!b) {
          set({ errore: 'non_trovato' });
          return false;
        }
        // A non c'è più: B smette di essere una sua variante.
        const tenutoB =
          b.meta.variante?.di === idA ? { ...b, meta: { ...b.meta, variante: null } } : b;
        if (tenutoB !== b) await salvaProgetto(tenutoB);
        useApp.getState().apriProgetto(tenutoB, 'salvato');
        await ricordaUltimoProgetto(idB);
      }
      await eliminaProgetto(cancellato.meta.id);
      chiudiConfronto();
      return true;
    },
  };
}
