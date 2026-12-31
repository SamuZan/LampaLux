import { describe, expect, it } from 'vitest';
import type { ModuloLed } from '../src/data/schemaLampadina.ts';
import { sorgenteModulo } from '../src/geometry/attacco.ts';
import { distanzaParete, profiloSpazio, spazioLibero } from '../src/geometry/spazioLibero.ts';
import { LAMPADINE } from '../src/data/lampadine.ts';
import { creaProgettoPredefinito } from '../src/store/predefiniti.ts';

/** Volume da lasciare libero intorno alla lampadina (src/geometry/spazioLibero.ts). */

const base = creaProgettoPredefinito('Prova').paralume;
const paralume = {
  ...base,
  altezzaMm: 200,
  attacco: { ...base.attacco, distanzaMinimaMm: 30 },
};
const E27 = { base: 'E27' as const, sizeMm: { d: 60, h: 110 }, modulo: null };

/** Un triangolo verticale (o piano) a distanza `r` dall'asse. */
const triangolo = (punti: number[], aperto = 0) => ({
  posizioni: Float64Array.from(punti),
  aperti: Uint8Array.from([aperto]),
  spessoriMm: Float64Array.from([1]),
});

describe('spazio da lasciare libero', () => {
  it('è la lampadina a metà altezza più la distanza minima', () => {
    const s = spazioLibero(paralume, E27);
    expect(s).toEqual({ raggio: 30, da: 45, a: 155, minimoMm: 30, verso: null });
    if (!s) return;
    const profilo = profiloSpazio(s);
    expect(Math.max(...profilo.map(([r]) => r))).toBeCloseTo(60, 6);
    expect(profilo[0]).toEqual([0, 15]);
    expect(profilo[profilo.length - 1]).toEqual([0, 185]);
  });

  it('senza misure dichiarate non si inventa', () => {
    expect(spazioLibero(paralume, { ...E27, sizeMm: null })).toBeNull();
  });

  it('con la striscia LED è la colonna, sul lato dell’attacco', () => {
    const attacco = { ...paralume.attacco, tipo: 'LED_STRIP' as const, parametri: {} };
    const striscia = { base: 'LED_STRIP' as const, sizeMm: null, modulo: null };
    const basso = spazioLibero(
      { ...paralume, attacco: { ...attacco, posizione: 'basso' } },
      striscia,
    );
    const alto = spazioLibero(
      { ...paralume, attacco: { ...attacco, posizione: 'alto' } },
      striscia,
    );
    expect(basso).toMatchObject({ raggio: 15, da: 4, a: 124 });
    expect(alto).toMatchObject({ raggio: 15, da: 76, a: 196 });
  });

  it('con un kit LED piatto conta solo davanti alla faccia', () => {
    const lampadina = LAMPADINE.find((l) => l.modulo);
    const modulo = lampadina?.modulo as ModuloLed;
    const s = spazioLibero(paralume, { base: 'MODULO_LED', sizeMm: null, modulo });
    const { quotaMm, verso } = sorgenteModulo(paralume, modulo);
    expect(s).toMatchObject({ da: quotaMm, a: quotaMm, verso: verso === 'alto' ? 1 : -1 });
  });

  it('misura la distanza dalla parete, senza contare fori e piani dell’attacco', () => {
    const s = spazioLibero(paralume, E27);
    if (!s) throw new Error('spazio mancante');
    const verticale = [75, -1, 90, 75, 1, 90, 75, 0, 110];
    expect(distanzaParete(s, triangolo(verticale), true)).toBeCloseTo(45, 1);
    expect(distanzaParete(s, triangolo(verticale, 1), true)).toBe(Infinity);
    const piano = [0, 0, 40, 10, 0, 40, 0, 10, 40];
    expect(distanzaParete(s, triangolo(piano), true)).toBe(Infinity);
    expect(distanzaParete(s, triangolo(piano), false)).toBeCloseTo(5, 6);
  });
});
