import type { DefinizioneProfilo } from '../tipi.ts';

/** Cilindro: stesso raggio a ogni altezza. */
export const cilindro: DefinizioneProfilo = {
  id: 'cilindro',
  parametri: [],
  lineare: true,
  raggio: () => 1,
};
