import { describe, expect, it } from 'vitest';
import { leggiRotta } from '../src/app/rotte.ts';
import { livelloAccensione } from '../src/render/accensione.ts';

/** Pagina di inizio: rotta predefinita e accensione della lampada nella vetrina. */

describe('pagina di inizio', () => {
  it('è la pagina che si apre senza ancora nell indirizzo', () => {
    expect(leggiRotta('').pagina).toBe('inizio');
  });

  it('l accensione parte spenta, finisce accesa e resta tra 0 e 1', () => {
    expect(livelloAccensione(-1)).toBe(0);
    expect(livelloAccensione(0)).toBe(0);
    expect(livelloAccensione(1)).toBe(1);
    expect(livelloAccensione(2)).toBe(1);
    for (let t = 0; t <= 1; t += 0.01) {
      const livello = livelloAccensione(t);
      expect(livello).toBeGreaterThanOrEqual(0);
      expect(livello).toBeLessThanOrEqual(1);
    }
  });
});
