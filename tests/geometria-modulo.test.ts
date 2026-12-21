import Module, { type CrossSection, type Manifold, type ManifoldToplevel } from 'manifold-3d';
import { beforeAll, describe, expect, it } from 'vitest';
import { DIAMETRO_TUBETTO_MM } from '../src/data/attacchi.ts';
import { LIMITI_NON_DICHIARATI, type ModuloLed } from '../src/data/schemaLampadina.ts';
import { PROFILO_PREDEFINITO } from '../src/data/stampante.ts';
import { parametriAttacco } from '../src/geometry/attacco.ts';
import {
  misureInserto,
  posizioniViti,
  solidoCoperchioDriver,
  solidoInserto,
  type MisureInserto,
} from '../src/geometry/attaccoModulo.ts';
import { verificaVarieta } from '../src/geometry/mesh.ts';
import { risolviParametri } from '../src/geometry/parametri.ts';
import { generaParalume } from '../src/geometry/pipeline.ts';
import { AREA_SBALZI_TOLLERATA_MM2 } from '../src/geometry/stampabilita.ts';
import { generaSupporto } from '../src/geometry/supporto/index.ts';
import type { ParametriLampada, ParametriParalume, ParteSupporto } from '../src/geometry/tipi.ts';
import { creaProgettoPredefinito } from '../src/store/predefiniti.ts';

/**
 * Inserto del kit LED piatto (compito 9.1b). I kit sono di prova, scritti qui: il database ha solo
 * kit magnetici con il driver integrato (Kanlux), servono anche viti, clip, adesivo e driver esterno.
 */

let wasm: ManifoldToplevel;
beforeAll(async () => {
  wasm = await Module();
  wasm.setup();
});

const N = 64;
const qualita = { segmenti: N, passoVerticaleMm: 5 };

type Fissaggio = ModuloLed['fissaggio'];
type Driver = ModuloLed['driver'];

const VITI: Fissaggio = { tipo: 'viti', fori: 3, interasseMm: 70, diametroForoMm: 3.2 };
const MAGNETI: Fissaggio = {
  tipo: 'magneti',
  numero: null,
  diametroMm: null,
  piastrinaFornita: null,
};
const ESTERNO: Driver = { tipo: 'esterno', dimensioniMm: { l: 50, w: 30, h: 20 }, cavoMm: 300 };

function kit(
  fissaggio: Fissaggio = MAGNETI,
  driver: Driver = { tipo: 'integrato' },
  disco = { d: 100, spessore: 12 },
): ModuloLed {
  return {
    discoMm: disco,
    fissaggio,
    driver,
    alimentazione: { tipo: 'rete_230V' },
    latoEmissione: 'opposta_al_fissaggio',
    ce: { dichiarata: false, sourceIds: [] },
    limiti: LIMITI_NON_DICHIARATI,
  };
}

type Attacco = ParametriParalume['attacco'];

function paralume(
  attacco: Partial<Attacco> = {},
  modifiche: Partial<ParametriParalume> = {},
): ParametriParalume {
  const predefinito = creaProgettoPredefinito('Prova').paralume;
  return {
    ...predefinito,
    diametroMm: 200,
    ...modifiche,
    attacco: { ...predefinito.attacco, tipo: 'MODULO_LED', ...attacco },
  };
}

function lampada(tipo: ParametriLampada['tipo'] = 'sospensione'): ParametriLampada {
  return { ...creaProgettoPredefinito('Prova').lampada, tipo };
}

function misure(modulo: ModuloLed, attacco: Partial<Attacco> = {}): MisureInserto {
  const a = paralume(attacco).attacco;
  const valori = risolviParametri(parametriAttacco('MODULO_LED'), a.parametri);
  return misureInserto(a, modulo, valori, DIAMETRO_TUBETTO_MM);
}

/** Costruisce un solido, lo passa a `usa` e libera tutti gli oggetti WASM. */
function conSolido<R>(
  costruisci: (tieni: <T extends { delete(): void }>(o: T) => T) => Manifold | null,
  usa: (solido: Manifold) => R,
): R {
  const oggetti: { delete(): void }[] = [];
  const tieni = <T extends { delete(): void }>(o: T) => {
    oggetti.push(o);
    return o;
  };
  try {
    const solido = costruisci(tieni);
    if (!solido) throw new Error('solido mancante');
    return usa(solido);
  } finally {
    for (const o of oggetti) o.delete();
  }
}

/** Contorni di una sezione orizzontale con il loro centro e il raggio minimo e massimo dal centro. */
function contorni(sezione: CrossSection) {
  return sezione.toPolygons().map((punti) => {
    const cx = punti.reduce((s, p) => s + p[0], 0) / punti.length;
    const cy = punti.reduce((s, p) => s + p[1], 0) / punti.length;
    const raggi = punti.map((p) => Math.hypot(p[0] - cx, p[1] - cy));
    return {
      centro: Math.hypot(cx, cy),
      rMin: Math.min(...raggi),
      rMax: Math.max(...raggi),
      xMin: Math.min(...punti.map((p) => p[0])),
      xMax: Math.max(...punti.map((p) => p[0])),
      yMin: Math.min(...punti.map((p) => p[1])),
      yMax: Math.max(...punti.map((p) => p[1])),
    };
  });
}

function parte(parti: ParteSupporto[], tipo: ParteSupporto['tipo']): ParteSupporto {
  const trovata = parti.find((p) => p.tipo === tipo);
  if (!trovata) throw new Error(`manca ${tipo}`);
  return trovata;
}

const supporto = (p: ParametriParalume, modulo: ModuloLed | null, tipo = lampada()) =>
  generaSupporto(wasm, tipo, p, qualita, PROFILO_PREDEFINITO, modulo);

describe('anello d’appoggio nel paralume', () => {
  const avvisiAttacco = (avvisi: string[]) =>
    avvisi.filter((a) => /attacco|modulo|aerazione|vano/.test(a));

  it('senza kit scelto: avviso, nessun attacco e nessun inserto', () => {
    const p = paralume();
    const r = generaParalume(wasm, p, qualita);
    expect(r.avvisi).toContain('modulo_mancante');
    expect(r.genus).toBe(1);
    expect(supporto(p, null).parti).toEqual([]);
  });

  it('foro grande quanto la tasca del disco, razze come la crociera', () => {
    const modulo = kit();
    const p = paralume({ aerazione: true, parametri: { razze: 4 } });
    const r = generaParalume(wasm, p, qualita, undefined, undefined, { modulo });
    expect(avvisiAttacco(r.avvisi)).toEqual([]);
    expect(verificaVarieta(r).manifold).toBe(true);
    expect(r.genus).toBe(1 + 4);

    const pieno = generaParalume(
      wasm,
      paralume({ aerazione: false }),
      qualita,
      undefined,
      undefined,
      {
        modulo,
      },
    );
    expect(pieno.genus).toBe(1);
    // Nessun materiale dentro la tasca: il disco (Ø 100 + gioco) passa dal foro dell'anello.
    const raggioTasca = misure(modulo).raggioTasca;
    const minimo = conSolido(
      (tieni) =>
        tieni(
          new wasm.Manifold(
            new wasm.Mesh({ numProp: 3, vertProperties: pieno.posizioni, triVerts: pieno.indici }),
          ),
        ),
      (solido) => {
        const sezione = solido.slice(1);
        const r0 = Math.min(...contorni(sezione).map((c) => c.rMin + c.centro));
        sezione.delete();
        return r0;
      },
    );
    expect(minimo).toBeGreaterThan(raggioTasca * Math.cos(Math.PI / N) - 0.01);
    expect(minimo).toBeLessThan(raggioTasca + 0.01);
  });

  it('il disco non entra con 3 linee di parete: avviso attacco_non_entra', () => {
    const modulo = kit(MAGNETI, { tipo: 'integrato' }, { d: 196, spessore: 12 });
    const r = generaParalume(wasm, paralume(), qualita, undefined, undefined, { modulo });
    expect(r.avvisi).toContain('attacco_non_entra');
    expect(r.genus).toBe(1);
    expect(supporto(paralume(), modulo).parti).toEqual([]);
  });

  it('paralume poco più largo del disco: avviso sull’aerazione, l’anello c’è', () => {
    const modulo = kit(MAGNETI, { tipo: 'integrato' }, { d: 186, spessore: 12 });
    const p = paralume({ aerazione: true });
    const r = generaParalume(wasm, p, qualita, undefined, undefined, { modulo });
    expect(r.avvisi).toContain('aerazione_stretta');
    expect(r.avvisi).not.toContain('attacco_non_entra');
    const senza = generaParalume(
      wasm,
      paralume({ aerazione: false }),
      qualita,
      undefined,
      undefined,
      {
        modulo,
      },
    );
    expect(senza.avvisi).not.toContain('aerazione_stretta');
  });

  it('in vase mode inserto e anello sono ignorati', () => {
    const p = paralume({}, { parete: { ...paralume().parete, modalita: 'vase_mode' } });
    const r = generaParalume(wasm, p, qualita, undefined, undefined, { modulo: kit() });
    expect(r.avvisi).toContain('attacco_ignorato_vase_mode');
    expect(supporto(p, kit()).parti).toEqual([]);
  });
});

describe('inserto per ogni tipo di fissaggio', () => {
  const casi: { nome: string; fissaggio: Fissaggio; genus: number }[] = [
    // Foro del cavo (1) + 3 feritoie tra le razze.
    { nome: 'magneti', fissaggio: MAGNETI, genus: 1 + 3 },
    // Foro del cavo + 3 fori delle viti + 3 feritoie (una razza per vite).
    { nome: 'viti', fissaggio: VITI, genus: 1 + 3 + 3 },
    { nome: 'clip', fissaggio: { tipo: 'clip' }, genus: 1 + 3 },
    // Piano liscio per l'adesivo: niente feritoie.
    { nome: 'adesivo', fissaggio: { tipo: 'adesivo' }, genus: 1 },
  ];
  for (const caso of casi) {
    for (const luce of ['alto', 'basso'] as const) {
      it(`${caso.nome}, luce verso ${luce}: manifold, genus ${caso.genus}, senza sbalzi`, () => {
        const p = paralume({ aerazione: true, luce });
        const r = supporto(p, kit(caso.fissaggio));
        const inserto = parte(r.parti, 'inserto_modulo');
        expect(inserto.volumeMm3).toBeGreaterThan(0);
        expect(verificaVarieta(inserto).manifold).toBe(true);
        expect(inserto.genus).toBe(caso.genus);
        expect(inserto.capovolta).toBe(luce === 'basso');
        expect(inserto.stampa.areaSbalziMm2).toBeLessThan(1);
        expect(r.parti.some((x) => x.tipo === 'coperchio_driver')).toBe(false);
      });
    }
  }

  it('svasatura a 45° sul retro: nessuno sbalzo', () => {
    const p = paralume({ aerazione: false, parametri: { svasaturaMm: 7 } });
    const inserto = parte(supporto(p, kit(VITI)).parti, 'inserto_modulo');
    expect(inserto.genus).toBe(1 + 3);
    expect(inserto.stampa.areaSbalziMm2).toBeLessThan(AREA_SBALZI_TOLLERATA_MM2);
    const dritto = parte(
      supporto(paralume({ aerazione: false }), kit(VITI)).parti,
      'inserto_modulo',
    );
    expect(inserto.volumeMm3).toBeLessThan(dritto.volumeMm3);
  });

  it('clip: alette piene (prismi larghi 8 mm), non cunei', () => {
    // R9: `extrude` con la scala `1` faceva cunei (vedi SCALA_PIENA in giunti.ts).
    const modulo = kit({ tipo: 'clip' });
    const m = misure(modulo);
    const area = conSolido(
      (tieni) => solidoInserto(wasm, m, N, tieni),
      (solido) => {
        // A metà della parte dritta dell'aletta, dentro la tasca: solo le 3 alette.
        const sezione = solido.slice(m.altezza - 0.5);
        const tasca = wasm.CrossSection.circle(m.raggioTasca - 0.01, N * 4);
        const dentro = sezione.intersect(tasca);
        const a = dentro.area();
        for (const o of [sezione, tasca, dentro]) o.delete();
        return a;
      },
    );
    // 3 alette × 8 mm × 1 mm di sporgenza (più lo spicchio del gioco).
    expect(area).toBeGreaterThan(3 * 8 * 1 * 0.95);
    expect(area).toBeLessThan(3 * 8 * 1.6);
  });

  it('montato contro l’anello, dal lato interno del paralume', () => {
    const modulo = kit(MAGNETI, ESTERNO);
    const p = paralume({ luce: 'alto', parametri: { spessoreCrocieraMm: 4 } });
    const terra = supporto(p, modulo, lampada('terra'));
    const m = misure(modulo, { luce: 'alto' });
    const inserto = parte(terra.parti, 'inserto_modulo');
    const coperchio = parte(terra.parti, 'coperchio_driver');
    expect(inserto.quoteMontaggioMm).toEqual([terra.quotaParalumeMm + 4]);
    // Luce in alto: il vano sta sotto l'inserto, sul retro.
    expect(coperchio.quoteMontaggioMm[0]).toBeCloseTo(
      terra.quotaParalumeMm + 4 - (ESTERNO.dimensioniMm.h + m.gioco + 1.6),
      6,
    );

    // Attacco in alto, luce in basso (sospensione): inserto sotto l'anello, vano sopra.
    const giu = paralume({ posizione: 'alto', luce: null, parametri: { spessoreCrocieraMm: 4 } });
    const r = supporto(giu, modulo);
    const mg = misure(modulo, { posizione: 'alto' });
    const insertoGiu = parte(r.parti, 'inserto_modulo');
    expect(mg.luce).toBe('basso');
    expect(insertoGiu.capovolta).toBe(true);
    expect(insertoGiu.quoteMontaggioMm).toEqual([
      r.quotaParalumeMm + giu.altezzaMm - 4 - mg.altezza,
    ]);
    expect(parte(r.parti, 'coperchio_driver').quoteMontaggioMm).toEqual([
      r.quotaParalumeMm + giu.altezzaMm - 4,
    ]);
  });
});

describe('misure dell’inserto dalla scheda del kit', () => {
  it('tasca del diametro del disco + gioco, profonda quanto il disco', () => {
    for (const d of [100, 125, 165]) {
      const modulo = kit({ tipo: 'adesivo' }, { tipo: 'integrato' }, { d, spessore: 30 });
      const m = misure(modulo);
      expect(m.raggioTasca).toBeCloseTo(d / 2 + 0.4, 9);
      expect(m.profonditaTasca).toBe(30);
      const z = m.spessorePiastra + m.profonditaTasca / 2;
      const [esterno, tasca] = conSolido(
        (tieni) => solidoInserto(wasm, m, N, tieni),
        (solido) => {
          const sezione = solido.slice(z);
          const c = contorni(sezione).sort((a, b) => b.rMax - a.rMax);
          sezione.delete();
          return c;
        },
      );
      expect(tasca?.rMax).toBeCloseTo(m.raggioTasca, 3);
      expect(tasca?.rMin).toBeGreaterThan(m.raggioTasca * Math.cos(Math.PI / N) - 1e-3);
      expect(esterno?.rMax).toBeCloseTo(m.raggioInserto, 3);
      // Sopra la tasca non c'è niente.
      const sopra = conSolido(
        (tieni) => solidoInserto(wasm, m, N, tieni),
        (solido) => {
          const s = solido.slice(m.altezza + 0.1);
          const area = s.area();
          s.delete();
          return area;
        },
      );
      expect(sopra).toBe(0);
    }
  });

  it('fori delle viti all’interasse della scheda, del diametro dichiarato', () => {
    const m = misure(kit(VITI), { aerazione: false });
    const fori = conSolido(
      (tieni) => solidoInserto(wasm, m, N, tieni),
      (solido) => {
        const s = solido.slice(m.spessorePiastra / 2);
        const c = contorni(s).filter((x) => x.centro > 1);
        s.delete();
        return c;
      },
    );
    expect(fori).toHaveLength(3);
    for (const foro of fori) {
      expect(foro.centro).toBeCloseTo(70 / 2, 1);
      expect(foro.rMax).toBeCloseTo(3.2 / 2, 2);
    }
    if (m.fissaggio.tipo !== 'viti') throw new Error('attese viti');
    expect(posizioniViti(m.fissaggio)[0]).toEqual([35, 0]);
  });

  it('dati mancanti nella scheda: valgono i parametri, dentro la tasca', () => {
    const viti: Fissaggio = { tipo: 'viti', fori: null, interasseMm: null, diametroForoMm: null };
    const m = misure(kit(viti), { parametri: { numeroViti: 4, interasseVitiMm: 500 } });
    if (m.fissaggio.tipo !== 'viti') throw new Error('attese viti');
    expect(m.fissaggio.numero).toBe(4);
    expect(m.fissaggio.raggioForo).toBe(3.5 / 2);
    expect(m.fissaggio.raggioCerchio + m.fissaggio.raggioForo).toBeLessThan(m.raggioTasca);
  });

  it('magneti: sede della piastrina dai parametri, sulla faccia del disco', () => {
    const m = misure(kit(), { parametri: { diametroPiastrinaMm: 40, spessorePiastrinaMm: 2 } });
    if (m.fissaggio.tipo !== 'magneti') throw new Error('attesi magneti');
    expect(m.fissaggio.raggioSede).toBeCloseTo(20.4, 9);
    expect(m.spessorePiastra).toBeGreaterThanOrEqual(2 + 1.6);
    // Nella sede c'è solo il foro del cavo; sotto la sede la piastra è piena (tranne il foro).
    const [nellaSede, sotto] = conSolido(
      (tieni) => solidoInserto(wasm, m, N, tieni),
      (solido) =>
        [m.spessorePiastra - 1, 0.5].map((z) => {
          const s = solido.slice(z);
          const c = contorni(s).filter((x) => x.centro < 0.5 && x.rMax < m.raggioTasca);
          s.delete();
          return c.map((x) => x.rMax);
        }),
    );
    expect(Math.max(...(nellaSede ?? []))).toBeCloseTo(20.4, 2);
    expect(Math.max(...(sotto ?? []))).toBeCloseTo((DIAMETRO_TUBETTO_MM + 0.4) / 2, 2);
  });

  it('parametri mostrati: solo quelli che la scheda non dichiara', () => {
    const chiavi = (m: ModuloLed) => parametriAttacco('MODULO_LED', m).map((p) => p.chiave);
    expect(chiavi(kit())).toContain('diametroPiastrinaMm');
    expect(chiavi(kit())).not.toContain('numeroViti');
    expect(chiavi(kit(VITI))).not.toContain('interasseVitiMm');
    expect(chiavi(kit(VITI))).toContain('svasaturaMm');
    expect(chiavi(kit(MAGNETI, ESTERNO))).toContain('pareteVanoMm');
    expect(chiavi(kit())).not.toContain('larghezzaAnelloMm');
  });
});

describe('vano del driver esterno', () => {
  it('coperchio più grande del driver, chiuso, con l’uscita del cavo', () => {
    const modulo = kit(MAGNETI, ESTERNO);
    const p = paralume({ aerazione: true });
    const r = supporto(p, modulo);
    const coperchio = parte(r.parti, 'coperchio_driver');
    expect(verificaVarieta(coperchio).manifold).toBe(true);
    expect(coperchio.genus).toBe(1);
    expect(coperchio.stampa.areaSbalziMm2).toBeLessThan(1);
    expect(r.avvisi).not.toContain('vano_driver_non_entra');

    const m = misure(modulo, { aerazione: true });
    const vano = conSolido(
      (tieni) => solidoCoperchioDriver(wasm, m, tieni),
      (solido) => {
        const s = solido.slice((m.vano?.parete ?? 0) + 1);
        const c = contorni(s).sort((a, b) => a.xMax - a.xMin - (b.xMax - b.xMin));
        s.delete();
        return c[0];
      },
    );
    const { l, w, h } = ESTERNO.dimensioniMm;
    expect((vano?.xMax ?? 0) - (vano?.xMin ?? 0)).toBeGreaterThan(l);
    expect((vano?.yMax ?? 0) - (vano?.yMin ?? 0)).toBeGreaterThan(w);
    expect(m.vano?.h).toBeGreaterThan(h);
  });

  it('le feritoie non aprono il vano: sotto la sua impronta la piastra è piena', () => {
    const m = misure(kit(MAGNETI, ESTERNO), { aerazione: true });
    const vano = m.vano;
    if (!vano) throw new Error('atteso il vano');
    const [area, attesa] = conSolido(
      (tieni) => solidoInserto(wasm, m, N, tieni),
      (solido) => {
        const s = solido.slice(m.spessorePiastra / 2);
        const impronta = wasm.CrossSection.square(
          [vano.l + 2 * vano.parete, vano.w + 2 * vano.parete],
          true,
        );
        const dentro = s.intersect(impronta);
        const foro = wasm.CrossSection.circle(m.raggioCavo, 32);
        const risultato = [dentro.area(), impronta.area() - foro.area()];
        for (const o of [s, impronta, dentro, foro]) o.delete();
        return risultato;
      },
    );
    expect(area).toBeCloseTo(attesa ?? 0, 0);
  });

  it('driver più largo della tasca: avviso', () => {
    const grande: Driver = {
      tipo: 'esterno',
      dimensioniMm: { l: 120, w: 60, h: 20 },
      cavoMm: null,
    };
    const r = supporto(paralume(), kit(MAGNETI, grande));
    expect(r.avvisi).toContain('vano_driver_non_entra');
  });

  it('luce verso l’interno: il coperchio sporge dal paralume e lo dice; verso l’esterno no', () => {
    const modulo = kit(MAGNETI, ESTERNO);
    for (const posizione of ['basso', 'alto'] as const) {
      const dentro = supporto(paralume({ posizione, luce: null }), modulo);
      expect(dentro.avvisi).toContain('coperchio_sporge');
      const fuori = supporto(
        paralume({ posizione, luce: posizione === 'basso' ? 'basso' : 'alto' }),
        modulo,
      );
      expect(fuori.avvisi).not.toContain('coperchio_sporge');
    }
    expect(supporto(paralume(), kit(MAGNETI)).avvisi).not.toContain('coperchio_sporge');
  });
});
