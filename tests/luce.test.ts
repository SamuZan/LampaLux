import { describe, expect, it } from 'vitest';
import { LAMPADINE, type LampadinaDb } from '../src/data/lampadine.ts';
import {
  applicaPreset,
  cctEffettiva,
  frazioneDaColore,
  frazioneLumenColore,
  hsvInRgb,
  lumenStimati,
  presetDisponibili,
  regolazioni,
  SOGLIA_AVVISO_COLORE,
  statoIniziale,
  type StatoLuce,
} from '../src/store/luce.ts';
import { PRESET_LUCE } from '../src/store/schema.ts';

/** Logica dei controlli della lampadina (src/store/luce.ts, SPECIFICA step 3). */

const prima = (control: LampadinaDb['control']) => {
  const l = LAMPADINE.find((x) => x.control === control);
  if (!l) throw new Error(`nessuna lampadina ${control} nel database`);
  return l;
};
const stato = (l: LampadinaDb, modifiche: Partial<StatoLuce> = {}): StatoLuce => ({
  ...statoIniziale(l),
  ...modifiche,
});

describe('regolazioni per tipo di controllo', () => {
  it('segue la specifica', () => {
    expect(regolazioni('fixed')).toEqual({
      intensita: false,
      cct: false,
      colore: false,
      bianco: false,
    });
    expect(regolazioni('dimmable')).toEqual({
      intensita: true,
      cct: false,
      colore: false,
      bianco: false,
    });
    expect(regolazioni('dim_to_warm')).toEqual({
      intensita: true,
      cct: false,
      colore: false,
      bianco: false,
    });
    expect(regolazioni('tunable_white')).toEqual({
      intensita: true,
      cct: true,
      colore: false,
      bianco: false,
    });
    expect(regolazioni('rgb')).toEqual({
      intensita: true,
      cct: false,
      colore: true,
      bianco: false,
    });
    expect(regolazioni('rgbw')).toEqual({
      intensita: true,
      cct: false,
      colore: true,
      bianco: true,
    });
    expect(regolazioni('rgbcct')).toEqual({
      intensita: true,
      cct: true,
      colore: true,
      bianco: true,
    });
  });

  it('una lampadina fissa non ha predefiniti', () => {
    expect(presetDisponibili(prima('fixed'))).toBe(false);
    expect(presetDisponibili(prima('dimmable'))).toBe(true);
  });
});

describe('temperatura di colore', () => {
  it('bianco fisso: la CCT dichiarata, qualunque cosa dica lo stato', () => {
    const l = prima('dimmable');
    expect(cctEffettiva(l, stato(l, { cctK: 6500, intensita: 0.2 }))).toBe(l.cctK);
  });

  it('dim to warm: più calda abbassando l’intensità, entro l’intervallo', () => {
    const l = prima('dim_to_warm');
    const [min, max] = l.cctRangeK ?? [0, 0];
    expect(cctEffettiva(l, stato(l, { intensita: 1 }))).toBe(max);
    expect(cctEffettiva(l, stato(l, { intensita: 0 }))).toBe(min);
    const media = cctEffettiva(l, stato(l, { intensita: 0.5 })) ?? 0;
    expect(media).toBeGreaterThan(min);
    expect(media).toBeLessThan(max);
  });

  it('bianco regolabile: limitata all’intervallo della lampadina, centro se non scelta', () => {
    const l = prima('tunable_white');
    const [min, max] = l.cctRangeK ?? [0, 0];
    expect(cctEffettiva(l, stato(l, { cctK: 100 }))).toBe(min);
    expect(cctEffettiva(l, stato(l, { cctK: 50000 }))).toBe(max);
    const centro = cctEffettiva(l, stato(l, { cctK: null })) ?? 0;
    expect(Math.abs(centro - (min + max) / 2)).toBeLessThanOrEqual(50);
  });

  it('una RGB senza bianco dichiarato non ha CCT', () => {
    const rgbPura = { ...prima('rgbcct'), control: 'rgb' as const, cctRangeK: null, cctK: null };
    expect(cctEffettiva(rgbPura, stato(rgbPura))).toBeNull();
  });
});

describe('stato iniziale', () => {
  it('ogni lampadina del database parte accesa, al massimo e in luce bianca', () => {
    for (const l of LAMPADINE) {
      const s = statoIniziale(l);
      expect(s).toMatchObject({ bulbId: l.id, acceso: true, intensita: 1, preset: null });
      expect(frazioneDaColore(l, s), l.id).toBe(1);
      expect(lumenStimati(l, s), l.id).toBeCloseTo(l.lumen, 9);
      if (l.cctRangeK && l.control !== 'dim_to_warm') {
        expect(s.cctK, l.id).toBeGreaterThanOrEqual(l.cctRangeK[0]);
        expect(s.cctK, l.id).toBeLessThanOrEqual(l.cctRangeK[1]);
      }
    }
  });
});

describe('predefiniti', () => {
  it('relax e notte sono più caldi e più deboli di lettura', () => {
    const l = prima('tunable_white');
    const dopo = (preset: (typeof PRESET_LUCE)[number]) => {
      const s = stato(l, applicaPreset(l, preset));
      return { cct: cctEffettiva(l, s) ?? 0, lumen: lumenStimati(l, s) };
    };
    const lettura = dopo('lettura');
    for (const preset of ['relax', 'notte'] as const) {
      expect(dopo(preset).cct).toBeLessThan(lettura.cct);
      expect(dopo(preset).lumen).toBeLessThan(lettura.lumen);
    }
    expect(dopo('notte').lumen).toBeLessThan(dopo('cena').lumen);
  });

  it('riportano al bianco le lampadine a colori e ricordano il preset scelto', () => {
    const l = prima('rgbcct');
    const blu = stato(l, { colore: { h: 240, s: 1, v: 1 }, bianco: 0 });
    const s = { ...blu, ...applicaPreset(l, 'cena') };
    expect(s.preset).toBe('cena');
    expect(frazioneDaColore(l, s)).toBe(1);
  });

  it('non toccano la CCT dove non si regola e accendono la lampadina', () => {
    const l = prima('dimmable');
    const modifiche = applicaPreset(l, 'notte');
    expect(modifiche).not.toHaveProperty('cctK');
    expect(modifiche.acceso).toBe(true);
  });
});

describe('lumen con un colore (avviso per i colori saturi)', () => {
  it('converte HSV in RGB', () => {
    expect(hsvInRgb({ h: 0, s: 1, v: 1 })).toEqual([1, 0, 0]);
    expect(hsvInRgb({ h: 120, s: 1, v: 1 })).toEqual([0, 1, 0]);
    expect(hsvInRgb({ h: 240, s: 1, v: 1 })).toEqual([0, 0, 1]);
    expect(hsvInRgb({ h: 60, s: 0.5, v: 1 })).toEqual([1, 1, 0.5]);
  });

  it('usa la luminanza relativa sRGB: bianco 1, blu saturo circa 7%', () => {
    expect(frazioneLumenColore({ h: 0, s: 0, v: 1 })).toBeCloseTo(1, 9);
    expect(frazioneLumenColore({ h: 240, s: 1, v: 1 })).toBeCloseTo(0.0722, 9);
    expect(frazioneLumenColore({ h: 0, s: 1, v: 1 })).toBeCloseTo(0.2126, 9);
    expect(frazioneLumenColore({ h: 120, s: 1, v: 1 })).toBeCloseTo(0.7152, 9);
    // Un colore poco saturo perde poco.
    expect(frazioneLumenColore({ h: 240, s: 0.2, v: 1 })).toBeGreaterThan(SOGLIA_AVVISO_COLORE);
  });

  it('blu e rosso saturi sono sotto la soglia di avviso, il giallo no', () => {
    const l = prima('rgbcct');
    const con = (h: number) =>
      frazioneDaColore(l, stato(l, { colore: { h, s: 1, v: 1 }, bianco: 0 }));
    expect(con(240)).toBeLessThan(SOGLIA_AVVISO_COLORE);
    expect(con(0)).toBeLessThan(SOGLIA_AVVISO_COLORE);
    expect(con(60)).toBeGreaterThan(SOGLIA_AVVISO_COLORE);
  });

  it('il passaggio al bianco recupera i lumen; senza ruota il colore non conta', () => {
    const l = prima('rgbcct');
    const blu = { h: 240, s: 1, v: 1 };
    const meta = frazioneDaColore(l, stato(l, { colore: blu, bianco: 0.5 }));
    expect(meta).toBeCloseTo(0.5 + 0.5 * 0.0722, 9);
    const bianca = prima('tunable_white');
    expect(frazioneDaColore(bianca, stato(bianca, { colore: blu }))).toBe(1);
  });

  it('lumen stimati: spenta 0, intensità e colore si moltiplicano, la fissa ignora l’intensità', () => {
    const l = prima('rgbcct');
    expect(lumenStimati(l, stato(l, { acceso: false }))).toBe(0);
    const s = stato(l, { intensita: 0.5, colore: { h: 240, s: 1, v: 1 }, bianco: 0 });
    expect(lumenStimati(l, s)).toBeCloseTo(l.lumen * 0.5 * 0.0722, 6);
    const fissa = prima('fixed');
    expect(lumenStimati(fissa, stato(fissa, { intensita: 0.1 }))).toBe(fissa.lumen);
  });
});
