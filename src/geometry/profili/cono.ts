import { valore } from '../parametri.ts';
import type { DefinizioneParametro, DefinizioneProfilo } from '../tipi.ts';

/**
 * Rapporto tra il raggio in alto e quello alla base. Sotto 1 il cono si stringe verso l'alto,
 * sopra 1 si allarga (a imbuto). Il raggio più grande è sempre quello massimo del paralume.
 */
const rapportoAlto: DefinizioneParametro = {
  chiave: 'rapportoAlto',
  predefinito: 0.6,
  min: 0.2,
  max: 2,
  passo: 0.05,
  unita: 'rapporto',
};

/** Cono (tronco di cono): il raggio varia in linea retta dalla base al bordo alto. */
export const cono: DefinizioneProfilo = {
  id: 'cono',
  parametri: [rapportoAlto],
  lineare: true,
  raggio(h, valori) {
    const rapporto = valore(valori, rapportoAlto);
    const base = rapporto <= 1 ? 1 : 1 / rapporto;
    const alto = rapporto <= 1 ? rapporto : 1;
    return base + (alto - base) * h;
  },
};
