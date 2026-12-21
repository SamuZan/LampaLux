import { mappaDaRgba } from './immagine.ts';
import type { MappaGrigi } from './tipi.ts';

/**
 * Decodifica nel Web Worker le immagini salvate nel progetto (data URL) in MappaGrigi.
 * Usa createImageBitmap e OffscreenCanvas, disponibili nei worker dei browser moderni.
 * Le immagini grandi vengono ridotte a LATO_MASSIMO pixel: più dettaglio non si stamperebbe.
 */

export const LATO_MASSIMO = 512;

/** Immagini tenute pronte: quella del pattern più tutti i livelli del rilievo (MASSIMO_LIVELLI = 12). */
export const IMMAGINI_IN_MEMORIA = 13;

const memoria = new Map<string, Promise<MappaGrigi>>();

async function decodifica(dataUrl: string): Promise<MappaGrigi> {
  // Lo schema del progetto accetta solo data URL: qui si ricontrolla prima di chiamare fetch.
  if (!dataUrl.startsWith('data:image/')) throw new Error('Immagine non incorporata nel progetto');
  const blob = await (await fetch(dataUrl)).blob();
  const bitmap = await createImageBitmap(blob);
  try {
    const scala = Math.min(1, LATO_MASSIMO / Math.max(bitmap.width, bitmap.height));
    const larghezza = Math.max(1, Math.round(bitmap.width * scala));
    const altezza = Math.max(1, Math.round(bitmap.height * scala));
    const tela = new OffscreenCanvas(larghezza, altezza);
    const ctx = tela.getContext('2d');
    if (!ctx) throw new Error('OffscreenCanvas 2D non disponibile');
    ctx.drawImage(bitmap, 0, 0, larghezza, altezza);
    return mappaDaRgba(ctx.getImageData(0, 0, larghezza, altezza).data, larghezza, altezza);
  } finally {
    bitmap.close();
  }
}

/** Decodifica con memoria: le ultime immagini restano pronte mentre si muovono gli slider. */
export function decodificaImmagine(dataUrl: string): Promise<MappaGrigi> {
  let promessa = memoria.get(dataUrl);
  if (!promessa) {
    promessa = decodifica(dataUrl);
    memoria.set(dataUrl, promessa);
    promessa.catch(() => memoria.delete(dataUrl));
    while (memoria.size > IMMAGINI_IN_MEMORIA)
      memoria.delete(memoria.keys().next().value as string);
  }
  return promessa;
}

/**
 * Da MappaGrigi a data URL PNG in scala di grigi (0 = nero, 1 = bianco), per salvare nel progetto
 * una mappa calcolata (la maschera di «ricrea l'ombra», compito 8.5a). Solo nel worker.
 */
export async function codificaMappaPng(mappa: MappaGrigi): Promise<string> {
  const { larghezza, altezza, valori } = mappa;
  const tela = new OffscreenCanvas(larghezza, altezza);
  const ctx = tela.getContext('2d');
  if (!ctx) throw new Error('OffscreenCanvas 2D non disponibile');
  const pixel = new ImageData(larghezza, altezza);
  for (let k = 0; k < valori.length; k++) {
    const g = Math.round(Math.min(Math.max(valori[k] ?? 0, 0), 1) * 255);
    pixel.data.set([g, g, g, 255], k * 4);
  }
  ctx.putImageData(pixel, 0, 0);
  const blob = await tela.convertToBlob({ type: 'image/png' });
  return new Promise((risolvi, rifiuta) => {
    const lettore = new FileReader();
    lettore.onload = () => risolvi(String(lettore.result));
    lettore.onerror = () => rifiuta(lettore.error ?? new Error('PNG non leggibile'));
    lettore.readAsDataURL(blob);
  });
}
