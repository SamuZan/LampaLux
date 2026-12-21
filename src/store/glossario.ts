import { create } from 'zustand';

/** Stato del pannello laterale del glossario (interfaccia, non salvato nel progetto). */
export interface StatoGlossario {
  aperto: boolean;
  /** Voce mostrata; null = elenco di tutti i termini. */
  idVoce: string | null;
  apri: (idVoce?: string | null) => void;
  chiudi: () => void;
}

export const useGlossario = create<StatoGlossario>()((set) => ({
  aperto: false,
  idVoce: null,
  apri: (idVoce = null) => set({ aperto: true, idVoce }),
  chiudi: () => set({ aperto: false }),
}));
