import { describe, expect, it } from 'vitest';
import { creaGeometriaParte } from '../src/render/geometriaScena.ts';
import { vistaParete } from '../src/render/luceBase.ts';

/** Luce sui pezzi della lampada (src/render/luceBase.ts, src/render/geometriaScena.ts). */

/** Prisma regolare chiuso con i vertici condivisi, come la mesh del generatore (mm, z in alto). */
function prisma(lati: number) {
  const posizioni: number[] = [];
  const indici: number[] = [];
  for (const z of [0, 20])
    for (let i = 0; i < lati; i++) {
      const a = (i / lati) * 2 * Math.PI;
      posizioni.push(50 * Math.cos(a), 50 * Math.sin(a), z);
    }
  posizioni.push(0, 0, 0, 0, 0, 20);
  for (let i = 0; i < lati; i++) {
    const j = (i + 1) % lati;
    indici.push(i, j, lati + j, i, lati + j, lati + i);
    indici.push(2 * lati, j, i, 2 * lati + 1, lati + i, lati + j);
  }
  return { posizioni: Float32Array.from(posizioni), indici: Uint32Array.from(indici) };
}

const normaliDi = (lati: number) => {
  const { normal, position } = creaGeometriaParte(prisma(lati)).attributes;
  if (!normal || !position) throw new Error('attributi mancanti');
  return Array.from({ length: normal.count }, (_, i) => ({
    n: [normal.getX(i), normal.getY(i), normal.getZ(i)] as const,
    p: [position.getX(i), position.getY(i), position.getZ(i)] as const,
  }));
};

describe('normali dei pezzi', () => {
  it('lo spigolo tra piano e fianco resta vivo', () => {
    // Nella scena l'alto è y: ogni normale è del piano oppure del fianco, mai una via di mezzo.
    for (const { n } of normaliDi(48)) {
      expect(Math.hypot(...n)).toBeCloseTo(1, 5);
      expect(Math.min(Math.abs(n[1]), Math.abs(Math.abs(n[1]) - 1))).toBeCloseTo(0, 5);
    }
  });

  it('un fianco curvo resta liscio, uno a quattro lati no', () => {
    /** Coseno minimo tra la normale del fianco e la direzione radiale. */
    const radiale = (lati: number) =>
      Math.min(
        ...normaliDi(lati)
          .filter(({ n }) => Math.abs(n[1]) < 0.5)
          .map(({ n, p }) => (n[0] * p[0] + n[2] * p[2]) / Math.hypot(p[0], p[2])),
      );
    expect(radiale(48)).toBeGreaterThan(0.999);
    expect(radiale(4)).toBeCloseTo(Math.SQRT1_2, 5);
  });
});

describe('luce della parete accesa', () => {
  it('forte al piede, sempre più debole allontanandosi, nulla sotto e sopra il paralume', () => {
    const v = (asse: number, sotto = 0) => vistaParete(asse, sotto, 0.07, 0.2);
    expect(v(0.0701)).toBeCloseTo(0.5, 2);
    expect(v(0.09)).toBeLessThan(v(0.08));
    expect(v(5)).toBeLessThan(0.001);
    expect(v(0.09, 0.03)).toBeLessThan(v(0.09));
    expect(v(0.05)).toBe(0);
    expect(v(0.09, -0.01)).toBe(0);
  });
});
