import { salvaProgetto } from './archivio.ts';
import { useApp } from './progetto.ts';
import { richiediPersistenza } from './spazio.ts';

/**
 * Salvataggio automatico: ogni modifica al progetto viene scritta in IndexedDB dopo una breve
 * pausa (così trascinare uno slider non produce centinaia di scritture). Un progetto in stato
 * `nuovo` non viene salvato finché l'utente non lo modifica.
 */

export const RITARDO_AUTOSALVATAGGIO_MS = 800;

/** Salva subito il progetto corrente se ha modifiche in sospeso. */
export async function salvaSubito(): Promise<void> {
  const { progetto, statoSalvataggio, impostaStatoSalvataggio } = useApp.getState();
  if (statoSalvataggio !== 'modificato' && statoSalvataggio !== 'errore') return;
  impostaStatoSalvataggio('in_corso');
  try {
    await salvaProgetto(progetto);
    // Dal primo salvataggio i dati vanno protetti dalla pulizia automatica del browser (8.1a).
    void richiediPersistenza();
    // Se nel frattempo l'utente ha modificato o cambiato progetto, resta "modificato".
    if (useApp.getState().progetto === progetto) impostaStatoSalvataggio('salvato');
    else if (useApp.getState().statoSalvataggio === 'in_corso')
      impostaStatoSalvataggio('modificato');
  } catch (errore) {
    console.error('Salvataggio non riuscito', errore);
    if (useApp.getState().progetto === progetto) impostaStatoSalvataggio('errore');
  }
}

/** Avvia l'ascolto delle modifiche. Restituisce la funzione per fermarlo. */
export function avviaAutosalvataggio(ritardoMs = RITARDO_AUTOSALVATAGGIO_MS): () => void {
  let timer: ReturnType<typeof setTimeout> | undefined;

  const annullaIscrizione = useApp.subscribe((stato, precedente) => {
    if (stato.progetto === precedente.progetto || stato.statoSalvataggio !== 'modificato') return;
    clearTimeout(timer);
    timer = setTimeout(() => void salvaSubito(), ritardoMs);
  });

  // Chiudendo o nascondendo la scheda si prova a salvare subito.
  const allaChiusura = () => {
    clearTimeout(timer);
    void salvaSubito();
  };
  const seNascosta = () => {
    if (document.visibilityState === 'hidden') allaChiusura();
  };
  const conDocumento = typeof document !== 'undefined';
  if (conDocumento) {
    window.addEventListener('pagehide', allaChiusura);
    document.addEventListener('visibilitychange', seNascosta);
  }

  return () => {
    clearTimeout(timer);
    annullaIscrizione();
    if (conDocumento) {
      window.removeEventListener('pagehide', allaChiusura);
      document.removeEventListener('visibilitychange', seNascosta);
    }
  };
}
