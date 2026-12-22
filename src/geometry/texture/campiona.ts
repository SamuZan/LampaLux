import { risolviParametri } from '../parametri.ts';
import type { DefinizioneMotivo, MappaGrigi, ValoriParametri } from '../tipi.ts';

/**
 * Altezza di una texture in un punto: 0 = liscio, 1 = sporge tutto. `u` va da sinistra a destra e
 * `v` dall'alto in basso; una ripetizione è lunga 1 in tutti e due i versi e continua all'infinito.
 */
export type CampionatoreTexture = (u: number, v: number) => number;

/** Campionatore di un motivo; i parametri salvati si limitano a min/max una volta sola. */
export function campionaMotivo(
  motivo: DefinizioneMotivo,
  salvati: ValoriParametri = {},
): CampionatoreTexture {
  const valori = risolviParametri(motivo.parametri, salvati);
  return (u, v) => motivo.altezza(u, v, valori);
}

/**
 * Campionatore bilineare di un'immagine che si ripete nei due versi. `grigio()` (immagine.ts) si
 * ripete solo in orizzontale, come serve al paralume.
 */
export function campionaMappa({
  larghezza: l,
  altezza: a,
  valori,
}: MappaGrigi): CampionatoreTexture {
  return (u, v) => {
    const x = (u - Math.floor(u)) * l - 0.5;
    const y = (v - Math.floor(v)) * a - 0.5;
    const c = Math.floor(x);
    const r = Math.floor(y);
    const fx = x - c;
    const fy = y - r;
    // c va da −1 a l: basta un resto con un giro in più.
    const c0 = (c + l) % l;
    const c1 = (c + 1) % l;
    const r0 = ((r + a) % a) * l;
    const r1 = ((r + 1) % a) * l;
    const at = (k: number) => valori[k] ?? 0;
    const sopra = at(r0 + c0) * (1 - fx) + at(r0 + c1) * fx;
    const sotto = at(r1 + c0) * (1 - fx) + at(r1 + c1) * fx;
    return sopra * (1 - fy) + sotto * fy;
  };
}

/**
 * Una ripetizione del motivo come immagine larga `larghezza` pixel, letta al centro di ogni pixel.
 * Per le miniature dell'interfaccia: `disegnaMappa` (src/ui/anteprimaLitofania.ts) la mette in un
 * canvas. È leggera (nessun worker): 96 px sono circa 9 000 letture della stessa funzione della mesh.
 */
export function mappaMotivo(
  motivo: DefinizioneMotivo,
  salvati: ValoriParametri,
  larghezza: number,
): MappaGrigi {
  const campiona = campionaMotivo(motivo, salvati);
  const altezza = Math.round(larghezza * motivo.aspetto);
  const valori = new Float32Array(larghezza * altezza);
  for (let k = 0; k < valori.length; k++)
    valori[k] = campiona(
      ((k % larghezza) + 0.5) / larghezza,
      (Math.floor(k / larghezza) + 0.5) / altezza,
    );
  return { larghezza, altezza, valori };
}

/**
 * Riduce un'immagine facendo la media dei pixel, finché il lato lungo sta in `latoMassimo`. I bordi
 * restano al loro posto: una texture ripetibile lo resta.
 */
export function riduci(mappa: MappaGrigi, latoMassimo: number): MappaGrigi {
  const { larghezza: l, altezza: a, valori } = mappa;
  const scala = latoMassimo / Math.max(l, a);
  if (scala >= 1) return mappa;
  const larghezza = Math.max(1, Math.round(l * scala));
  const altezza = Math.max(1, Math.round(a * scala));
  const nuovi = new Float32Array(larghezza * altezza);
  for (let r = 0; r < altezza; r++) {
    const r0 = Math.floor((r * a) / altezza);
    const r1 = Math.floor(((r + 1) * a) / altezza);
    for (let c = 0; c < larghezza; c++) {
      const c0 = Math.floor((c * l) / larghezza);
      const c1 = Math.floor(((c + 1) * l) / larghezza);
      let somma = 0;
      for (let y = r0; y < r1; y++) for (let x = c0; x < c1; x++) somma += valori[y * l + x] ?? 0;
      nuovi[r * larghezza + c] = somma / ((r1 - r0) * (c1 - c0));
    }
  }
  return { larghezza, altezza, valori: nuovi };
}
