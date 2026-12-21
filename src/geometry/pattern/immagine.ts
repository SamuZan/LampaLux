import { grigio } from '../immagine.ts';
import type { DefinizioneParametro, DefinizionePattern } from '../tipi.ts';
import { costola, dimensioneForo, disponiARighe, goccia, margine, passo } from './comune.ts';

const passoImmagine = passo(6, 3, 20);

const ripetizioni: DefinizioneParametro = {
  chiave: 'ripetizioni',
  predefinito: 1,
  min: 1,
  max: 8,
  passo: 1,
  unita: 'numero',
};

/**
 * Retino da un'immagine in scala di grigi: fori a goccia a nido d'ape, più grandi dove l'immagine è
 * chiara (lì passa più luce). L'immagine fa il giro del paralume `ripetizioni` volte e occupa la
 * fascia tra i margini; la densità in altezza la attenua.
 */
export const immagine: DefinizionePattern = {
  id: 'immagine',
  parametri: [passoImmagine, ripetizioni, costola, margine],
  richiedeImmagine: true,
  disponi(contesto, valori) {
    const mappa = contesto.immagine;
    if (!mappa) return [];
    const p = valori['passoMm'] ?? passoImmagine.predefinito;
    const c = valori['costolaMm'] ?? costola.predefinito;
    const volte = Math.round(valori['ripetizioni'] ?? ripetizioni.predefinito);
    const H = contesto.altezzaMm;
    const m = valori['margineMm'] ?? margine.predefinito;
    return disponiARighe(
      contesto,
      valori,
      { passoOrizzontaleMm: p, passoVerticaleMm: (p * Math.sqrt(3)) / 2, sfalsate: true },
      (h, u, cella) => {
        // Riga 0 dell'immagine = bordo alto della fascia.
        const v = 1 - (h * H - m) / (H - 2 * m);
        const chiaro = grigio(mappa, u * volte, v);
        const d = dimensioneForo(cella, c, contesto.densita(h) * chiaro);
        return d > 0 ? goccia(d) : null;
      },
    );
  },
};
