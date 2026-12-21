import type { DefinizioneSezione } from '../tipi.ts';
import { cerchio } from './cerchio.ts';
import { poligono } from './poligono.ts';
import { stella } from './stella.ts';
import { superellisse } from './superellisse.ts';

/**
 * Sezioni disponibili, per id (gli id sono quelli di SEZIONI in src/store/schema.ts).
 * Per aggiungerne una: nuovo file in questa cartella e una riga qui (docs/architettura.md, «Generatore di geometria»).
 */
export const SEZIONI: Readonly<Record<string, DefinizioneSezione>> = {
  cerchio,
  poligono,
  stella,
  superellisse,
};
