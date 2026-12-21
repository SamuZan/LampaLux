import { create } from 'zustand';
import { eLinkProgetto, leggiLink, type EsitoLeggiLink } from '../app/linkProgetto.ts';

/**
 * Link di un progetto aperto nell'indirizzo (`#progetto=1.…`, src/app/linkProgetto.ts): esito
 * della lettura, mostrato dalla finestra FinestraLinkRicevuto finché l'utente non sceglie.
 */
export interface StatoLinkRicevuto {
  esito: EsitoLeggiLink | null;
  chiudi: () => void;
}

export const useLinkRicevuto = create<StatoLinkRicevuto>()((set) => ({
  esito: null,
  chiudi: () => set({ esito: null }),
}));

/**
 * Se l'indirizzo contiene il link di un progetto, lo toglie subito con history.replaceState (così
 * ricaricare la pagina non lo ripropone) e lo legge. Restituisce true se c'era un link.
 */
export function controllaLinkNellIndirizzo(): boolean {
  const { hash, pathname, search } = window.location;
  if (!eLinkProgetto(hash)) return false;
  window.history.replaceState(window.history.state, '', pathname + search);
  void leggiLink(hash).then((esito) => {
    if (!esito.ok && esito.dettagli.length > 0) console.warn(esito.dettagli);
    useLinkRicevuto.setState({ esito });
  });
  return true;
}
