import { describe, expect, it } from 'vitest';
import {
  fattoreLuceDiurna,
  illuminamentoOrizzontaleRelativo,
  luminanzaRelativaCielo,
  luminanzaZenitCdM2,
} from '../src/physics/cielo.ts';
import type { Vec3 } from '../src/physics/distribuzione.ts';

/** Compito 6.1b: modelli di cielo CIE. docs/fisica.md, «Cielo e fattore di luce diurna». */

const RAD = Math.PI / 180;
const versore = (altezzaDeg: number, azimutDeg = 0): Vec3 => [
  Math.cos(altezzaDeg * RAD) * Math.sin(azimutDeg * RAD),
  Math.cos(altezzaDeg * RAD) * Math.cos(azimutDeg * RAD),
  Math.sin(altezzaDeg * RAD),
];

/**
 * E_h/Lz del cielo sereno secondo Radiance gensky.c (sourceId: radiance-gensky-luminanza-zenit):
 * polinomio normsc in x = (γs − π/4)/(π/4) diviso F2 = 0,274·(0,91 + 10e^(−3(π/2 − γs)) + 0,45 sin²γs).
 * È un'approssimazione indipendente dall'integrazione numerica di cielo.ts.
 */
function orizzontaleRadianceSereno(altezzaRad: number): number {
  const nf = [2.766521, 0.547665, -0.369832, 0.009237, 0.059229];
  const x = (altezzaRad - Math.PI / 4) / (Math.PI / 4);
  const normsc = nf.reduceRight((acc, c) => acc * x + c, 0);
  const f2 =
    0.274 *
    (0.91 + 10 * Math.exp(-3 * (Math.PI / 2 - altezzaRad)) + 0.45 * Math.sin(altezzaRad) ** 2);
  return normsc / f2;
}

describe('distribuzione del cielo', () => {
  it('coperto: zenit = 1, orizzonte = 1/3, non dipende dal sole', () => {
    expect(luminanzaRelativaCielo('coperto', [0, 0, 1], null)).toBeCloseTo(1, 12);
    expect(luminanzaRelativaCielo('coperto', versore(1e-9, 30), null)).toBeCloseTo(1 / 3, 6);
    expect(luminanzaRelativaCielo('coperto', versore(30, 0), versore(40, 180))).toBeCloseTo(
      luminanzaRelativaCielo('coperto', versore(30, 90), null),
      12,
    );
  });

  it('sereno: zenit = 1 per ogni altezza del sole; più chiaro verso il sole', () => {
    for (const h of [5, 20, 45, 70, 89]) {
      const s = versore(h, 180);
      expect(luminanzaRelativaCielo('sereno', [0, 0, 1], s)).toBeCloseTo(1, 3);
      if (h > 80) continue; // h + 5 passerebbe oltre lo zenit
      expect(luminanzaRelativaCielo('sereno', versore(h + 5, 180), s)).toBeGreaterThan(
        luminanzaRelativaCielo('sereno', versore(h + 5, 0), s),
      );
    }
  });

  it('terreno nero e sereno senza sole: zero', () => {
    expect(luminanzaRelativaCielo('coperto', versore(-10), null)).toBe(0);
    expect(luminanzaRelativaCielo('sereno', versore(30), null)).toBe(0);
    expect(luminanzaRelativaCielo('sereno', versore(30), versore(-5))).toBe(0);
  });
});

describe('illuminamento orizzontale del cielo', () => {
  it('coperto: 7π/9 · Lz, come il fattore 0,777778·π di Radiance', () => {
    expect(illuminamentoOrizzontaleRelativo('coperto', null)).toBeCloseTo((7 * Math.PI) / 9, 12);
    expect(illuminamentoOrizzontaleRelativo('coperto', null) / Math.PI).toBeCloseTo(0.777778, 6);
  });

  it('sereno: l’integrale numerico coincide con l’approssimazione di Radiance entro il 3%', () => {
    for (const h of [10, 20, 30, 45, 60, 75]) {
      const numerico = illuminamentoOrizzontaleRelativo('sereno', versore(h, 180));
      const radiance = orizzontaleRadianceSereno(h * RAD);
      expect(Math.abs(numerico / radiance - 1)).toBeLessThan(0.03);
    }
  });

  it('integrazione numerica del coperto (stessa procedura del sereno) = 7π/9', () => {
    // Integra il coperto con la quadratura del sereno passando per la luminanza relativa.
    const passi = 90;
    let somma = 0;
    for (let i = 0; i < passi; i++) {
      const phi = ((i + 0.5) * Math.PI) / 2 / passi;
      somma +=
        luminanzaRelativaCielo('coperto', [Math.cos(phi), 0, Math.sin(phi)], null) *
        Math.sin(phi) *
        Math.cos(phi);
    }
    expect(somma * (Math.PI / 2 / passi) * 2 * Math.PI).toBeCloseTo((7 * Math.PI) / 9, 3);
  });
});

describe('luminanza allo zenit (Radiance gensky)', () => {
  it('coperto: (8,6 sin γs + 0,123) kcd/m²; con il sole allo zenit ≈ 21 300 lx in orizzontale', () => {
    expect(luminanzaZenitCdM2('coperto', 30)).toBeCloseTo(8600 * 0.5 + 123, 6);
    const eh =
      luminanzaZenitCdM2('coperto', 90) * illuminamentoOrizzontaleRelativo('coperto', null);
    expect(eh).toBeGreaterThan(21000);
    expect(eh).toBeLessThan(21500);
  });

  it('sereno: ((1,376·2,45 − 1,81) tan γs + 0,38) kcd/m²', () => {
    expect(luminanzaZenitCdM2('sereno', 45)).toBeCloseTo((1.376 * 2.45 - 1.81 + 0.38) * 1000, 6);
  });

  it('sole sotto l’orizzonte: zero', () => {
    expect(luminanzaZenitCdM2('coperto', 0)).toBe(0);
    expect(luminanzaZenitCdM2('sereno', -3)).toBe(0);
  });
});

describe('fattore di luce diurna', () => {
  it('superficie verticale libera sotto il cielo coperto: 2/3·(π/4 + 2/3) / (7π/9) ≈ 39,6%', () => {
    // Integrale analitico: E_v = ∫∫ (1 + 2 sin φ)/3 · cos²φ · cos θ dφ dθ, θ ∈ (−π/2, π/2).
    const ev = (2 / 3) * (Math.PI / 4 + 2 / 3);
    expect(fattoreLuceDiurna(ev)).toBeCloseTo(39.62, 2);
    expect(fattoreLuceDiurna((7 * Math.PI) / 9)).toBeCloseTo(100, 10);
  });
});
