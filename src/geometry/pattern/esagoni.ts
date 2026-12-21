import type { DefinizionePattern } from '../tipi.ts';
import { costola, dimensioneForo, disponiARighe, esagono, margine, passo } from './comune.ts';

const passoEsagoni = passo(12);

/**
 * Nido d'ape: esagoni con la punta in alto, righe sfalsate di mezzo passo. Tra due centri vicini
 * c'è sempre il passo, quindi la costola resta uguale in tutte le direzioni.
 */
export const esagoni: DefinizionePattern = {
  id: 'esagoni',
  parametri: [passoEsagoni, costola, margine],
  disponi(contesto, valori) {
    const p = valori['passoMm'] ?? passoEsagoni.predefinito;
    const c = valori['costolaMm'] ?? costola.predefinito;
    return disponiARighe(
      contesto,
      valori,
      { passoOrizzontaleMm: p, passoVerticaleMm: (p * Math.sqrt(3)) / 2, sfalsate: true },
      (h, _u, cella) => {
        const d = dimensioneForo(cella, c, contesto.densita(h));
        return d > 0 ? esagono(d / 2) : null;
      },
    );
  },
};
