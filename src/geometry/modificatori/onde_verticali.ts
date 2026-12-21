import { valore } from '../parametri.ts';
import type { DefinizioneModificatore, DefinizioneParametro } from '../tipi.ts';
import { spostaRadialmente } from './raggio.ts';

const ampiezza: DefinizioneParametro = {
  chiave: 'ampiezza',
  predefinito: 5,
  min: 0,
  max: 30,
  passo: 0.5,
  unita: 'mm',
};

/** Numero di onde complete dalla base al bordo alto. */
const onde: DefinizioneParametro = {
  chiave: 'onde',
  predefinito: 3,
  min: 0.5,
  max: 20,
  passo: 0.5,
  unita: 'numero',
};

/**
 * Onde verticali: il raggio sale e scende lungo l'altezza (anelli ondulati sovrapposti).
 * Spostamento = ampiezza · sin(2π · onde · h).
 */
export const onde_verticali: DefinizioneModificatore = {
  id: 'onde_verticali',
  parametri: [ampiezza, onde],
  applica(anello, h, valori) {
    const delta = valore(valori, ampiezza) * Math.sin(2 * Math.PI * valore(valori, onde) * h);
    return anello.map((p) => spostaRadialmente(p, delta));
  },
};
