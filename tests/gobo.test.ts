import { HalfFloatType, ShaderLib, Vector3, type WebGLProgramParametersWithUniforms } from 'three';
import { describe, expect, it } from 'vitest';
import {
  applicaGobo,
  creaUniformiGobo,
  matriceGobo,
  texturaGobo,
} from '../src/render/goboParalume.ts';
import { spettroCorpoNero, bandeUniformi, N_BANDE } from '../src/physics/spettro.ts';
import {
  distribuzioneDaFascio,
  distribuzioneIsotropa,
  type Vec3,
} from '../src/physics/distribuzione.ts';
import {
  simulaParalume,
  type MaterialeParete,
  type SorgenteParalume,
  type TriangoloParalume,
} from '../src/physics/paralume.ts';
import {
  angoloSolidoTexel,
  direzioneTexel,
  mappaTrasmissione,
  mediaSfera,
  N_FACCE,
  filtroRgbMappa,
  texelDaDirezione,
} from '../src/physics/gobo.ts';

const LATO = 16;

const sorgente = (campi: Partial<SorgenteParalume> = {}): SorgenteParalume => ({
  flussoLm: 1000,
  spettro: spettroCorpoNero(3000),
  posizioneMm: [0, 0, 0],
  distribuzione: distribuzioneIsotropa,
  ...campi,
});

const materiale = (n: number, alpha: number, riflettanzaInfinita = 0): MaterialeParete => ({
  indiceRifrazione: n,
  alphaPerMm: bandeUniformi(alpha),
  riflettanzaInfinita: bandeUniformi(riflettanzaInfinita),
});

const triangoli = (
  facce: [Vec3, Vec3, Vec3][],
  campi: Partial<TriangoloParalume> = {},
): TriangoloParalume[] =>
  facce.map(([a, b, c]) => ({ a, b, c, aperto: false, spessoreMm: 1.6, materiale: 0, ...campi }));

/** Cubo chiuso di semilato h centrato nell'origine, ogni faccia divisa in n × n quadrati. */
function cubo(h: number, n: number): [Vec3, Vec3, Vec3][] {
  const facce: [Vec3, Vec3, Vec3][] = [];
  // Per ogni asse e verso: due assi del piano, scelti perché u × v punti verso l'esterno.
  const assi: [number, number, number, number][] = [
    [0, 1, 1, 2],
    [0, -1, 2, 1],
    [1, 1, 2, 0],
    [1, -1, 0, 2],
    [2, 1, 0, 1],
    [2, -1, 1, 0],
  ];
  for (const [asse, verso, iu, iv] of assi) {
    const p = (u: number, v: number): Vec3 => {
      const q = [0, 0, 0];
      q[asse] = verso * h;
      q[iu] = -h + (2 * h * u) / n;
      q[iv] = -h + (2 * h * v) / n;
      return q as unknown as Vec3;
    };
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) {
        facce.push([p(i, j), p(i + 1, j), p(i + 1, j + 1)]);
        facce.push([p(i, j), p(i + 1, j + 1), p(i, j + 1)]);
      }
    }
  }
  return facce;
}

/** Cilindro aperto sopra e sotto, asse z, centrato nell'origine. */
function cilindro(raggio: number, altezza: number, segmenti: number, anelli: number) {
  const punto = (i: number, j: number): Vec3 => [
    raggio * Math.cos((2 * Math.PI * i) / segmenti),
    raggio * Math.sin((2 * Math.PI * i) / segmenti),
    -altezza / 2 + (altezza * j) / anelli,
  ];
  const facce: [Vec3, Vec3, Vec3][] = [];
  for (let i = 0; i < segmenti; i++) {
    for (let j = 0; j < anelli; j++) {
      facce.push([punto(i, j), punto(i + 1, j), punto(i + 1, j + 1)]);
      facce.push([punto(i, j), punto(i + 1, j + 1), punto(i, j + 1)]);
    }
  }
  return facce;
}

/** Valore della mappa nella direzione d, banda b. */
function valore(bande: Float32Array, d: Vec3, b = 0): number {
  const { faccia, colonna, riga } = texelDaDirezione(d, LATO);
  return bande[((faccia * LATO + riga) * LATO + colonna) * N_BANDE + b] ?? NaN;
}

describe('cubemap: facce e texel', () => {
  it('i centri delle facce seguono la convenzione WebGL (+X, −X, +Y, −Y, +Z, −Z)', () => {
    const attese: Vec3[] = [
      [1, 0, 0],
      [-1, 0, 0],
      [0, 1, 0],
      [0, -1, 0],
      [0, 0, 1],
      [0, 0, -1],
    ];
    // Lato pari: il centro della faccia cade tra quattro texel; con lato 1 è il texel unico.
    attese.forEach((v, f) => {
      const d = direzioneTexel(f, 0, 0, 1);
      expect(d[0]).toBeCloseTo(v[0], 12);
      expect(d[1]).toBeCloseTo(v[1], 12);
      expect(d[2]).toBeCloseTo(v[2], 12);
    });
    // Su +X la colonna cresce verso −z e la riga verso −y (s = −z, t = −y).
    const d = direzioneTexel(0, LATO - 1, LATO - 1, LATO);
    expect(d[2]).toBeLessThan(0);
    expect(d[1]).toBeLessThan(0);
  });

  it('direzione del texel e texel della direzione sono l’una l’inversa dell’altra', () => {
    for (let f = 0; f < N_FACCE; f++) {
      for (let r = 0; r < LATO; r++) {
        for (let c = 0; c < LATO; c++) {
          expect(texelDaDirezione(direzioneTexel(f, c, r, LATO), LATO)).toEqual({
            faccia: f,
            colonna: c,
            riga: r,
          });
        }
      }
    }
  });

  it('gli angoli solidi dei texel sommano a 4π', () => {
    let somma = 0;
    for (let r = 0; r < LATO; r++)
      for (let c = 0; c < LATO; c++) somma += angoloSolidoTexel(c, r, LATO);
    expect(somma * N_FACCE).toBeCloseTo(4 * Math.PI, 10);
  });
});

describe('cubemap di trasmissione del paralume', () => {
  it('paralume senza materiale (nessun triangolo pieno): tutto trasparente', () => {
    const vuota = mappaTrasmissione(sorgente(), [], [], LATO);
    expect(vuota.bande.length).toBe(N_FACCE * LATO * LATO * N_BANDE);
    for (const v of vuota.bande) expect(v).toBeCloseTo(1, 12);

    // Stesso risultato con la parete tutta forata (triangoli `aperto`).
    const forata = mappaTrasmissione(
      sorgente(),
      triangoli(cubo(50, 2), { aperto: true }),
      [materiale(1.459, 2)],
      LATO,
    );
    for (const v of forata.bande) expect(v).toBeCloseTo(1, 12);
  });

  it('materiale perfettamente trasparente (n = 1, α = 0): tutto trasparente', () => {
    const m = mappaTrasmissione(sorgente(), triangoli(cubo(50, 2)), [materiale(1, 0)], LATO);
    for (const v of m.bande) expect(v).toBeCloseTo(1, 9);
  });

  it('filtro colorato: 1 senza paralume, grigio con un materiale neutro, rosso con un filtro rosso', () => {
    const spettro = spettroCorpoNero(2700);
    const senza = filtroRgbMappa(mappaTrasmissione(sorgente(), [], [], LATO), spettro);
    for (const v of senza) expect(v).toBeCloseTo(1, 6);

    const neutro = mappaTrasmissione(
      sorgente(),
      triangoli(cubo(50, 2)),
      [materiale(1.459, 0.5)],
      LATO,
    );
    const grigio = filtroRgbMappa(neutro, spettro);
    for (let k = 0; k < grigio.length; k += 4) {
      // Materiale uguale in tutte le bande: i tre canali uguali alla trasmissione.
      expect(grigio[k + 1] ?? NaN).toBeCloseTo(grigio[k] ?? NaN, 6);
      expect(grigio[k + 2] ?? NaN).toBeCloseTo(grigio[k] ?? NaN, 6);
      expect(grigio[k] ?? NaN).toBeCloseTo(neutro.bande[(k / 4) * N_BANDE] ?? NaN, 6);
    }

    const rosso: MaterialeParete = {
      indiceRifrazione: 1.459,
      alphaPerMm: [3, 3, 2.5, 2, 1.2, 0.5, 0.3, 0.3],
      riflettanzaInfinita: bandeUniformi(0),
    };
    const filtro = filtroRgbMappa(
      mappaTrasmissione(sorgente(), triangoli(cubo(50, 2)), [rosso], LATO),
      spettro,
    );
    expect(filtro[0] ?? 0).toBeGreaterThan(3 * (filtro[2] ?? 0));
  });

  it('cubo chiuso, n = 1: Beer-Lambert lungo il percorso obliquo, texel per texel', () => {
    const alpha = 0.4;
    const spessore = 1.6;
    const m = mappaTrasmissione(sorgente(), triangoli(cubo(50, 3)), [materiale(1, alpha)], LATO);
    for (let f = 0; f < N_FACCE; f++) {
      for (let r = 0; r < LATO; r++) {
        for (let c = 0; c < LATO; c++) {
          const d = direzioneTexel(f, c, r, LATO);
          // Ogni faccia del cubo ha normale lungo un asse: cos θ = componente più grande.
          const cos = Math.max(...d.map(Math.abs));
          const atteso = Math.exp((-alpha * spessore) / cos);
          expect(valore(m.bande, d)).toBeCloseTo(atteso, 6); // Float32
        }
      }
    }
  });

  it('cilindro aperto: dalle bocche esce tutto, di lato la parete attenua e colora', () => {
    const rosso: MaterialeParete = {
      indiceRifrazione: 1.459,
      // Assorbe molto il blu (bande basse), poco il rosso (bande alte).
      alphaPerMm: [3, 3, 2.5, 2, 1.2, 0.5, 0.3, 0.3],
      riflettanzaInfinita: bandeUniformi(0),
    };
    const m = mappaTrasmissione(sorgente(), triangoli(cilindro(80, 160, 48, 6)), [rosso], LATO);
    const su = valore(m.bande, [0, 0, 1]);
    const lato = valore(m.bande, [1, 0, 0]);
    expect(su).toBeGreaterThanOrEqual(1);
    expect(lato).toBeLessThan(0.5);
    expect(valore(m.bande, [1, 0, 0], 7)).toBeGreaterThan(valore(m.bande, [1, 0, 0], 0));
  });

  it('energia: la media sulla sfera è il fattore di uscita del paralume', () => {
    const bianco = materiale(1.459, 0.6, 0.85);
    const casi: [SorgenteParalume, TriangoloParalume[]][] = [
      [sorgente(), triangoli(cilindro(80, 160, 48, 6))],
      [sorgente({ posizioneMm: [0, 0, 30] }), triangoli(cilindro(80, 160, 48, 6))],
      [sorgente(), triangoli(cubo(50, 3))],
      [
        sorgente({ distribuzione: distribuzioneDaFascio(120, [0, 0, -1]) }),
        triangoli(cilindro(80, 160, 48, 6)),
      ],
    ];
    for (const [s, t] of casi) {
      const attesi = simulaParalume(s, t, [bianco]).fattorePerBanda;
      const medie = mediaSfera(mappaTrasmissione(s, t, [bianco], 32));
      medie.forEach((media, b) => expect(media).toBeCloseTo(attesi[b] ?? NaN, 1));
      medie.forEach((media, b) =>
        expect(Math.abs(media - (attesi[b] ?? NaN)) / (attesi[b] ?? 1)).toBeLessThan(0.03),
      );
    }
  });

  it('lato non valido', () => {
    expect(() => mappaTrasmissione(sorgente(), [], [], 0)).toThrow(RangeError);
  });
});

describe('gobo nella scena', () => {
  it('lo shader standard di three.js riceve il gobo nel ciclo delle luci puntiformi', () => {
    const shader = {
      fragmentShader: ShaderLib.standard.fragmentShader,
      vertexShader: ShaderLib.standard.vertexShader,
      uniforms: {},
    } as unknown as WebGLProgramParametersWithUniforms;
    const uniformi = creaUniformiGobo();
    applicaGobo(shader, uniformi);
    expect(shader.fragmentShader).toContain('uniform samplerCube goboMappa;');
    expect(shader.fragmentShader).toContain(
      'directLight.color *= goboParalume( pointLight.position, geometryPosition );',
    );
    expect(shader.fragmentShader).not.toContain('#include <lights_fragment_begin>');
    // Gli stessi oggetti: cambiare la mappa non richiede di ricompilare.
    expect((shader.uniforms as Record<string, unknown>).goboMappa).toBe(uniformi.goboMappa);
  });

  it('dal mondo al paralume: la verticale diventa z, la rotazione della lampada si toglie', () => {
    const verso = (rotazioneDeg: number, v: [number, number, number]) =>
      new Vector3(...v).applyMatrix3(matriceGobo(rotazioneDeg)).toArray();
    const vicino = (a: number[], b: number[]) =>
      a.forEach((x, i) => expect(x).toBeCloseTo(b[i] ?? NaN, 12));
    vicino(verso(0, [0, 1, 0]), [0, 0, 1]);
    // inScena: paralume (0, 1, 0) → scena (0, 0, −1).
    vicino(verso(0, [0, 0, -1]), [0, 1, 0]);
    // Lampada ruotata di 90°: il suo asse x locale nel mondo è (0, 0, −1).
    vicino(verso(90, [0, 0, -1]), [1, 0, 0]);
    vicino(verso(90, [0, 1, 0]), [0, 0, 1]);
  });

  it('la texture ha sei facce half float della misura giusta', () => {
    const rgba = filtroRgbMappa(mappaTrasmissione(sorgente(), [], [], 4), spettroCorpoNero(3000));
    const cubo = texturaGobo(rgba, 4);
    expect(cubo.image).toHaveLength(N_FACCE);
    expect(cubo.type).toBe(HalfFloatType);
    expect(() => texturaGobo(rgba.subarray(4), 4)).toThrow(RangeError);
  });
});
