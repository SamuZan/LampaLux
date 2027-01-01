import Module, { type ManifoldToplevel } from 'manifold-3d';
import { beforeAll, describe, expect, it } from 'vitest';
import { PROFILO_PREDEFINITO } from '../src/data/stampante.ts';
import { verificaVarieta } from '../src/geometry/mesh.ts';
import { generaSupporto } from '../src/geometry/supporto/index.ts';
import { PARAMETRI_SUPPORTO } from '../src/geometry/supporto/parametri.ts';
import type { ParametriLampada, ParteSupporto, TipoParte } from '../src/geometry/tipi.ts';
import testi from '../src/i18n/it.json';
import { leggiProgetto } from '../src/store/fileProgetto.ts';
import { creaProgettoPredefinito } from '../src/store/predefiniti.ts';
import { limiteTempoMs } from './limiteTempo.ts';

/**
 * Base, zoccolo e stelo (compito 2.6b). Il genus conta i buchi passanti di ogni parte: un tubo ha
 * genus 1, un pezzo con un foro che entra da una parte ed esce dall'altra anche.
 */

let wasm: ManifoldToplevel;
beforeAll(async () => {
  wasm = await Module();
  wasm.setup();
});

const qualita = { segmenti: 48, passoVerticaleMm: 10 };
const progetto = () => creaProgettoPredefinito('Prova');

function lampada(modifiche: Partial<ParametriLampada> = {}): ParametriLampada {
  return { ...progetto().lampada, ...modifiche };
}

function genera(l: ParametriLampada, q: typeof qualita | 'anteprima' = qualita) {
  return generaSupporto(wasm, l, progetto().paralume, q);
}

function parte(parti: ParteSupporto[], tipo: TipoParte): ParteSupporto {
  const trovata = parti.find((p) => p.tipo === tipo);
  if (!trovata) throw new Error(`Parte mancante: ${tipo}`);
  return trovata;
}

function quote(p: ParteSupporto): { min: number; max: number } {
  let min = Infinity;
  let max = -Infinity;
  for (let k = 2; k < p.posizioni.length; k += 3) {
    min = Math.min(min, p.posizioni[k] ?? 0);
    max = Math.max(max, p.posizioni[k] ?? 0);
  }
  return { min, max };
}

function tutteManifold(parti: ParteSupporto[]) {
  for (const p of parti) expect(verificaVarieta(p).manifold, p.tipo).toBe(true);
}

describe('parametri e progetti salvati', () => {
  it('ogni parametro ha etichetta e aiuto, e il predefinito sta nei limiti', () => {
    for (const p of PARAMETRI_SUPPORTO) {
      const testo = (
        testi.geometria.parametri as Record<string, { etichetta: string; aiuto: string }>
      )[p.chiave];
      expect(testo?.etichetta, p.chiave).toBeTruthy();
      expect(testo?.aiuto, p.chiave).toBeTruthy();
      expect(p.min).toBeLessThanOrEqual(p.predefinito);
      expect(p.predefinito).toBeLessThanOrEqual(p.max);
    }
  });

  it('ogni parte ha un nome', () => {
    const tipi: TipoParte[] = [
      'base',
      'coperchio_zavorra',
      'zoccolo',
      'segmento_stelo',
      'segmento_stelo_alto',
      'adattatore_tubo',
    ];
    for (const t of tipi) expect(testi.geometria.parti[t], t).toBeTruthy();
  });

  it('un progetto salvato prima del compito 2.6 riceve i parametri predefiniti', () => {
    const p = progetto();
    const vecchiaLampada: Partial<ParametriLampada> = { ...p.lampada };
    delete vecchiaLampada.parametri;
    const esito = leggiProgetto({ ...p, lampada: vecchiaLampada });
    expect(esito.ok).toBe(true);
    if (esito.ok) expect(esito.progetto.lampada.parametri).toEqual({});
  });
});

describe('lampada da terra: zoccolo', () => {
  it('anello con il bordo per il paralume e l uscita del cavo', () => {
    const r = genera(lampada({ tipo: 'terra' }));
    expect(r.parti.map((p) => p.tipo)).toEqual(['zoccolo']);
    tutteManifold(r.parti);
    const z = parte(r.parti, 'zoccolo');
    // Anello aperto sopra e sotto: l'uscita del cavo è un intaglio dal bordo in basso, che non
    // aggiunge buchi passanti.
    expect(z.genus).toBe(1);
    expect(quote(z)).toEqual({ min: 0, max: 20 });
    // Il paralume si appoggia 3 mm sotto la cima.
    expect(r.quotaParalumeMm).toBe(17);
  });

  it('se lo zoccolo è troppo basso per il cavo lo alza e lo segnala', () => {
    const l = lampada({ tipo: 'terra', base: { ...progetto().lampada.base, altezzaMm: 5 } });
    const r = genera(l);
    expect(r.avvisi).toContain('base_alzata');
    expect(quote(parte(r.parti, 'zoccolo')).max).toBeGreaterThan(5);
  });
});

describe('lampada da tavolo: base', () => {
  it('base capovolta in stampa con il foro del tubetto e il canale del cavo', () => {
    const r = genera(lampada({ tipo: 'tavolo' }));
    expect(r.parti.map((p) => p.tipo)).toEqual(['base']);
    tutteManifold(r.parti);
    const b = parte(r.parti, 'base');
    expect(b.capovolta).toBe(true);
    // Il foro del tubetto attraversa la base e sbocca nell'incasso e nel canale: un buco passante.
    expect(b.genus).toBe(1);
    expect(r.quotaParalumeMm).toBe(20);
    expect(r.avvisi).toEqual([]);
  });

  it('base quadrata', () => {
    const l = lampada({ tipo: 'tavolo', base: { ...progetto().lampada.base, forma: 'quadrata' } });
    const b = parte(genera(l).parti, 'base');
    expect(verificaVarieta(b).manifold).toBe(true);
    const tonda = parte(genera(lampada({ tipo: 'tavolo' })).parti, 'base');
    expect(b.volumeMm3).toBeGreaterThan(tonda.volumeMm3);
  });

  it('con la zavorra: cavità aperta sotto e coperchio che ci entra', () => {
    const l = lampada({
      tipo: 'tavolo',
      base: { ...progetto().lampada.base, zavorra: 'cavita_sabbia' },
    });
    const r = genera(l);
    tutteManifold(r.parti);
    const piena = parte(genera(lampada({ tipo: 'tavolo' })).parti, 'base');
    const cava = parte(r.parti, 'base');
    const coperchio = parte(r.parti, 'coperchio_zavorra');
    expect(cava.volumeMm3).toBeLessThan(piena.volumeMm3 * 0.6);
    // Coperchio spesso 2 mm, più piccolo della cavità del gioco.
    expect(quote(coperchio)).toEqual({ min: 0, max: 2 });
    expect(coperchio.volumeMm3).toBeGreaterThan(0);
  });
});

describe('piantana', () => {
  // La base predefinita (20 mm) è bassa per l'incastro: per la piantana serve più alta.
  const basePiantana = { ...progetto().lampada.base, altezzaMm: 40 };
  it('stelo filettato: segmenti che entrano nel volume di stampa e arrivano all altezza giusta', () => {
    const r = genera(lampada({ tipo: 'piantana', base: basePiantana }));
    tutteManifold(r.parti);
    const segmento = parte(r.parti, 'segmento_stelo');
    const alto = parte(r.parti, 'segmento_stelo_alto');
    // 1200 mm in pezzi da al massimo 256 − 15 − 1 mm: 5 pezzi da 240 mm.
    expect(segmento.quoteMontaggioMm).toHaveLength(4);
    expect(alto.quoteMontaggioMm).toHaveLength(1);
    for (const p of [segmento, alto]) {
      const { min, max } = quote(p);
      expect(max - min).toBeLessThanOrEqual(PROFILO_PREDEFINITO.volumeMm.z);
      expect(min).toBeCloseTo(-15, 5);
      // Cavo: un solo buco passante, dal maschio alla cima.
      expect(p.genus, p.tipo).toBe(1);
    }
    expect(quote(segmento).max).toBeCloseTo(240, 5);
    const base = parte(r.parti, 'base');
    expect(base.genus).toBe(1);
    expect(r.quotaParalumeMm).toBeCloseTo(40 + 1200, 5);
    const ultima = (alto.quoteMontaggioMm[0] ?? 0) + quote(alto).max;
    expect(ultima).toBeCloseTo(r.quotaParalumeMm, 5);
  });

  it('il maschio entra nella femmina: stesso filetto, con il gioco', () => {
    const r = genera(lampada({ tipo: 'piantana', base: basePiantana }));
    const segmento = parte(r.parti, 'segmento_stelo');
    // Il maschio occupa meno volume del vuoto della femmina (stessa elica, raggio + gioco).
    const pieno = Math.PI * 10 * 10 * 240;
    expect(segmento.volumeMm3).toBeLessThan(pieno);
  });

  it('stelo a baionetta', () => {
    const l = lampada({
      tipo: 'piantana',
      base: basePiantana,
      piantana: { ...progetto().lampada.piantana, stelo: 'segmenti_baionetta' },
    });
    const r = genera(l);
    expect(r.avvisi).toEqual([]);
    tutteManifold(r.parti);
    for (const p of r.parti.filter((x) => x.tipo.startsWith('segmento'))) {
      expect(p.genus, p.tipo).toBe(1);
    }
  });

  it('tubo commerciale: base con la sede, adattatore in cima e lunghezza da tagliare', () => {
    const l = lampada({
      tipo: 'piantana',
      base: basePiantana,
      piantana: { ...progetto().lampada.piantana, stelo: 'tubo_commerciale' },
    });
    const r = genera(l);
    expect(r.parti.map((p) => p.tipo)).toEqual(['base', 'adattatore_tubo']);
    tutteManifold(r.parti);
    // 1200 mm sopra la base, meno il cappello dell'adattatore, più la parte nella base.
    expect(r.lunghezzaTuboMm).toBe(1200 - 4 + 15);
    expect(parte(r.parti, 'adattatore_tubo').genus).toBe(1);
  });

  it('uno stelo troppo sottile per l incastro non viene generato', () => {
    const l = lampada({
      tipo: 'piantana',
      piantana: { ...progetto().lampada.piantana, diametroSteloMm: 10 },
    });
    const r = genera(l);
    expect(r.avvisi).toContain('stelo_troppo_sottile');
    expect(r.parti.map((p) => p.tipo)).toEqual(['base']);
  });

  it('una base troppo bassa per l incastro viene alzata', () => {
    const l = lampada({ tipo: 'piantana', base: { ...progetto().lampada.base, altezzaMm: 10 } });
    const r = genera(l);
    expect(r.avvisi).toContain('base_alzata');
    expect(quote(parte(r.parti, 'base')).max).toBeGreaterThan(10);
  });

  it('a qualità anteprima resta veloce', () => {
    const r = genera(lampada({ tipo: 'piantana' }), 'anteprima');
    expect(r.tempoMs).toBeLessThan(limiteTempoMs(3000));
  });
});

describe('gli incastri si montano', () => {
  const solido = (p: ParteSupporto) =>
    new wasm.Manifold(
      new wasm.Mesh({ numProp: 3, vertProperties: p.posizioni, triVerts: p.indici }),
    );

  /** Volume in comune tra un segmento e quello sopra, girato di `gradi` intorno all'asse. */
  function interferenza(stelo: ParametriLampada['piantana']['stelo'], gradi: number): number {
    const l = lampada({
      tipo: 'piantana',
      base: { ...progetto().lampada.base, altezzaMm: 40 },
      piantana: { ...progetto().lampada.piantana, stelo },
    });
    const segmento = parte(genera(l).parti, 'segmento_stelo');
    const sotto = solido(segmento);
    const lunghezza = quote(segmento).max;
    const sopra = sotto.rotate([0, 0, gradi]).translate([0, 0, lunghezza]);
    const comune = sotto.intersect(sopra);
    const volume = comune.volume();
    for (const o of [sotto, sopra, comune]) o.delete();
    return volume;
  }

  it('filetto: c è un angolo in cui il maschio avvitato non tocca la femmina', () => {
    const volumi = Array.from({ length: 18 }, (_, k) => interferenza('segmenti_filetto', k * 20));
    // Con l'angolo giusto restano solo i millimetri cubi dell'approssimazione dell'elica.
    expect(Math.min(...volumi)).toBeLessThan(5);
    expect(Math.max(...volumi)).toBeGreaterThan(20);
  }, 20000);

  it('baionetta: entra dritta, si blocca girando di 30°, di traverso no', () => {
    expect(interferenza('segmenti_baionetta', 0)).toBeLessThan(1);
    expect(interferenza('segmenti_baionetta', 30)).toBeLessThan(1);
    expect(interferenza('segmenti_baionetta', 90)).toBeGreaterThan(5);
  });
});

describe('sospensione', () => {
  it('nessuna parte, il paralume pende alla lunghezza del cavo', () => {
    const r = genera(lampada({ tipo: 'sospensione' }));
    expect(r.parti).toEqual([]);
    expect(r.quotaParalumeMm).toBe(800);
  });
});
