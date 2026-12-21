import { describe, expect, it } from 'vitest';
import type { GrigliaLux, RisultatoIlluminamento } from '../src/physics/illuminamento.ts';
import { albaTramonto, istanteLocale, oraLocale, type ScartoFuso } from '../src/physics/sole.ts';
import {
  fasciaLux,
  immagineHeatmap,
  SCALE,
  scalaHeatmap,
  SOGLIE_FLD,
  SOGLIE_LUX_GIORNO,
} from '../src/render/scalaLux.ts';
import { impostaHeatmapGiorno } from '../src/store/azioniSimulazione.ts';
import { useApp } from '../src/store/progetto.ts';
import { passoAnimazione, PASSI_MASSIMI_AL_SECONDO } from '../src/steps/animazioneOra.ts';
import { luxMediSeparati } from '../src/steps/luceStanza.ts';

/** Correzioni della simulazione diurna (compito 7.0a, da R6). */

function griglia(
  lux: number[],
  opzioni: { luxGiorno?: number[]; fld?: number[]; escluso?: number[] } = {},
): GrigliaLux {
  return {
    nU: lux.length,
    nV: 1,
    lunghezzaUM: lux.length,
    lunghezzaVM: 1,
    lux: Float32Array.from(lux),
    luxDiretti: Float32Array.from(lux),
    luxGiorno: opzioni.luxGiorno ? Float32Array.from(opzioni.luxGiorno) : null,
    fattoreLuceDiurna: opzioni.fld ? Float32Array.from(opzioni.fld) : null,
    escluso: opzioni.escluso ? Uint8Array.from(opzioni.escluso) : null,
  };
}

describe('scala della heatmap di giorno', () => {
  it('fasce contigue da 100 a 20 000 lx, stessi colori viridis della notte', () => {
    const { fasce } = SCALE.giorno;
    expect(fasce).toHaveLength(SOGLIE_LUX_GIORNO.length + 1);
    expect(fasce[0]?.da).toBe(0);
    expect(fasce[1]?.da).toBe(100);
    expect(fasce.at(-1)?.da).toBe(20000);
    expect(fasce.at(-1)?.a).toBeNull();
    for (let i = 1; i < fasce.length; i++) expect(fasce[i]?.da).toBe(fasce[i - 1]?.a);
    expect(fasce.map((f) => f.colore)).toEqual(SCALE.notte.fasce.map((f) => f.colore));
  });

  it('valori tipici del giorno cadono in fasce diverse (non più tutto «≥ 500 lx»)', () => {
    const s = SOGLIE_LUX_GIORNO;
    // Fondo della stanza con cielo coperto, vicino alla finestra, macchia di sole.
    const indici = [150, 600, 3000, 30000, 52000].map((v) => fasciaLux(v, s));
    expect(indici).toEqual([1, 3, 5, 8, 8]);
    expect(fasciaLux(99.9, s)).toBe(0);
    expect(fasciaLux(100, s)).toBe(1);
    // Con la scala della notte gli stessi valori sono tutti nell'ultima fascia.
    expect(new Set([600, 3000, 30000].map((v) => fasciaLux(v))).size).toBe(1);
  });

  it('fattore di luce diurna: fasce da 0,5 a 15%', () => {
    expect(SCALE.fld.fasce[1]?.da).toBe(0.5);
    expect(SCALE.fld.fasce.at(-1)?.da).toBe(15);
    expect(fasciaLux(0.49, SOGLIE_FLD)).toBe(0);
    expect(fasciaLux(2, SOGLIE_FLD)).toBe(3);
    expect(fasciaLux(40, SOGLIE_FLD)).toBe(8);
  });

  it('quale scala: di notte sempre la notte, di giorno lux o fattore di luce diurna', () => {
    expect(scalaHeatmap('notte', 'fattore_luce_diurna')).toBe('notte');
    expect(scalaHeatmap('giorno', 'lux')).toBe('giorno');
    expect(scalaHeatmap('giorno', 'fattore_luce_diurna')).toBe('fld');
  });

  it('immagine: colora i lux con la scala del giorno o il fattore di luce diurna', () => {
    const g = griglia([150, 30000], { fld: [0.2, 12] });
    const rgb = (img: { dati: Uint8Array }, px: number) => [...img.dati.slice(px * 4, px * 4 + 3)];
    const giorno = immagineHeatmap(g, 1, 'giorno');
    expect(rgb(giorno, 0)).toEqual(SCALE.giorno.fasce[1]?.rgb);
    expect(rgb(giorno, 1)).toEqual(SCALE.giorno.fasce[8]?.rgb);
    const fld = immagineHeatmap(g, 1, 'fld');
    expect(rgb(fld, 0)).toEqual(SCALE.fld.fasce[0]?.rgb);
    expect(rgb(fld, 1)).toEqual(SCALE.fld.fasce[7]?.rgb);
    // Senza fattore di luce diurna (notte) l'immagine è tutta trasparente.
    const senza = immagineHeatmap(griglia([150, 30000]), 1, 'fld');
    expect([...senza.dati].every((v) => v === 0)).toBe(true);
  });

  it('la scelta lux / fattore di luce diurna è nello store', () => {
    expect(useApp.getState().heatmapGiorno).toBe('lux');
    impostaHeatmapGiorno('fattore_luce_diurna');
    expect(useApp.getState().heatmapGiorno).toBe('fattore_luce_diurna');
    impostaHeatmapGiorno('lux');
    expect(useApp.getState().heatmapGiorno).toBe('lux');
  });
});

describe('lux medi separati tra lampada e giorno', () => {
  it('lampada = totale − giorno, punti esclusi non contati', () => {
    const g = griglia([300, 500, 9999], { luxGiorno: [200, 300, 0], escluso: [0, 0, 1] });
    const r = {
      pavimento: g,
      pianoLavoro: g,
      pareti: { frontale: g, posteriore: g, sinistra: g, destra: g },
    } as unknown as RisultatoIlluminamento;
    const m = luxMediSeparati(r);
    expect(m.pavimento?.totale).toBeCloseTo(400, 6);
    expect(m.pavimento?.giorno).toBeCloseTo(250, 6);
    expect(m.pavimento?.lampada).toBeCloseTo(150, 6);
    expect(m.pareti?.lampada).toBeCloseTo(150, 6);
  });
});

describe('passi dell’animazione dell’ora', () => {
  it('almeno 4 passi al secondo per ogni velocità, minuti interi, stessa velocità media', () => {
    for (const v of [5, 15, 30, 60]) {
      const { minuti, intervalloMs } = passoAnimazione(v);
      expect(Number.isInteger(minuti)).toBe(true);
      expect(minuti).toBeGreaterThanOrEqual(1);
      const passiAlSecondo = 1000 / intervalloMs;
      expect(passiAlSecondo).toBeGreaterThanOrEqual(4);
      expect(passiAlSecondo).toBeLessThanOrEqual(PASSI_MASSIMI_AL_SECONDO + 1e-9);
      expect(minuti * passiAlSecondo).toBeCloseTo(v, 9);
    }
  });

  it('a 60 min/s il sole avanza di 6 minuti ogni 100 ms (prima: 60 minuti ogni secondo)', () => {
    expect(passoAnimazione(60)).toEqual({ minuti: 6, intervalloMs: 100 });
    expect(passoAnimazione(5)).toEqual({ minuti: 1, intervalloMs: 200 });
  });

  it('velocità non valida', () => {
    expect(() => passoAnimazione(0)).toThrow(RangeError);
    expect(() => passoAnimazione(Number.NaN)).toThrow(RangeError);
  });
});

/**
 * Fuso di Roma nel 2026, scritto a mano per non dipendere dal fuso del computer che fa i test: ora
 * legale (UTC+2) dal 29 marzo alle 01:00 UTC al 25 ottobre alle 01:00 UTC, altrimenti UTC+1.
 */
const fusoRoma: ScartoFuso = (d) => {
  const t = d.getTime();
  return t >= Date.UTC(2026, 2, 29, 1) && t < Date.UTC(2026, 9, 25, 1) ? -120 : -60;
};
const utc = (d: Date) => d.toISOString().slice(11, 16);

describe('ora legale nell’istante locale', () => {
  it('giorno normale: ora solare d’inverno, legale d’estate', () => {
    expect(utc(istanteLocale('2026-12-21', 12 * 60, fusoRoma))).toBe('11:00');
    expect(utc(istanteLocale('2026-06-21', 12 * 60, fusoRoma))).toBe('10:00');
    expect(oraLocale('2026-06-21', 12 * 60, fusoRoma).tipo).toBe('normale');
  });

  it('29/03: le 2:00–2:59 non esistono, il sole è all’istante del salto e il tempo non torna indietro', () => {
    expect(oraLocale('2026-03-29', 1 * 60 + 59, fusoRoma)).toMatchObject({ tipo: 'normale' });
    expect(utc(istanteLocale('2026-03-29', 1 * 60 + 59, fusoRoma))).toBe('00:59');
    for (const m of [120, 150, 179]) {
      const o = oraLocale('2026-03-29', m, fusoRoma);
      expect(o.tipo).toBe('inesistente');
      expect(utc(o.istante)).toBe('01:00');
    }
    expect(oraLocale('2026-03-29', 3 * 60, fusoRoma).tipo).toBe('normale');
    expect(utc(istanteLocale('2026-03-29', 3 * 60, fusoRoma))).toBe('01:00');
    // Lungo tutto il giorno l'istante non diminuisce mai.
    let prima = -Infinity;
    for (let m = 0; m < 1440; m += 5) {
      const t = istanteLocale('2026-03-29', m, fusoRoma).getTime();
      expect(t).toBeGreaterThanOrEqual(prima);
      prima = t;
    }
  });

  it('25/10: le 2:00–2:59 ci sono due volte, si usa la prima (ancora ora legale)', () => {
    for (const m of [120, 150, 179]) {
      const o = oraLocale('2026-10-25', m, fusoRoma);
      expect(o.tipo).toBe('doppia');
      expect(o.istante.getTime()).toBe(Date.UTC(2026, 9, 25, 0, m - 120));
    }
    expect(oraLocale('2026-10-25', 1 * 60 + 59, fusoRoma).tipo).toBe('normale');
    expect(oraLocale('2026-10-25', 3 * 60, fusoRoma).tipo).toBe('normale');
    expect(utc(istanteLocale('2026-10-25', 3 * 60, fusoRoma))).toBe('02:00');
  });

  it('alba e tramonto nei giorni del cambio: ora dell’orologio, non minuti passati dalla mezzanotte', () => {
    const roma = [41 + 54 / 60, 12 + 29 / 60] as const;
    const prima = albaTramonto('2026-03-28', ...roma, fusoRoma);
    const cambio = albaTramonto('2026-03-29', ...roma, fusoRoma);
    // Dal 28 al 29 marzo l'alba si sposta di circa un'ora avanti sull'orologio (meno 2 minuti).
    expect((cambio.alba ?? 0) - (prima.alba ?? 0)).toBeGreaterThan(55);
    expect((cambio.alba ?? 0) - (prima.alba ?? 0)).toBeLessThan(62);
    const fine = albaTramonto('2026-10-25', ...roma, fusoRoma);
    const primaFine = albaTramonto('2026-10-24', ...roma, fusoRoma);
    expect((primaFine.tramonto ?? 0) - (fine.tramonto ?? 0)).toBeGreaterThan(58);
    expect((primaFine.tramonto ?? 0) - (fine.tramonto ?? 0)).toBeLessThan(64);
  });
});
