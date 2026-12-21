import { create } from 'zustand';
import type { RisultatoOmbraWorker } from '../geometry/protocollo.ts';

/**
 * Ultima maschera di «Ricrea un'ombra» (compito 8.5b), con ponti, distanze e avvisi: la calcola
 * src/app/useRicalcoloOmbra.ts e la legge il pannello dello step 2. Stato dell'interfaccia, non
 * salvato nel progetto (nel progetto finisce solo la maschera, come `pattern.immagineDataUrl`).
 */
export interface StatoOmbra {
  /** Progetto a cui appartiene il risultato. */
  idProgetto: string | null;
  stato: 'fermo' | 'in_corso' | 'pronto' | 'errore';
  risultato: RisultatoOmbraWorker | null;
}

export const useOmbra = create<StatoOmbra>()(() => ({
  idProgetto: null,
  stato: 'fermo',
  risultato: null,
}));
