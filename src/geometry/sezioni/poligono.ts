import { valore } from '../parametri.ts';
import type { DefinizioneParametro, DefinizioneSezione } from '../tipi.ts';
import { campionaPoligonoPolare } from './polare.ts';

/** Oltre i 24 lati, con i punti dell'anteprima, gli spigoli non si distinguono più. */
const lati: DefinizioneParametro = {
  chiave: 'lati',
  predefinito: 6,
  min: 3,
  max: 24,
  passo: 1,
  unita: 'numero',
};

/** Poligono regolare inscritto nel cerchio di raggio 1, con un vertice all'angolo 0. */
export const poligono: DefinizioneSezione = {
  id: 'poligono',
  parametri: [lati],
  punti(n, valori) {
    const numero = Math.round(valore(valori, lati));
    const vertici = Array.from({ length: numero }, (_, k) => ({
      angolo: (2 * Math.PI * k) / numero,
      raggio: 1,
    }));
    return campionaPoligonoPolare(vertici, n);
  },
  spigoli: (valori) => Math.round(valore(valori, lati)),
};
