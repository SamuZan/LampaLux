import { valore } from '../parametri.ts';
import type { DefinizioneMotivo, DefinizioneParametro } from '../tipi.ts';
import { frazione, rampa } from './motivi.ts';

/** Motivi scritti per Lampalux (compito 13.1b), non ripresi da altri progetti. */

const PASSO_FILE = 0.5;
const PUNTA = 0.4;
const GRADINO = 0.04;

/** Bordo inferiore arrotondato di una squama: 0 ai lati (x = 0 e 1), PUNTA al centro. */
const bordoSquama = (x: number) => PUNTA * 4 * x * (1 - x);

/**
 * Squame di pesce: file sfalsate di mezza squama, ognuna coperta in alto da quella sopra. Ogni
 * squama sale da 0, dove esce da sotto, a 1 sul bordo inferiore, poi scende con un gradino.
 */
export const squame: DefinizioneMotivo = {
  id: 'squame',
  aspetto: 1,
  parametri: [],
  dettaglio: () => 0.06,
  altezza(u, v) {
    // La fila k ha il bordo a k · PASSO_FILE + bordoSquama; pari e dispari sono sfalsate.
    const y = frazione(v);
    const bordo = (k: number) => k * PASSO_FILE + bordoSquama(frazione(u + (k % 2 ? 0.5 : 0)));
    // Prima fila (dall'alto) il cui bordo sta sotto il punto: è quella che si vede.
    let k = 0;
    while (bordo(k) <= y) k++;
    const sotto = bordo(k);
    const sopra = k > 0 ? bordo(k - 1) : bordo(1) - 2 * PASSO_FILE;
    return ((y - sopra) / (sotto - sopra)) * rampa((sotto - y) / GRADINO);
  },
};

const ONDE_PER_RIPETIZIONE = 2;

/** Quanto serpeggiano le creste, in frazione della ripetizione; 0 = righe orizzontali dritte. */
const ampiezzaOnda: DefinizioneParametro = {
  chiave: 'ampiezzaOnda',
  predefinito: 0.1,
  min: 0,
  max: 0.25,
  passo: 0.01,
  unita: 'rapporto',
};

/** Creste morbide orizzontali che serpeggiano. */
export const onde: DefinizioneMotivo = {
  id: 'onde',
  aspetto: 1,
  parametri: [ampiezzaOnda],
  // Mezza onda, misurata di traverso alla cresta dove è più inclinata.
  dettaglio: (valori) =>
    0.5 / ONDE_PER_RIPETIZIONE / Math.hypot(1, 2 * Math.PI * valore(valori, ampiezzaOnda)),
  altezza(u, v, valori) {
    const cresta = valore(valori, ampiezzaOnda) * Math.sin(2 * Math.PI * u);
    return 0.5 + 0.5 * Math.cos(2 * Math.PI * ONDE_PER_RIPETIZIONE * (v + cresta));
  },
};
