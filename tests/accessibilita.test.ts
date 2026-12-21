import { describe, expect, it } from 'vitest';
import { etichettaStep, statoStep } from '../src/app/etichetteStep.ts';
import { comandoDaTasto, correzioneBersaglio, muoviCamera } from '../src/render/cameraTastiera.ts';
import { descrizioneAnteprima } from '../src/render/descrizioneAnteprima.ts';
import { creaProgettoPredefinito } from '../src/store/predefiniti.ts';

/** Logica delle correzioni di accessibilità (audit WCAG 2.1 AA del 2026-10-30). */

describe('pulsanti degli step (4.1.2, 1.4.1)', () => {
  it('hanno numero, totale e nome anche quando il nome non è visibile', () => {
    expect(etichettaStep(1, 0)).toBe('Passo 2 di 7: Forma');
    expect(etichettaStep(0, 0)).toBe('Passo 1 di 7: Tipo');
  });

  it('dicono a parole che uno step precede quello attuale', () => {
    expect(etichettaStep(0, 3)).toBe('Passo 1 di 7: Tipo, precedente a quello attuale');
    expect([0, 3, 5].map((i) => statoStep(i, 3))).toEqual(['fatto', 'corrente', 'da-fare']);
  });
});

describe('anteprima 3D (1.1.1, 2.1.1)', () => {
  it('ha una descrizione a parole di ciò che mostra', () => {
    const { lampada, paralume } = creaProgettoPredefinito('Prova');
    expect(descrizioneAnteprima(lampada, paralume, true)).toBe(
      'Lampada da terra con paralume alto 220 mm e largo 160 mm, accesa.',
    );
    expect(descrizioneAnteprima({ ...lampada, tipo: 'sospensione' }, paralume, false)).toContain(
      'a sospensione',
    );
  });

  it('riconosce i tasti di rotazione e zoom', () => {
    expect(
      ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', '+', '-'].map(comandoDaTasto),
    ).toEqual(['sinistra', 'destra', 'su', 'giu', 'avvicina', 'allontana']);
    expect(comandoDaTasto('a')).toBeNull();
    expect(['PageUp', 'PageDown'].map(comandoDaTasto)).toEqual(['alza', 'abbassa']);
  });

  it('il pan resta sull’asse della lampada, tra il pavimento e la cima', () => {
    // Spostato di lato: torna sull'asse, l'altezza resta.
    expect(correzioneBersaglio({ x: 0.2, y: 0.5, z: -0.1 }, 1.6)).toEqual({
      x: -0.2,
      y: 0,
      z: 0.1,
    });
    // Sopra la cima o sotto il pavimento: riportato al limite.
    expect(correzioneBersaglio({ x: 0, y: 2, z: 0 }, 1.6).y).toBeCloseTo(-0.4, 10);
    expect(correzioneBersaglio({ x: 0, y: -0.3, z: 0 }, 1.6).y).toBeCloseTo(0.3, 10);
    expect(correzioneBersaglio({ x: 0, y: 0.8, z: 0 }, 1.6)).toEqual({ x: -0, y: 0, z: -0 });
  });

  const limiti = { polareMax: Math.PI * 0.55, distanzaMin: 0.1, distanzaMax: 10 };
  const distanza = (v: { x: number; y: number; z: number }) => Math.hypot(v.x, v.y, v.z);

  it('ruota intorno al punto osservato mantenendo la distanza', () => {
    const inizio = { x: 0, y: 0.5, z: 1 };
    const dopo = muoviCamera(inizio, 'destra', limiti);
    expect(distanza(dopo)).toBeCloseTo(distanza(inizio), 10);
    expect(dopo.x).toBeGreaterThan(0);
    expect(dopo.y).toBeCloseTo(inizio.y, 10);
  });

  it('rispetta i limiti di inclinazione e di distanza', () => {
    let posizione = { x: 0, y: 0.5, z: 1 };
    for (let i = 0; i < 50; i++) posizione = muoviCamera(posizione, 'giu', limiti);
    const polare = Math.acos(posizione.y / distanza(posizione));
    expect(polare).toBeLessThanOrEqual(limiti.polareMax + 1e-9);
    for (let i = 0; i < 100; i++) posizione = muoviCamera(posizione, 'avvicina', limiti);
    expect(distanza(posizione)).toBeCloseTo(limiti.distanzaMin, 10);
  });
});
