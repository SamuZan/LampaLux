import type { DefinizionePattern } from '../tipi.ts';
import { esagoni } from './esagoni.ts';
import { griglia } from './griglia.ts';
import { immagine } from './immagine.ts';
import { spirale } from './spirale.ts';
import { voronoi } from './voronoi.ts';

/**
 * Pattern di fori disponibili, per id (gli id sono quelli di PATTERN in src/store/schema.ts,
 * tranne «nessuno»). Per aggiungerne uno: nuovo file in questa cartella e una riga qui.
 */
export const PATTERN: Readonly<Record<string, DefinizionePattern>> = {
  griglia,
  esagoni,
  voronoi,
  spirale,
  immagine,
};
