import { create } from 'zustand';
import testi from '../i18n/testi.ts';
import { creaProgettoPredefinito } from './predefiniti.ts';
import type { Progetto, SezioneProgetto } from './schema.ts';

/** Gli step del wizard, in ordine. Gli id sono anche le chiavi dei testi in it.json → `step`. */
export const ID_STEP = [
  'tipo',
  'forma',
  'lampadina',
  'materiale',
  'stanza',
  'simulazione',
  'export',
] as const;
export type IdStep = (typeof ID_STEP)[number];
export const NUMERO_STEP = ID_STEP.length;

/**
 * - `nuovo`: progetto appena creato, mai modificato (non viene salvato finché non cambia);
 * - `modificato`: ci sono modifiche non ancora scritte in IndexedDB;
 * - `in_corso` / `salvato` / `errore`: esito dell'ultimo salvataggio.
 */
export type StatoSalvataggio = 'nuovo' | 'modificato' | 'in_corso' | 'salvato' | 'errore';

export interface StatoApp {
  progetto: Progetto;
  /** Indice in ID_STEP. Stato dell'interfaccia: non fa parte del progetto salvato. */
  stepCorrente: number;
  statoSalvataggio: StatoSalvataggio;
  /** Anteprima della stanza vista dall'alto (pianta). Stato dell'interfaccia, non salvato. */
  vistaPianta: boolean;
  /**
   * La stanza 3D evidenzia la parete frontale e mostra il nord sul pavimento: acceso mentre è
   * aperta la sezione dell'orientamento nello step 5. Stato dell'interfaccia, non salvato.
   */
  evidenziaOrientamento: boolean;
  /**
   * Superficie della heatmap dei lux (step 6): pareti e pavimento della stanza, oppure il piano di
   * lavoro (con le pareti). Stato dell'interfaccia, non salvato; l'interruttore della heatmap è
   * `progetto.simulazione.heatmap`.
   */
  heatmapSu: 'stanza' | 'piano_lavoro';
  /**
   * Cosa mostra la heatmap di giorno (compito 7.0a): i lux (lampada + giorno) oppure il fattore di
   * luce diurna. Di notte la heatmap mostra sempre i lux. Stato dell'interfaccia, non salvato.
   */
  heatmapGiorno: 'lux' | 'fattore_luce_diurna';
  /**
   * Vista «da fuori» (step 6): id della finestra o porta guardata dall'esterno, null = vista
   * normale. Stato dell'interfaccia, non salvato.
   */
  vistaDaFuori: string | null;
  /**
   * L'anteprima della lampada mostra il disegno a linee con le quote: è la vista di partenza di
   * ogni progetto. Finisce quando si accende la lampada dall'anteprima o si sceglie qualcosa che
   * si vede solo con luce e colore (lampadina, materiale). Stato dell'interfaccia, non salvato.
   */
  vistaDisegno: boolean;

  vaiAStep: (indice: number) => void;
  impostaVistaPianta: (attiva: boolean) => void;
  impostaEvidenziaOrientamento: (attivo: boolean) => void;
  impostaHeatmapSu: (superficie: 'stanza' | 'piano_lavoro') => void;
  impostaHeatmapGiorno: (grandezza: 'lux' | 'fattore_luce_diurna') => void;
  impostaVistaDaFuori: (idApertura: string | null) => void;
  impostaVistaDisegno: (attiva: boolean) => void;
  avanti: () => void;
  indietro: () => void;

  /** Unisce `modifiche` alla sezione indicata (unione superficiale: gli oggetti annidati vanno passati interi). */
  aggiornaSezione: <K extends SezioneProgetto>(sezione: K, modifiche: Partial<Progetto[K]>) => void;
  rinomina: (nome: string) => void;
  /** Sostituisce il progetto (caricamento o importazione) e torna al primo step. */
  apriProgetto: (progetto: Progetto, stato: StatoSalvataggio) => void;
  nuovoProgetto: () => void;
  impostaStatoSalvataggio: (stato: StatoSalvataggio) => void;
}

function limitaStep(indice: number): number {
  return Math.min(Math.max(Math.trunc(indice), 0), NUMERO_STEP - 1);
}

function conModifica(progetto: Progetto, adesso: Date): Progetto['meta'] {
  return { ...progetto.meta, modificatoIl: adesso.toISOString() };
}

export const useApp = create<StatoApp>()((set) => ({
  progetto: creaProgettoPredefinito(testi.progetto.nomePredefinito),
  stepCorrente: 0,
  statoSalvataggio: 'nuovo',
  vistaPianta: false,
  evidenziaOrientamento: false,
  heatmapSu: 'stanza',
  heatmapGiorno: 'lux',
  vistaDaFuori: null,
  vistaDisegno: true,

  vaiAStep: (indice) => set({ stepCorrente: limitaStep(indice) }),
  impostaVistaPianta: (attiva) => set({ vistaPianta: attiva }),
  impostaEvidenziaOrientamento: (attivo) => set({ evidenziaOrientamento: attivo }),
  impostaHeatmapSu: (superficie) => set({ heatmapSu: superficie }),
  impostaHeatmapGiorno: (grandezza) => set({ heatmapGiorno: grandezza }),
  impostaVistaDaFuori: (idApertura) => set({ vistaDaFuori: idApertura }),
  impostaVistaDisegno: (attiva) => set({ vistaDisegno: attiva }),
  avanti: () => set((s) => ({ stepCorrente: limitaStep(s.stepCorrente + 1) })),
  indietro: () => set((s) => ({ stepCorrente: limitaStep(s.stepCorrente - 1) })),

  aggiornaSezione: (sezione, modifiche) =>
    set((s) => ({
      progetto: {
        ...s.progetto,
        meta: conModifica(s.progetto, new Date()),
        [sezione]: { ...s.progetto[sezione], ...modifiche },
      },
      statoSalvataggio: 'modificato',
      vistaDisegno: s.vistaDisegno && sezione !== 'lampadina' && sezione !== 'materiale',
    })),

  rinomina: (nome) =>
    set((s) => ({
      progetto: { ...s.progetto, meta: { ...conModifica(s.progetto, new Date()), nome } },
      statoSalvataggio: 'modificato',
    })),

  apriProgetto: (progetto, stato) =>
    set({
      progetto,
      stepCorrente: 0,
      statoSalvataggio: stato,
      vistaDaFuori: null,
      vistaDisegno: true,
    }),

  nuovoProgetto: () =>
    set({
      progetto: creaProgettoPredefinito(testi.progetto.nomePredefinito),
      stepCorrente: 0,
      statoSalvataggio: 'nuovo',
      vistaDaFuori: null,
      vistaDisegno: true,
    }),

  impostaStatoSalvataggio: (stato) => set({ statoSalvataggio: stato }),
}));
