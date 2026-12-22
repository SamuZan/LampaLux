import type { MappaGrigi } from '../../tipi.ts';

/** Quota di superficie oltre cui vale la pena avvisare (scelta nostra, vedi i test sul catalogo). */
export const QUOTA_DETTAGLI_FINI = 0.1;

/** Un dettaglio conta se, sparendo, cambia l'altezza di almeno questa parte della profondità. */
const ALTEZZA_MINIMA = 0.25;

/**
 * Massimo (`segno` 1) o minimo (−1) in una finestra di `k` pixel che scorre lungo un verso, con
 * l'immagine che continua dall'altro lato. La finestra parte dal pixel (`avanti`) o ci finisce.
 * Coda monotona: il tempo non dipende da `k`.
 */
function estremo(
  { larghezza: l, altezza: a, valori }: MappaGrigi,
  k: number,
  orizzontale: boolean,
  segno: 1 | -1,
  avanti: boolean,
): MappaGrigi {
  const n = orizzontale ? l : a;
  const linee = orizzontale ? a : l;
  const passo = orizzontale ? 1 : l;
  const passoLinea = orizzontale ? l : 1;
  const w = Math.min(k, n);
  const nuovi = new Float32Array(valori.length);
  const coda = new Int32Array(n + w);
  for (let i = 0; i < linee; i++) {
    const inizio = i * passoLinea;
    const v = (j: number) => segno * (valori[inizio + (j % n) * passo] ?? 0);
    let testa = 0;
    let fine = 0;
    for (let j = 0; j < n + w - 1; j++) {
      while (fine > testa && v(coda[fine - 1] ?? 0) <= v(j)) fine--;
      coda[fine++] = j;
      if ((coda[testa] ?? 0) <= j - w) testa++;
      const primo = j - w + 1;
      if (primo >= 0)
        nuovi[inizio + ((avanti ? primo : j) % n) * passo] = segno * v(coda[testa] ?? 0);
    }
  }
  return { larghezza: l, altezza: a, valori: nuovi };
}

/** Con `segno` 1 toglie le sporgenze più strette di `k` pixel, con −1 riempie i solchi. */
function senzaDettagli(mappa: MappaGrigi, k: number, segno: 1 | -1): Float32Array {
  const opposto = segno === 1 ? -1 : 1;
  let m = estremo(mappa, k, true, opposto, true);
  m = estremo(m, k, false, opposto, true);
  m = estremo(m, k, true, segno, false);
  return estremo(m, k, false, segno, false).valori;
}

/**
 * Parte della superficie (0-1) fatta di sporgenze o solchi più stretti di `latoPx` pixel: è ciò che
 * un ugello largo così non può disegnare. È una stima: in diagonale è un po' più severa.
 */
export function quotaDettagliFini(mappa: MappaGrigi, latoPx: number): number {
  const k = Math.floor(latoPx);
  if (k < 2) return 0;
  const aperta = senzaDettagli(mappa, k, 1);
  const chiusa = senzaDettagli(mappa, k, -1);
  let fini = 0;
  mappa.valori.forEach((v, i) => {
    if (v - (aperta[i] ?? v) > ALTEZZA_MINIMA || (chiusa[i] ?? v) - v > ALTEZZA_MINIMA) fini++;
  });
  return fini / mappa.valori.length;
}
