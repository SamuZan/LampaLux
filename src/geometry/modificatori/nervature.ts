import { valore } from '../parametri.ts';
import type { DefinizioneModificatore, DefinizioneParametro } from '../tipi.ts';
import { spostaRadialmente } from './raggio.ts';

const numero: DefinizioneParametro = {
  chiave: 'numero',
  predefinito: 12,
  min: 3,
  max: 48,
  passo: 1,
  unita: 'numero',
};

/** Quanto sporgono le nervature dalla parete. */
const sporgenza: DefinizioneParametro = {
  chiave: 'sporgenza',
  predefinito: 2,
  min: 0.5,
  max: 10,
  passo: 0.5,
  unita: 'mm',
};

/** Esponente del profilo: più alto = nervature più sottili. */
const NITIDEZZA = 6;

/**
 * Nervature verticali: costole in rilievo distribuite in modo uniforme sul giro.
 * Spostamento = sporgenza · ((1 + cos(numero · θ)) / 2)^NITIDEZZA: profilo morbido, senza scalini.
 * Con l'anteprima a 64 punti, oltre ~16 nervature diventano poco definite; nella stampa no.
 */
export const nervature: DefinizioneModificatore = {
  id: 'nervature',
  parametri: [numero, sporgenza],
  applica(anello, _h, valori) {
    const k = Math.round(valore(valori, numero));
    const s = valore(valori, sporgenza);
    const n = anello.length;
    return anello.map((p, i) => {
      const onda = (1 + Math.cos((2 * Math.PI * k * i) / n)) / 2;
      return spostaRadialmente(p, s * onda ** NITIDEZZA);
    });
  },
  ondePerGiro: (valori) => Math.round(valore(valori, numero)),
};
