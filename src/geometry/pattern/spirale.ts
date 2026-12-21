import type { DefinizioneParametro, DefinizionePattern, Foro } from '../tipi.ts';
import { costola, dimensioneForo, goccia, margine, passo } from './comune.ts';

const passoSpirale = passo(10);

const bracci: DefinizioneParametro = {
  chiave: 'bracci',
  predefinito: 8,
  min: 1,
  max: 24,
  passo: 1,
  unita: 'numero',
};

const giri: DefinizioneParametro = {
  chiave: 'giri',
  predefinito: 0.5,
  min: -3,
  max: 3,
  passo: 0.25,
  unita: 'numero',
};

/**
 * Spirale: fori a goccia lungo `bracci` eliche che salgono dal margine in basso a quello in alto,
 * compiendo `giri` giri (negativo = verso opposto). Lungo ogni braccio i fori distano `passoMm`.
 * La cella di un foro è il minimo tra il passo e la distanza tra due bracci vicini.
 */
export const spirale: DefinizionePattern = {
  id: 'spirale',
  parametri: [bracci, giri, passoSpirale, costola, margine],
  disponi(contesto, valori) {
    const H = contesto.altezzaMm;
    const m = valori['margineMm'] ?? margine.predefinito;
    const fascia = H - 2 * m;
    if (fascia <= 0) return [];
    const n = Math.round(valori['bracci'] ?? bracci.predefinito);
    const g = valori['giri'] ?? giri.predefinito;
    const p = valori['passoMm'] ?? passoSpirale.predefinito;
    const c = valori['costolaMm'] ?? costola.predefinito;

    const fori: Foro[] = [];
    for (let b = 0; b < n; b++) {
      // Si avanza lungo l'elica a passi di p mm (lunghezza misurata sulla parete).
      let z = m + p / 2;
      while (z <= H - m - p / 2) {
        const h = z / H;
        const perimetro = contesto.perimetroMm(h);
        // Spostamento lungo il giro per ogni mm di salita.
        const pendenza = (perimetro * g) / fascia;
        const lunghezzaPerMm = Math.hypot(1, pendenza);
        const traBracci = perimetro / n / lunghezzaPerMm;
        const d = dimensioneForo(Math.min(p, traBracci), c, contesto.densita(h));
        const u = b / n + (g * (z - m)) / fascia;
        if (d > 0) fori.push({ u: ((u % 1) + 1) % 1, h, contorno: goccia(d) });
        z += p / lunghezzaPerMm;
      }
    }
    return fori;
  },
};
