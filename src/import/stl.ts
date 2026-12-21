import { verificaVarieta } from '../geometry/mesh.ts';
import type { MeshIndicizzata } from '../geometry/tipi.ts';

/**
 * Lettore dei file STL (binari e di testo) per usare come paralume un modello fatto con un altro
 * programma. Le misure si intendono in millimetri, come nei programmi per la stampa 3D.
 *
 * - I vertici uguali dei triangoli vicini si uniscono, così la mesh diventa indicizzata.
 * - Il modello si sposta con il centro in pianta sull'asse della lampada e la base a z = 0.
 * - Deve essere chiuso (ogni spigolo condiviso da due triangoli): altrimenti non si stampa e
 *   manifold-3d non lo accetta.
 */

/** Oltre questa dimensione un STL non è un paralume ragionevole da gestire nel browser. */
export const DIMENSIONE_MASSIMA_STL = 100 * 1024 * 1024;
/** Più triangoli rendono lenta l'anteprima e pesante il progetto salvato. */
export const TRIANGOLI_MASSIMI = 1_000_000;

export type ErroreStl =
  | 'file_troppo_grande'
  | 'formato_sconosciuto'
  | 'dati_incompleti'
  | 'troppi_triangoli'
  | 'modello_vuoto'
  | 'modello_non_chiuso';

export interface ModelloStl extends MeshIndicizzata {
  triangoli: number;
  /** Ingombro dopo lo spostamento (mm): x e y centrati sull'asse, z da 0 in su. */
  ingombroMm: { x: number; y: number; z: number };
}

export type EsitoStl =
  { ok: true; modello: ModelloStl } | { ok: false; errore: ErroreStl; dettagli: string[] };

const INTESTAZIONE_BINARIO = 80;
const BYTE_TRIANGOLO = 50;

/** Vertici dei triangoli in sequenza (9 numeri per triangolo), dal formato binario. */
function verticiBinario(dati: DataView, triangoli: number): Float32Array {
  const vertici = new Float32Array(triangoli * 9);
  for (let t = 0; t < triangoli; t++) {
    // 12 byte di normale (ricalcolata dalla geometria, non serve), poi 3 vertici da 12 byte.
    const inizio = INTESTAZIONE_BINARIO + 4 + t * BYTE_TRIANGOLO + 12;
    for (let k = 0; k < 9; k++) vertici[t * 9 + k] = dati.getFloat32(inizio + k * 4, true);
  }
  return vertici;
}

/** Vertici dal formato di testo: righe «vertex x y z», tre per ogni «facet». */
function verticiTesto(testo: string): Float32Array | null {
  const numeri: number[] = [];
  const riga = /vertex\s+(\S+)\s+(\S+)\s+(\S+)/gi;
  for (let m = riga.exec(testo); m; m = riga.exec(testo)) {
    const xyz = [m[1], m[2], m[3]].map(Number);
    if (xyz.some((v) => !Number.isFinite(v))) return null;
    numeri.push(...xyz);
  }
  return numeri.length % 9 === 0 ? Float32Array.from(numeri) : null;
}

/**
 * Unisce i vertici con le stesse coordinate (esatte, come le scrivono i programmi CAD) e toglie i
 * triangoli degeneri, con due vertici uguali.
 */
function indicizza(vertici: Float32Array): MeshIndicizzata {
  const bit = new Uint32Array(vertici.buffer, vertici.byteOffset, vertici.length);
  const indicePer = new Map<string, number>();
  const posizioni: number[] = [];
  const indici: number[] = [];
  const indiceDi = (v: number) => {
    const chiave = `${bit[v * 3]},${bit[v * 3 + 1]},${bit[v * 3 + 2]}`;
    let indice = indicePer.get(chiave);
    if (indice === undefined) {
      indice = posizioni.length / 3;
      indicePer.set(chiave, indice);
      posizioni.push(vertici[v * 3] ?? 0, vertici[v * 3 + 1] ?? 0, vertici[v * 3 + 2] ?? 0);
    }
    return indice;
  };
  for (let t = 0; t < vertici.length / 9; t++) {
    const a = indiceDi(t * 3);
    const b = indiceDi(t * 3 + 1);
    const c = indiceDi(t * 3 + 2);
    if (a !== b && b !== c && a !== c) indici.push(a, b, c);
  }
  return { posizioni: Float32Array.from(posizioni), indici: Uint32Array.from(indici) };
}

/** Centro in pianta sull'asse (x = y = 0) e base a z = 0; restituisce l'ingombro. */
function centra(posizioni: Float32Array): ModelloStl['ingombroMm'] {
  const min = [Infinity, Infinity, Infinity];
  const max = [-Infinity, -Infinity, -Infinity];
  for (let k = 0; k < posizioni.length; k++) {
    const asse = k % 3;
    const v = posizioni[k] ?? 0;
    min[asse] = Math.min(min[asse] ?? Infinity, v);
    max[asse] = Math.max(max[asse] ?? -Infinity, v);
  }
  const [x0 = 0, y0 = 0, z0 = 0] = min;
  const [x1 = 0, y1 = 0, z1 = 0] = max;
  const spostamento = [(x0 + x1) / 2, (y0 + y1) / 2, z0];
  for (let k = 0; k < posizioni.length; k++) {
    posizioni[k] = (posizioni[k] ?? 0) - (spostamento[k % 3] ?? 0);
  }
  return { x: x1 - x0, y: y1 - y0, z: z1 - z0 };
}

export function leggiStl(buffer: ArrayBuffer): EsitoStl {
  const errore = (codice: ErroreStl, ...dettagli: string[]): EsitoStl => ({
    ok: false,
    errore: codice,
    dettagli,
  });
  if (buffer.byteLength > DIMENSIONE_MASSIMA_STL) {
    return errore('file_troppo_grande', `${buffer.byteLength} byte`);
  }
  const dati = new DataView(buffer);
  // Binario: la lunghezza torna esattamente con il numero di triangoli dichiarato. Si controlla
  // prima del testo perché anche molti STL binari iniziano con la parola «solid».
  const dichiarati = buffer.byteLength >= 84 ? dati.getUint32(INTESTAZIONE_BINARIO, true) : -1;
  let vertici: Float32Array | null;
  if (dichiarati >= 0 && buffer.byteLength === 84 + dichiarati * BYTE_TRIANGOLO) {
    if (dichiarati > TRIANGOLI_MASSIMI) return errore('troppi_triangoli', `${dichiarati}`);
    vertici = verticiBinario(dati, dichiarati);
  } else {
    const testo = new TextDecoder().decode(
      new Uint8Array(buffer, 0, Math.min(buffer.byteLength, 512)),
    );
    if (!/^\s*solid/i.test(testo)) return errore('formato_sconosciuto');
    vertici = verticiTesto(new TextDecoder().decode(buffer));
    if (!vertici) return errore('dati_incompleti');
    if (vertici.length / 9 > TRIANGOLI_MASSIMI) {
      return errore('troppi_triangoli', `${vertici.length / 9}`);
    }
  }
  if (vertici.some((v) => !Number.isFinite(v)))
    return errore('dati_incompleti', 'coordinate non valide');

  const mesh = indicizza(vertici);
  if (mesh.indici.length < 12) return errore('modello_vuoto');
  const verifica = verificaVarieta(mesh);
  if (!verifica.manifold) {
    return errore('modello_non_chiuso', `${verifica.spigoliProblematici} spigoli non chiusi`);
  }
  const ingombroMm = centra(mesh.posizioni);
  return { ok: true, modello: { ...mesh, triangoli: mesh.indici.length / 3, ingombroMm } };
}

// ── Salvataggio nel progetto ─────────────────────────────────────────────────────────────────

/** Byte → base64, a blocchi (String.fromCharCode con troppi argomenti supera lo stack). */
function inBase64(byte: Uint8Array): string {
  let binario = '';
  const blocco = 0x8000;
  for (let i = 0; i < byte.length; i += blocco) {
    binario += String.fromCharCode(...byte.subarray(i, i + blocco));
  }
  return btoa(binario);
}

function daBase64(testo: string): Uint8Array {
  const binario = atob(testo);
  const byte = new Uint8Array(binario.length);
  for (let i = 0; i < binario.length; i++) byte[i] = binario.charCodeAt(i);
  return byte;
}

/**
 * Mesh in testo base64 per il progetto JSON. I numeri sono in little-endian, l'ordine dei byte di
 * tutti i computer e telefoni su cui gira un browser moderno.
 */
export function codificaMesh(mesh: MeshIndicizzata): { posizioni: string; indici: string } {
  return {
    posizioni: inBase64(
      new Uint8Array(mesh.posizioni.buffer, mesh.posizioni.byteOffset, mesh.posizioni.byteLength),
    ),
    indici: inBase64(
      new Uint8Array(mesh.indici.buffer, mesh.indici.byteOffset, mesh.indici.byteLength),
    ),
  };
}

export function decodificaMesh(codificata: { posizioni: string; indici: string }): MeshIndicizzata {
  const posizioni = daBase64(codificata.posizioni);
  const indici = daBase64(codificata.indici);
  return {
    posizioni: new Float32Array(posizioni.buffer, 0, posizioni.byteLength / 4),
    indici: new Uint32Array(indici.buffer, 0, indici.byteLength / 4),
  };
}
