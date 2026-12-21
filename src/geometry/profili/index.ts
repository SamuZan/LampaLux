import type { DefinizioneProfilo } from '../tipi.ts';
import { cilindro } from './cilindro.ts';
import { cono } from './cono.ts';
import { sfera } from './sfera.ts';
import { botte } from './botte.ts';
import { clessidra } from './clessidra.ts';
import { spline } from './spline.ts';

/**
 * Profili disponibili, per id (gli id sono quelli di PROFILI in src/store/schema.ts).
 * Per aggiungerne uno: nuovo file in questa cartella e una riga qui (docs/architettura.md, «Generatore di geometria»).
 */
export const PROFILI: Readonly<Record<string, DefinizioneProfilo>> = {
  cilindro,
  cono,
  sfera,
  botte,
  clessidra,
  spline,
};
