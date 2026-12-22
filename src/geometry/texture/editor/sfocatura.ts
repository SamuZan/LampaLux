import type { MappaGrigi } from '../../tipi.ts';

/**
 * Cosa c'è oltre il bordo: `specchio` = l'immagine riflessa (una foto qualsiasi), `ripeti` =
 * l'altro lato (un'immagine che si ripete: resta ripetibile anche dopo).
 */
export type Bordo = 'specchio' | 'ripeti';

/** Passate di media mobile: tre bastano perché il risultato somigli a una gaussiana. */
const PASSATE = 3;

/** Indice dentro 0…n−1 per un indice qualsiasi, anche più lontano di un'immagine intera. */
function indice(i: number, n: number, bordo: Bordo): number {
  if (bordo === 'ripeti') return ((i % n) + n) % n;
  const k = ((i % (2 * n)) + 2 * n) % (2 * n);
  return k < n ? k : 2 * n - 1 - k;
}

/**
 * Sfocatura quasi gaussiana di deviazione standard `sigmaPx`: tre medie mobili per verso, con un
 * tempo che non dipende dal raggio. I due pixel all'estremo della finestra hanno peso `alfa` tra 0 e
 * 1, scelto perché la varianza sia proprio sigma²: così anche mezzo pixel di sfocatura ha effetto e
 * trascinando uno slider non ci sono scatti. Con 0 restituisce la mappa ricevuta.
 */
export function sfoca(mappa: MappaGrigi, sigmaPx: number, bordo: Bordo): MappaGrigi {
  if (!(sigmaPx > 0)) return mappa;
  const { larghezza, altezza } = mappa;
  const varianza = sigmaPx ** 2 / PASSATE;
  // Una media di 2r + 1 pixel ha varianza r(r + 1) / 3: r è il più grande che non supera quella voluta.
  const r = Math.floor((Math.sqrt(1 + 12 * varianza) - 1) / 2);
  const alfa =
    (varianza * (2 * r + 1) - (r * (r + 1) * (2 * r + 1)) / 3) / (2 * ((r + 1) ** 2 - varianza));
  const peso = 1 / (2 * r + 1 + 2 * alfa);

  const valori = Float32Array.from(mappa.valori);
  const lungo = (n: number, passo: number, linee: number, passoLinea: number) => {
    // La riga con r + 1 pixel in più per parte; `da` dice da dove viene ognuno.
    const estesa = new Float64Array(n + 2 * (r + 1));
    const da = Int32Array.from(estesa, (_, i) => indice(i - r - 1, n, bordo) * passo);
    for (let linea = 0; linea < linee; linea++) {
      const inizio = linea * passoLinea;
      for (let passata = 0; passata < PASSATE; passata++) {
        for (let i = 0; i < estesa.length; i++)
          estesa[i] = valori[inizio + (da[i] as number)] as number;
        let somma = 0;
        for (let i = 1; i <= 2 * r + 1; i++) somma += estesa[i] as number;
        for (let i = 0; i < n; i++) {
          // La finestra del pixel i va da i + 1 a i + 2r + 1; ai lati i due pixel pesati con alfa.
          const prima = estesa[i] as number;
          const dopo = estesa[i + 2 * r + 2] as number;
          valori[inizio + i * passo] = (somma + alfa * (prima + dopo)) * peso;
          somma += dopo - (estesa[i + 1] as number);
        }
      }
    }
  };
  lungo(larghezza, 1, altezza, larghezza);
  lungo(altezza, larghezza, larghezza, 1);
  return { larghezza, altezza, valori };
}
