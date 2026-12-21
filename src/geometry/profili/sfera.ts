import { valore } from '../parametri.ts';
import type { DefinizioneParametro, DefinizioneProfilo } from '../tipi.ts';

/**
 * Apertura in basso e in alto, relativa al raggio massimo. Il paralume non può essere chiuso:
 * servono le aperture per la lampadina e per il calore.
 */
const apertura: DefinizioneParametro = {
  chiave: 'apertura',
  predefinito: 0.5,
  min: 0.2,
  max: 0.95,
  passo: 0.05,
  unita: 'rapporto',
};

/**
 * Sfera (globo): zona di ellissoide, larga 1 a metà altezza e larga «apertura» in basso e in alto.
 * r(h) = √(1 − (1 − a²)·(2h − 1)²): per h = 0 e h = 1 vale a, per h = 0,5 vale 1.
 * È una sfera vera quando l'altezza è diametro · √(1 − a²); altrimenti un ellissoide.
 */
export const sfera: DefinizioneProfilo = {
  id: 'sfera',
  parametri: [apertura],
  lineare: false,
  raggio(h, valori) {
    const a = valore(valori, apertura);
    const t = 2 * h - 1;
    return Math.sqrt(1 - (1 - a * a) * t * t);
  },
};
