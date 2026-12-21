import { describe, expect, it } from 'vitest';
import { ALTEZZE_OCCHI, giudizioSera, SOGLIE_MELANOPICHE } from '../src/data/circadiano.ts';
import { distribuzioneIsotropa, type Vec3 } from '../src/physics/distribuzione.ts';
import {
  calcolaIlluminamento,
  mappaDaDistribuzione,
  type IngressoIlluminamento,
  type LuxOcchi,
} from '../src/physics/illuminamento.ts';
import {
  D65,
  ediMelanopico,
  ediOcchi,
  rapportoMelanopico,
  S_MEL,
} from '../src/physics/melanopico.ts';
import { LAMBDA_NM, N_BANDE, spettroCorpoNero } from '../src/physics/spettro.ts';

describe('tabelle CIE (src/physics/data)', () => {
  it('s_mel ha 81 valori, massimo 1 a 490 nm; D65 vale 100 a 560 nm', () => {
    expect(S_MEL).toHaveLength(LAMBDA_NM.length);
    const massimo = Math.max(...S_MEL);
    expect(massimo).toBe(1);
    expect(LAMBDA_NM[S_MEL.indexOf(massimo)]).toBe(490);
    expect(D65[LAMBDA_NM.indexOf(560)]).toBe(100);
  });
});

describe('rapporto melanopico (melanopic DER, CIE S 026)', () => {
  it('D65 vale 1 per definizione e la scala dello spettro non conta', () => {
    expect(rapportoMelanopico(D65)).toBeCloseTo(1, 12);
    expect(rapportoMelanopico(D65.map((v) => v * 7))).toBeCloseTo(1, 12);
  });

  // Esposito e Houser 2022 (sourceId: esposito-houser-2022-cct-melanopica): corpo nero a 3500 K,
  // melanopic DER 0,62; con 300 lx, melanopic EDI 186 lx. Valori con due e tre cifre: tolleranza
  // di mezza unità sull'ultima cifra.
  it('corpo nero a 3500 K: DER 0,62 e 300 lx → 186 lx di melanopic EDI, come la fonte', () => {
    const der = rapportoMelanopico(spettroCorpoNero(3500));
    expect(Math.abs(der - 0.62)).toBeLessThanOrEqual(0.005);
    expect(Math.abs(ediMelanopico(300, der) - 186)).toBeLessThanOrEqual(1.5);
  });

  it('nel corpo nero il DER cresce con la CCT e resta sotto D65 fino a 6500 K', () => {
    const cct = [2000, 2700, 3000, 3500, 4000, 5000, 6500];
    const der = cct.map((t) => rapportoMelanopico(spettroCorpoNero(t)));
    der.slice(1).forEach((d, i) => expect(d).toBeGreaterThan(der[i] ?? Infinity));
    expect(der.at(-1)).toBeLessThan(1);
    expect(der.at(-1)).toBeGreaterThan(0.95);
  });

  it('spettro senza luce visibile: 0, non NaN', () => {
    expect(rapportoMelanopico(LAMBDA_NM.map(() => 0))).toBe(0);
  });
});

describe('soglie e altezze (src/data/presets/circadiano.json)', () => {
  it('seduti 1,2 m, in piedi 1,6 m; sera al massimo 10 lx, giorno almeno 250 lx', () => {
    expect(ALTEZZE_OCCHI.map((a) => [a.id, a.altezzaM])).toEqual([
      ['seduti', 1.2],
      ['in_piedi', 1.6],
    ]);
    expect(SOGLIE_MELANOPICHE.seraMassimoLx).toBe(10);
    expect(SOGLIE_MELANOPICHE.giornoMinimoLx).toBe(250);
  });

  it('giudizio della sera: soglia compresa', () => {
    expect(giudizioSera(3)).toBe('adatta_sera');
    expect(giudizioSera(10)).toBe('adatta_sera');
    expect(giudizioSera(10.01)).toBe('stimolante');
  });
});

describe('illuminamento verticale agli occhi (calcolaIlluminamento)', () => {
  const sorgente: Vec3 = [1.3, 1.1, 1.6];
  const ingresso: IngressoIlluminamento = {
    misure: { larghezzaM: 4, profonditaM: 3, altezzaM: 2.7 },
    riflettanze: { pareti: 0, soffitto: 0, pavimento: 0 },
    aperture: [],
    sorgente: {
      posizioneM: sorgente,
      rotazioneDeg: 0,
      flussoLm: 1000,
      mappa: mappaDaDistribuzione(distribuzioneIsotropa, 4),
      quoteBande: new Array<number>(N_BANDE).fill(1 / N_BANDE),
    },
    altezzaPianoLavoroM: 0.75,
    passoGrigliaM: 0.25,
    latoCellaM: 0.25,
    altezzeOcchiM: [1.2, 1.6, 3],
  };
  const r = calcolaIlluminamento(ingresso);

  it('una griglia per quota dentro la stanza (3 m è sopra il soffitto)', () => {
    expect(r.occhi.map((o) => o.altezzaM)).toEqual([1.2, 1.6]);
    expect(calcolaIlluminamento({ ...ingresso, altezzeOcchiM: undefined }).occhi).toEqual([]);
  });

  it('stanza nera e sorgente isotropa: guardando verso la lampada, E = Φ/4π · h / d³', () => {
    const o = r.occhi[0] as LuxOcchi;
    for (const [iu, iv] of [
      [0, 0],
      [10, 3],
      [15, 11],
    ] as const) {
      const u = ((iu + 0.5) * o.lunghezzaUM) / o.nU;
      const v = ((iv + 0.5) * o.lunghezzaVM) / o.nV;
      const h = Math.hypot(sorgente[0] - u, sorgente[1] - v);
      const d = Math.hypot(h, sorgente[2] - o.altezzaM);
      const atteso = ((1000 / (4 * Math.PI)) * h) / d ** 3;
      expect(o.luxLampada[iv * o.nU + iu]).toBeCloseTo(atteso, 3);
    }
    expect(o.luxGiorno).toBeNull();
  });

  it('melanopic EDI: lampada × DER, giorno come D65, punti esclusi saltati', () => {
    const o: LuxOcchi = {
      altezzaM: 1.2,
      nU: 3,
      nV: 1,
      lunghezzaUM: 3,
      lunghezzaVM: 1,
      luxLampada: Float32Array.from([10, 20, 1000]),
      luxGiorno: Float32Array.from([100, 0, 0]),
      escluso: Uint8Array.from([0, 0, 1]),
    };
    const e = ediOcchi(o, 0.5);
    expect(e?.medioLx).toBeCloseTo((5 + 100 + 10) / 2, 6);
    expect(e?.massimoLx).toBeCloseTo(105, 6);
    expect(e?.luxMedi).toBeCloseTo(65, 6);
    expect(ediOcchi({ ...o, escluso: Uint8Array.from([1, 1, 1]) }, 0.5)).toBeNull();
  });
});
