/*
 * «Rendi ripetibile» per l'editor delle texture (compito 13.5a).
 *
 * `sfumaBordi` è adattata da img2texture, `img2texture/_texturizing.py` (classe Mixer):
 *   https://github.com/rtmigo/img2texture
 *   commit 71987fff89b9b6d0f17aa2332eb986522c9c7a87, licenza MIT, © 2021 Artёm iG.
 * Testo della licenza: scripts/licenze-codice-adattato/img2texture.txt → THIRD_PARTY_LICENSES.txt.
 * Differenze rispetto all'originale:
 *   - TypeScript, su un solo canale di grigio con valori decimali: niente gradini da 8 bit;
 *   - la sfumatura si calcola per ogni pixel invece di ingrandire una rampa di 256 valori: sul
 *     bordo vale esattamente 1, quindi alla giunta si toccano due pixel vicini dell'originale.
 * `specchia` è scritta in casa.
 */
import type { MappaGrigi } from '../../tipi.ts';

/** Un verso: la striscia finale si sovrappone a quella iniziale, sfumando, e poi si ritaglia. */
function sfumaVerso(mappa: MappaGrigi, striscia: number, orizzontale: boolean): MappaGrigi {
  const { larghezza: l, altezza: a, valori } = mappa;
  const n = orizzontale ? l : a;
  const s = Math.floor(n * striscia);
  if (s < 1) return mappa;
  const larghezza = orizzontale ? l - s : l;
  const altezza = orizzontale ? a : a - s;
  // Distanza, nei dati, tra un pixel della striscia iniziale e il suo compagno in quella finale.
  const salto = (n - s) * (orizzontale ? 1 : l);
  const nuovi = new Float32Array(larghezza * altezza);
  for (let r = 0; r < altezza; r++)
    for (let c = 0; c < larghezza; c++) {
      const da = r * l + c;
      const v = valori[da] ?? 0;
      const k = orizzontale ? c : r;
      nuovi[r * larghezza + c] = k < s ? v + ((valori[da + salto] ?? 0) - v) * (1 - k / s) : v;
    }
  return { larghezza, altezza, valori: nuovi };
}

/**
 * Rende ripetibile un'immagine sfumando i bordi opposti l'uno nell'altro, prima in orizzontale e
 * poi in verticale. `striscia` è la parte sovrapposta, in frazione del lato (0-0,5): il risultato è
 * più piccolo di altrettanto in ogni verso.
 */
export function sfumaBordi(mappa: MappaGrigi, striscia: number): MappaGrigi {
  return sfumaVerso(sfumaVerso(mappa, striscia, true), striscia, false);
}

/** Rende ripetibile un'immagine affiancandola alle sue copie specchiate: il doppio per lato. */
export function specchia(mappa: MappaGrigi): MappaGrigi {
  const { larghezza: l, altezza: a, valori } = mappa;
  const nuovi = new Float32Array(4 * l * a);
  for (let r = 0; r < 2 * a; r++) {
    const riga = (r < a ? r : 2 * a - 1 - r) * l;
    for (let c = 0; c < 2 * l; c++)
      nuovi[r * 2 * l + c] = valori[riga + (c < l ? c : 2 * l - 1 - c)] ?? 0;
  }
  return { larghezza: 2 * l, altezza: 2 * a, valori: nuovi };
}
