import { describe, expect, it } from 'vitest';
import testi from '../src/i18n/it.json';
import { coloreDaPunto, coloreDaTasto, indiceTonalita, puntoDaColore } from '../src/ui/ruota.ts';

/** Ruota dei colori (src/ui/ruota.ts): punto ↔ colore e tastiera. */

describe('punto sulla ruota ↔ tonalità e saturazione', () => {
  it('rosso in alto, poi in senso orario; il centro è bianco', () => {
    expect(coloreDaPunto(0, -100, 100)).toEqual({ h: 0, s: 1 });
    expect(coloreDaPunto(100, 0, 100)).toEqual({ h: 90, s: 1 });
    expect(coloreDaPunto(0, 100, 100)).toEqual({ h: 180, s: 1 });
    expect(coloreDaPunto(-50, 0, 100)).toEqual({ h: 270, s: 0.5 });
    expect(coloreDaPunto(0, 0, 100)).toEqual({ h: 0, s: 0 });
  });

  it('fuori dalla ruota la saturazione resta 1 (trascinando oltre il bordo)', () => {
    expect(coloreDaPunto(0, -300, 100).s).toBe(1);
  });

  it('puntoDaColore è l’inversa di coloreDaPunto', () => {
    for (const c of [
      { h: 0, s: 1 },
      { h: 45, s: 0.3 },
      { h: 200, s: 0.75 },
      { h: 359, s: 0.9 },
    ]) {
      const p = puntoDaColore(c, 120);
      const ritorno = coloreDaPunto(p.x, p.y, 120);
      expect(ritorno.h).toBeCloseTo(c.h, 1);
      expect(ritorno.s).toBeCloseTo(c.s, 9);
    }
  });
});

describe('tastiera', () => {
  const blu = { h: 240, s: 0.5 };

  it('le frecce cambiano tonalità e saturazione, Maiusc a passi di 10', () => {
    expect(coloreDaTasto(blu, 'ArrowRight', false)).toEqual({ h: 241, s: 0.5 });
    expect(coloreDaTasto(blu, 'ArrowLeft', true)).toEqual({ h: 230, s: 0.5 });
    expect(coloreDaTasto(blu, 'ArrowUp', false)).toEqual({ h: 240, s: 0.51 });
    expect(coloreDaTasto(blu, 'ArrowDown', true)).toEqual({ h: 240, s: 0.4 });
  });

  it('la tonalità fa il giro, la saturazione resta tra 0 e 1', () => {
    expect(coloreDaTasto({ h: 355, s: 1 }, 'ArrowRight', true)).toEqual({ h: 5, s: 1 });
    expect(coloreDaTasto({ h: 3, s: 0 }, 'ArrowLeft', true)).toEqual({ h: 353, s: 0 });
    expect(coloreDaTasto({ h: 0, s: 0.95 }, 'ArrowUp', true)?.s).toBe(1);
    expect(coloreDaTasto({ h: 0, s: 0.05 }, 'ArrowDown', true)?.s).toBe(0);
  });

  it('Home porta al bianco, Fine al colore pieno; gli altri tasti non fanno nulla', () => {
    expect(coloreDaTasto(blu, 'Home', false)).toEqual({ h: 240, s: 0 });
    expect(coloreDaTasto(blu, 'End', false)).toEqual({ h: 240, s: 1 });
    expect(coloreDaTasto(blu, 'Tab', false)).toBeNull();
    expect(coloreDaTasto(blu, 'a', false)).toBeNull();
  });

  it('cento frecce di fila non accumulano errori di arrotondamento', () => {
    let c = { h: 0, s: 0 };
    for (let i = 0; i < 100; i++) c = coloreDaTasto(c, 'ArrowUp', false) ?? c;
    expect(c.s).toBe(1);
  });
});

describe('nomi delle tonalità per i lettori di schermo', () => {
  it('12 nomi, uno ogni 30°, centrati', () => {
    expect(testi.ui.ruotaColori.tonalita).toHaveLength(12);
    expect(indiceTonalita(0)).toBe(0);
    expect(indiceTonalita(14)).toBe(0);
    expect(indiceTonalita(16)).toBe(1);
    expect(indiceTonalita(240)).toBe(8);
    expect(indiceTonalita(350)).toBe(0);
    expect(testi.ui.ruotaColori.tonalita[indiceTonalita(240)]).toBe('blu');
  });
});
