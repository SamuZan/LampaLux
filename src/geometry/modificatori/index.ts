import type { DefinizioneModificatore } from '../tipi.ts';
import { torsione } from './torsione.ts';
import { onde_verticali } from './onde_verticali.ts';
import { onde_orizzontali } from './onde_orizzontali.ts';
import { nervature } from './nervature.ts';

/**
 * Modificatori disponibili, per id (gli id sono quelli di MODIFICATORI in src/store/schema.ts).
 * Per aggiungerne uno: nuovo file in questa cartella e una riga qui (docs/architettura.md, «Generatore di geometria»).
 */
export const MODIFICATORI: Readonly<Record<string, DefinizioneModificatore>> = {
  torsione,
  onde_verticali,
  onde_orizzontali,
  nervature,
};
