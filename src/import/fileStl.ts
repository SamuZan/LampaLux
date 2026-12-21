import { DIMENSIONE_MASSIMA_STL } from './stl.ts';
import type { RispostaStl } from './stl.worker.ts';

/**
 * Legge un file STL scelto dall'utente in un Web Worker usato una volta sola: il file si
 * trasferisce senza copiarlo e il worker si chiude appena risponde.
 */
export async function leggiFileStl(file: File): Promise<RispostaStl> {
  if (file.size > DIMENSIONE_MASSIMA_STL) {
    return { ok: false, errore: 'file_troppo_grande', dettagli: [`${file.size} byte`] };
  }
  const buffer = await file.arrayBuffer();
  const worker = new Worker(new URL('./stl.worker.ts', import.meta.url), {
    type: 'module',
    name: 'lettura-stl',
  });
  try {
    return await new Promise<RispostaStl>((risolvi, rifiuta) => {
      worker.onmessage = ({ data }: MessageEvent<RispostaStl>) => risolvi(data);
      worker.onerror = (evento) => rifiuta(new Error(evento.message || 'errore nel worker STL'));
      worker.postMessage(buffer, [buffer]);
    });
  } finally {
    worker.terminate();
  }
}
