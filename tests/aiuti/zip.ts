import { inflateRawSync } from 'node:zlib';
import { expect } from 'vitest';
import { crc32 } from '../../src/export/zip.ts';

/**
 * Legge uno ZIP (metodo «store» o DEFLATE) dalla directory centrale e restituisce i file
 * decompressi, nell'ordine dell'archivio. Controlla firme, dimensioni e CRC-32 di ogni file.
 */
export function leggiZip(zip: Uint8Array): Map<string, Uint8Array> {
  const vista = new DataView(zip.buffer, zip.byteOffset, zip.byteLength);
  const fine = zip.length - 22;
  expect(vista.getUint32(fine, true)).toBe(0x06054b50);
  const numero = vista.getUint16(fine + 10, true);
  let o = vista.getUint32(fine + 16, true);
  const file = new Map<string, Uint8Array>();
  for (let i = 0; i < numero; i++) {
    expect(vista.getUint32(o, true)).toBe(0x02014b50);
    const metodo = vista.getUint16(o + 10, true);
    const crc = vista.getUint32(o + 16, true);
    const compressa = vista.getUint32(o + 20, true);
    const originale = vista.getUint32(o + 24, true);
    const lunghezzaNome = vista.getUint16(o + 28, true);
    const locale = vista.getUint32(o + 42, true);
    const nome = new TextDecoder().decode(zip.subarray(o + 46, o + 46 + lunghezzaNome));
    expect(vista.getUint32(locale, true)).toBe(0x04034b50);
    const nomeLocale = vista.getUint16(locale + 26, true);
    const extra = vista.getUint16(locale + 28, true);
    const inizio = locale + 30 + nomeLocale + extra;
    const grezzi = zip.subarray(inizio, inizio + compressa);
    expect([0, 8]).toContain(metodo);
    const dati = metodo === 8 ? new Uint8Array(inflateRawSync(grezzi)) : grezzi;
    expect(dati.length).toBe(originale);
    expect(crc32(dati)).toBe(crc);
    file.set(nome, dati);
    o += 46 + lunghezzaNome;
  }
  return file;
}
