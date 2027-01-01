import { NUMERO_STEP, useApp } from './progetto.ts';

/**
 * Passo aperto, ricordato finché resta aperta la scheda del browser: i telefoni scaricano le
 * schede in secondo piano e al ritorno la pagina si ricarica. Vale solo per lo stesso progetto.
 * Senza `sessionStorage` (navigazione protetta) si riparte dal primo passo.
 */
const CHIAVE = 'lampalux-passo';

export function passoRicordato(idProgetto: string): number {
  try {
    const [id, passo] = JSON.parse(window.sessionStorage.getItem(CHIAVE) ?? '[]') as unknown[];
    return id === idProgetto && Number.isInteger(passo) && (passo as number) < NUMERO_STEP
      ? Math.max(0, passo as number)
      : 0;
  } catch {
    return 0;
  }
}

/** Da chiamare all'avvio; restituisce la funzione che smette di ricordare. */
export function ricordaPasso(): () => void {
  return useApp.subscribe((s, prima) => {
    if (s.stepCorrente === prima.stepCorrente && s.progetto.meta.id === prima.progetto.meta.id)
      return;
    try {
      window.sessionStorage.setItem(CHIAVE, JSON.stringify([s.progetto.meta.id, s.stepCorrente]));
    } catch {
      // Spazio negato dal browser: il passo non si ricorda e basta.
    }
  });
}
