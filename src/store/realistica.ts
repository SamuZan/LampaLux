import { create } from 'zustand';
import { nomeFilePng } from '../export/png.ts';
import { scaricaFile } from '../export/scarica.ts';
import testi from '../i18n/testi.ts';
import { formatta } from '../i18n/formatta.ts';
import { OBIETTIVO_PREDEFINITO, type Risoluzione } from '../render/realistica/capacita.ts';
import { baseNomeFile } from './fileProgetto.ts';
import { useApp } from './progetto.ts';

/**
 * Modalità dell'anteprima (compito 7.3): «veloce» (rasterizzazione) o «realistica» (path tracing
 * progressivo). Stato dell'interfaccia, non salvato nel progetto: ogni modifica del progetto
 * riporta a «veloce» (src/render/ControlliRealistica.tsx).
 */

export type FaseRealistica = 'preparazione' | 'calcolo' | 'pronto' | 'errore';

export interface MisuraRealistica {
  /** Millisecondi per 100 campioni (dal primo al centunesimo), null finché non ci si arriva. */
  msPer100: number | null;
  /** Millisecondi per preparare la scena (BVH e texture), null prima. */
  msPreparazione: number | null;
  /** Memoria video stimata (MB), null prima della preparazione. */
  memoriaMb: number | null;
  /** Pixel dell'immagine calcolata. */
  larghezzaPx: number;
  altezzaPx: number;
}

/** Immagine PNG della tela con le sue misure in pixel; `blob` null se il browser non la dà. */
export interface Immagine {
  blob: Blob | null;
  larghezzaPx: number;
  altezzaPx: number;
}

/** Disegna la tela e ne restituisce l'immagine (registrata dalla scena visibile). */
export type Cattura = () => Promise<Immagine>;

export interface StatoRealistica {
  modalita: 'veloce' | 'realistica';
  fase: FaseRealistica;
  campioni: number;
  obiettivo: number;
  risoluzione: Risoluzione;
  misura: MisuraRealistica;
  cattura: Cattura | null;
}

const MISURA_VUOTA: MisuraRealistica = {
  msPer100: null,
  msPreparazione: null,
  memoriaMb: null,
  larghezzaPx: 0,
  altezzaPx: 0,
};

export const useRealistica = create<StatoRealistica>()(() => ({
  modalita: 'veloce',
  fase: 'preparazione',
  campioni: 0,
  obiettivo: OBIETTIVO_PREDEFINITO,
  risoluzione: 'schermo',
  misura: MISURA_VUOTA,
  cattura: null,
}));

const azzera = { fase: 'preparazione' as const, campioni: 0, misura: MISURA_VUOTA };

export function avviaRealistica(): void {
  useRealistica.setState({ modalita: 'realistica', ...azzera });
}

export function tornaVeloce(): void {
  if (useRealistica.getState().modalita === 'veloce') return;
  useRealistica.setState({ modalita: 'veloce', ...azzera });
}

/**
 * Un obiettivo più alto continua da dove si era arrivati; uno più basso ferma il calcolo (la fase
 * la aggiorna il path tracer al fotogramma successivo).
 */
export function impostaObiettivo(obiettivo: number): void {
  useRealistica.setState({ obiettivo });
}

/** Cambiare risoluzione fa ripartire il calcolo (il path tracer riparte da zero). */
export function impostaRisoluzione(risoluzione: Risoluzione): void {
  useRealistica.setState({ risoluzione, ...azzera });
}

export function aggiornaRealistica(
  modifiche: Partial<Pick<StatoRealistica, 'fase' | 'campioni' | 'misura'>>,
): void {
  useRealistica.setState(modifiche);
}

export function registraCattura(cattura: Cattura | null): void {
  useRealistica.setState({ cattura });
}

/**
 * L'immagine si può salvare? Serve una tela 3D visibile; in modalità realistica solo quando il
 * calcolo ha raggiunto i campioni scelti.
 */
export const immagineSalvabile = (s: StatoRealistica): boolean =>
  s.cattura !== null && (s.modalita === 'veloce' || s.fase === 'pronto');

/**
 * Scarica il PNG dell'anteprima 3D: vista veloce, oppure il render realistico alla risoluzione
 * scelta. Restituisce il messaggio da mostrare (riuscita o errore).
 */
export async function salvaImmagine(): Promise<string> {
  const stato = useRealistica.getState();
  if (!stato.cattura || !immagineSalvabile(stato)) return testi.anteprima.realistica.salvaErrore;
  const { blob, larghezzaPx, altezzaPx } = await stato.cattura();
  if (!blob) return testi.anteprima.realistica.salvaErrore;
  const nome = nomeFilePng(
    baseNomeFile(useApp.getState().progetto),
    stato.modalita,
    larghezzaPx,
    altezzaPx,
  );
  scaricaFile(blob, nome);
  return formatta(testi.anteprima.realistica.salvato, { nome });
}
