import type { Vector2 } from 'three';
import { describe, expect, it } from 'vitest';
import { immagineGrande, LATO_IMMAGINE_PX } from '../src/render/immagineGrande.ts';

/** Finto renderer: la tela segue la densità, come fa three.js. */
function finto(larghezza: number, altezza: number, densita: number) {
  const tela = { width: larghezza * densita, height: altezza * densita };
  let ora = densita;
  return {
    gl: {
      domElement: tela as HTMLCanvasElement,
      getPixelRatio: () => ora,
      getSize: (v: Vector2) => v.set(larghezza, altezza),
      setPixelRatio: (d: number) => {
        ora = d;
        tela.width = Math.floor(larghezza * d);
        tela.height = Math.floor(altezza * d);
      },
    },
    densita: () => ora,
  };
}
const misure = (t: HTMLCanvasElement) => ({ ...t }) as HTMLCanvasElement;

describe('immagine salvata dall’anteprima', () => {
  it('dal telefono esce grande e lo schermo torna com’era, ridisegnato', () => {
    const f = finto(345, 251, 1);
    const disegnati: number[] = [];
    const t = immagineGrande(f.gl, () => disegnati.push(f.densita()), misure);
    expect(Math.abs(t.width - LATO_IMMAGINE_PX)).toBeLessThanOrEqual(1);
    expect(t.width / t.height).toBeCloseTo(345 / 251, 2);
    expect(disegnati).toHaveLength(2);
    expect(f.densita()).toBe(1);
  });

  it('una tela già grande non cambia', () => {
    const f = finto(1400, 900, 2);
    let volte = 0;
    const t = immagineGrande(f.gl, () => volte++, misure);
    expect([t.width, t.height, volte]).toEqual([2800, 1800, 1]);
  });

  it('se il disegno fallisce la densità torna quella di prima', () => {
    const f = finto(345, 251, 1);
    let volte = 0;
    const disegna = () => {
      if (volte++ === 0) throw new Error('disegno');
    };
    expect(() => immagineGrande(f.gl, disegna, misure)).toThrow('disegno');
    expect(f.densita()).toBe(1);
  });
});
