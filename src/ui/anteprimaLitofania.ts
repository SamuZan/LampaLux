import { decodificaImmagine } from '../geometry/decodificaImmagine.ts';
import { mappaRilievo, type Sviluppo } from '../geometry/livelli.ts';
import { risolviTexture } from '../geometry/texture/sorgente.ts';
import type { MappaGrigi } from '../geometry/tipi.ts';
import type { LivelloRilievo } from '../store/schema.ts';

/**
 * Anteprima della litofania nel thread principale, per l'editor 2D (EditorLivelli.tsx). Usa la
 * stessa `mappaRilievo` del worker della geometria, quindi ciò che si vede è ciò che si stampa;
 * cambiano solo i nomi dei font: qui quelli dell'interfaccia, già caricati da main.tsx (stessi
 * file woff2 del worker).
 */

type FontLivello = Extract<LivelloRilievo, { tipo: 'testo' }>['font'];

export const FAMIGLIE_INTERFACCIA: Record<FontLivello, string> = {
  atkinson: 'Atkinson Hyperlegible Next Variable',
  bricolage: 'Bricolage Grotesque Variable',
};

async function famigliaPronta(font: FontLivello): Promise<string> {
  const famiglia = FAMIGLIE_INTERFACCIA[font];
  await document.fonts.load(`700 20px "${famiglia}"`);
  return famiglia;
}

function creaContesto(larghezza: number, altezza: number) {
  const ctx = new OffscreenCanvas(larghezza, altezza).getContext('2d');
  if (!ctx) throw new Error('OffscreenCanvas 2D non disponibile');
  return ctx;
}

export async function calcolaAnteprima(
  livelli: readonly LivelloRilievo[],
  sviluppo: Sviluppo,
): Promise<MappaGrigi | null> {
  const { mappa } = await mappaRilievo(livelli, sviluppo, {
    decodifica: decodificaImmagine,
    creaContesto,
    famigliaFont: famigliaPronta,
    texture: risolviTexture,
  });
  return mappa;
}

/** Disegna la mappa (0 = nero, 1 = bianco; riga 0 = bordo alto); senza mappa, tutto bianco. */
export function disegnaMappa(tela: HTMLCanvasElement, mappa: MappaGrigi | null): void {
  const ctx = tela.getContext('2d');
  if (!ctx) return;
  if (!mappa) {
    tela.width = 2;
    tela.height = 2;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, 2, 2);
    return;
  }
  tela.width = mappa.larghezza;
  tela.height = mappa.altezza;
  const immagine = ctx.createImageData(mappa.larghezza, mappa.altezza);
  const { data } = immagine;
  mappa.valori.forEach((g, k) => {
    const c = Math.round(Math.min(1, Math.max(0, g)) * 255);
    data[4 * k] = c;
    data[4 * k + 1] = c;
    data[4 * k + 2] = c;
    data[4 * k + 3] = 255;
  });
  ctx.putImageData(immagine, 0, 0);
}

let telaMisure: HTMLCanvasElement | null = null;

/**
 * Lunghezza della riga più lunga di un testo divisa per l'altezza delle lettere, misurata con i
 * font dell'interfaccia (serve per adattare il riquadro al testo).
 */
export function rigaPiuLungaSuCorpo(livello: Extract<LivelloRilievo, { tipo: 'testo' }>): number {
  telaMisure ??= document.createElement('canvas');
  const ctx = telaMisure.getContext('2d');
  if (!ctx) return livello.contenuto.length * 0.6;
  const corpo = 100;
  ctx.font = `${livello.grassetto ? 700 : 400} ${corpo}px "${FAMIGLIE_INTERFACCIA[livello.font]}", sans-serif`;
  const larghezze = livello.contenuto.split('\n').map((riga) => ctx.measureText(riga).width);
  return Math.max(0, ...larghezze) / corpo;
}

/** Carica i font dei testi (una volta): le misure dei testi sono giuste solo dopo. */
export function caricaFontLivelli(): Promise<unknown> {
  return Promise.all(
    Object.values(FAMIGLIE_INTERFACCIA).flatMap((f) => [
      document.fonts.load(`400 20px "${f}"`),
      document.fonts.load(`700 20px "${f}"`),
    ]),
  );
}
