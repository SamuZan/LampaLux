import { valore } from '../parametri.ts';
import type { DefinizioneParametro, DefinizioneSezione } from '../tipi.ts';
import { campionaPoligonoPolare } from './polare.ts';

const punte: DefinizioneParametro = {
  chiave: 'punte',
  predefinito: 5,
  min: 3,
  max: 16,
  passo: 1,
  unita: 'numero',
};

/**
 * Raggio delle rientranze tra le punte, relativo a quello delle punte. Sotto 0,25 le rientranze
 * diventano così strette che lo spessore della parete le chiuderebbe.
 */
const rientranza: DefinizioneParametro = {
  chiave: 'rientranza',
  predefinito: 0.6,
  min: 0.25,
  max: 0.95,
  passo: 0.05,
  unita: 'rapporto',
};

/** Stella con lati dritti: punte a raggio 1 alternate a rientranze, con una punta all'angolo 0. */
export const stella: DefinizioneSezione = {
  id: 'stella',
  parametri: [punte, rientranza],
  punti(n, valori) {
    const numero = Math.round(valore(valori, punte));
    const interno = valore(valori, rientranza);
    const vertici = Array.from({ length: 2 * numero }, (_, k) => ({
      angolo: (Math.PI * k) / numero,
      raggio: k % 2 === 0 ? 1 : interno,
    }));
    return campionaPoligonoPolare(vertici, n);
  },
  spigoli: (valori) => 2 * Math.round(valore(valori, punte)),
};
