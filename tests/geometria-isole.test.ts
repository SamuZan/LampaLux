import Module, { type ManifoldToplevel } from 'manifold-3d';
import { beforeAll, describe, expect, it } from 'vitest';
import { PROFILO_PREDEFINITO } from '../src/data/stampante.ts';
import { isoleSospese, stratoControlloMm } from '../src/geometry/isole.ts';
import { generaParalume } from '../src/geometry/pipeline.ts';
import type { ParametriParalume } from '../src/geometry/tipi.ts';
import { creaProgettoPredefinito } from '../src/store/predefiniti.ts';

/**
 * Isole sospese: parti che, tagliate a strati come fa lo slicer, iniziano senza nulla sotto.
 * Caso reale (prova dell'utente): costole sottili tra fori grandi con una torsione forte.
 */

let wasm: ManifoldToplevel;
beforeAll(async () => {
  wasm = await Module();
  wasm.setup();
});

type Modificatore = ParametriParalume['modificatori'][number];
const torsione = (gradi: number): Modificatore => ({
  id: 't',
  tipo: 'torsione',
  attivo: true,
  parametri: { gradi },
});

function paralume(modifiche: Partial<ParametriParalume> = {}): ParametriParalume {
  const base = creaProgettoPredefinito('Prova').paralume;
  return { ...base, altezzaMm: 220, diametroMm: 160, ...modifiche };
}

const voronoi = (costolaMm: number): ParametriParalume['pattern'] => ({
  tipo: 'voronoi',
  parametri: { celle: 15, costolaMm, margineMm: 5 },
  densitaBasso: 1,
  densitaAlto: 1,
  immagineDataUrl: null,
  ombra: null,
});

describe('isoleSospese su solidi costruiti', () => {
  it('un cubo staccato a 10 mm dal piatto è un’isola, alla sua quota', () => {
    const appoggiato = wasm.Manifold.cube([10, 10, 5]);
    const staccato = wasm.Manifold.cube([10, 10, 5]).translate([20, 0, 10]);
    const solido = wasm.Manifold.union(appoggiato, staccato);
    const r = isoleSospese(solido, false, PROFILO_PREDEFINITO);
    expect(r.numero).toBe(1);
    expect(r.primaQuotaMm).toBeCloseTo(10, 0);
    for (const m of [appoggiato, staccato, solido]) m.delete();
  });

  it('una mensola attaccata a una colonna non è un’isola, dritta o capovolta', () => {
    const colonna = wasm.Manifold.cube([5, 5, 30]);
    const mensola = wasm.Manifold.cube([30, 5, 3]).translate([0, 0, 27]);
    const solido = wasm.Manifold.union(colonna, mensola);
    expect(isoleSospese(solido, false, PROFILO_PREDEFINITO).numero).toBe(0);
    expect(isoleSospese(solido, true, PROFILO_PREDEFINITO).numero).toBe(0);
    for (const m of [colonna, mensola, solido]) m.delete();
  });

  it('capovolta: conta l’orientamento di stampa', () => {
    // Un piano sul piatto e un cubo staccato sopra: dritto il cubo parte nel vuoto; capovolto il
    // cubo sta sul piatto e a partire nel vuoto è il piano. In tutti e due i casi c'è un'isola.
    const piano = wasm.Manifold.cube([30, 30, 2]);
    const cubo = wasm.Manifold.cube([5, 5, 5]).translate([0, 0, 10]);
    const solido = wasm.Manifold.union(piano, cubo);
    expect(isoleSospese(solido, false, PROFILO_PREDEFINITO).numero).toBe(1);
    expect(isoleSospese(solido, true, PROFILO_PREDEFINITO).numero).toBe(1);
    for (const m of [piano, cubo, solido]) m.delete();
  });

  it('strati di controllo: metà ugello', () => {
    expect(stratoControlloMm(PROFILO_PREDEFINITO)).toBeCloseTo(PROFILO_PREDEFINITO.ugelloMm / 2);
  });
});

const CONTROLLA = { controllaIsole: true };

describe('isoleSospese nei paralumi', () => {
  it('senza controllaIsole il controllo non si fa', () => {
    const r = generaParalume(wasm, creaProgettoPredefinito('Prova').paralume, 'anteprima');
    expect(r.isoleSospese).toBeNull();
  });

  const qualita = ['anteprima', 'stampa'] as const;

  it.each(qualita)('progetto predefinito senza isole (%s)', (q) => {
    const r = generaParalume(
      wasm,
      creaProgettoPredefinito('Prova').paralume,
      q,
      undefined,
      {},
      CONTROLLA,
    );
    expect(r.isoleSospese?.numero).toBe(0);
    expect(r.avvisi).not.toContain('isole_sospese');
  });

  it.each(qualita)('fori Voronoi con costole normali, senza torsione: nessuna isola (%s)', (q) => {
    const r = generaParalume(wasm, paralume({ pattern: voronoi(2) }), q, undefined, {}, CONTROLLA);
    expect(r.isoleSospese?.numero).toBe(0);
  });

  it.each(qualita)(
    'torsione di 360° con costole da 0,8 mm: isole sospese e avviso (%s)',
    (q) => {
      const r = generaParalume(
        wasm,
        paralume({ pattern: voronoi(0.8), modificatori: [torsione(360)] }),
        q,
        undefined,
        {},
        CONTROLLA,
      );
      expect(r.isoleSospese?.numero).toBeGreaterThan(0);
      expect(r.isoleSospese?.primaQuotaMm).not.toBeNull();
      expect(r.avvisi).toContain('isole_sospese');
    },
    120_000,
  );

  it('stessa torsione con costole da 2 mm: nessuna isola', { timeout: 120_000 }, () => {
    const r = generaParalume(
      wasm,
      paralume({ pattern: voronoi(2), modificatori: [torsione(360)] }),
      'stampa',
      undefined,
      {},
      CONTROLLA,
    );
    expect(r.isoleSospese?.numero).toBe(0);
  });
});
