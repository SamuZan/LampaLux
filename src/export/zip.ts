/**
 * Archivio ZIP scritto da noi, senza dipendenze. Formato: APPNOTE.TXT di PKWARE (intestazione
 * locale per ogni file, directory centrale, record di chiusura).
 * - `creaZip`: senza compressione (metodo 0, «store»): gli STL binari si comprimono poco.
 * - `creaZipCompresso`: metodo 8 (DEFLATE) con `CompressionStream('deflate-raw')` del browser
 *   (c'è anche in Node): serve per i 3MF, che sono testo XML e si riducono di molto.
 */

export interface FileZip {
  nome: string;
  dati: Uint8Array;
}

const TABELLA_CRC = (() => {
  const tabella = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    tabella[n] = c >>> 0;
  }
  return tabella;
})();

/** CRC-32 (polinomio 0xEDB88320), quello richiesto dal formato ZIP. */
export function crc32(dati: Uint8Array): number {
  let crc = 0xffffffff;
  for (const byte of dati) crc = (TABELLA_CRC[(crc ^ byte) & 0xff] ?? 0) ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

/** Data e ora nel formato MS-DOS usato dallo ZIP. */
function dataDos(data: Date): { ora: number; giorno: number } {
  return {
    ora: (data.getHours() << 11) | (data.getMinutes() << 5) | Math.floor(data.getSeconds() / 2),
    giorno: ((data.getFullYear() - 1980) << 9) | ((data.getMonth() + 1) << 5) | data.getDate(),
  };
}

/** Un file pronto da scrivere: `dati` già compressi se `metodo` è 8. */
interface VoceZip {
  nomeByte: Uint8Array;
  crc: number;
  dimensioneOriginale: number;
  metodo: 0 | 8;
  dati: Uint8Array;
}

const METODO_STORE = 0;
const METODO_DEFLATE = 8;

export function creaZip(file: readonly FileZip[], data = new Date()): Uint8Array<ArrayBuffer> {
  const codifica = new TextEncoder();
  return scriviZip(
    file.map((f) => ({
      nomeByte: codifica.encode(f.nome),
      crc: crc32(f.dati),
      dimensioneOriginale: f.dati.length,
      metodo: METODO_STORE,
      dati: f.dati,
    })),
    data,
  );
}

async function deflateRaw(dati: Uint8Array): Promise<Uint8Array> {
  const flusso = new Blob([dati as Uint8Array<ArrayBuffer>])
    .stream()
    .pipeThrough(new CompressionStream('deflate-raw'));
  return new Uint8Array(await new Response(flusso).arrayBuffer());
}

/** Come `creaZip`, ma con DEFLATE; un file che non si riduce resta senza compressione. */
export async function creaZipCompresso(
  file: readonly FileZip[],
  data = new Date(),
): Promise<Uint8Array<ArrayBuffer>> {
  const codifica = new TextEncoder();
  const voci = await Promise.all(
    file.map(async (f): Promise<VoceZip> => {
      const compressi = await deflateRaw(f.dati);
      const conviene = compressi.length < f.dati.length;
      return {
        nomeByte: codifica.encode(f.nome),
        crc: crc32(f.dati),
        dimensioneOriginale: f.dati.length,
        metodo: conviene ? METODO_DEFLATE : METODO_STORE,
        dati: conviene ? compressi : f.dati,
      };
    }),
  );
  return scriviZip(voci, data);
}

function scriviZip(voci: readonly VoceZip[], data: Date): Uint8Array<ArrayBuffer> {
  const { ora, giorno } = dataDos(data);
  const dimensioneLocali = voci.reduce((s, v) => s + 30 + v.nomeByte.length + v.dati.length, 0);
  const dimensioneCentrale = voci.reduce((s, v) => s + 46 + v.nomeByte.length, 0);
  const uscita = new Uint8Array(dimensioneLocali + dimensioneCentrale + 22);
  const vista = new DataView(uscita.buffer);
  let o = 0;
  const u16 = (v: number) => {
    vista.setUint16(o, v, true);
    o += 2;
  };
  const u32 = (v: number) => {
    vista.setUint32(o, v, true);
    o += 4;
  };
  // Bit 11 del flag: nomi in UTF-8.
  const FLAG_UTF8 = 0x0800;

  const posizioni: number[] = [];
  for (const v of voci) {
    posizioni.push(o);
    u32(0x04034b50);
    u16(20);
    u16(FLAG_UTF8);
    u16(v.metodo);
    u16(ora);
    u16(giorno);
    u32(v.crc);
    u32(v.dati.length);
    u32(v.dimensioneOriginale);
    u16(v.nomeByte.length);
    u16(0);
    uscita.set(v.nomeByte, o);
    o += v.nomeByte.length;
    uscita.set(v.dati, o);
    o += v.dati.length;
  }
  const inizioCentrale = o;
  voci.forEach((v, i) => {
    u32(0x02014b50);
    u16(20);
    u16(20);
    u16(FLAG_UTF8);
    u16(v.metodo);
    u16(ora);
    u16(giorno);
    u32(v.crc);
    u32(v.dati.length);
    u32(v.dimensioneOriginale);
    u16(v.nomeByte.length);
    u16(0);
    u16(0);
    u16(0);
    u16(0);
    u32(0);
    u32(posizioni[i] ?? 0);
    uscita.set(v.nomeByte, o);
    o += v.nomeByte.length;
  });
  const dimensioneScritta = o - inizioCentrale;
  u32(0x06054b50);
  u16(0);
  u16(0);
  u16(voci.length);
  u16(voci.length);
  u32(dimensioneScritta);
  u32(inizioCentrale);
  u16(0);
  return uscita;
}
