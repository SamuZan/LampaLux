import { valore } from '../parametri.ts';
import type { DefinizioneParametro, DefinizioneProfilo } from '../tipi.ts';

/** Raggio in basso e in alto, relativo a quello a metà altezza (dove la botte è più larga). */
const estremi: DefinizioneParametro = {
  chiave: 'estremi',
  predefinito: 0.8,
  min: 0.4,
  max: 1,
  passo: 0.02,
  unita: 'rapporto',
};

/**
 * Botte: pancia arrotondata (parabola), più larga a metà altezza.
 * r(h) = e + (1 − e)·(1 − (2h − 1)²): vale e in basso e in alto, 1 a metà. Con e = 1 è un cilindro.
 */
export const botte: DefinizioneProfilo = {
  id: 'botte',
  parametri: [estremi],
  lineare: false,
  raggio(h, valori) {
    const e = valore(valori, estremi);
    const t = 2 * h - 1;
    return e + (1 - e) * (1 - t * t);
  },
};
