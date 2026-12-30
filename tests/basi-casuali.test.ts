import { beforeAll, describe, expect, it } from 'vitest';
import type { ManifoldToplevel } from 'manifold-3d';
import type { Qualita } from '../src/geometry/tipi.ts';
import { baseCasuale } from './aiuti/basiCasuali.ts';
import { manifoldLocale } from './aiuti/calcolatoriLocali.ts';
import { difettiBase } from './aiuti/montaggioBase.ts';

/**
 * Revisione della fase 14 (R14): basi a caso, sempre le stesse, controllate come le controllerebbe
 * chi le stampa. `difettiBase` guarda mesh, sbalzi, pareti e se ogni pezzo entra al suo posto.
 */

const BASI = 600;
const A_GRUPPI_DI = 50;

let wasm: ManifoldToplevel;
beforeAll(async () => {
  wasm = await manifoldLocale();
});

/** Un difetto per riga, con il seme: basta quello per rifare la base. */
const controlla = (semi: readonly number[], qualita?: Qualita) =>
  semi.flatMap((seme) => {
    const { lampada, paralume } = baseCasuale(seme);
    return difettiBase(wasm, lampada, paralume, qualita).map((d) => `seme ${seme}: ${d}`);
  });

describe(`${BASI} basi casuali`, () => {
  for (let da = 1; da <= BASI; da += A_GRUPPI_DI)
    it(`si stampano e si montano (semi ${da}-${da + A_GRUPPI_DI - 1})`, () => {
      const semi = Array.from({ length: A_GRUPPI_DI }, (_, i) => da + i);
      expect(controlla(semi)).toEqual([]);
    }, 60_000);

  it('i semi coprono ogni tipo, alimentazione e pianta', () => {
    const viste = new Set<string>();
    for (let seme = 1; seme <= BASI; seme++) {
      const { tipo, base, alimentazione } = baseCasuale(seme).lampada;
      if (base.modo === 'personalizzata')
        viste.add(`${tipo} ${alimentazione.tipo} ${base.personalizzata.pianta.tipo}`);
    }
    // «Segue il paralume» vale solo per la lampada da terra, ma la scelta salvata resta.
    expect(viste.size).toBe(3 * 3 * 5);
  });
});

describe('casi sfuggiti trovati con le basi casuali', () => {
  it.each([
    ['base dritta con filetto largo: sbalzo sotto la filettatura', [269, 401, 500, 572, 589]],
    ['giochi larghi: le linguette del coperchio non tenevano', [182, 211, 343, 393, 410]],
    ['giochi stretti: il coperchio del power bank non entrava', [392, 451]],
    ['piante a punte: sabbia promessa ma senza posto', [28, 128, 166, 693, 1091, 1484]],
  ])(
    '%s',
    (_, semi) => {
      expect(controlla(semi)).toEqual([]);
      expect(controlla(semi, 'stampa')).toEqual([]);
    },
    120_000,
  );
});
