import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  opzioniSessione,
  quotaOrigineAR,
  realtaAumentataDisponibile,
  scegliAppoggio,
} from '../src/render/realtaAumentata.ts';

describe('realtà aumentata (8.6)', () => {
  it('il pulsante compare solo se immersive-ar è supportato', async () => {
    expect(await realtaAumentataDisponibile(undefined)).toBe(false);
    expect(await realtaAumentataDisponibile(null)).toBe(false);
    expect(await realtaAumentataDisponibile({ isSessionSupported: async () => false })).toBe(false);
    expect(await realtaAumentataDisponibile({ isSessionSupported: async () => true })).toBe(true);
    const chiesti: string[] = [];
    await realtaAumentataDisponibile({
      isSessionSupported: async (modo) => {
        chiesti.push(modo);
        return true;
      },
    });
    expect(chiesti).toEqual(['immersive-ar']);
  });

  it('un errore del browser nasconde il pulsante', async () => {
    const rifiuta = {
      isSessionSupported: () => Promise.reject(new DOMException('no', 'SecurityError')),
    };
    expect(await realtaAumentataDisponibile(rifiuta)).toBe(false);
  });

  it('la sessione chiede hit-test e mai la fotocamera', () => {
    const radice = {} as Element;
    const conSovrapposizione = opzioniSessione(radice);
    expect(conSovrapposizione.requiredFeatures).toEqual(['hit-test']);
    expect(conSovrapposizione.optionalFeatures).toEqual(['dom-overlay']);
    expect(conSovrapposizione.domOverlay?.root).toBe(radice);
    const senza = opzioniSessione(null);
    expect(senza).toEqual({ requiredFeatures: ['hit-test'] });
    for (const opzioni of [conSovrapposizione, senza]) {
      const tutte = [...(opzioni.requiredFeatures ?? []), ...(opzioni.optionalFeatures ?? [])];
      expect(tutte).not.toContain('camera-access');
    }
  });

  it('il codice della realtà aumentata non legge né invia immagini', () => {
    const codice = ['VistaRealtaAumentata.tsx', 'realtaAumentata.ts']
      .map((f) => readFileSync(new URL(`../src/render/${f}`, import.meta.url), 'utf8'))
      .join('\n');
    for (const vietato of [
      'camera-access',
      'getCameraImage',
      'readPixels',
      'toDataURL',
      'toBlob',
      'fetch(',
      'captureStream',
    ]) {
      expect(codice).not.toContain(vietato);
    }
  });

  it('scrivania non riconosciuta come piano: vince il punto sul mobile', () => {
    // Matrice per colonne: normale (0, ny, …) e quota y.
    const posa = (y: number, ny = 1) => [1, 0, 0, 0, 0, ny, 0, 0, 0, 0, 1, 0, 0, y, 0, 1];
    const pavimento = posa(-1.4);
    const scrivania = posa(-0.65);
    expect(scegliAppoggio(pavimento, scrivania)).toBe(scrivania);
    expect(scegliAppoggio(undefined, scrivania)).toBe(scrivania);
    // Sul pavimento il piano, più stabile, vince sul punto (anche se il punto è rumoroso).
    expect(scegliAppoggio(pavimento, posa(-1.35))).toBe(pavimento);
    expect(scegliAppoggio(scrivania, pavimento)).toBe(scrivania);
    // Una parete o uno spigolo non reggono una lampada.
    expect(scegliAppoggio(pavimento, posa(-0.5, 0.1))).toBe(pavimento);
    expect(scegliAppoggio(undefined, posa(-0.5, 0.1))).toBeUndefined();
    expect(scegliAppoggio(undefined, undefined)).toBeUndefined();
  });

  it('lampade appoggiate: origine sul pavimento', () => {
    for (const tipo of ['terra', 'piantana', 'tavolo'] as const) {
      expect(quotaOrigineAR(tipo, { quota: 0.3 }, 2.7)).toBe(0);
    }
  });

  it('sospensione: rosone al soffitto della stanza del progetto', () => {
    // Cavo 0,8 m + paralume 0,3 m → quota −1,1: il paralume finisce a 2,7 − 1,1 = 1,6 m.
    expect(quotaOrigineAR('sospensione', { quota: -1.1 }, 2.7)).toBe(2.7);
  });

  it('sospensione più lunga della stanza: il paralume tocca il pavimento', () => {
    expect(quotaOrigineAR('sospensione', { quota: -3.2 }, 2.7)).toBeCloseTo(3.2);
  });
});
