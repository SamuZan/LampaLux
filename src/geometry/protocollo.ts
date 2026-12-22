import type { ModuloLed } from '../data/schemaLampadina.ts';
import type { ProfiloStampa } from '../data/stampante.ts';
import type { ParametriOmbra, RisultatoOmbra, ScenaOmbra } from './ombraInversa.ts';
import type { PunteggioGiunta } from './texture/editor/giunta.ts';
import type { RicettaTexture } from './texture/editor/ricetta.ts';
import type {
  CodiceErrore,
  MappaGrigi,
  OpzioniParalume,
  ParametriLampada,
  ParametriParalume,
  Qualita,
  RisultatoGeometria,
  RisultatoSupporto,
} from './tipi.ts';

/** Messaggi tra l'interfaccia e il Web Worker della geometria. */

/**
 * Maschera di «ricrea l'ombra» (compito 8.5a) con la sua codifica PNG, pronta per
 * `pattern.immagineDataUrl` (null se non si è potuta codificare o non c'è immagine bersaglio).
 */
export interface RisultatoOmbraWorker extends RisultatoOmbra {
  immagineDataUrl: string | null;
}

/** Texture ricavata da un'immagine con l'editor (compito 13.5a). */
export interface RisultatoTextureWorker {
  mappa: MappaGrigi;
  giunta: PunteggioGiunta;
  /** La mappa in PNG, da salvare come immagine propria. */
  immagineDataUrl: string;
}

/**
 * Cosa generare: il paralume, le altre parti (base, zoccolo, stelo), la maschera dei fori per
 * ricreare un'ombra o una texture da un'immagine.
 */
export type LavoroGeometria =
  | { tipo: 'paralume'; parametri: ParametriParalume; opzioni: OpzioniParalume }
  | {
      tipo: 'supporto';
      lampada: ParametriLampada;
      paralume: ParametriParalume;
      stampa: ProfiloStampa;
      /** Kit LED piatto della lampadina scelta (inserto del `MODULO_LED`). */
      modulo: ModuloLed | null;
    }
  | { tipo: 'ombra'; paralume: ParametriParalume; scena: ScenaOmbra; ombra: ParametriOmbra }
  | { tipo: 'texture'; immagineDataUrl: string; ricetta: RicettaTexture };

export interface RichiestaGeometria {
  id: number;
  lavoro: LavoroGeometria;
  qualita: Qualita;
}

export type RisultatoLavoro =
  RisultatoGeometria | RisultatoSupporto | RisultatoOmbraWorker | RisultatoTextureWorker;

export type RispostaGeometria =
  | {
      id: number;
      ok: true;
      risultato: RisultatoLavoro;
    }
  | { id: number; ok: false; errore: CodiceErrore | 'interno'; dettagli: string };

/**
 * Esito per chi ha chiesto la geometria. `superata`: mentre si aspettava è arrivata una richiesta
 * più recente (per esempio trascinando uno slider), quindi questa non è più utile.
 */
export type EsitoGeometria<R = RisultatoGeometria> =
  | { stato: 'pronto'; risultato: R }
  | { stato: 'errore'; errore: CodiceErrore | 'interno'; dettagli: string }
  | { stato: 'superata' };
