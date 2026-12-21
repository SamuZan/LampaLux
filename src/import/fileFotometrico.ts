import type { EsitoFotometria } from './fotometria.ts';
import { leggiIes } from './ies.ts';
import { leggiLdt } from './ldt.ts';

/** Un file fotometrico reale pesa al massimo qualche centinaio di kB. */
export const DIMENSIONE_MASSIMA_BYTE = 2 * 1024 * 1024;

export const ESTENSIONI_FOTOMETRICHE = '.ies,.ldt';

/**
 * Testo del file: UTF-8 se valido, altrimenti Windows-1252, la codifica abituale dei file IES e
 * LDT prodotti dai programmi europei (es. «°» o lettere accentate nei nomi).
 */
export function decodificaTesto(byte: Uint8Array): string {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(byte);
  } catch {
    return new TextDecoder('windows-1252').decode(byte);
  }
}

/** Formato dall'estensione; senza estensione nota, dal contenuto (i file IES hanno la riga TILT=). */
function formatoDi(nome: string, testo: string): 'ies' | 'ldt' {
  const estensione = nome.toLowerCase().split('.').pop();
  if (estensione === 'ies') return 'ies';
  if (estensione === 'ldt') return 'ldt';
  return /^\s*TILT\s*=/im.test(testo) ? 'ies' : 'ldt';
}

/** Legge un file .ies o .ldt scelto dall'utente. */
export async function leggiFileFotometrico(file: File): Promise<EsitoFotometria> {
  if (file.size > DIMENSIONE_MASSIMA_BYTE) {
    return { ok: false, errore: 'file_troppo_grande', dettagli: [`${file.size} byte`] };
  }
  const testo = decodificaTesto(new Uint8Array(await file.arrayBuffer()));
  return formatoDi(file.name, testo) === 'ies' ? leggiIes(testo) : leggiLdt(testo);
}
