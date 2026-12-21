import { describe, expect, it } from 'vitest';
import {
  MASSIMO_PUNTI,
  PUNTI_SPLINE_PREDEFINITI,
  raggioSpline,
} from '../src/geometry/profili/spline.ts';
import {
  aggiungiPunto,
  DISTANZA_MINIMA,
  eliminaPunto,
  puntiIniziali,
  spostaPunto,
} from '../src/ui/puntiCurva.ts';

/** Regole dei punti trascinabili del profilo a curva libera (src/ui/EditorCurva.tsx). */

const punti = puntiIniziali([]);

describe('punti del profilo a curva libera', () => {
  it('senza punti salvati parte dai predefiniti; base e bordo alto restano agli estremi', () => {
    expect(punti).toEqual(PUNTI_SPLINE_PREDEFINITI);
    expect(
      puntiIniziali([
        { h: 0.9, r: 0.5 },
        { h: 0.1, r: 0.7 },
      ]),
    ).toEqual([
      { h: 0, r: 0.7 },
      { h: 1, r: 0.5 },
    ]);
  });

  it('base e bordo alto si muovono solo in larghezza', () => {
    expect(spostaPunto(punti, 0, { h: 0.3, r: 0.9 })[0]).toEqual({ h: 0, r: 0.9 });
    expect(spostaPunto(punti, punti.length - 1, { h: 0.2, r: 0.4 }).at(-1)).toEqual({
      h: 1,
      r: 0.4,
    });
  });

  it('un punto non scavalca i vicini e il raggio resta tra il minimo e 1', () => {
    const spostati = spostaPunto(punti, 1, { h: 0.99, r: 3 });
    expect(spostati[1]?.h).toBeCloseTo((punti[2]?.h ?? 0) - DISTANZA_MINIMA);
    expect(spostati[1]?.r).toBe(1);
    expect(spostaPunto(punti, 1, { h: -1, r: -1 })[1]?.h).toBeCloseTo(DISTANZA_MINIMA);
  });

  it('aggiungere un punto senza posizione non cambia la forma', () => {
    const esito = aggiungiPunto(punti);
    expect(esito?.punti).toHaveLength(punti.length + 1);
    for (let h = 0; h <= 1; h += 0.05) {
      expect(raggioSpline(h, esito?.punti ?? [])).toBeCloseTo(raggioSpline(h, punti), 1);
    }
  });

  it('aggiunge nella posizione indicata, rifiuta punti troppo vicini o oltre il massimo', () => {
    const esito = aggiungiPunto(punti, { h: 0.5, r: 0.3 });
    expect(esito?.punti[esito.indice]).toEqual({ h: 0.5, r: 0.3 });
    expect(aggiungiPunto(punti, { h: 0.351, r: 0.3 })).toBeNull();
    let molti = punti;
    while (molti.length < MASSIMO_PUNTI) molti = aggiungiPunto(molti)?.punti ?? molti;
    expect(aggiungiPunto(molti)).toBeNull();
  });

  it('elimina solo i punti intermedi', () => {
    expect(eliminaPunto(punti, 1)).toHaveLength(punti.length - 1);
    expect(eliminaPunto(punti, 0)).toEqual(punti);
    expect(eliminaPunto(punti, punti.length - 1)).toEqual(punti);
  });
});
