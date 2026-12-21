import { valore } from '../parametri.ts';
import type { DefinizioneModificatore, DefinizioneParametro } from '../tipi.ts';

/** Rotazione del bordo alto rispetto alla base; negativa = verso orario. */
const gradi: DefinizioneParametro = {
  chiave: 'gradi',
  predefinito: 90,
  min: -360,
  max: 360,
  passo: 5,
  unita: 'gradi',
};

/**
 * Torsione: ogni anello ruota intorno all'asse di un angolo che cresce con l'altezza, da 0 alla
 * base a «gradi» al bordo alto. Si vede con le sezioni non circolari o con altre decorazioni.
 */
export const torsione: DefinizioneModificatore = {
  id: 'torsione',
  parametri: [gradi],
  applica(anello, h, valori) {
    const angolo = (valore(valori, gradi) * h * Math.PI) / 180;
    const cos = Math.cos(angolo);
    const sin = Math.sin(angolo);
    return anello.map((p) => ({ x: p.x * cos - p.y * sin, y: p.x * sin + p.y * cos, z: p.z }));
  },
};
