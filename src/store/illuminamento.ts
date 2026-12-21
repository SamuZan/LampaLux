import { create } from 'zustand';
import type { Vec3 } from '../physics/distribuzione.ts';
import type { RisultatoIlluminamento } from '../physics/illuminamento.ts';
import type { TipoApertura } from '../physics/riepilogoLux.ts';
import type { MotivoSenzaLuce } from '../steps/risultatiProgetto.ts';

/**
 * Ultimo calcolo dei lux della stanza (compito 5.3c), condiviso tra la scena 3D (heatmap) e il
 * pannello dello step 6 (di giorno, dal 6.1b, anche la luce del giorno e il fattore di luce
 * diurna). Lo scrive soltanto `src/render/useIlluminamentoStanza.ts`, che lavora
 * mentre è aperto lo step 6. Stato dell'interfaccia, non salvato nel progetto.
 */
export interface StatoIlluminamento {
  /**
   * Ultimo risultato pronto. Mentre un nuovo calcolo è in corso resta quello precedente (la
   * heatmap non sparisce mentre si trascina la lampada); null se non c'è luce da calcolare.
   */
  risultato: RisultatoIlluminamento | null;
  /** Finestra o porta per ogni id di `risultato.aperture` (per `riepilogoIlluminamento`). */
  tipiAperture: Record<string, TipoApertura>;
  inCorso: boolean;
  /**
   * Centro della lampadina nella stanza (m, sistema di src/physics/illuminamento.ts), come nella
   * scena: per `intervalliSoleSuPunto` (ore di sole sulla lampada). null prima del primo calcolo.
   */
  centroLampadaM: Vec3 | null;
  /**
   * Perché la lampada non è nel calcolo (come il pannello dei risultati); null se c'è. Di notte
   * vuol dire che non c'è un calcolo (`risultato` null); di giorno (compito 6.1b) il calcolo c'è lo
   * stesso, con la sola luce del giorno.
   */
  motivo: MotivoSenzaLuce | null;
  /** Errore del worker (dettagli per la console); null se l'ultimo calcolo è riuscito. */
  errore: string | null;
  imposta: (modifiche: Partial<Omit<StatoIlluminamento, 'imposta'>>) => void;
}

export const useIlluminamento = create<StatoIlluminamento>()((set) => ({
  risultato: null,
  tipiAperture: {},
  inCorso: false,
  centroLampadaM: null,
  motivo: null,
  errore: null,
  imposta: (modifiche) => set(modifiche),
}));
