import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { leggiLink } from '../src/app/linkProgetto.ts';
import { generaSupporto } from '../src/geometry/supporto/index.ts';
import { risolviTexture } from '../src/geometry/texture/sorgente.ts';
import type { Qualita } from '../src/geometry/tipi.ts';
import { progettoDaDatiFile } from '../src/store/fileProgetto.ts';
import type { Progetto } from '../src/store/schema.ts';
import { manifoldLocale } from './aiuti/calcolatoriLocali.ts';

/**
 * Revisione R14: progetti e link scritti dal codice di prima della fase 14 (commit bba8b91, schema 7:
 * predefinito, esempi e basi a caso), con i pezzi che quel codice generava. Si aprono con la stessa
 * base e lo stesso stelo. Le mesh, confrontate byte per byte su 407 progetti, sono identiche; qui si
 * controllano i volumi, che non dipendono dal computer.
 */
interface Vecchio {
  file: { progetto: { versioneSchema: number } };
  link: string;
  qualita: Qualita;
  supporto: {
    quotaParalumeMm: number;
    sabbiaMm3: number | null;
    parti: { tipo: string; volumeMm3: number }[];
  };
}
const percorso = new URL('./fixtures/progetti/prima-della-fase-14.json', import.meta.url);
const vecchi = JSON.parse(readFileSync(percorso, 'utf8')) as Vecchio[];

const apri = async ({ file, link }: Vecchio): Promise<Progetto[]> => {
  const esiti = [progettoDaDatiFile(file), await leggiLink(new URL(link).hash)];
  return esiti.map((e) => {
    if (!e.ok) throw new Error(`${e.errore}: ${e.dettagli.join('; ')}`);
    return e.progetto;
  });
};

describe('progetti e link della versione 7', () => {
  it.each(vecchi.map((v, i) => [i, v] as const))('%i: stessa base di prima', async (_, vecchio) => {
    expect(vecchio.file.progetto.versioneSchema).toBe(7);
    const wasm = await manifoldLocale();
    for (const { lampada, paralume } of await apri(vecchio)) {
      expect(lampada.base.modo).toBe('standard');
      expect(lampada.alimentazione).toEqual({ tipo: 'filo' });
      const { texture } = await risolviTexture(lampada.base.texture.sorgente);
      const r = generaSupporto(wasm, lampada, paralume, vecchio.qualita, undefined, null, texture);
      const { parti, quotaParalumeMm, sabbiaMm3 } = vecchio.supporto;
      expect(r.quotaParalumeMm).toBeCloseTo(quotaParalumeMm, 6);
      expect(r.parti.map((p) => p.tipo)).toEqual(parti.map((p) => p.tipo));
      r.parti.forEach((p, i) => expect(p.volumeMm3 / (parti[i]?.volumeMm3 ?? 0)).toBeCloseTo(1, 6));
      expect((r.zavorra?.volumeMm3 ?? 0) / (sabbiaMm3 ?? 1)).toBeCloseTo(sabbiaMm3 ? 1 : 0, 6);
    }
  });
});
