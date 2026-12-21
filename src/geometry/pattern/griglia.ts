import type { DefinizionePattern } from '../tipi.ts';
import { costola, dimensioneForo, disponiARighe, goccia, margine, passo } from './comune.ts';

const passoGriglia = passo(12);

/** Griglia: righe e colonne di fori a goccia, allineati in verticale. */
export const griglia: DefinizionePattern = {
  id: 'griglia',
  parametri: [passoGriglia, costola, margine],
  disponi(contesto, valori) {
    const p = valori['passoMm'] ?? passoGriglia.predefinito;
    const c = valori['costolaMm'] ?? costola.predefinito;
    return disponiARighe(
      contesto,
      valori,
      { passoOrizzontaleMm: p, passoVerticaleMm: p, sfalsate: false },
      (h, _u, cella) => {
        const d = dimensioneForo(cella, c, contesto.densita(h));
        return d > 0 ? goccia(d) : null;
      },
    );
  },
};
