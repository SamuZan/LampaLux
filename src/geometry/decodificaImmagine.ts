import { mappaDaRgba } from './immagine.ts';
import type { MappaGrigi } from './tipi.ts';

/**
 * Decodifica nel Web Worker le immagini salvate nel progetto (data URL) in MappaGrigi.
 * Usa createImageBitmap e OffscreenCanvas, disponibili nei worker dei browser moderni.
 * Le immagini grandi vengono ridotte a LATO_MASSIMO pixel: più dettaglio non si stamperebbe.
 */

export const LATO_MASSIMO = 512;

/**
 * Immagini tenute pronte: quella del pattern, tutti i livelli del rilievo (MASSIMO_LIVELLI = 12) e
 * la texture della base. Al massimo circa 1 MiB l'una.
 */
export const IMMAGINI_IN_MEMORIA = 14;

const memoria = new Map<string, Promise<MappaGrigi>>();

/** Da file immagine a MappaGrigi. `trasparente`: valore delle parti trasparenti (immagine.ts). */
export async function mappaDaBlob(blob: Blob, trasparente: 0 | 1): Promise<MappaGrigi> {
  const bitmap = await createImageBitmap(blob);
  try {
    const scala = Math.min(1, LATO_MASSIMO / Math.max(bitmap.width, bitmap.height));
    const larghezza = Math.max(1, Math.round(bitmap.width * scala));
    const altezza = Math.max(1, Math.round(bitmap.height * scala));
    const tela = new OffscreenCanvas(larghezza, altezza);
    const ctx = tela.getContext('2d');
    if (!ctx) throw new Error('OffscreenCanvas 2D non disponibile');
    ctx.drawImage(bitmap, 0, 0, larghezza, altezza);
    const { data } = ctx.getImageData(0, 0, larghezza, altezza);
    return mappaDaRgba(data, larghezza, altezza, trasparente);
  } finally {
    bitmap.close();
  }
}

async function decodifica(dataUrl: string, trasparente: 0 | 1): Promise<MappaGrigi> {
  // Lo schema del progetto accetta solo data URL: qui si ricontrolla prima di chiamare fetch.
  if (!dataUrl.startsWith('data:image/')) throw new Error('Immagine non incorporata nel progetto');
  return mappaDaBlob(await (await fetch(dataUrl)).blob(), trasparente);
}

/**
 * Le ultime immagini usate restano pronte mentre si muovono gli slider; esce quella usata meno di
 * recente. Una lettura fallita non resta in memoria: la volta dopo si riprova.
 */
export function conMemoria(chiave: string, carica: () => Promise<MappaGrigi>): Promise<MappaGrigi> {
  let promessa = memoria.get(chiave);
  if (promessa) memoria.delete(chiave);
  else {
    promessa = carica();
    promessa.catch(() => memoria.delete(chiave));
  }
  memoria.set(chiave, promessa);
  while (memoria.size > IMMAGINI_IN_MEMORIA) memoria.delete(memoria.keys().next().value as string);
  return promessa;
}

/**
 * Decodifica con memoria un'immagine incorporata nel progetto. `trasparente`: 1 (bianco, nessun
 * effetto) per il paralume, 0 (liscio) per le texture.
 */
export function decodificaImmagine(dataUrl: string, trasparente: 0 | 1 = 1): Promise<MappaGrigi> {
  const chiave = trasparente ? dataUrl : `trasparente-0:${dataUrl}`;
  return conMemoria(chiave, () => decodifica(dataUrl, trasparente));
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
