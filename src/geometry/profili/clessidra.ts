import { valore } from '../parametri.ts';
import type { DefinizioneParametro, DefinizioneProfilo } from '../tipi.ts';

/** Raggio a metà altezza (la «vita»), relativo a quello in basso e in alto. */
const vita: DefinizioneParametro = {
  chiave: 'vita',
  predefinito: 0.55,
  min: 0.2,
  max: 1,
  passo: 0.05,
  unita: 'rapporto',
};

/**
 * Clessidra: stretta a metà altezza e larga in basso e in alto, con una curva morbida.
 * r(h) = v + (1 − v)·(2h − 1)²: vale v a metà, 1 in basso e in alto. Con v = 1 è un cilindro.
 */
export const clessidra: DefinizioneProfilo = {
  id: 'clessidra',
  parametri: [vita],
  lineare: false,
  raggio(h, valori) {
    const v = valore(valori, vita);
    const t = 2 * h - 1;
    return v + (1 - v) * t * t;
  },
};
