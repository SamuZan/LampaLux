import { valore } from '../parametri.ts';
import type { DefinizioneModificatore, DefinizioneParametro } from '../tipi.ts';
import { spostaRadialmente } from './raggio.ts';

const ampiezza: DefinizioneParametro = {
  chiave: 'ampiezza',
  predefinito: 4,
  min: 0,
  max: 30,
  passo: 0.5,
  unita: 'mm',
};

/** Numero di onde in un giro: intero, altrimenti l'onda non si chiude e resta uno scalino. */
const lobi: DefinizioneParametro = {
  chiave: 'lobi',
  predefinito: 8,
  min: 2,
  max: 32,
  passo: 1,
  unita: 'numero',
};

/**
 * Onde orizzontali: il raggio sale e scende girando intorno al paralume (bordo a petali).
 * Spostamento = ampiezza · sin(lobi · θ). L'angolo θ è quello di partenza del punto nella sezione
 * (indice / n), non quello dopo eventuali torsioni: così le onde seguono la forma.
 */
export const onde_orizzontali: DefinizioneModificatore = {
  id: 'onde_orizzontali',
  parametri: [ampiezza, lobi],
  applica(anello, _h, valori) {
    const a = valore(valori, ampiezza);
    const k = Math.round(valore(valori, lobi));
    const n = anello.length;
    return anello.map((p, i) => spostaRadialmente(p, a * Math.sin((2 * Math.PI * k * i) / n)));
  },
  ondePerGiro: (valori) => Math.round(valore(valori, lobi)),
};
