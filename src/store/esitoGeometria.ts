import { create } from 'zustand';
import type { IsoleSospese } from '../geometry/isole.ts';
import type {
  CodiceAvviso,
  CodiceErrore,
  MeshIndicizzata,
  PareteFisica,
  RisultatoSupporto,
  TipoParte,
} from '../geometry/tipi.ts';

/**
 * Ultimo esito della geometria calcolata per l'anteprima (paralume e supporto), condiviso con gli
 * step che devono mostrare avvisi, errori e risultati. Lo scrivono gli hook dell'anteprima
 * (src/render/useGeometriaParalume.ts e useSupportoLampada.ts): così gli step non chiedono al
 * worker un secondo calcolo. Stato dell'interfaccia, non salvato nel progetto.
 */
export interface EsitoParte {
  avvisi: CodiceAvviso[];
  errore: CodiceErrore | 'interno' | null;
}

/** Dati del paralume per il pannello dei risultati (src/steps/risultatiProgetto.ts). */
export interface DatiParalume {
  /** Volume del solido (mm³); in vase mode è il solido pieno, non la parete stampata. */
  volumeMm3: number;
  pareteFisica: PareteFisica | null;
  /** Diffusore montato (secondo strato della luce, compito 9.2b); assente o null senza. */
  pareteDiffusore?: PareteFisica | null;
  /** Superficie di un modello importato, che non ha la parete fisica; assente negli altri casi. */
  modello?: MeshIndicizzata;
}

/** Dati del supporto per il controllo di stabilità (src/steps/stabilitaProgetto.ts). */
export interface DatiSupporto {
  parti: {
    tipo: TipoParte;
    volumeMm3: number;
    baricentroMm: readonly [number, number, number];
    quoteMontaggioMm: number[];
    /** Entra nel volume della stampante scelta. */
    entraNelPiatto: boolean;
  }[];
  improntaMm: RisultatoSupporto['improntaMm'];
  zavorra: RisultatoSupporto['zavorra'];
  powerBank: RisultatoSupporto['powerBank'];
  quotaParalumeMm: number;
  /** Misura massima della base costruita; null se non si allarga con `base.diametroMm`. */
  diametroBaseMm: RisultatoSupporto['diametroBaseMm'];
  /** Misure vere della texture del fianco; null se è liscio (src/steps/SezioneTexture.tsx). */
  texture: RisultatoSupporto['texture'];
}

interface StatoEsitoGeometria {
  paralume: EsitoParte;
  supporto: EsitoParte;
  /** null finché il worker non ha risposto (o dopo un errore). */
  datiParalume: DatiParalume | null;
  /** Volume di base, zoccolo e stelo con tutte le copie (mm³); null finché non è pronto. */
  volumeSupportoMm3: number | null;
  /** null finché il worker non ha risposto (o dopo un errore). */
  datiSupporto: DatiSupporto | null;
  /**
   * Ultimo controllo delle isole sospese del paralume (worker «controlli», src/app/useControlloIsole.ts);
   * null finché non c'è un risultato o se la forma non si può generare.
   */
  isole: IsoleSospese | null;
  imposta: (parte: 'paralume' | 'supporto', esito: EsitoParte) => void;
  impostaDati: (
    dati: Partial<
      Pick<StatoEsitoGeometria, 'datiParalume' | 'volumeSupportoMm3' | 'datiSupporto' | 'isole'>
    >,
  ) => void;
}

const vuoto: EsitoParte = { avvisi: [], errore: null };

export const useEsitoGeometria = create<StatoEsitoGeometria>()((set) => ({
  paralume: vuoto,
  supporto: vuoto,
  datiParalume: null,
  volumeSupportoMm3: null,
  datiSupporto: null,
  isole: null,
  imposta: (parte, esito) => set({ [parte]: esito }),
  impostaDati: (dati) => set(dati),
}));
