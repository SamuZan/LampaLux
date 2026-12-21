import type { CrossSection, Manifold } from 'manifold-3d';
import type { ProfiloStampa } from '../data/stampante.ts';

/**
 * Isole sospese: parti del solido che, tagliato a strati come fa lo slicer, iniziano nel vuoto,
 * senza nessun materiale nello strato sotto. La stampante le depositerebbe a mezz'aria e la
 * stampa fallisce (gli slicer le chiamano «floating regions»).
 *
 * Succede soprattutto con costole tra i fori più sottili di una linea dell'ugello: una costola
 * inclinata si sposta, da uno strato all'altro, più della sua larghezza e i due strati non si
 * toccano più (per esempio con la torsione forte, che inclina tutto il motivo dei fori).
 *
 * Funzione pura sul solido manifold: gira nel worker e nei test.
 */

export interface IsoleSospese {
  /** Quante volte un pezzo di strato inizia senza nulla sotto. */
  numero: number;
  /** Quota (mm dal piatto) del primo strato con un'isola; null se non ce ne sono. */
  primaQuotaMm: number | null;
}

/**
 * Altezza degli strati del controllo: metà dell'ugello (0,2 mm con l'ugello da 0,4), l'altezza
 * più comune negli slicer. Soglia di progetto, non un dato tecnico della stampante.
 */
export const stratoControlloMm = (stampa: ProfiloStampa) => stampa.ugelloMm / 2;

/**
 * Sotto quest'area (mm², un quadrato di lato metà ugello) un pezzo di strato è un residuo
 * numerico del taglio: lo slicer non lo stamperebbe comunque.
 */
const areaMinimaPezzo = (stampa: ProfiloStampa) => (stampa.ugelloMm / 2) ** 2;
/** Un pezzo «appoggia» se almeno questa frazione della sua area ha materiale sotto. */
const FRAZIONE_APPOGGIO = 0.01;

export function isoleSospese(
  solido: Manifold,
  capovolta: boolean,
  stampa: ProfiloStampa,
): IsoleSospese {
  // Nell'orientamento di stampa: capovolta = girata di 180° intorno all'asse x, come in
  // stampabilita.ts (per il taglio orizzontale basta ribaltare z).
  const orientato = capovolta ? solido.mirror([0, 0, 1]) : solido;
  const passo = stratoControlloMm(stampa);
  const minima = areaMinimaPezzo(stampa);
  const { min, max } = orientato.boundingBox();
  let numero = 0;
  let primaQuotaMm: number | null = null;
  // Si taglia a metà di ogni strato; il primo strato appoggia sul piatto.
  let sotto: CrossSection = orientato.slice(min[2] + passo / 2);
  try {
    for (let z = min[2] + passo * 1.5; z < max[2]; z += passo) {
      const strato = orientato.slice(z);
      const pezzi = strato.decompose();
      for (const pezzo of pezzi) {
        const area = pezzo.area();
        if (area >= minima) {
          const appoggio = pezzo.intersect(sotto);
          if (appoggio.area() < area * FRAZIONE_APPOGGIO) {
            numero++;
            primaQuotaMm ??= z - min[2];
          }
          appoggio.delete();
        }
        pezzo.delete();
      }
      sotto.delete();
      sotto = strato;
    }
  } finally {
    sotto.delete();
    if (orientato !== solido) orientato.delete();
  }
  return { numero, primaQuotaMm };
}
