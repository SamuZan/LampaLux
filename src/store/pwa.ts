import { create } from 'zustand';
import { salvaSubito } from './autosalvataggio.ts';
import { useApp } from './progetto.ts';
import { stimaSpazio, type Spazio } from './spazio.ts';

/**
 * Stato dell'app installabile e offline (compito 8.1a). La registrazione del service worker e gli
 * eventi del browser stanno in src/app/pwa.ts; qui solo lo stato, leggibile dall'interfaccia
 * (compito 8.1b), e le azioni che lo cambiano. Niente di tutto questo finisce nel progetto salvato.
 */

/** Evento `beforeinstallprompt` di Chrome/Edge (non è nei tipi standard del DOM). */
export interface EventoInstallazione extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

export interface StatoPwa {
  /** Il dispositivo è collegato (navigator.onLine ed eventi online/offline). */
  online: boolean;
  /** Il service worker ha tutti i file dell'app in cache: funziona senza internet. */
  offlinePronto: boolean;
  /** C'è una nuova versione dell'app pronta: si attiva con `aggiorna()`. */
  aggiornamentoDisponibile: boolean;
  /**
   * Evento `beforeinstallprompt` trattenuto: il pulsante «Installa l'app» chiama `prompt()`.
   * null = il browser non lo ha emesso (non supportato, già installata, o condizioni non ancora
   * soddisfatte).
   */
  richiestaInstallazione: EventoInstallazione | null;
  /** L'app è installata (evento `appinstalled`) o gira già nella sua finestra (standalone). */
  installata: boolean;
  /** Spazio usato dai dati del sito; null = non ancora letto o non disponibile. */
  spazio: Spazio | null;

  impostaOnline: (online: boolean) => void;
  segnaOfflinePronto: () => void;
  segnaAggiornamentoDisponibile: () => void;
  impostaRichiestaInstallazione: (evento: EventoInstallazione | null) => void;
  segnaInstallata: () => void;
  /** Rilegge `navigator.storage.estimate()` e `persisted()`. */
  aggiornaSpazio: () => Promise<void>;
  /**
   * Attiva la nuova versione: salva prima il progetto in IndexedDB, poi passa al nuovo service
   * worker e ricarica la pagina. Va chiamata solo su richiesta dell'utente. Restituisce false
   * (e non ricarica) se il salvataggio non è riuscito.
   */
  aggiorna: () => Promise<boolean>;
}

/** Si risolve quando nessun salvataggio del progetto è in corso. */
function fineSalvataggioInCorso(): Promise<void> {
  if (useApp.getState().statoSalvataggio !== 'in_corso') return Promise.resolve();
  return new Promise((risolvi) => {
    const smetti = useApp.subscribe((stato) => {
      if (stato.statoSalvataggio === 'in_corso') return;
      smetti();
      risolvi();
    });
  });
}

type AttivaNuovaVersione = (ricarica: boolean) => Promise<void>;
let attivaNuovaVersione: AttivaNuovaVersione | null = null;

/**
 * Collega la funzione che attiva il service worker in attesa (`updateSW` di virtual:pwa-register).
 * Senza collegamento `aggiorna()` ricarica soltanto.
 */
export function collegaServiceWorker(attiva: AttivaNuovaVersione | null): void {
  attivaNuovaVersione = attiva;
}

/**
 * Revisione R12: ricarica quando il nuovo service worker prende la pagina. `registerSW` di
 * vite-plugin-pwa ricarica da solo solo se la pagina era già controllata quando si è aperta
 * (`isUpdate` di workbox-window); nella scheda della prima visita attivava la nuova versione
 * senza ricaricare e l'avviso restava. Nel caso normale ricaricano tutti e due: è una sola
 * navigazione.
 */
function ricaricaAlCambioDiServiceWorker(): void {
  const sw = typeof navigator === 'undefined' ? undefined : navigator.serviceWorker;
  sw?.addEventListener('controllerchange', () => window.location.reload(), { once: true });
}

export const usePwa = create<StatoPwa>()((set) => ({
  online: typeof navigator === 'undefined' ? true : navigator.onLine,
  offlinePronto: false,
  aggiornamentoDisponibile: false,
  richiestaInstallazione: null,
  installata: false,
  spazio: null,

  impostaOnline: (online) => set({ online }),
  segnaOfflinePronto: () => set({ offlinePronto: true }),
  segnaAggiornamentoDisponibile: () => set({ aggiornamentoDisponibile: true }),
  impostaRichiestaInstallazione: (evento) => set({ richiestaInstallazione: evento }),
  segnaInstallata: () => set({ installata: true, richiestaInstallazione: null }),
  aggiornaSpazio: async () => set({ spazio: await stimaSpazio() }),
  aggiorna: async () => {
    // Un salvataggio già partito (autosalvataggio) va lasciato finire: ricaricare a metà
    // interromperebbe la scrittura in IndexedDB.
    await fineSalvataggioInCorso();
    await salvaSubito();
    // salvaSubito non rilancia l'errore: se il progetto non è stato salvato non si ricarica,
    // altrimenti le modifiche andrebbero perse (revisione R8).
    if (useApp.getState().statoSalvataggio === 'errore') return false;
    if (attivaNuovaVersione) {
      ricaricaAlCambioDiServiceWorker();
      await attivaNuovaVersione(true);
    } else window.location.reload();
    return true;
  },
}));

/**
 * Mostra la finestra di installazione del browser (pulsante «Installa l'app», compito 8.1b).
 * L'evento `beforeinstallprompt` si usa una volta sola: dopo la risposta si scarta; se l'utente
 * rifiuta, Chrome può riemetterlo più tardi e lo store si riempie da solo. `appinstalled`
 * (src/app/pwa.ts) segna poi l'app come installata. Restituisce la scelta, o null senza evento.
 */
export async function installaApp(): Promise<'accepted' | 'dismissed' | null> {
  const richiesta = usePwa.getState().richiestaInstallazione;
  if (!richiesta) return null;
  usePwa.getState().impostaRichiestaInstallazione(null);
  try {
    await richiesta.prompt();
    return (await richiesta.userChoice).outcome;
  } catch {
    return null;
  }
}

/** Segue gli eventi online/offline della finestra. Restituisce la funzione per smettere. */
export function avviaStatoRete(): () => void {
  if (typeof window === 'undefined') return () => {};
  const { impostaOnline } = usePwa.getState();
  const collegato = () => impostaOnline(true);
  const scollegato = () => impostaOnline(false);
  impostaOnline(navigator.onLine);
  window.addEventListener('online', collegato);
  window.addEventListener('offline', scollegato);
  return () => {
    window.removeEventListener('online', collegato);
    window.removeEventListener('offline', scollegato);
  };
}
