import Module, { type ManifoldToplevel } from 'manifold-3d';
import { beforeAll, describe, expect, it } from 'vitest';
import {
  PROFILO_PREDEFINITO,
  profiloStampa,
  profiloDiSerie,
  sceltaPredefinita,
  sceltaStampanteSchema,
  STAMPANTE_PERSONALIZZATA,
  STAMPANTE_PREDEFINITA,
  STAMPANTI,
  stampantePerId,
  UGELLO_SE_NON_DICHIARATO_MM,
} from '../src/data/stampante.ts';
import { generaParalume, REGISTRI } from '../src/geometry/pipeline.ts';
import { generaSupporto } from '../src/geometry/supporto/index.ts';
import { leggiProgetto } from '../src/store/fileProgetto.ts';
import { creaProgettoPredefinito } from '../src/store/predefiniti.ts';
import { misuraSpessore, spessoreSuUgello } from '../src/steps/misure.ts';
import { VERSIONE_SCHEMA } from '../src/store/schema.ts';

/** Stampanti tra cui scegliere (src/data/stampante.json) e loro effetto sulla geometria. */

describe('elenco delle stampanti', () => {
  it('ha id unici e la predefinita è la stampante di riferimento (A1)', () => {
    const id = STAMPANTI.map((s) => s.id);
    expect(new Set(id).size).toBe(id.length);
    expect(id).not.toContain(STAMPANTE_PERSONALIZZATA);
    expect(STAMPANTE_PREDEFINITA.id).toBe('bambu-a1');
    expect(PROFILO_PREDEFINITO).toEqual({ volumeMm: { x: 256, y: 256, z: 256 }, ugelloMm: 0.4 });
  });

  it('ogni voce ha una fonte e volumi plausibili per una stampante da tavolo', () => {
    for (const s of STAMPANTI) {
      expect(s.sourceIds.length, s.id).toBeGreaterThan(0);
      for (const lato of Object.values(s.volumeMm)) {
        expect(lato, s.id).toBeGreaterThanOrEqual(100);
        expect(lato, s.id).toBeLessThanOrEqual(1000);
      }
    }
  });

  it('risolve la scelta del progetto: elenco, misure a mano, id sparito, ugello non dichiarato', () => {
    const mini = profiloStampa({ ...sceltaPredefinita(), id: 'bambu-a1-mini' });
    expect(mini.volumeMm).toEqual({ x: 180, y: 180, z: 180 });
    const mie = { volumeMm: { x: 300, y: 200, z: 400 }, ugelloMm: 0.6 };
    expect(profiloStampa({ id: STAMPANTE_PERSONALIZZATA, personalizzata: mie })).toEqual(mie);
    expect(profiloStampa({ ...sceltaPredefinita(), id: 'non-esiste-piu' })).toEqual(
      PROFILO_PREDEFINITO,
    );
    const senzaUgello = STAMPANTI.find((s) => s.ugelloMm === null);
    expect(senzaUgello).toBeDefined();
    if (senzaUgello) {
      expect(profiloStampa({ ...sceltaPredefinita(), id: senzaUgello.id }).ugelloMm).toBe(
        UGELLO_SE_NON_DICHIARATO_MM,
      );
    }
  });

  it("l'ugello montato scelto nello step 2 sostituisce quello di serie, il volume resta", () => {
    const scelta = { ...sceltaPredefinita(), ugelloMontatoMm: 0.6 };
    expect(profiloStampa(scelta)).toEqual({ ...PROFILO_PREDEFINITO, ugelloMm: 0.6 });
    expect(profiloDiSerie(scelta)).toEqual(PROFILO_PREDEFINITO);
    // I progetti salvati prima non hanno il campo: vale l'ugello di serie.
    expect(sceltaStampanteSchema.parse(sceltaPredefinita()).ugelloMontatoMm).toBeUndefined();
  });
});

describe("spessore della parete a multipli dell'ugello", () => {
  it('lo slider parte da due linee e va a passi di un ugello', () => {
    expect(misuraSpessore(0.4)).toMatchObject({ min: 0.8, max: 4.8, passo: 0.4 });
    expect(misuraSpessore(0.6)).toMatchObject({ min: 1.2, max: 4.8, passo: 0.6 });
    expect(misuraSpessore(0.2).min).toBe(0.4);
  });

  it('cambiando ugello lo spessore passa al multiplo più vicino, mai sotto due linee', () => {
    expect(spessoreSuUgello(1.6, 0.6)).toBe(1.8);
    expect(spessoreSuUgello(1.6, 0.8)).toBe(1.6);
    expect(spessoreSuUgello(0.8, 0.8)).toBe(1.6);
    expect(spessoreSuUgello(1.5, 0.2)).toBe(1.6);
  });
});

describe('migrazione 1 → 2', () => {
  it('un progetto della versione 1 si apre con la stampante di riferimento', () => {
    const attuale = creaProgettoPredefinito('Vecchio');
    const { stampante: _tolta, ...esportazione } = attuale.export;
    void _tolta;
    const versione1 = { ...attuale, versioneSchema: 1, export: esportazione };
    const esito = leggiProgetto(versione1);
    expect(esito.ok).toBe(true);
    if (esito.ok) {
      expect(esito.progetto.versioneSchema).toBe(VERSIONE_SCHEMA);
      expect(esito.progetto.export.stampante).toEqual(sceltaPredefinita());
      // Il resto non cambia.
      expect(esito.progetto.paralume).toEqual(attuale.paralume);
    }
  });
});

describe('la geometria usa il piatto della stampante scelta', () => {
  let wasm: ManifoldToplevel;
  beforeAll(async () => {
    wasm = await Module();
    wasm.setup();
  });
  const qualita = { segmenti: 48, passoVerticaleMm: 10 };
  const progetto = creaProgettoPredefinito('Stampanti');
  const mini = profiloStampa({ ...sceltaPredefinita(), id: 'bambu-a1-mini' });
  const grande = profiloStampa({ ...sceltaPredefinita(), id: 'creality-k2-plus' });

  it('un paralume di 220 mm entra nella A1 ma va diviso sulla A1 mini', () => {
    const p = { ...progetto.paralume, altezzaMm: 220, diametroMm: 160 };
    const opzioni = { dividi: true };
    const a1 = generaParalume(wasm, p, qualita, REGISTRI, {}, opzioni);
    expect(a1.avvisi).not.toContain('paralume_da_dividere');
    const suMini = generaParalume(wasm, p, qualita, REGISTRI, {}, { ...opzioni, stampa: mini });
    expect(suMini.avvisi).toContain('paralume_da_dividere');
  });

  it('un paralume di 300 mm va diviso sulla A1 ma entra intero in una K2 Plus', () => {
    const p = { ...progetto.paralume, altezzaMm: 300, diametroMm: 200 };
    const a1 = generaParalume(wasm, p, qualita, REGISTRI, {}, { dividi: true });
    expect(a1.avvisi).toContain('paralume_da_dividere');
    const k2 = generaParalume(wasm, p, qualita, REGISTRI, {}, { dividi: true, stampa: grande });
    expect(k2.avvisi).not.toContain('paralume_da_dividere');
    expect(k2.avvisi).not.toContain('non_entra_nel_piatto');
  });

  it('lo stelo si divide in segmenti alti al massimo quanto la stampante', () => {
    const lampada = {
      ...progetto.lampada,
      tipo: 'piantana' as const,
      base: { ...progetto.lampada.base, altezzaMm: 40 },
    };
    const segmenti = (stampa: typeof mini) => {
      const r = generaSupporto(wasm, lampada, progetto.paralume, qualita, stampa);
      return r.parti
        .filter((p) => p.tipo === 'segmento_stelo' || p.tipo === 'segmento_stelo_alto')
        .reduce((n, p) => n + p.quoteMontaggioMm.length, 0);
    };
    const suA1 = segmenti(PROFILO_PREDEFINITO);
    const suMini = segmenti(mini);
    expect(suMini).toBeGreaterThan(suA1);
    expect(stampantePerId('bambu-a1-mini')?.volumeMm.z).toBe(180);
  }, 30_000);
});
