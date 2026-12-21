import { create } from 'zustand';

/**
 * Finestra della galleria di esempi (interfaccia, non salvata nel progetto). Separata da
 * esempi.ts: così aprirla dal menu non carica i progetti di esempio nel bundle principale.
 */
export interface StatoGalleria {
  aperta: boolean;
  apri: () => void;
  chiudi: () => void;
}

export const useGalleria = create<StatoGalleria>()((set) => ({
  aperta: false,
  apri: () => set({ aperta: true }),
  chiudi: () => set({ aperta: false }),
}));
