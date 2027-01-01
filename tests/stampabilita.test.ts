import Module, { type Manifold, type ManifoldToplevel } from 'manifold-3d';
import { beforeAll, describe, expect, it } from 'vitest';
import { PROFILO_PREDEFINITO } from '../src/data/stampante.ts';
import { SOVRAPPOSIZIONE_MM } from '../src/geometry/divisione.ts';
import { verificaVarieta } from '../src/geometry/mesh.ts';
import { generaParalume } from '../src/geometry/pipeline.ts';
import {
  altoEStretto,
  analizzaStampa,
  AREA_SBALZI_TOLLERATA_MM2,
  avvisoSbalzi,
} from '../src/geometry/stampabilita.ts';
import { generaSupporto } from '../src/geometry/supporto/index.ts';
import type { MeshIndicizzata, ParametriParalume } from '../src/geometry/tipi.ts';
import testi from '../src/i18n/it.json';
import { creaProgettoPredefinito } from '../src/store/predefiniti.ts';

/**
 * Controlli di stampabilità sulla Bambu Lab A1 e divisione del paralume (compito 2.6c).
 */

let wasm: ManifoldToplevel;
beforeAll(async () => {
  wasm = await Module();
  wasm.setup();
});

const qualita = { segmenti: 48, passoVerticaleMm: 10 };

function mesh(solido: Manifold): MeshIndicizzata {
  const m = solido.getMesh();
  solido.delete();
  return { posizioni: Float32Array.from(m.vertProperties), indici: Uint32Array.from(m.triVerts) };
}

function quote(m: MeshIndicizzata): { min: number; max: number } {
  let min = Infinity;
  let max = -Infinity;
  for (let k = 2; k < m.posizioni.length; k += 3) {
    min = Math.min(min, m.posizioni[k] ?? 0);
    max = Math.max(max, m.posizioni[k] ?? 0);
  }
  return { min, max };
}

function paralume(modifiche: Partial<ParametriParalume> = {}): ParametriParalume {
  return { ...creaProgettoPredefinito('Prova').paralume, ...modifiche };
}

describe('ingombro sul piatto', () => {
  it('una parte che entra, una troppo alta', () => {
    expect(
      analizzaStampa(mesh(wasm.Manifold.cube([100, 100, 100])), false, PROFILO_PREDEFINITO)
        .entraNelPiatto,
    ).toBe(true);
    const alta = analizzaStampa(
      mesh(wasm.Manifold.cube([50, 50, 300])),
      false,
      PROFILO_PREDEFINITO,
    );
    expect(alta.entraNelPiatto).toBe(false);
    expect(alta.ingombroMm.z).toBeCloseTo(300, 5);
  });

  it('una parte lunga entra girandola in diagonale', () => {
    const lunga = analizzaStampa(
      mesh(wasm.Manifold.cube([300, 20, 10], true)),
      false,
      PROFILO_PREDEFINITO,
    );
    expect(lunga.entraNelPiatto).toBe(true);
    expect(lunga.rotazioneGradi).toBeGreaterThan(0);
    expect(Math.max(lunga.ingombroMm.x, lunga.ingombroMm.y)).toBeLessThanOrEqual(
      PROFILO_PREDEFINITO.volumeMm.x,
    );
  });
});

describe('sbalzi', () => {
  // Fungo: gambo stretto e cappello largo sopra. Il sotto del cappello è uno sbalzo.
  const fungo = () =>
    mesh(
      wasm.Manifold.union([
        wasm.Manifold.cylinder(20, 5, 5, 32),
        wasm.Manifold.cylinder(5, 20, 20, 32).translate([0, 0, 20]),
      ]),
    );

  it('un cubo appoggiato non ha sbalzi', () => {
    expect(
      analizzaStampa(mesh(wasm.Manifold.cube([20, 20, 20])), false, PROFILO_PREDEFINITO)
        .areaSbalziMm2,
    ).toBe(0);
  });

  it('tanti sbalzi piccoli e separati non sono uno sbalzo grande', () => {
    // Nove funghetti: 0,9 cm² in tutto, ma ogni cappello sporge per meno di 50 mm².
    const funghi = Array.from({ length: 9 }, (_, i) =>
      wasm.Manifold.cylinder(5, 1, 1, 16)
        .add(wasm.Manifold.cylinder(2, 2.1, 2.1, 16).translate([0, 0, 5]))
        .translate([(i % 3) * 10, Math.floor(i / 3) * 10, 0]),
    );
    const s = analizzaStampa(mesh(wasm.Manifold.union(funghi)), false, PROFILO_PREDEFINITO);
    expect(s.areaSbalziMm2).toBeGreaterThan(AREA_SBALZI_TOLLERATA_MM2);
    expect(s.sbalzoMaggioreMm2).toBeCloseTo(s.areaSbalziMm2 / 9, 3);
    expect(avvisoSbalzi(s)).toBe('sbalzi_piccoli');
    expect(avvisoSbalzi(analizzaStampa(fungo(), false, PROFILO_PREDEFINITO))).toBe('sbalzi');
  });

  it('alto e stretto: il segmento di uno stelo sì, una base no', () => {
    expect(altoEStretto([mesh(wasm.Manifold.cylinder(250, 12, 12, 32))])).toBe(true);
    expect(altoEStretto([mesh(wasm.Manifold.cylinder(20, 90, 90, 32))])).toBe(false);
  });

  it('il sotto di un fungo è uno sbalzo; capovolto no', () => {
    const area = analizzaStampa(fungo(), false, PROFILO_PREDEFINITO).areaSbalziMm2;
    // Anello tra il raggio 20 e il raggio 5 (poligoni a 32 lati).
    const anello = 16 * Math.sin((2 * Math.PI) / 32) * (20 * 20 - 5 * 5);
    expect(area).toBeCloseTo(anello, 1);
    expect(analizzaStampa(fungo(), true, PROFILO_PREDEFINITO).areaSbalziMm2).toBe(0);
  });

  it('uno smusso a 45° esatti non è uno sbalzo, uno a 60° sì', () => {
    // Cono rovesciato: il raggio cresce salendo, la parete pende verso fuori.
    const a45 = mesh(wasm.Manifold.cylinder(10, 5, 15, 32));
    expect(analizzaStampa(a45, false, PROFILO_PREDEFINITO).areaSbalziMm2).toBe(0);
    const a60 = mesh(wasm.Manifold.cylinder(10, 5, 5 + 10 * Math.tan(Math.PI / 3), 32));
    expect(analizzaStampa(a60, false, PROFILO_PREDEFINITO).areaSbalziMm2).toBeGreaterThan(100);
  });
});

describe('controlli sul paralume', () => {
  it('il paralume predefinito entra nel piatto, senza sbalzi né avvisi di stampa', () => {
    const r = generaParalume(wasm, paralume(), qualita, undefined, undefined, { dividi: true });
    expect(r.stampa.entraNelPiatto).toBe(true);
    expect(r.stampa.areaSbalziMm2).toBe(0);
    expect(r.divisione).toBeNull();
    expect(r.avvisi).toEqual([]);
  });

  it('parete più sottile di due linee dell ugello', () => {
    const base = paralume();
    const r = generaParalume(
      wasm,
      paralume({ parete: { ...base.parete, spessoreMm: 0.6 } }),
      qualita,
    );
    expect(r.avvisi).toContain('parete_troppo_sottile');
  });

  it('i fori esagonali con la punta in alto hanno i lati sopra a 60°: sbalzi piccoli', () => {
    const base = paralume();
    const r = generaParalume(
      wasm,
      paralume({ pattern: { ...base.pattern, tipo: 'esagoni' } }),
      qualita,
    );
    expect(r.avvisi).toContain('sbalzi_piccoli');
    expect(r.avvisi).not.toContain('sbalzi');
    expect(r.stampa.sbalzoMaggioreMm2).toBeLessThanOrEqual(AREA_SBALZI_TOLLERATA_MM2);
  });

  it('con l attacco in alto si stampa capovolto, crociera sul piatto', () => {
    const base = paralume();
    const r = generaParalume(
      wasm,
      paralume({ attacco: { ...base.attacco, posizione: 'alto' } }),
      qualita,
    );
    expect(r.capovolta).toBe(true);
    expect(r.stampa.areaSbalziMm2).toBe(0);
  });
});

describe('divisione del paralume', () => {
  it('troppo alto: due fasce, la linguetta sporge sopra il taglio', () => {
    const p = paralume({ altezzaMm: 400 });
    const r = generaParalume(wasm, p, qualita, undefined, undefined, {
      dividi: true,
      costruisciPezzi: true,
    });
    expect(r.divisione).toEqual({ bande: 2, settori: 1 });
    expect(r.avvisi).toContain('paralume_diviso');
    expect(r.avvisi).not.toContain('non_entra_nel_piatto');
    expect(r.pezzi).toHaveLength(2);
    for (const pezzo of r.pezzi) {
      expect(verificaVarieta(pezzo).manifold).toBe(true);
      expect(pezzo.stampa.entraNelPiatto).toBe(true);
    }
    const [sotto, sopra] = r.pezzi;
    expect(quote(sotto ?? r).max).toBeCloseTo(200 + SOVRAPPOSIZIONE_MM, 3);
    expect(quote(sopra ?? r).min).toBeCloseTo(200, 3);
    // I pezzi insieme pesano quanto il paralume più la linguetta.
    const totale = r.pezzi.reduce((s, x) => s + x.volumeMm3, 0);
    expect(totale).toBeGreaterThan(r.volumeMm3);
    expect(totale).toBeLessThan(r.volumeMm3 * 1.1);
  });

  it('capovolto: la linguetta va sul pezzo superiore e sporge verso il basso', () => {
    const base = paralume();
    const p = paralume({ altezzaMm: 400, attacco: { ...base.attacco, posizione: 'alto' } });
    const r = generaParalume(wasm, p, qualita, undefined, undefined, {
      dividi: true,
      costruisciPezzi: true,
    });
    const [sotto, sopra] = r.pezzi;
    expect(quote(sotto ?? r).max).toBeCloseTo(200, 3);
    expect(quote(sopra ?? r).min).toBeCloseTo(200 - SOVRAPPOSIZIONE_MM, 3);
  });

  it('troppo largo: settori che entrano nel piatto, ognuno con la sua linguetta', () => {
    const p = paralume({ altezzaMm: 100, diametroMm: 320 });
    const r = generaParalume(wasm, p, qualita, undefined, undefined, {
      dividi: true,
      costruisciPezzi: true,
    });
    expect(r.divisione?.bande).toBe(1);
    expect(r.divisione?.settori).toBeGreaterThan(1);
    expect(r.pezzi).toHaveLength(r.divisione?.settori ?? 0);
    for (const pezzo of r.pezzi) {
      expect(verificaVarieta(pezzo).manifold).toBe(true);
      expect(pezzo.stampa.entraNelPiatto).toBe(true);
    }
  });

  it('in anteprima dice solo come andrà diviso; senza divisione segnala che non entra', () => {
    const p = paralume({ altezzaMm: 400 });
    const anteprima = generaParalume(wasm, p, qualita, undefined, undefined, { dividi: true });
    expect(anteprima.avvisi).toContain('paralume_da_dividere');
    expect(anteprima.pezzi).toEqual([]);
    const senza = generaParalume(wasm, p, qualita);
    expect(senza.avvisi).toContain('non_entra_nel_piatto');
  });

  it('in vase mode non si divide', () => {
    const base = paralume();
    const p = paralume({ altezzaMm: 400, parete: { ...base.parete, modalita: 'vase_mode' } });
    const r = generaParalume(wasm, p, qualita, undefined, undefined, {
      dividi: true,
      costruisciPezzi: true,
    });
    expect(r.avvisi).toContain('non_entra_nel_piatto');
    expect(r.pezzi).toEqual([]);
  });
});

describe('controlli sulle altre parti', () => {
  it('una base più larga del piatto viene segnalata', () => {
    const progetto = creaProgettoPredefinito('Prova');
    const lampada = {
      ...progetto.lampada,
      tipo: 'tavolo' as const,
      base: { ...progetto.lampada.base, diametroMm: 300 },
    };
    const r = generaSupporto(wasm, lampada, progetto.paralume, qualita);
    expect(r.avvisi).toContain('non_entra_nel_piatto');
    expect(r.parti[0]?.stampa.entraNelPiatto).toBe(false);
  });

  it('le parti predefinite di una piantana si stampano senza sbalzi da segnalare', () => {
    const progetto = creaProgettoPredefinito('Prova');
    for (const stelo of ['segmenti_filetto', 'segmenti_baionetta', 'tubo_commerciale'] as const) {
      const lampada = {
        ...progetto.lampada,
        tipo: 'piantana' as const,
        base: { ...progetto.lampada.base, altezzaMm: 40, zavorra: 'cavita_sabbia' as const },
        piantana: { ...progetto.lampada.piantana, stelo },
      };
      const r = generaSupporto(wasm, lampada, progetto.paralume, qualita);
      expect(r.avvisi, stelo).toEqual([]);
    }
  });
});

describe('testi', () => {
  it('ogni avviso di stampa ha il suo testo', () => {
    for (const codice of [
      'sbalzi',
      'parete_troppo_sottile',
      'non_entra_nel_piatto',
      'paralume_da_dividere',
      'paralume_diviso',
      'giunzioni_omesse',
    ]) {
      expect(
        testi.geometria.avvisi[codice as keyof typeof testi.geometria.avvisi],
        codice,
      ).toBeTruthy();
    }
  });
});
