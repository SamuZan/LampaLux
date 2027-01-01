import {
  avviaStatoRete,
  collegaServiceWorker,
  usePwa,
  type EventoInstallazione,
} from '../store/pwa.ts';
import { richiediPersistenza } from '../store/spazio.ts';
import { inDesktop } from './desktop.ts';

const INTERVALLO_CONTROLLO_MS = 10 * 60_000;

/**
 * App installabile e offline (compito 8.1a): registra il service worker generato da
 * vite-plugin-pwa e collega gli eventi del browser allo store `usePwa`.
 *
 * - Solo in produzione: in `npm run dev` il service worker non esiste (devOptions disattivate).
 * - `registerType: 'prompt'`: la nuova versione resta in attesa finché l'utente non chiama
 *   `usePwa.getState().aggiorna()`; la pagina non si ricarica mai da sola.
 * - `beforeinstallprompt` arriva presto, anche prima che l'interfaccia sia montata: si trattiene
 *   qui e il pulsante «Installa l'app» (compito 8.1b) lo usa dallo store.
 * - Versione per Windows (compito 11.2): i file sono già sul disco e l'app è già installata,
 *   quindi niente service worker e niente `beforeinstallprompt`.
 */
export function avviaPwa(): void {
  avviaStatoRete();
  const stato = usePwa.getState();
  const desktop = inDesktop();

  if (!desktop) {
    window.addEventListener('beforeinstallprompt', (evento) => {
      // Senza preventDefault Chrome mostrerebbe la propria barra «Installa» per conto suo.
      evento.preventDefault();
      stato.impostaRichiestaInstallazione(evento as EventoInstallazione);
    });
  }
  window.addEventListener('appinstalled', () => {
    stato.segnaInstallata();
    // Dopo l'installazione i progetti vanno protetti dalla pulizia automatica del browser.
    void richiediPersistenza().then(() => stato.aggiornaSpazio());
  });
  if (window.matchMedia('(display-mode: standalone)').matches) stato.segnaInstallata();

  void stato.aggiornaSpazio();

  if (desktop || !import.meta.env.PROD || !('serviceWorker' in navigator)) return;

  void import('virtual:pwa-register').then(({ registerSW }) => {
    const aggiornaServiceWorker = registerSW({
      immediate: true,
      onOfflineReady: () => usePwa.getState().segnaOfflinePronto(),
      onNeedRefresh: () => usePwa.getState().segnaAggiornamentoDisponibile(),
      onRegisteredSW: (_url, registrazione) => {
        // Un service worker che controlla già la pagina ha i file in cache da una visita passata.
        if (navigator.serviceWorker.controller) usePwa.getState().segnaOfflinePronto();
        if (!registrazione) return;
        // Cerca una nuova versione quando si torna sulla scheda o si ritrova la rete: chi tiene
        // l'app aperta per giorni non resterebbe altrimenti alla versione vecchia. E anche ogni
        // dieci minuti: GitHub Pages può servire il file vecchio per altrettanto dopo una
        // pubblicazione, e chi ha aperto l'app in quel momento non avrebbe altri controlli.
        const controlla = () => {
          if (document.visibilityState === 'visible' && navigator.onLine)
            registrazione.update().catch(() => {});
        };
        document.addEventListener('visibilitychange', controlla);
        window.addEventListener('online', controlla);
        window.setInterval(controlla, INTERVALLO_CONTROLLO_MS);
      },
      onRegisterError: (errore) => console.warn('Service worker non registrato', errore),
    });
    collegaServiceWorker(aggiornaServiceWorker);
  });
}
