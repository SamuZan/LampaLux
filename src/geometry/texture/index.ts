import type { DefinizioneMotivo } from '../tipi.ts';
import {
  bolle,
  cellule,
  esagoni,
  godronatura,
  intreccio,
  mattoni,
  millerighe,
  righe,
  strisce,
} from './motivi.ts';
import { carbonio, foglie, onde, squame } from './motiviPropri.ts';

/**
 * Motivi geometrici disponibili, per id. Gli id si salvano nei progetti: non vanno cambiati.
 * Per aggiungerne uno: una definizione in motiviPropri.ts e una riga qui.
 */
export const MOTIVI: Readonly<Record<string, DefinizioneMotivo>> = {
  godronatura,
  righe,
  millerighe,
  strisce,
  bolle,
  esagoni,
  cellule,
  mattoni,
  intreccio,
  squame,
  onde,
  foglie,
  carbonio,
};
