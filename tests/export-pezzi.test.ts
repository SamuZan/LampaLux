import Module, { type ManifoldToplevel } from 'manifold-3d';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import { orientaPerStampa, zipDaStampare } from '../src/export/pezzi.ts';
import { crc32, creaZip } from '../src/export/zip.ts';
import { volumeMesh } from '../src/geometry/mesh.ts';
import { generaParalume } from '../src/geometry/pipeline.ts';
import { generaSupporto } from '../src/geometry/supporto/index.ts';
import { creaProgettoPredefinito } from '../src/store/predefiniti.ts';

/** Export di tutti i pezzi in un archivio ZIP (compito 2.6c). */

let wasm: ManifoldToplevel;
beforeAll(async () => {
  wasm = await Module();
  wasm.setup();
});

const qualita = { segmenti: 32, passoVerticaleMm: 20 };

/** Legge la directory centrale di uno ZIP: nomi e dimensioni dei file. */
function leggiZip(zip: Uint8Array): { nome: string; dimensione: number; crc: number }[] {
  const vista = new DataView(zip.buffer, zip.byteOffset, zip.byteLength);
  const fine = zip.length - 22;
  expect(vista.getUint32(fine, true)).toBe(0x06054b50);
  const numero = vista.getUint16(fine + 10, true);
  const dimensione = vista.getUint32(fine + 12, true);
  let o = vista.getUint32(fine + 16, true);
  // La directory centrale finisce esattamente dove comincia il record finale.
  expect(o + dimensione).toBe(fine);
  const voci = [];
  for (let i = 0; i < numero; i++) {
    expect(vista.getUint32(o, true)).toBe(0x02014b50);
    const crc = vista.getUint32(o + 16, true);
    const dimensione = vista.getUint32(o + 24, true);
    const lunghezzaNome = vista.getUint16(o + 28, true);
    const nome = new TextDecoder().decode(zip.subarray(o + 46, o + 46 + lunghezzaNome));
    voci.push({ nome, dimensione, crc });
    o += 46 + lunghezzaNome;
  }
  return voci;
}

describe('ZIP', () => {
  it('CRC-32 standard', () => {
    expect(crc32(new TextEncoder().encode('123456789'))).toBe(0xcbf43926);
  });

  it('archivio con nomi, dimensioni e CRC nella directory centrale', () => {
    const a = new TextEncoder().encode('ciao');
    const b = new Uint8Array([1, 2, 3]);
    const voci = leggiZip(
      creaZip([
        { nome: 'a.txt', dati: a },
        { nome: 'è.bin', dati: b },
      ]),
    );
    expect(voci).toEqual([
      { nome: 'a.txt', dimensione: 4, crc: crc32(a) },
      { nome: 'è.bin', dimensione: 3, crc: crc32(b) },
    ]);
  });
});

describe('orientamento per la stampa', () => {
  it('capovolta: girata di 180° intorno a x, appoggiata su z = 0, stesso volume', () => {
    const m = wasm.Manifold.cylinder(30, 10, 5, 16).translate([0, 0, 50]).getMesh();
    const mesh = {
      posizioni: Float32Array.from(m.vertProperties),
      indici: Uint32Array.from(m.triVerts),
    };
    const girata = orientaPerStampa(mesh, true);
    let zMin = Infinity;
    for (let k = 2; k < girata.posizioni.length; k += 3)
      zMin = Math.min(zMin, girata.posizioni[k] ?? 0);
    expect(zMin).toBeCloseTo(0, 5);
    // Una rotazione non ribalta le facce: il volume resta positivo e uguale.
    expect(volumeMesh(girata)).toBeCloseTo(volumeMesh(mesh), 3);
  });
});

describe('pezzi di una piantana', () => {
  it('un STL per ogni tipo di pezzo, con le quantità, più l elenco', () => {
    const p = creaProgettoPredefinito('Lampada di prova');
    const lampada = {
      ...p.lampada,
      tipo: 'piantana' as const,
      base: { ...p.lampada.base, altezzaMm: 40 },
      piantana: { ...p.lampada.piantana, stelo: 'segmenti_filetto' as const },
    };
    const paralume = generaParalume(
      wasm,
      { ...p.paralume, altezzaMm: 400 },
      qualita,
      undefined,
      undefined,
      {
        dividi: true,
        costruisciPezzi: true,
      },
    );
    const supporto = generaSupporto(wasm, lampada, p.paralume, qualita);
    const { zip, voci } = zipDaStampare(p.meta.nome, paralume, supporto);
    const nomi = leggiZip(zip).map((v) => v.nome);
    expect(nomi).toEqual([
      'paralume-fascia-1-settore-1.stl',
      'paralume-fascia-2-settore-1.stl',
      'base.stl',
      'segmento-dello-stelo-x4.stl',
      'segmento-in-cima-allo-stelo.stl',
      'pezzi.txt',
    ]);
    expect(voci.reduce((s, v) => s + v.quantita, 0)).toBe(2 + 1 + 4 + 1);

    // Per controllarlo con un lettore indipendente (python -m zipfile -t).
    const cartella = join(process.env['TEMP'] ?? '.', 'lampalux-test');
    mkdirSync(cartella, { recursive: true });
    writeFileSync(join(cartella, 'pezzi.zip'), zip);
  });
});
