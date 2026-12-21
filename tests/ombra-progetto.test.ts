import { afterEach, describe, expect, it, vi } from 'vitest';
import { dopoIlGesto } from '../src/app/fineGesto.ts';
import type { ScenaOmbra } from '../src/geometry/ombraInversa.ts';
import type { MappaTrasmissione } from '../src/physics/gobo.ts';
import { N_BANDE } from '../src/physics/spettro.ts';
import { creaProgettoPredefinito } from '../src/store/predefiniti.ts';
import {
  improntaOmbra,
  ingressoOmbra,
  lampadaSuParete,
  limitaOmbra,
  limitiDistanza,
  patternConOmbra,
  patternSenzaOmbra,
  posizioneADistanza,
  rettangoloOmbra,
  scenaOmbra,
  valutaDistanza,
  vistaNotturnaParete,
} from '../src/steps/ombraProgetto.ts';

/**
 * Compito 8.5b: funzioni dell'interfaccia di «Ricrea un'ombra» (src/steps/ombraProgetto.ts) e
 * ricalcolo alla fine del gesto (src/app/fineGesto.ts).
 */

const stanza = { larghezzaM: 4, profonditaM: 4, altezzaM: 2.7 };
const scena: ScenaOmbra = {
  stanza,
  centroLampadaM: [2, 2, 1.2],
  rotazioneDeg: 0,
  diametroLampadinaMm: 60,
};

/** Cubemap che lascia passare tutto: la vista della parete mostra solo cos θ / d². */
function mappaPiena(lato = 8): MappaTrasmissione {
  return { lato, bande: new Float32Array(6 * lato * lato * N_BANDE).fill(1) } as MappaTrasmissione;
}

describe('scena e ingresso del worker', () => {
  it('centro della lampadina come preparaLux: posizione + quota + metà paralume', () => {
    const p = creaProgettoPredefinito('Prova');
    const s = scenaOmbra(p, 300, null);
    expect(s.centroLampadaM[0]).toBeCloseTo(p.stanza.lampada.xM, 9);
    expect(s.centroLampadaM[1]).toBeCloseTo(p.stanza.lampada.yM, 9);
    expect(s.centroLampadaM[2]).toBeCloseTo(
      p.stanza.lampada.zM + 0.3 + p.paralume.altezzaMm / 2000,
      9,
    );
    expect(s.diametroLampadinaMm).toBeNull();
  });

  it("scelta e abbandono dell'ombra: pattern immagine, densità piena, una ripetizione", () => {
    const p = creaProgettoPredefinito('Prova');
    const con = patternConOmbra({ ...p.paralume.pattern, densitaBasso: 0.3 }, scena);
    expect(con.tipo).toBe('immagine');
    expect([con.densitaBasso, con.densitaAlto, con.parametri['ripetizioni']]).toEqual([1, 1, 1]);
    expect(con.ombra?.parete).toBe('posteriore');
    expect(con.ombra?.centroM.u).toBeCloseTo(2, 9);
    const senza = patternSenzaOmbra(
      { ...con, immagineDataUrl: 'data:image/png;base64,AA' },
      'esagoni',
    );
    expect(senza).toMatchObject({ tipo: 'esagoni', ombra: null, immagineDataUrl: null });
  });

  it("la maschera scritta nel pattern non cambia l'impronta (nessun ricalcolo in ciclo)", () => {
    const p = creaProgettoPredefinito('Prova');
    const paralume = { ...p.paralume, pattern: patternConOmbra(p.paralume.pattern, scena) };
    const prima = ingressoOmbra(paralume, scena);
    const dopo = ingressoOmbra(
      {
        ...paralume,
        pattern: { ...paralume.pattern, immagineDataUrl: 'data:image/png;base64,AA' },
      },
      scena,
    );
    expect(prima && dopo && improntaOmbra(prima) === improntaOmbra(dopo)).toBe(true);
    const spostata = ingressoOmbra(paralume, { ...scena, centroLampadaM: [2, 1.9, 1.2] });
    expect(prima && spostata && improntaOmbra(prima) !== improntaOmbra(spostata)).toBe(true);
    // Niente ombra, vase mode o modello importato: niente da calcolare.
    expect(ingressoOmbra(p.paralume, scena)).toBeNull();
    expect(
      ingressoOmbra({ ...paralume, parete: { ...paralume.parete, modalita: 'vase_mode' } }, scena),
    ).toBeNull();
  });
});

describe("posto iniziale dell'immagine", () => {
  it("con la lampada bassa l'immagine si alza fino a stare sopra il pavimento", () => {
    const p = creaProgettoPredefinito('Prova');
    const bassa = { ...scena, centroLampadaM: [2, 2, 0.12] as const };
    expect(patternConOmbra(p.paralume.pattern, bassa).ombra?.centroM.v).toBeCloseTo(0.5, 9);
    expect(patternConOmbra(p.paralume.pattern, scena).ombra?.centroM.v).toBeCloseTo(1.2, 9);
  });
});

describe('lampada e immagine sulla parete', () => {
  it('distanza e piede della perpendicolare su ogni parete', () => {
    expect(lampadaSuParete(scena, 'posteriore')).toEqual({ u: 2, v: 1.2, distanzaM: 2 });
    const s = { ...scena, centroLampadaM: [1, 3, 1] as const };
    expect(lampadaSuParete(s, 'posteriore').distanzaM).toBeCloseTo(1, 9);
    expect(lampadaSuParete(s, 'frontale').distanzaM).toBeCloseTo(3, 9);
    expect(lampadaSuParete(s, 'sinistra').distanzaM).toBeCloseTo(1, 9);
    expect(lampadaSuParete(s, 'destra').distanzaM).toBeCloseTo(3, 9);
    // La parete posteriore va da x = 0 (sinistra vista dall'interno) a x = 4.
    expect(lampadaSuParete(s, 'posteriore').u).toBeCloseTo(1, 9);
  });

  it('spostare la lampada a una distanza la muove solo lungo la perpendicolare', () => {
    const nuova = posizioneADistanza({ xM: 1, yM: 3 }, stanza, 'posteriore', 0.5);
    expect(nuova.xM).toBeCloseTo(1, 9);
    expect(nuova.yM).toBeCloseTo(3.5, 9);
    const destra = posizioneADistanza({ xM: 1, yM: 3 }, stanza, 'destra', 1.25);
    expect(destra.xM).toBeCloseTo(2.75, 9);
    expect(destra.yM).toBeCloseTo(3, 9);
    expect(limitiDistanza(stanza, 'posteriore', 0.1)).toEqual({ min: 0.1, max: 3.9 });
  });

  it("rettangolo con le proporzioni dell'immagine e limiti della parete", () => {
    expect(rettangoloOmbra({ centroM: { u: 2, v: 1.5 }, larghezzaM: 1 }, 0.5)).toEqual({
      sinistra: 1.5,
      alto: 1.75,
      larghezza: 1,
      altezza: 0.5,
    });
    expect(limitaOmbra({ centroM: { u: -1, v: 9 }, larghezzaM: 0.01 }, 4, 2.7)).toEqual({
      centroM: { u: 0, v: 2.7 },
      larghezzaM: 0.1,
    });
  });

  it('parete troppo vicina oltre 45° e troppo lontana sotto 12 fori in larghezza', () => {
    const lampada = { u: 2, v: 1.2, distanzaM: 2 };
    const r = rettangoloOmbra({ centroM: { u: 2, v: 1.2 }, larghezzaM: 1 }, 1);
    // Angolo: atan(√(0,5² + 0,5²) / 2) = 19,5°. Fori: 1000 mm × 80 / 2000 / 6 = 6,7.
    const lontano = valutaDistanza(lampada, r, { paralumeMm: 80, pareteMm: 2000 }, 6);
    expect(lontano.angoloMassimoDeg).toBeCloseTo((Math.atan(Math.SQRT1_2 / 2) * 180) / Math.PI, 6);
    expect(lontano.foriInLarghezza).toBeCloseTo((1000 * 80) / 2000 / 6, 9);
    expect(lontano).toMatchObject({ vicina: false, lontana: true });
    // Lampada a 0,3 m: atan(0,707 / 0,3) = 67°. Fori: 1000 × 80 / 300 / 6 = 44.
    const vicino = valutaDistanza(
      { ...lampada, distanzaM: 0.3 },
      r,
      { paralumeMm: 80, pareteMm: 300 },
      6,
    );
    expect(vicino).toMatchObject({ vicina: true, lontana: false });
    // Senza distanze dal worker non si giudica la lontananza.
    expect(valutaDistanza(lampada, r, { paralumeMm: null, pareteMm: null }, 6).lontana).toBe(false);
  });
});

describe('vista notturna della parete', () => {
  it('con un paralume che lascia passare tutto: massimo davanti alla lampada, cos θ / d²', () => {
    const vista = vistaNotturnaParete(mappaPiena(), scena, 'posteriore', 40);
    expect(vista.larghezza).toBe(40);
    expect(vista.altezza).toBe(27);
    const valore = (u: number, v: number) => {
      const x = Math.floor((u / 4) * vista.larghezza);
      const y = Math.floor(((2.7 - v) / 2.7) * vista.altezza);
      return vista.valori[y * vista.larghezza + x] ?? 0;
    };
    // Davanti alla lampada ~1 (massimo); a 2 m di lato cos³ = (2/√8)³ = 0,354 → 0,354^(1/2,2).
    expect(valore(2.05, 1.2)).toBeGreaterThan(0.99);
    expect(valore(0.05, 1.2)).toBeCloseTo(((2 / Math.hypot(1.95, 2)) ** 3) ** (1 / 2.2), 1);
    expect(valore(0.05, 1.2)).toBeCloseTo(valore(3.95, 1.2), 2);
  });
});

describe('ricalcolo alla fine del gesto', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('parte dopo la pausa e si annulla se arriva un nuovo cambiamento', () => {
    vi.useFakeTimers();
    const azione = vi.fn();
    const annulla = dopoIlGesto(azione, 400);
    vi.advanceTimersByTime(399);
    expect(azione).not.toHaveBeenCalled();
    annulla();
    vi.advanceTimersByTime(1000);
    expect(azione).not.toHaveBeenCalled();
    dopoIlGesto(azione, 400);
    vi.advanceTimersByTime(400);
    expect(azione).toHaveBeenCalledTimes(1);
  });
});
