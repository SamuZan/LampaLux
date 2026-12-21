import Module, { type CrossSection, type Manifold, type ManifoldToplevel } from 'manifold-3d';
import { beforeAll, describe, expect, it } from 'vitest';
import { LIMITI_NON_DICHIARATI, type ModuloLed } from '../src/data/schemaLampadina.ts';
import { distanzaLampadinaDiffusore } from '../src/geometry/attacco.ts';
import {
  INTERFERENZA_DENTINO_MM,
  misureDiffusore,
  PARAMETRI_DIFFUSORE,
  quoteGuida,
} from '../src/geometry/diffusore.ts';
import { verificaVarieta } from '../src/geometry/mesh.ts';
import { generaParalume } from '../src/geometry/pipeline.ts';
import { AREA_SBALZI_TOLLERATA_MM2 } from '../src/geometry/stampabilita.ts';
import { generaSupporto } from '../src/geometry/supporto/index.ts';
import type { MeshIndicizzata, ParametriLampada, ParametriParalume } from '../src/geometry/tipi.ts';
import testi from '../src/i18n/it.json';
import { leggiProgetto } from '../src/store/fileProgetto.ts';
import { creaProgettoPredefinito } from '../src/store/predefiniti.ts';
import { DIFFUSORE_PREDEFINITO, type Diffusore } from '../src/store/schema.ts';

/**
 * Diffusore a cilindro cavo e guida circolare sull'attacco (compito 9.2a). Il genus conta i buchi
 * passanti: un tubo aperto ha genus 1, un bicchiere (disco o cupola) 0.
 */

let wasm: ManifoldToplevel;
beforeAll(async () => {
  wasm = await Module();
  wasm.setup();
});

const N = 64;
const qualita = { segmenti: N, passoVerticaleMm: 5 };
/** Crociera predefinita (spessoreCrocieraMm). */
const S = 4;

function paralume(
  diffusore: Partial<Diffusore> = {},
  modifiche: Partial<ParametriParalume> = {},
  attacco: Partial<ParametriParalume['attacco']> = {},
): ParametriParalume {
  const p = creaProgettoPredefinito('Prova').paralume;
  return {
    ...p,
    diametroMm: 200,
    ...modifiche,
    attacco: { ...p.attacco, ...attacco },
    diffusore: { ...DIFFUSORE_PREDEFINITO, attivo: true, ...diffusore },
  };
}

const lampada = (tipo: ParametriLampada['tipo'] = 'sospensione'): ParametriLampada => ({
  ...creaProgettoPredefinito('Prova').lampada,
  tipo,
});

const modulo: ModuloLed = {
  discoMm: { d: 100, spessore: 12 },
  fissaggio: { tipo: 'adesivo' },
  driver: { tipo: 'integrato' },
  alimentazione: { tipo: 'rete_230V' },
  latoEmissione: 'opposta_al_fissaggio',
  ce: { dichiarata: false, sourceIds: [] },
  limiti: LIMITI_NON_DICHIARATI,
};

function supporto(p: ParametriParalume, m: ModuloLed | null = null) {
  return generaSupporto(wasm, lampada(), p, qualita, undefined, m);
}

function diffusore(p: ParametriParalume, m: ModuloLed | null = null) {
  const r = supporto(p, m);
  return { parte: r.parti.find((x) => x.tipo === 'diffusore'), risultato: r };
}

function solido(mesh: MeshIndicizzata): Manifold {
  return new wasm.Manifold(
    new wasm.Mesh({ numProp: 3, vertProperties: mesh.posizioni, triVerts: mesh.indici }),
  );
}

/** Raggi dei contorni di una sezione orizzontale (tutti centrati sull'asse), dal più grande. */
function raggi(sezione: CrossSection): number[] {
  return sezione
    .toPolygons()
    .map((punti) => Math.max(...punti.map((p) => Math.hypot(p[0], p[1]))))
    .sort((a, b) => b - a);
}

/** Diffusore nella posizione di montaggio, nelle coordinate del paralume. */
function diffusoreMontato(p: ParametriParalume, gradi = 0): Manifold {
  const { parte, risultato } = diffusore(p);
  if (!parte) throw new Error('diffusore mancante');
  const quota = (parte.quoteMontaggioMm[0] ?? 0) - risultato.quotaParalumeMm;
  const s = solido(parte);
  const montato = s.rotate([0, 0, gradi]).translate([0, 0, quota]);
  s.delete();
  return montato;
}

function interferenza(p: ParametriParalume, gradi: number): number {
  const paralumeSolido = solido(generaParalume(wasm, p, qualita));
  const d = diffusoreMontato(p, gradi);
  const comune = paralumeSolido.intersect(d);
  const volume = comune.volume();
  for (const o of [paralumeSolido, d, comune]) o.delete();
  return volume;
}

describe('schema e progetti salvati', () => {
  it('un progetto salvato prima del compito 9.2a è valido e ha il diffusore spento', () => {
    const progetto = creaProgettoPredefinito('Vecchio');
    const vecchioParalume: Partial<ParametriParalume> = { ...progetto.paralume };
    delete vecchioParalume.diffusore;
    const esito = leggiProgetto({ ...progetto, paralume: vecchioParalume });
    expect(esito.ok).toBe(true);
    if (esito.ok) expect(esito.progetto.paralume.diffusore).toEqual(DIFFUSORE_PREDEFINITO);
  });

  it('parametri con etichetta, aiuto e predefinito uguale a quello del progetto nuovo', () => {
    const parametri = testi.geometria.parametri as Record<
      string,
      { etichetta: string; aiuto: string }
    >;
    for (const [campo, def] of Object.entries(PARAMETRI_DIFFUSORE)) {
      expect(parametri[def.chiave]?.etichetta, def.chiave).toBeTruthy();
      expect(parametri[def.chiave]?.aiuto, def.chiave).toBeTruthy();
      expect(DIFFUSORE_PREDEFINITO[campo as keyof typeof PARAMETRI_DIFFUSORE]).toBe(
        def.predefinito,
      );
      expect(def.predefinito).toBeGreaterThanOrEqual(def.min);
      expect(def.predefinito).toBeLessThanOrEqual(def.max);
    }
    expect(creaProgettoPredefinito('Nuovo').paralume.diffusore).toEqual(DIFFUSORE_PREDEFINITO);
    expect(testi.geometria.parti.diffusore).toBeTruthy();
  });

  it('spento: nessuna guida e nessuna parte', () => {
    const spento = paralume({ attivo: false });
    const conGuida = generaParalume(wasm, paralume(), qualita);
    const senza = generaParalume(wasm, spento, qualita);
    expect(conGuida.volumeMm3).toBeGreaterThan(senza.volumeMm3 + 100);
    expect(senza.avvisi).not.toContain('diffusore_senza_guida');
    expect(diffusore(spento).parte).toBeUndefined();
  });
});

describe('diffusore e guida: volume e manifold', () => {
  const casi: Partial<Diffusore>[] = [];
  for (const chiusura of ['aperto', 'disco', 'cupola'] as const) {
    casi.push({ chiusura, incastro: 'pressione', dentino: false });
    casi.push({ chiusura, incastro: 'pressione', dentino: true });
    casi.push({ chiusura, incastro: 'baionetta' });
  }

  for (const caso of casi) {
    it(`${caso.chiusura}, ${caso.incastro}${caso.dentino ? ' con dentino' : ''}`, () => {
      const p = paralume(caso);
      const { parte, risultato } = diffusore(p);
      if (!parte) throw new Error('diffusore mancante');
      expect(verificaVarieta(parte).manifold).toBe(true);
      expect(parte.genus).toBe(caso.chiusura === 'aperto' ? 1 : 0);
      expect(parte.volumeMm3).toBeGreaterThan(0);
      expect(parte.stampa.areaSbalziMm2).toBeLessThanOrEqual(AREA_SBALZI_TOLLERATA_MM2);
      expect(parte.stampa.entraNelPiatto).toBe(true);
      expect(parte.capovolta).toBe(caso.chiusura === 'disco');
      expect(risultato.avvisi).toEqual([]);

      const g = generaParalume(wasm, p, qualita);
      expect(verificaVarieta(g).manifold).toBe(true);
      expect(g.avvisi).toEqual([]);
      // La guida è stampabile senza supporti, anche il tetto del giro della baionetta.
      expect(g.stampa.areaSbalziMm2).toBeLessThanOrEqual(AREA_SBALZI_TOLLERATA_MM2);
    });
  }

  it('volumi come da misure: tubo aperto e guida a pressione senza dentino', () => {
    const d = { incastro: 'pressione', dentino: false, chiusura: 'aperto' } as const;
    const m = misureDiffusore({ ...DIFFUSORE_PREDEFINITO, ...d });
    const { parte } = diffusore(paralume(d));
    // Poligono di N lati inscritto: area = N/2 · r² · sin(2π/N).
    const area = (r: number) => (N / 2) * r * r * Math.sin((2 * Math.PI) / N);
    const tubo = (area(m.raggio) - area(m.raggioInterno)) * m.altezza;
    expect(parte?.volumeMm3).toBeCloseTo(tubo, 0);

    // Guida = anello pieno fino alla cima meno la scanalatura sopra la crociera. Con le razze
    // l'anello passa anche sopra di esse: la differenza col paralume senza guida è minore.
    const senzaAria = paralume(d, {}, { aerazione: false });
    const conGuida = generaParalume(wasm, senzaAria, qualita).volumeMm3;
    const senza = generaParalume(
      wasm,
      { ...senzaAria, diffusore: { ...senzaAria.diffusore, attivo: false } },
      qualita,
    ).volumeMm3;
    const { cima } = quoteGuida(m, S);
    const a = m.raggioInterno - m.gioco - 1.6;
    const b = m.raggio + m.gioco + 1.6;
    const sopraCrociera =
      (area(b) - area(a)) * (cima - S) -
      (area(m.raggio + m.gioco) - area(m.raggioInterno - m.gioco)) * (cima - S);
    expect(conGuida - senza).toBeCloseTo(sopraCrociera, -1);
  });
});

describe('gioco radiale tra guida e diffusore', () => {
  it('sezione a metà scanalatura: il gioco per lato è il parametro', () => {
    for (const giocoMm of [0.2, 0.45]) {
      const p = paralume({ incastro: 'pressione', dentino: false, giocoMm });
      const z = S + 2;
      const paralumeSolido = solido(generaParalume(wasm, p, qualita));
      const d = diffusoreMontato(p);
      const sp = paralumeSolido.slice(z);
      const sd = d.slice(z);
      // Paralume: parete (2 contorni) e guida (parete esterna e interna, 2 contorni ciascuna).
      const [, , , fuoriGuida, dentroGuida] = raggi(sp);
      const [esternoDiff, internoDiff] = raggi(sd);
      for (const o of [paralumeSolido, d, sp, sd]) o.delete();
      expect((fuoriGuida ?? 0) - (esternoDiff ?? 0)).toBeCloseTo(giocoMm, 3);
      expect((internoDiff ?? 0) - (dentroGuida ?? 0)).toBeCloseTo(giocoMm, 3);
    }
  });

  it('a pressione il diffusore entra senza toccare; il dentino scatta di 0,2 mm', () => {
    expect(interferenza(paralume({ incastro: 'pressione', dentino: false }), 0)).toBeLessThan(0.01);
    expect(interferenza(paralume({ incastro: 'pressione', dentino: true }), 0)).toBeLessThan(0.01);
    const m = misureDiffusore({ ...DIFFUSORE_PREDEFINITO, dentino: true });
    expect((m.dentino?.sporgenza ?? 0) - m.gioco).toBeCloseTo(INTERFERENZA_DENTINO_MM, 9);
  });
});

describe('baionetta', () => {
  it('entra dritta, si blocca girando di 30°, di traverso no', () => {
    const p = paralume({ incastro: 'baionetta' });
    expect(interferenza(p, 0)).toBeLessThan(1);
    expect(interferenza(p, 30)).toBeLessThan(1);
    expect(interferenza(p, 90)).toBeGreaterThan(5);
  });

  it('con l attacco in alto il diffusore pende dalla guida e si monta allo stesso modo', () => {
    const p = paralume({ incastro: 'baionetta', chiusura: 'disco' }, {}, { posizione: 'alto' });
    // Capovolta, la guida gira nell'altro verso visto dall'alto: lo stesso visto da sotto, da chi
    // monta il diffusore.
    expect(interferenza(p, 0)).toBeLessThan(1);
    expect(interferenza(p, -30)).toBeLessThan(1);
    expect(interferenza(p, 30)).toBeGreaterThan(5);
    const { parte } = diffusore(p);
    // Appeso: la chiusura (disco) è in basso, quindi si stampa capovolto rispetto al montaggio.
    expect(parte?.capovolta).toBe(false);
  });
});

describe('attacchi diversi', () => {
  it('colonna della striscia LED e anello del kit LED: guida e diffusore ci sono', () => {
    const led = paralume({ diametroMm: 100 }, {}, { tipo: 'LED_STRIP' });
    expect(generaParalume(wasm, led, qualita).avvisi).not.toContain('diffusore_senza_guida');
    expect(diffusore(led).parte).toBeDefined();

    const kit = paralume({ diametroMm: 140 }, {}, { tipo: 'MODULO_LED' });
    const g = generaParalume(wasm, kit, qualita, undefined, {}, { modulo });
    expect(g.avvisi).not.toContain('diffusore_senza_guida');
    expect(verificaVarieta(g).manifold).toBe(true);
    expect(diffusore(kit, modulo).parte).toBeDefined();
  });
});

describe('controlli e avvisi', () => {
  function avvisi(p: ParametriParalume, m: ModuloLed | null = null) {
    const g = generaParalume(wasm, p, qualita, undefined, {}, { modulo: m });
    return { paralume: g.avvisi, supporto: supporto(p, m).avvisi, parte: diffusore(p, m).parte };
  }

  it('guida non possibile → avviso e niente diffusore', () => {
    const casi: [string, ParametriParalume, ModuloLed | null][] = [
      ['troppo largo per il paralume', paralume({ diametroMm: 196 }), null],
      [
        'troppo stretto per la colonna LED',
        paralume({ diametroMm: 34 }, {}, { tipo: 'LED_STRIP' }),
        null,
      ],
      [
        'vase mode',
        paralume({}, { parete: { ...paralume().parete, modalita: 'vase_mode' } }),
        null,
      ],
      ['attacco non stampato', paralume({}, {}, { integrato: false }), null],
      [
        'luce del kit verso l esterno',
        paralume({ diametroMm: 140 }, {}, { tipo: 'MODULO_LED', luce: 'basso' }),
        modulo,
      ],
    ];
    for (const [nome, p, m] of casi) {
      const a = avvisi(p, m);
      expect(a.paralume, nome).toContain('diffusore_senza_guida');
      expect(a.parte, nome).toBeUndefined();
    }
  });

  it('paralume che si stringe: vicino alla parete e non passa dall apertura', () => {
    const p = paralume(
      { diametroMm: 140 },
      { profilo: { tipo: 'cono', parametri: { rapportoAlto: 0.6 }, puntiControllo: [] } },
    );
    const a = avvisi(p);
    expect(a.paralume).toContain('diffusore_vicino_paralume');
    expect(a.paralume).toContain('diffusore_non_passa');
    expect(a.parte).toBeDefined();
  });

  it('più alto del paralume → avviso', () => {
    expect(avvisi(paralume({ altezzaMm: 250 })).paralume).toContain('diffusore_sporge');
    expect(avvisi(paralume({ altezzaMm: 200 })).paralume).not.toContain('diffusore_sporge');
  });

  it('non entra nel piatto della A1 → avviso', () => {
    const p = paralume({ altezzaMm: 300 }, { altezzaMm: 400 });
    const a = avvisi(p);
    expect(a.parte?.stampa.entraNelPiatto).toBe(false);
    expect(a.supporto).toContain('non_entra_nel_piatto');
  });

  it('spessore minimo rispetto all ugello: due linee, una sola in vase mode', () => {
    expect(avvisi(paralume({ spessoreMm: 0.6, dentino: true })).supporto).toContain(
      'diffusore_troppo_sottile',
    );
    const vase = {
      spessoreMm: 0.4,
      dentino: false,
      chiusura: 'aperto',
      incastro: 'pressione',
    } as const;
    expect(misureDiffusore({ ...DIFFUSORE_PREDEFINITO, ...vase }).vaseMode).toBe(true);
    expect(avvisi(paralume(vase)).supporto).not.toContain('diffusore_troppo_sottile');
    expect(misureDiffusore({ ...DIFFUSORE_PREDEFINITO, dentino: true }).vaseMode).toBe(false);
    expect(
      misureDiffusore({ ...DIFFUSORE_PREDEFINITO, incastro: 'baionetta', dentino: false }).vaseMode,
    ).toBe(false);
  });

  it('cupola più bassa del raggio → avviso e disco piatto', () => {
    const p = paralume({ chiusura: 'cupola', altezzaMm: 60 });
    const a = avvisi(p);
    expect(a.supporto).toContain('cupola_troppo_bassa');
    expect(a.parte?.genus).toBe(0);
    expect(misureDiffusore(p.diffusore).chiusura).toBe('disco');
  });
});

describe('distanza lampadina–diffusore (stessa regola della parete)', () => {
  const e27 = { d: 60, h: 110 };

  it('diffusore stretto intorno alla lampadina → vicino', () => {
    const r = distanzaLampadinaDiffusore(paralume({ diametroMm: 80 }), e27, null);
    expect(r?.distanzaMm).toBeCloseTo(40 - 0.8 - 30, 9);
    expect(r?.vicino).toBe(true);
  });

  it('largo e aperto → non vicino; la chiusura bassa lo rende vicino', () => {
    const largo = distanzaLampadinaDiffusore(paralume({ diametroMm: 130 }), e27, null);
    expect(largo?.vicino).toBe(false);
    // Lampadina a metà del paralume alto 220: cima a 165 mm. Disco a 4 + 170 − 0,8 mm.
    const chiuso = paralume({ diametroMm: 130, chiusura: 'disco', altezzaMm: 170 });
    const r = distanzaLampadinaDiffusore(chiuso, e27, null);
    expect(r?.distanzaMm).toBeCloseTo(S + 170 - 0.8 - 165, 9);
    expect(r?.vicino).toBe(true);
  });

  it('kit LED piatto: conta solo la chiusura sopra la faccia; spento o senza misure: null', () => {
    const kit = paralume({ diametroMm: 140 }, {}, { tipo: 'MODULO_LED' });
    expect(distanzaLampadinaDiffusore(kit, null, modulo)?.distanzaMm).toBe(Infinity);
    expect(distanzaLampadinaDiffusore(paralume({ attivo: false }), e27, null)).toBeNull();
    expect(distanzaLampadinaDiffusore(paralume(), null, null)).toBeNull();
  });
});
