import Module, { type ManifoldToplevel } from 'manifold-3d';
import { beforeAll, describe, expect, it } from 'vitest';
import { ATTACCHI_PORTALAMPADA } from '../src/data/attacchi.ts';
import { verificaVarieta } from '../src/geometry/mesh.ts';
import { generaParalume } from '../src/geometry/pipeline.ts';
import type { ParametriParalume } from '../src/geometry/tipi.ts';
import { leggiProgetto } from '../src/store/fileProgetto.ts';
import { creaProgettoPredefinito } from '../src/store/predefiniti.ts';
import { ATTACCHI } from '../src/store/schema.ts';

/**
 * Attacco del portalampada (compito 2.6): crociera con il foro per il tubetto M10×1 o per la
 * ghiera, colonna per la striscia LED. Il genus conta i «buchi passanti»: un tubo ha genus 1, ogni
 * razza della crociera ne aggiunge uno (il foro centrale e la parete chiudono un anello).
 */

let wasm: ManifoldToplevel;
beforeAll(async () => {
  wasm = await Module();
  wasm.setup();
});

const N = 64;
const qualita = { segmenti: N, passoVerticaleMm: 5 };
const areaNgono = (raggio: number) => (N / 2) * raggio * raggio * Math.sin((2 * Math.PI) / N);

type Attacco = ParametriParalume['attacco'];

function paralume(
  attacco: Partial<Attacco> = {},
  modifiche: Partial<ParametriParalume> = {},
): ParametriParalume {
  const predefinito = creaProgettoPredefinito('Prova').paralume;
  return { ...predefinito, attacco: { ...predefinito.attacco, ...attacco }, ...modifiche };
}

const senzaAttacco = () => generaParalume(wasm, paralume({ integrato: false }), qualita);

function quote(posizioni: Float32Array): { min: number; max: number } {
  let min = Infinity;
  let max = -Infinity;
  for (let k = 2; k < posizioni.length; k += 3) {
    min = Math.min(min, posizioni[k] ?? 0);
    max = Math.max(max, posizioni[k] ?? 0);
  }
  return { min, max };
}

const attacchiNoti = (r: { avvisi: string[] }) =>
  r.avvisi.filter((a) => a.startsWith('attacco') || a.startsWith('fissaggio'));

describe('dati dei portalampada', () => {
  it('ogni attacco dello schema ha le misure (la striscia LED le sue larghezze)', () => {
    for (const tipo of ATTACCHI) {
      // La striscia ha le sue larghezze, il kit LED piatto le misure nella sua scheda.
      if (tipo === 'LED_STRIP' || tipo === 'MODULO_LED') continue;
      const dati = ATTACCHI_PORTALAMPADA.attacchi.find((a) => a.id === tipo);
      expect(dati?.raccordo.diametroMm, tipo).toBe(10);
    }
    expect(ATTACCHI_PORTALAMPADA.strisciaLed.larghezzeMm).toEqual([8, 10, 12]);
  });

  it('un progetto salvato prima del compito 2.6 riceve i valori predefiniti', () => {
    const progetto = creaProgettoPredefinito('Vecchio');
    const { tipo, passacavo, aerazione, distanzaMinimaMm } = progetto.paralume.attacco;
    const vecchio = {
      ...progetto,
      paralume: { ...progetto.paralume, attacco: { tipo, passacavo, aerazione, distanzaMinimaMm } },
    };
    const esito = leggiProgetto(vecchio);
    expect(esito.ok).toBe(true);
    if (esito.ok) {
      expect(esito.progetto.paralume.attacco).toMatchObject({
        integrato: true,
        fissaggio: 'raccordo',
        posizione: 'basso',
        parametri: {},
      });
    }
  });
});

describe('crociera per il portalampada', () => {
  it('con l aerazione: razze unite alla parete, una per ogni buco passante in più', () => {
    const r = generaParalume(wasm, paralume(), qualita);
    expect(attacchiNoti(r)).toEqual([]);
    expect(verificaVarieta(r).manifold).toBe(true);
    expect(r.genus).toBe(1 + 3);
    const cinque = generaParalume(wasm, paralume({ parametri: { razze: 5 } }), qualita);
    expect(cinque.genus).toBe(1 + 5);
  });

  it('senza aerazione: disco pieno con il foro per il tubetto M10×1 più il gioco', () => {
    const base = senzaAttacco();
    const r = generaParalume(wasm, paralume({ aerazione: false }), qualita);
    expect(r.genus).toBe(1);
    // Il disco aggiunge l'area dentro la parete meno il foro, per lo spessore della crociera.
    const p = paralume();
    const raggioInterno = p.diametroMm / 2 - p.parete.spessoreMm;
    const raggioForo = (10 + 0.4) / 2;
    const atteso = 4 * (areaNgono(raggioInterno) - areaNgono(raggioForo));
    expect(r.volumeMm3 - base.volumeMm3).toBeCloseTo(atteso, -1);
  });

  it('con la ghiera il foro è grande quanto la camicia filettata (E27: 40 mm)', () => {
    const base = senzaAttacco();
    const r = generaParalume(
      wasm,
      paralume({ fissaggio: 'ghiera', aerazione: false, parametri: { giocoMm: 0 } }),
      qualita,
    );
    const raggioInterno = paralume().diametroMm / 2 - paralume().parete.spessoreMm;
    const atteso = 4 * (areaNgono(raggioInterno) - areaNgono(20));
    expect(r.volumeMm3 - base.volumeMm3).toBeCloseTo(atteso, -1);
    expect(attacchiNoti(r)).toEqual([]);
  });

  it('un GU10 non ha la ghiera: si usa il raccordo e lo si segnala', () => {
    const r = generaParalume(wasm, paralume({ tipo: 'GU10', fissaggio: 'ghiera' }), qualita);
    expect(r.avvisi).toContain('fissaggio_non_disponibile');
    expect(r.genus).toBe(4);
  });

  it('in alto per le sospensioni: la crociera è sul bordo superiore', () => {
    const r = generaParalume(wasm, paralume({ posizione: 'alto', aerazione: false }), qualita);
    expect(verificaVarieta(r).manifold).toBe(true);
    expect(r.genus).toBe(1);
    expect(quote(r.posizioni)).toEqual({ min: 0, max: 220 });
    expect(r.volumeMm3).toBeGreaterThan(senzaAttacco().volumeMm3);
  });

  it('se il paralume è troppo stretto genera solo il paralume e lo segnala', () => {
    // Diametro 14 mm: dentro la parete restano 5,4 mm di raggio, il foro M10×1 ne vuole 5,2 più
    // tre linee di materiale.
    const r = generaParalume(wasm, paralume({}, { diametroMm: 14 }), qualita);
    expect(r.avvisi).toContain('attacco_non_entra');
    expect(r.genus).toBe(1);
  });

  it('in vase mode il solido è pieno: niente attacco, con avviso', () => {
    const p = paralume({}, { parete: { ...paralume().parete, modalita: 'vase_mode' } });
    const r = generaParalume(wasm, p, qualita);
    expect(r.avvisi).toContain('attacco_ignorato_vase_mode');
    expect(r.genus).toBe(0);
  });

  it('senza attacco integrato il paralume resta un tubo, senza avvisi', () => {
    const r = senzaAttacco();
    expect(r.genus).toBe(1);
    expect(attacchiNoti(r)).toEqual([]);
  });

  it('a qualità stampa resta manifold anche con fori e torsione', () => {
    const base = paralume();
    const p = paralume(
      {},
      {
        pattern: { ...base.pattern, tipo: 'esagoni' },
        modificatori: [{ id: 'm1', tipo: 'torsione', attivo: true, parametri: {} }],
      },
    );
    const r = generaParalume(wasm, p, 'stampa');
    expect(verificaVarieta(r).manifold).toBe(true);
    expect(r.genus).toBe(1 + 3 + r.numeroFori);
  });
});

describe('colonna per la striscia LED', () => {
  const led = (attacco: Partial<Attacco> = {}) =>
    paralume({ tipo: 'LED_STRIP', aerazione: false, ...attacco });

  it('colonna cava sopra la crociera, alta quanto richiesto', () => {
    const r = generaParalume(wasm, led({ parametri: { altezzaColonnaMm: 100 } }), qualita);
    expect(attacchiNoti(r)).toEqual([]);
    expect(verificaVarieta(r).manifold).toBe(true);
    // La crociera piena chiude il fondo: il passacavo, che attraversa crociera e colonna, è
    // l'unico buco passante.
    expect(r.genus).toBe(1);
    expect(r.volumeMm3).toBeGreaterThan(
      generaParalume(wasm, led({ parametri: { altezzaColonnaMm: 20 } }), qualita).volumeMm3,
    );
  });

  it('le scanalature tolgono materiale: più strisce, meno volume', () => {
    const una = generaParalume(wasm, led({ parametri: { strisce: 1 } }), qualita);
    const quattro = generaParalume(wasm, led({ parametri: { strisce: 4 } }), qualita);
    expect(quattro.volumeMm3).toBeLessThan(una.volumeMm3);
  });

  it('senza passacavo la colonna è piena e il fondo è chiuso', () => {
    const r = generaParalume(wasm, led({ passacavo: false }), qualita);
    expect(r.genus).toBe(0);
  });

  it('una colonna più larga del paralume non entra', () => {
    const r = generaParalume(wasm, led({ parametri: { diametroColonnaMm: 80 } }), qualita);
    expect(r.avvisi).not.toContain('attacco_non_entra');
    const stretto = generaParalume(
      wasm,
      paralume({ tipo: 'LED_STRIP', parametri: { diametroColonnaMm: 80 } }, { diametroMm: 80 }),
      qualita,
    );
    expect(stretto.avvisi).toContain('attacco_non_entra');
  });
});
