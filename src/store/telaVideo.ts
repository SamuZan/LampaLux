import { create } from 'zustand';

/**
 * Tela dell'anteprima 3D da registrare in video (compito 8.7). La registra la scena visibile
 * (src/render/TelaPerVideo.tsx) solo nella vista veloce; null finché l'anteprima non c'è o con il
 * render realistico. Stato dell'interfaccia, non salvato nel progetto.
 */
export interface TelaVideo {
  canvas: HTMLCanvasElement;
  /** Larghezza / altezza della vista sullo schermo. */
  proporzione: number;
  /** Disegna a questi pixel (rapporto pixel 1) senza cambiare la misura della tela nella pagina. */
  impostaPixel(larghezzaPx: number, altezzaPx: number): void;
  /** Torna ai pixel e al rapporto pixel dello schermo. */
  ripristina(): void;
}

export const useTelaVideo = create<{ tela: TelaVideo | null }>()(() => ({ tela: null }));

export function registraTelaVideo(tela: TelaVideo | null): void {
  useTelaVideo.setState({ tela });
}
