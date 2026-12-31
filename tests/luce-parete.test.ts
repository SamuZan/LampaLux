import { describe, expect, it } from 'vitest';
import { attenuazioni, spessoriVertici } from '../src/render/luceParete.ts';
import { ESEMPI } from '../src/store/esempi.ts';
import { materialiParete } from '../src/steps/risultatiProgetto.ts';

/** Luce che attraversa la parete nelle viste veloci (src/render/luceParete.ts). */

/** Punto della scena (m, y in alto) da raggio (mm), angolo e quota (mm). */
const p = (r: number, a: number, y: number) => [
  (r * Math.cos(a)) / 1000,
  y / 1000,
  (r * Math.sin(a)) / 1000,
];

describe('luce attraverso la parete', () => {
  it('legge lo spessore dai due punti della parete con lo stesso angolo e la stessa quota', () => {
    const posizioni = Float32Array.from(
      [p(75, 1, 10), p(74.2, 1, 10), p(75, 3.14159, 10), p(72, 3.14159, 10), p(75, 1, 20)].flat(),
    );
    const s = spessoriVertici(posizioni, 0.8, 6);
    expect(s[0]).toBeCloseTo(0.8, 2);
    expect(s[1]).toBeCloseTo(0.8, 2);
    expect(s[2]).toBeCloseTo(3, 2);
    expect(s[3]).toBeCloseTo(3, 2);
    // Senza gemello vale lo spessore minimo; troppo lontani non sono la stessa parete.
    expect(s[4]).toBeCloseTo(0.8, 5);
    const lontani = Float32Array.from([p(75, 0, 0), p(10, 0, 0)].flat());
    expect([...spessoriVertici(lontani, 1, 6)]).toEqual([1, 1]);
  });

  it('passa meno luce dove la parete è più spessa', () => {
    const esempio = ESEMPI.find((e) => e.id === 'litofania');
    const materiali = esempio ? materialiParete(esempio.progetto.materiale) : [];
    const materiale = typeof materiali === 'string' ? undefined : materiali[0];
    if (!materiale) throw new Error('la litofania di esempio non ha un materiale con TD');
    const a = attenuazioni(Float32Array.from([0.8, 1.5, 3]), 0.8, () => materiale);
    expect(a[0]).toBe(0);
    expect(a[1]).toBeGreaterThan(0.05);
    expect(a[2]).toBeGreaterThan(a[1] ?? 1);
    expect(a[2]).toBeLessThan(1);
  });
});
