import { ShaderLib, type WebGLProgramParametersWithUniforms } from 'three';
import { describe, expect, it } from 'vitest';
import {
  ESTINZIONE_SOLE_SERENO,
  ILLUMINAMENTO_SOLARE_COSTANTE_LX,
  TRASMISSIONE_VETRO_FLOAT_4MM,
} from '../src/physics/constants.ts';
import type { Vec3 } from '../src/physics/distribuzione.ts';
import { mappaOmbraSole } from '../src/physics/ombraSole.ts';
import type { MaterialeParete, TriangoloParalume } from '../src/physics/paralume.ts';
import { bilancioParete } from '../src/physics/parete.ts';
import {
  direzioneSoleStanza,
  illuminamentoSoleNormale,
  istanteLocale,
  lumenSoleEntranti,
  luxSoleDiretto,
  massaAria,
  passaggiSole,
  posizioneSole,
  trasmissioneVersoSole,
  type AperturaSole,
} from '../src/physics/sole.ts';
import { bandeUniformi, N_BANDE } from '../src/physics/spettro.ts';
import { trasmissioneVetro } from '../src/physics/vetro.ts';
import { calcolaOmbraSole } from '../src/render/clienteOmbraSole.ts';
import { apertureSole } from '../src/render/ingressoStanza.ts';
import {
  applicaSole,
  assiOmbraStanza,
  creaUniformiSole,
  impostaSole,
  versoSoleParalume,
} from '../src/render/luceSole.ts';
import {
  direzioneAzimut,
  pannelliOscurante,
  parteLiberaOscurante,
  type Apertura,
} from '../src/render/stanza.ts';
import { creaProgettoPredefinito } from '../src/store/predefiniti.ts';

/** Compito 6.1a: sole, luce diretta dalle aperture, ombra del paralume. docs/fisica.md, «Sole». */

const RAD = Math.PI / 180;

describe('posizione del sole (suncalc)', () => {
  // Roma come nel calcolatore NOAA (sourceId: noaa-gml-posizione-sole): 41°54′ N, 12°29′ E.
  const lat = 41 + 54 / 60;
  const lon = 12 + 29 / 60;

  it('Roma, 21 giugno 2026 a mezzogiorno solare (13:11 ora legale): altezza 71,54° (NOAA)', () => {
    const p = posizioneSole(new Date(Date.UTC(2026, 5, 21, 11, 11)), lat, lon);
    expect(Math.abs(p.altezzaDeg - 71.54)).toBeLessThan(0.1);
    expect(Math.abs(p.azimutDeg - 179.36)).toBeLessThan(0.5);
  });

  it('Roma, 21 dicembre 2026 a mezzogiorno solare (12:08): altezza 24,69° (NOAA)', () => {
    const p = posizioneSole(new Date(Date.UTC(2026, 11, 21, 11, 8)), lat, lon);
    expect(Math.abs(p.altezzaDeg - 24.69)).toBeLessThan(0.1);
    expect(Math.abs(p.azimutDeg - 179.96)).toBeLessThan(0.5);
  });

  it('di notte il sole è sotto l’orizzonte', () => {
    expect(posizioneSole(new Date(Date.UTC(2026, 5, 21, 23, 0)), lat, lon).altezzaDeg).toBeLessThan(
      0,
    );
  });

  it('istante locale: data e minuti nell’ora del dispositivo', () => {
    const t = istanteLocale('2026-06-21', 13 * 60 + 11);
    expect([t.getFullYear(), t.getMonth(), t.getDate(), t.getHours(), t.getMinutes()]).toEqual([
      2026, 5, 21, 13, 11,
    ]);
    expect(() => istanteLocale('giugno', 0)).toThrow(RangeError);
  });
});

describe('direzione del sole nella stanza', () => {
  it('sole davanti alla parete frontale: esce da −y; allo zenit: +z', () => {
    const d = direzioneSoleStanza({ altezzaDeg: 30, azimutDeg: 180 }, 180);
    expect(d[0]).toBeCloseTo(0, 12);
    expect(d[1]).toBeCloseTo(-Math.cos(30 * RAD), 12);
    expect(d[2]).toBeCloseTo(0.5, 12);
    const z = direzioneSoleStanza({ altezzaDeg: 90, azimutDeg: 123 }, 40);
    expect(z[2]).toBeCloseTo(1, 12);
  });

  it('sul pavimento coincide con la bussola dello step 5 (direzioneAzimut)', () => {
    for (const [orientamento, azimut] of [
      [0, 0],
      [90, 0],
      [90, 180],
      [200, 75],
      [315, 260],
    ] as const) {
      const d = direzioneSoleStanza({ altezzaDeg: 0, azimutDeg: azimut }, orientamento);
      const b = direzioneAzimut(orientamento, azimut);
      expect(d[0]).toBeCloseTo(b[0], 12);
      expect(d[1]).toBeCloseTo(b[1], 12);
    }
    // Frontale verso est (−y): il sud, 90° più in senso orario, è −x.
    const sud = direzioneSoleStanza({ altezzaDeg: 0, azimutDeg: 180 }, 90);
    expect(sud[0]).toBeCloseTo(-1, 12);
  });
});

describe('illuminamento del sole con cielo sereno', () => {
  it('massa d’aria di Kasten e Young: circa 1 allo zenit, circa 38 all’orizzonte, 2 a 30°', () => {
    expect(massaAria(90)).toBeCloseTo(1, 3);
    expect(massaAria(0)).toBeGreaterThan(37);
    expect(massaAria(0)).toBeLessThan(39);
    expect(massaAria(30)).toBeCloseTo(1 / Math.sin(30 * RAD), 1);
    expect(massaAria(-5)).toBe(Infinity);
  });

  it('E = E0·e^(−K0·m): circa 108 000 lx col sole allo zenit; zero di notte e col cielo coperto', () => {
    const zenit = illuminamentoSoleNormale(90, 'sereno');
    expect(zenit).toBeCloseTo(
      ILLUMINAMENTO_SOLARE_COSTANTE_LX * Math.exp(-ESTINZIONE_SOLE_SERENO * massaAria(90)),
      6,
    );
    expect(zenit).toBeGreaterThan(105000);
    expect(zenit).toBeLessThan(110000);
    expect(illuminamentoSoleNormale(20, 'sereno')).toBeLessThan(zenit);
    expect(illuminamentoSoleNormale(60, 'coperto')).toBe(0);
    expect(illuminamentoSoleNormale(-1, 'sereno')).toBe(0);
  });
});

describe('trasmissione dei vetri', () => {
  it('vetro singolo a incidenza normale = 91% della fonte; senza vetro 1', () => {
    expect(trasmissioneVetro('singolo')).toBeCloseTo(TRASMISSIONE_VETRO_FLOAT_4MM, 12);
    expect(trasmissioneVetro('nessuno', 0.2)).toBe(1);
  });

  it('più lastre trasmettono meno; di sbieco meno; radente niente', () => {
    const s = trasmissioneVetro('singolo');
    const d = trasmissioneVetro('doppio');
    const t = trasmissioneVetro('triplo');
    expect(d).toBeLessThan(s);
    expect(t).toBeLessThan(d);
    expect(d).toBeGreaterThan(0.8);
    expect(t).toBeGreaterThan(0.7);
    expect(trasmissioneVetro('doppio', Math.cos(60 * RAD))).toBeLessThan(d);
    expect(trasmissioneVetro('singolo', 0)).toBeCloseTo(0, 12);
  });
});

describe('luce diretta del sole attraverso le aperture', () => {
  const misure = { larghezzaM: 4, profonditaM: 4, altezzaM: 3 };
  // Sole a 45° davanti alla parete frontale.
  const d: Vec3 = [0, -Math.SQRT1_2, Math.SQRT1_2];
  const finestra: AperturaSole = {
    id: 'f',
    parete: 'frontale',
    u0M: 1,
    u1M: 3,
    z0M: 0.5,
    z1M: 1.5,
    vetro: 'nessuno',
  };

  it('passa solo dalla parete che guarda il sole, con la trasmissione del vetro', () => {
    const [davanti, dietro] = passaggiSole(
      [
        { ...finestra, vetro: 'doppio' },
        { ...finestra, id: 'r', parete: 'posteriore' },
      ],
      d,
    );
    expect(davanti?.trasmissione).toBeCloseTo(trasmissioneVetro('doppio', Math.SQRT1_2), 12);
    expect(dietro?.trasmissione).toBe(0);
  });

  it('sul pavimento: macchia di sole dove il raggio esce dalla finestra, buio altrove', () => {
    const passaggi = passaggiSole([finestra], d);
    const su: Vec3 = [0, 0, 1];
    // Da (2, 1, 0) il raggio sale a 45° e incontra la parete frontale a z = 1: dentro la finestra.
    expect(luxSoleDiretto([2, 1, 0], su, d, 100000, passaggi, misure)).toBeCloseTo(
      100000 * Math.SQRT1_2,
      6,
    );
    // Da (2, 2, 0) arriva a z = 2: parete piena. Da (0.5, 1, 0) fuori dalla finestra di lato.
    expect(luxSoleDiretto([2, 2, 0], su, d, 100000, passaggi, misure)).toBe(0);
    expect(luxSoleDiretto([0.5, 1, 0], su, d, 100000, passaggi, misure)).toBe(0);
    // Una superficie rivolta dall'altra parte non riceve il sole.
    expect(luxSoleDiretto([2, 1, 0], [0, 1, 0], d, 100000, passaggi, misure)).toBe(0);
    // Dal soffitto il raggio non esce da una finestra.
    expect(trasmissioneVersoSole([2, 3.9, 2.9], d, passaggi, misure)).toBe(0);
  });

  it('energia: i lux sul pavimento integrati sull’area = lumen entrati dalla finestra', () => {
    const passaggi = passaggiSole([{ ...finestra, vetro: 'singolo' }], d);
    const passo = 0.005;
    let somma = 0;
    for (let x = passo / 2; x < misure.larghezzaM; x += passo) {
      for (let y = passo / 2; y < misure.profonditaM; y += passo) {
        somma += luxSoleDiretto([x, y, 0], [0, 0, 1], d, 90000, passaggi, misure) * passo * passo;
      }
    }
    const entrati = lumenSoleEntranti(passaggi, 90000);
    expect(entrati).toBeCloseTo(
      90000 * trasmissioneVetro('singolo', Math.SQRT1_2) * 2 * Math.SQRT1_2,
      6,
    );
    expect(Math.abs(somma / entrati - 1)).toBeLessThan(0.01);
  });
});

describe('aperture dal progetto', () => {
  const misure = { larghezzaM: 4, profonditaM: 5, altezzaM: 2.7 };
  const base: Apertura = {
    id: 'a',
    tipo: 'finestra',
    parete: 'frontale',
    posizioneM: 1,
    larghezzaM: 1.2,
    altezzaM: 1.4,
    altezzaDalPavimentoM: 0.9,
    vetro: 'doppio',
    oscurante: { tipo: 'nessuno', apertura: 1 },
    aperta: false,
  };
  const area = (r: { u0: number; u1: number; v0: number; v1: number }) =>
    (r.u1 - r.u0) * (r.v1 - r.v0);

  it('parte libera + parti dell’oscurante = tutta l’apertura', () => {
    for (const tipo of ['tenda', 'tapparella'] as const) {
      for (const apertura of [0, 0.3, 0.75, 1]) {
        const a = { ...base, oscurante: { tipo, apertura } };
        const libera = parteLiberaOscurante(a);
        const coperta = pannelliOscurante(a).reduce((s, r) => s + area(r), 0);
        expect((libera ? area(libera) : 0) + coperta).toBeCloseTo(1.2 * 1.4, 12);
        expect(libera ? area(libera) : 0).toBeCloseTo(1.2 * 1.4 * apertura, 12);
      }
    }
    // Tapparella: resta libera la parte bassa.
    expect(
      parteLiberaOscurante({ ...base, oscurante: { tipo: 'tapparella', apertura: 0.5 } }),
    ).toEqual({
      u0: 0,
      u1: 1.2,
      v0: 0,
      v1: 0.7,
    });
  });

  it('coordinate assolute, porte e oscuranti chiusi', () => {
    const [f] = apertureSole([{ ...base, oscurante: { tipo: 'tenda', apertura: 0.5 } }], misure);
    // Frontale: u vista dall'interno va da destra a sinistra (x = 4 − u).
    expect(f).toMatchObject({ parete: 'frontale', vetro: 'doppio', z0M: 0.9, z1M: 2.3 });
    expect(f?.u0M).toBeCloseTo(4 - 1 - 0.9, 12);
    expect(f?.u1M).toBeCloseTo(4 - 1 - 0.3, 12);
    const porta = { ...base, tipo: 'porta' as const, altezzaDalPavimentoM: 0, altezzaM: 2.1 };
    expect(apertureSole([{ ...porta, vetro: 'nessuno' }], misure)).toEqual([]);
    expect(apertureSole([{ ...porta, aperta: true }], misure)[0]?.vetro).toBe('nessuno');
    expect(apertureSole([{ ...porta, vetro: 'singolo' }], misure)[0]?.vetro).toBe('singolo');
    expect(
      apertureSole([{ ...base, oscurante: { tipo: 'tapparella', apertura: 0 } }], misure),
    ).toEqual([]);
  });
});

describe('ombra del paralume al sole', () => {
  const materiale = (alpha: number): MaterialeParete => ({
    indiceRifrazione: 1.5,
    alphaPerMm: bandeUniformi(alpha),
    riflettanzaInfinita: bandeUniformi(0),
  });
  const quad = (a: Vec3, b: Vec3, c: Vec3, e: Vec3, spessoreMm = 2): TriangoloParalume[] => [
    { a, b, c, aperto: false, spessoreMm, materiale: 0 },
    { a, b: c, c: e, aperto: false, spessoreMm, materiale: 0 },
  ];
  // Cubo di lato 100 mm centrato nell'origine: 12 triangoli.
  const h = 50;
  const cubo: TriangoloParalume[] = [
    ...quad([-h, -h, h], [h, -h, h], [h, h, h], [-h, h, h]),
    ...quad([-h, -h, -h], [-h, h, -h], [h, h, -h], [h, -h, -h]),
    ...quad([-h, -h, -h], [h, -h, -h], [h, -h, h], [-h, -h, h]),
    ...quad([-h, h, -h], [-h, h, h], [h, h, h], [h, h, -h]),
    ...quad([-h, -h, -h], [-h, -h, h], [-h, h, h], [-h, h, -h]),
    ...quad([h, -h, -h], [h, h, -h], [h, h, h], [h, -h, h]),
  ];

  it('sole dall’alto su un cubo: dentro l’impronta T(0)² (due pareti), fuori 1', () => {
    const lato = 64;
    const m = mappaOmbraSole(cubo, [materiale(0.3)], [0, 0, 1], [0, 0, 0], lato);
    const t0 = bilancioParete(1.5, 0.3, 2, 0, 0).trasmessa;
    let dentro = 0;
    let fuori = 0;
    for (let r = 0; r < lato; r++) {
      for (let c = 0; c < lato; c++) {
        const s = (((c + 0.5) / lato) * 2 - 1) * m.raggioMm;
        const t = (((r + 0.5) / lato) * 2 - 1) * m.raggioMm;
        const v = m.bande[(r * lato + c) * N_BANDE] ?? NaN;
        // Lontano dai bordi dell'impronta, per non dipendere dalla regola dei lati.
        if (Math.max(Math.abs(s), Math.abs(t)) < h - 1) {
          expect(v).toBeCloseTo(t0 * t0, 5);
          dentro++;
        } else if (Math.max(Math.abs(s), Math.abs(t)) > h + 1) {
          expect(v).toBe(1);
          fuori++;
        }
      }
    }
    expect(dentro).toBeGreaterThan(1000);
    expect(fuori).toBeGreaterThan(100);
    // Il semilato contiene il cubo visto dall'alto (diagonale 50√2 mm).
    expect(m.raggioMm).toBeGreaterThan(h * Math.SQRT2);
  });

  it('sole di sbieco su una lastra: trasmissione all’angolo vero; i fori lasciano passare tutto', () => {
    const lastra = quad([-h, -h, 0], [h, -h, 0], [h, h, 0], [-h, h, 0]);
    const d: Vec3 = [Math.sin(40 * RAD), 0, Math.cos(40 * RAD)];
    const lato = 32;
    const m = mappaOmbraSole(lastra, [materiale(0.5)], d, [0, 0, 0], lato);
    const centro = ((lato / 2) * lato + lato / 2) * N_BANDE;
    expect(m.bande[centro]).toBeCloseTo(bilancioParete(1.5, 0.5, 2, 40 * RAD, 0).trasmessa, 3);
    const forata = lastra.map((t) => ({ ...t, aperto: true }));
    expect(
      [...mappaOmbraSole(forata, [materiale(0.5)], d, [0, 0, 0], lato).bande].every((v) => v === 1),
    ).toBe(true);
  });

  it('dal progetto: senza materiale nessuna ombra (motivo), senza parete fisica neppure', () => {
    const p = creaProgettoPredefinito('prova');
    expect(
      calcolaOmbraSole({
        progetto: { materiale: { ...p.materiale, filamentId: null }, modelloImportato: false },
        dati: null,
        versoSole: [0, 0, 1],
        sorgenteMm: 100,
        lato: 8,
      }),
    ).toEqual({ ok: false, motivo: 'materiale' });
  });

  it('rotazione della lampada: dalla stanza al paralume e ritorno', () => {
    const v: Vec3 = [0.3, -0.5, 0.8];
    const p = versoSoleParalume(v, 37);
    const indietro = assiOmbraStanza(p, 37, 1000);
    indietro.forEach((x, i) => expect(x).toBeCloseTo(v[i] ?? NaN, 12));
    // +90°: la x del paralume diventa la y della stanza.
    const y = assiOmbraStanza([1, 0, 0], 90, 1000);
    expect(y[0]).toBeCloseTo(0, 12);
    expect(y[1]).toBeCloseTo(1, 12);
  });
});

describe('sole nello shader', () => {
  it('lo shader standard riceve il sole nel ciclo delle luci direzionali, anche dopo il gobo', () => {
    const shader = {
      fragmentShader: ShaderLib.standard.fragmentShader,
      vertexShader: ShaderLib.standard.vertexShader,
      uniforms: {},
    } as unknown as WebGLProgramParametersWithUniforms;
    const u = creaUniformiSole();
    applicaSole(shader, u);
    expect(shader.fragmentShader).toContain('uniform vec4 soleAperture[ SOLE_MAX_APERTURE ];');
    expect(shader.fragmentShader).toContain('directLight.color *= luceSole( geometryPosition );');
    expect((shader.uniforms as Record<string, unknown>).soleDirezione).toBe(u.soleDirezione);
  });

  it('le uniformi tengono solo le aperture da cui passa il sole', () => {
    const u = creaUniformiSole();
    const d: Vec3 = [0, -Math.SQRT1_2, Math.SQRT1_2];
    const base: AperturaSole = {
      id: 'f',
      parete: 'frontale',
      u0M: 1,
      u1M: 2,
      z0M: 1,
      z1M: 2,
      vetro: 'singolo',
    };
    impostaSole(u, {
      direzione: d,
      misure: { larghezzaM: 4, profonditaM: 4, altezzaM: 3 },
      origine: [-2, 0, 2],
      passaggi: passaggiSole([base, { ...base, id: 'p', parete: 'posteriore' }], d),
    });
    expect(u.soleAttivo.value).toBe(true);
    expect(u.soleNumeroAperture.value).toBe(1);
    expect(u.soleParete.value[0]).toBe(0);
    expect(u.soleTrasmissione.value[0]).toBeCloseTo(trasmissioneVetro('singolo', Math.SQRT1_2), 12);
    impostaSole(u, null);
    expect(u.soleAttivo.value).toBe(false);
  });
});
