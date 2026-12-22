import type { MappaGrigi } from '../../tipi.ts';

export interface PunteggioGiunta {
  /** Salto tra bordo destro e sinistro rispetto a quello normale: circa 1 = la giunta non si nota. */
  orizzontale: number;
  /** Come sopra, tra bordo in basso e in alto. */
  verticale: number;
  /** true = «si ripete bene», false = «la giunta si vede». */
  siRipeteBene: boolean;
}

/**
 * Punteggio massimo per «si ripete bene». Misurato il 2026-12-22 sulle 16 immagini del catalogo:
 * al massimo 1,1 come sono e 1,2 dopo `sfumaBordi`; ritagliate a caso, il verso peggiore dà da 3,5
 * in su.
 */
const SOGLIA = 2;

/** Un livello di grigio su 255: sotto questa differenza un'immagine è liscia, non sensibile. */
const SALTO_MINIMO = 1 / 255;

/**
 * Differenza media tra i due bordi opposti, divisa per quella tra righe vicine: la media di tutta
 * l'immagine o, se è maggiore, quella accanto ai due bordi. Così una giunta che cade sul fianco
 * ripido di un rilievo non sembra un difetto.
 */
function rapporto({ larghezza: l, altezza: a, valori }: MappaGrigi, orizzontale: boolean): number {
  const n = orizzontale ? l : a;
  const linee = orizzontale ? a : l;
  const passo = orizzontale ? 1 : l;
  const passoLinea = orizzontale ? l : 1;
  /** Differenza media tra la riga (o colonna) `k` e la `j`. */
  const salto = (k: number, j: number) => {
    let somma = 0;
    for (let i = 0; i < linee; i++)
      somma += Math.abs(
        (valori[k * passo + i * passoLinea] ?? 0) - (valori[j * passo + i * passoLinea] ?? 0),
      );
    return somma / linee;
  };
  if (n < 2) return 0;
  let totale = 0;
  for (let k = 1; k < n; k++) totale += salto(k - 1, k);
  const normale = Math.max(totale / (n - 1), salto(0, 1), salto(n - 2, n - 1), SALTO_MINIMO);
  return salto(n - 1, 0) / normale;
}

/** Dice se l'immagine, ripetuta, mostra la giunta. */
export function punteggioGiunta(mappa: MappaGrigi): PunteggioGiunta {
  const orizzontale = rapporto(mappa, true);
  const verticale = rapporto(mappa, false);
  return { orizzontale, verticale, siRipeteBene: Math.max(orizzontale, verticale) <= SOGLIA };
}
