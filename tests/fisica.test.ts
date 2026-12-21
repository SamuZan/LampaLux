import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { leggiIes } from '../src/import/ies.ts';
import { C2_M_K, KCD_LM_W } from '../src/physics/constants.ts';
import {
  coloreSchermo,
  cromaticita,
  efficaciaRadiazioneLmW,
  quotaLumenPerBanda,
  spettroColoreLed,
  spettroLampadina,
  temperaturaColore,
  xyzDaSpettro,
} from '../src/physics/colore.ts';
import {
  distribuzioneDaFascio,
  distribuzioneDaFotometria,
  distribuzioneIsotropa,
  illuminamentoPuntiformeLux,
  type Distribuzione,
  type Vec3,
} from '../src/physics/distribuzione.ts';
import { vLambda } from '../src/physics/osservatore.ts';
import {
  angoloSolidoTriangolo,
  areaBocche,
  frazioneAperta,
  simulaParalume,
  type MaterialeParete,
  type SorgenteParalume,
  type TriangoloParalume,
} from '../src/physics/paralume.ts';
import {
  bilancioParete,
  bilancioPareteDiffusa,
  corpoKubelkaMunk,
  cosRifrazione,
  riflettanzaFresnel,
} from '../src/physics/parete.ts';
import {
  bandeUniformi,
  LAMBDA_NM,
  N_BANDE,
  N_CAMPIONI,
  spettroCorpoNero,
} from '../src/physics/spettro.ts';

/**
 * Fisica della lampada (src/physics, SPECIFICA «Modello fisico», docs/fisica.md): ogni test
 * confronta il codice con un risultato analitico o con una legge di conservazione.
 */

const RAD = Math.PI / 180;

/** Elemento di un array che il test sa esistere (errore chiaro se manca). */
function el<T>(valori: readonly T[], i: number): T {
  const v = valori[i];
  if (v === undefined) throw new Error(`indice ${i} fuori dall'array`);
  return v;
}

// ── Geometrie di prova ─────────────────────────────────────────────────────────────────────

const normalizza = ([x, y, z]: Vec3): Vec3 => {
  const l = Math.hypot(x, y, z);
  return [x / l, y / l, z / l];
};

/** Sfera di raggio r centrata nell'origine: icosaedro suddiviso `livelli` volte (20·4ⁿ triangoli). */
function sfera(raggio: number, livelli: number): [Vec3, Vec3, Vec3][] {
  const t = (1 + Math.sqrt(5)) / 2;
  const v: Vec3[] = [
    [-1, t, 0],
    [1, t, 0],
    [-1, -t, 0],
    [1, -t, 0],
    [0, -1, t],
    [0, 1, t],
    [0, -1, -t],
    [0, 1, -t],
    [t, 0, -1],
    [t, 0, 1],
    [-t, 0, -1],
    [-t, 0, 1],
  ].map((p) => normalizza(p as unknown as Vec3));
  const indici = [
    [0, 11, 5],
    [0, 5, 1],
    [0, 1, 7],
    [0, 7, 10],
    [0, 10, 11],
    [1, 5, 9],
    [5, 11, 4],
    [11, 10, 2],
    [10, 7, 6],
    [7, 1, 8],
    [3, 9, 4],
    [3, 4, 2],
    [3, 2, 6],
    [3, 6, 8],
    [3, 8, 9],
    [4, 9, 5],
    [2, 4, 11],
    [6, 2, 10],
    [8, 6, 7],
    [9, 8, 1],
  ];
  let facce = indici.map(
    ([a = 0, b = 0, c = 0]) => [el(v, a), el(v, b), el(v, c)] as [Vec3, Vec3, Vec3],
  );
  const medio = (p: Vec3, q: Vec3) => normalizza([p[0] + q[0], p[1] + q[1], p[2] + q[2]]);
  for (let k = 0; k < livelli; k++) {
    facce = facce.flatMap(([a, b, c]) => {
      const ab = medio(a, b);
      const bc = medio(b, c);
      const ca = medio(c, a);
      return [
        [a, ab, ca],
        [b, bc, ab],
        [c, ca, bc],
        [ab, bc, ca],
      ] as [Vec3, Vec3, Vec3][];
    });
  }
  const scala = ([x, y, z]: Vec3): Vec3 => [x * raggio, y * raggio, z * raggio];
  return facce.map(([a, b, c]) => [scala(a), scala(b), scala(c)] as [Vec3, Vec3, Vec3]);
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

const triangoli = (
  facce: [Vec3, Vec3, Vec3][],
  campi: Partial<TriangoloParalume> = {},
): TriangoloParalume[] =>
  facce.map(([a, b, c]) => ({ a, b, c, aperto: false, spessoreMm: 1.6, materiale: 0, ...campi }));

const materiale = (n: number, alpha: number, riflettanzaInfinita = 0): MaterialeParete => ({
  indiceRifrazione: n,
  alphaPerMm: bandeUniformi(alpha),
  riflettanzaInfinita: bandeUniformi(riflettanzaInfinita),
});

const sorgente = (campi: Partial<SorgenteParalume> = {}): SorgenteParalume => ({
  flussoLm: 1000,
  spettro: spettroCorpoNero(3000),
  posizioneMm: [0, 0, 0],
  distribuzione: distribuzioneIsotropa,
  ...campi,
});

/** Generatore pseudo-casuale ripetibile (mulberry32). */
function casuale(seme: number) {
  let s = seme >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Integrale di una distribuzione su tutta la sfera (deve valere 1). */
function integraSfera(d: Distribuzione): number {
  const passi = 360;
  let s = 0;
  for (let i = 0; i < passi; i++) {
    const theta = ((i + 0.5) * Math.PI) / passi;
    for (let j = 0; j < 72; j++) {
      const phi = ((j + 0.5) * 2 * Math.PI) / 72;
      const dir: Vec3 = [
        Math.sin(theta) * Math.cos(phi),
        Math.sin(theta) * Math.sin(phi),
        Math.cos(theta),
      ];
      s += d(dir) * Math.sin(theta) * (Math.PI / passi) * ((2 * Math.PI) / 72);
    }
  }
  return s;
}

// ── Spettro e occhio ───────────────────────────────────────────────────────────────────────

describe('spettro della sorgente', () => {
  it('campiona il visibile da 380 a 780 nm ogni 5 nm', () => {
    expect(N_CAMPIONI).toBe(81);
    expect(LAMBDA_NM[0]).toBe(380);
    expect(LAMBDA_NM.at(-1)).toBe(780);
  });

  it('il corpo nero segue la legge di Planck (rapporto tra due lunghezze d’onda)', () => {
    const T = 2700;
    const s = spettroCorpoNero(T);
    const planck = (nm: number) => 1 / ((nm * 1e-9) ** 5 * Math.expm1(C2_M_K / (nm * 1e-9 * T)));
    const i450 = LAMBDA_NM.indexOf(450);
    const i650 = LAMBDA_NM.indexOf(650);
    expect(el(s, i450) / el(s, i650)).toBeCloseTo(planck(450) / planck(650), 10);
  });

  it('il picco del corpo nero segue la legge di Wien (λmax·T = c₂ / 4,965…)', () => {
    // x risolve (x − 5)·eˣ + 5 = 0: si trova con il metodo di Newton, senza costanti copiate.
    let x = 5;
    for (let k = 0; k < 20; k++) x -= ((x - 5) * Math.exp(x) + 5) / ((x - 4) * Math.exp(x));
    for (const T of [4500, 5500, 6500]) {
      const s = spettroCorpoNero(T);
      const atteso = (C2_M_K / x / T) * 1e9;
      const picco = el(LAMBDA_NM, s.indexOf(Math.max(...s)));
      expect(Math.abs(picco - atteso)).toBeLessThanOrEqual(2.5);
    }
  });

  it('una primaria LED ha il picco e la larghezza a metà altezza dichiarati', () => {
    const { spettro } = spettroColoreLed([0, 0, 1]);
    const massimo = Math.max(...spettro);
    expect(LAMBDA_NM[spettro.indexOf(massimo)]).toBe(450);
    // A ±10 nm dal picco (metà della larghezza di 20 nm) il valore è metà del massimo.
    expect(el(spettro, LAMBDA_NM.indexOf(440)) / massimo).toBeCloseTo(0.5, 2);
    expect(el(spettro, LAMBDA_NM.indexOf(460)) / massimo).toBeCloseTo(0.5, 2);
  });
});

describe('curva V(λ) e lumen', () => {
  it('V(λ) ha il massimo ≈ 1 attorno a 555 nm e quasi zero ai bordi del visibile', () => {
    let migliore = 380;
    for (let nm = 380; nm <= 780; nm += 0.5) if (vLambda(nm) > vLambda(migliore)) migliore = nm;
    expect(migliore).toBeGreaterThan(550);
    expect(migliore).toBeLessThan(560);
    expect(vLambda(555)).toBeCloseTo(1, 1);
    expect(vLambda(380)).toBeLessThan(0.001);
    expect(vLambda(780)).toBeLessThan(0.001);
  });

  it('luce monocromatica a 555 nm: 683 lm/W per V(555); qualunque altra luce ne dà meno', () => {
    const mono = LAMBDA_NM.map((nm) => (nm === 555 ? 1 : 0));
    expect(efficaciaRadiazioneLmW(mono)).toBeCloseTo(KCD_LM_W * vLambda(555), 9);
    expect(efficaciaRadiazioneLmW(spettroCorpoNero(6500))).toBeLessThan(KCD_LM_W);
    expect(efficaciaRadiazioneLmW(LAMBDA_NM.map(() => 0))).toBe(0);
  });

  it('le quote dei lumen per banda sommano a 1 e il blu conta poco', () => {
    const quote = quotaLumenPerBanda(spettroCorpoNero(4000));
    expect(quote).toHaveLength(N_BANDE);
    expect(quote.reduce((s, q) => s + q, 0)).toBeCloseTo(1, 12);
    expect(el(quote, 0)).toBeLessThan(0.01); // 380–430 nm
    expect(Math.max(...quote)).toBe(quote[3]); // 530–580 nm, dove l'occhio vede meglio
  });
});

describe('colore', () => {
  it('la CCT ritrova la temperatura del corpo nero e Δuv ≈ 0', () => {
    for (const T of [1800, 2700, 2856, 4000, 5000, 6504, 10000]) {
      const t = temperaturaColore(xyzDaSpettro(spettroCorpoNero(T)));
      expect(Math.abs(t.cctK - T) / T).toBeLessThan(1e-4);
      expect(Math.abs(t.duv)).toBeLessThan(1e-6);
    }
  });

  it('il bianco RGB dei LED ha la cromaticità del bianco sRGB (D65) e il 100% dei lumen', () => {
    const bianco = spettroColoreLed([1, 1, 1]);
    const { x, y } = cromaticita(xyzDaSpettro(bianco.spettro));
    expect(x).toBeCloseTo(0.3127, 3);
    expect(y).toBeCloseTo(0.329, 3);
    expect(bianco.frazioneLumen).toBeCloseTo(1, 6);
    expect(bianco.fuoriGamut).toBe(false);
  });

  it('i lumen di un colore coincidono con la stima sRGB dello step 3 (0,2126 R + …)', () => {
    expect(spettroColoreLed([1, 0, 0]).frazioneLumen).toBeCloseTo(0.2126, 3);
    expect(spettroColoreLed([0, 1, 0]).frazioneLumen).toBeCloseTo(0.7152, 3);
    expect(spettroColoreLed([0, 0, 1]).frazioneLumen).toBeCloseTo(0.0722, 3);
  });

  it('lo spettro della lampadina ha sempre luminanza Y = 1, anche mescolando bianco e colore', () => {
    for (const luce of [
      { cctK: 2700, coloreRgb: null, bianco: 0 },
      { cctK: 3000, coloreRgb: [0, 0, 1] as const, bianco: 0.3 },
      { cctK: null, coloreRgb: [1, 0.5, 0] as const, bianco: 0 },
    ]) {
      expect(xyzDaSpettro(spettroLampadina(luce)).Y).toBeCloseTo(1, 9);
    }
  });

  it('il riquadro di un corpo nero a 6500 K è quasi bianco, a 2000 K è arancione', () => {
    const canali = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
    const freddo = coloreSchermo(xyzDaSpettro(spettroCorpoNero(6500)));
    expect(Math.min(...canali(freddo.hex))).toBeGreaterThan(235);
    const [r, g, b] = canali(coloreSchermo(xyzDaSpettro(spettroCorpoNero(2000))).hex);
    expect(r).toBe(255);
    expect(g).toBeLessThan(200);
    expect(b).toBeLessThan(g ?? 0);
  });
});

// ── Parete ─────────────────────────────────────────────────────────────────────────────────

describe('parete: Fresnel e Beer-Lambert', () => {
  it('Fresnel a incidenza normale vale ((n − 1)/(n + 1))², a incidenza radente tende a 1', () => {
    expect(riflettanzaFresnel(1.5, 0)).toBeCloseTo(0.04, 12);
    expect(riflettanzaFresnel(1.459, 0)).toBeCloseTo((0.459 / 2.459) ** 2, 12);
    expect(riflettanzaFresnel(1.5, 89.9 * RAD)).toBeGreaterThan(0.98);
    expect(riflettanzaFresnel(1.5, 90 * RAD)).toBeCloseTo(1, 12);
    expect(riflettanzaFresnel(1, 40 * RAD)).toBe(0);
  });

  it('all’angolo di Brewster la componente p si annulla: R = Rs / 2', () => {
    const n = 1.5;
    const theta = Math.atan(n);
    const cosT = cosRifrazione(n, theta);
    const rs = (Math.cos(theta) - n * cosT) / (Math.cos(theta) + n * cosT);
    expect(riflettanzaFresnel(n, theta)).toBeCloseTo((rs * rs) / 2, 12);
  });

  it('a incidenza normale T = (1 − R)² · e^(−α·d)', () => {
    const n = 1.459;
    const R = riflettanzaFresnel(n, 0);
    const b = bilancioParete(n, 0.8, 1.6, 0);
    expect(b.trasmessa).toBeCloseTo((1 - R) ** 2 * Math.exp(-0.8 * 1.6), 12);
    expect(b.trasmessa + b.riflessa + b.assorbita).toBeCloseTo(1, 12);
  });

  it('di sbieco il percorso nel materiale si allunga di 1 / cos θₜ (legge di Snell)', () => {
    const n = 1.459;
    const theta = 50 * RAD;
    const R = riflettanzaFresnel(n, theta);
    const cosT = Math.sqrt(1 - (Math.sin(theta) / n) ** 2);
    const b = bilancioParete(n, 0.5, 2, theta);
    expect(b.trasmessa).toBeCloseTo((1 - R) ** 2 * Math.exp((-0.5 * 2) / cosT), 12);
  });

  it('senza materiale (n = 1, α = 0) passa tutto, anche la luce diffusa', () => {
    expect(bilancioParete(1, 0, 2, 30 * RAD).trasmessa).toBe(1);
    expect(bilancioPareteDiffusa(1, 0, 2).trasmessa).toBeCloseTo(1, 12);
  });

  it('per luce diffusa e n = 1 la trasmissione è 2·E₃(α·d) (integrale esponenziale)', () => {
    // E₃(τ) = ∫₀¹ μ e^(−τ/μ) dμ, calcolato qui con un passo molto più fine del codice.
    const tau = 0.7;
    let e3 = 0;
    const passi = 200000;
    for (let k = 0; k < passi; k++) {
      const mu = (k + 0.5) / passi;
      e3 += (mu * Math.exp(-tau / mu)) / passi;
    }
    expect(bilancioPareteDiffusa(1, 0.35, 2).trasmessa).toBeCloseTo(2 * e3, 4);
  });
});

// ── Sorgente e illuminamento ───────────────────────────────────────────────────────────────

describe('sorgente e illuminamento', () => {
  it('sorgente isotropa da 1000 lm a 2 m: E = Φ / (4π d²) ≈ 19,9 lux', () => {
    const intensita = 1000 * distribuzioneIsotropa([0, 0, -1]);
    expect(illuminamentoPuntiformeLux(intensita, 2)).toBeCloseTo(1000 / (4 * Math.PI * 4), 10);
    // Con la luce a 60° dalla normale l'illuminamento si dimezza (legge del coseno).
    expect(illuminamentoPuntiformeLux(intensita, 2, Math.cos(60 * RAD))).toBeCloseTo(
      1000 / (8 * Math.PI * 4),
      10,
    );
  });

  it('le distribuzioni integrano a 1 sulla sfera', () => {
    expect(integraSfera(distribuzioneIsotropa)).toBeCloseTo(1, 5);
    expect(integraSfera(distribuzioneDaFascio(36))).toBeCloseTo(1, 2);
    expect(integraSfera(distribuzioneDaFascio(120, [1, 0, 0]))).toBeCloseTo(1, 3);
    expect(integraSfera(distribuzioneDaFascio(200))).toBeCloseTo(1, 4);
    expect(integraSfera(distribuzioneDaFascio(300))).toBeCloseTo(1, 4);
  });

  it('ogni fascio ha metà intensità a metà dell’angolo, anche oltre i 180°', () => {
    for (const fascio of [40, 150, 200, 300]) {
      const d = distribuzioneDaFascio(fascio);
      const meta = (fascio / 2) * RAD;
      const bordo = d([Math.sin(meta), 0, -Math.cos(meta)]);
      expect(bordo / d([0, 0, -1])).toBeCloseTo(0.5, 10);
    }
    // Nessuna luce esattamente all'indietro, tranne la sorgente isotropa (360°).
    expect(distribuzioneDaFascio(40)([0, 0, 1])).toBe(0);
    expect(distribuzioneDaFascio(360)).toBe(distribuzioneIsotropa);
  });

  it('il fascio cambia con continuità: nessun salto a 180° né vicino a 360°', () => {
    for (const dir of [[0, 0, -1], [1, 0, 0], normalizza([1, 0, 1])] as Vec3[]) {
      const prima = distribuzioneDaFascio(179.999)(dir);
      const dopo = distribuzioneDaFascio(180.001)(dir);
      expect(dopo / prima).toBeCloseTo(1, 4);
      // Verso i 360° il lobo si appiattisce lentamente (p ∝ 1 / ln) fino a diventare isotropo.
      const scarto = (fascio: number) =>
        Math.abs(distribuzioneDaFascio(fascio)(dir) * 4 * Math.PI - 1);
      expect(scarto(359.999)).toBeLessThan(0.05);
      expect(scarto(359.999)).toBeLessThan(scarto(350));
    }
  });

  it('un file IES isotropo dà la stessa distribuzione della sorgente isotropa', () => {
    const testo = readFileSync(
      join(import.meta.dirname, 'fixtures', 'fotometria', 'isotropa-1000lm.ies'),
      'latin1',
    );
    const esito = leggiIes(testo);
    if (!esito.ok) throw new Error(esito.errore);
    const d = distribuzioneDaFotometria(esito.fotometria);
    for (const dir of [[0, 0, -1], [1, 0, 0], normalizza([1, 1, 1])] as Vec3[]) {
      expect(d(dir)).toBeCloseTo(1 / (4 * Math.PI), 3);
    }
  });
});

// ── Paralume ───────────────────────────────────────────────────────────────────────────────

describe('fori e angolo solido', () => {
  it('una sfera chiusa copre tutto l’angolo solido (4π)', () => {
    const totale = sfera(100, 3).reduce((s, [a, b, c]) => s + angoloSolidoTriangolo(a, b, c), 0);
    expect(totale).toBeCloseTo(4 * Math.PI, 9);
  });

  it('un ottante (triangolo sui tre assi) vale 4π / 8', () => {
    expect(angoloSolidoTriangolo([1, 0, 0], [0, 1, 0], [0, 0, 1])).toBeCloseTo(Math.PI / 2, 12);
  });

  it('cilindro aperto: la parete copre cos θc, con tan θc = r / (h/2)', () => {
    const r = 80;
    const h = 200;
    const tri = triangoli(cilindro(r, h, 256, 4));
    const parete = h / 2 / Math.hypot(h / 2, r);
    const f = frazioneAperta(sorgente(), tri);
    expect(f.angoloSolido).toBeCloseTo(1 - parete, 3);
    expect(f.flusso).toBeCloseTo(1 - parete, 3); // sorgente isotropa: stessa frazione
  });

  it('un faretto verso il basso dentro un cilindro esce quasi tutto dalla bocca', () => {
    const tri = triangoli(cilindro(80, 200, 128, 4));
    const f = frazioneAperta(sorgente({ distribuzione: distribuzioneDaFascio(30) }), tri);
    expect(f.flusso).toBeGreaterThan(0.95);
    // L'angolo solido aperto resta quello geometrico delle due bocche.
    expect(f.angoloSolido).toBeCloseTo(1 - 100 / Math.hypot(100, 80), 2);
  });

  it('metà dei triangoli forati: metà dell’angolo solido è aperta', () => {
    const tri = triangoli(sfera(100, 2)).map((t, i) => ({ ...t, aperto: i % 2 === 0 }));
    // Nell'icosaedro suddiviso i triangoli non sono tutti uguali: si confronta con la somma esatta.
    const aperti = tri
      .filter((t) => t.aperto)
      .reduce((s, t) => s + angoloSolidoTriangolo(t.a, t.b, t.c), 0);
    expect(frazioneAperta(sorgente(), tri).angoloSolido).toBeCloseTo(aperti / (4 * Math.PI), 9);
  });
});

describe('parete che diffonde: Kubelka-Munk', () => {
  it('coincide con la formula di Kubelka in K e S (a = (S + K)/S, b = √(a² − 1))', () => {
    for (const [K, S, d] of [
      [0.2, 3, 1],
      [1, 0.5, 2],
      [0.01, 8, 0.4],
    ] as const) {
      const a = (S + K) / S;
      const b = Math.sqrt(a * a - 1);
      const den = a * Math.sinh(b * S * d) + b * Math.cosh(b * S * d);
      // Parametri di Lampalux: α = b·S (attenuazione), R∞ = a − b.
      const km = corpoKubelkaMunk(b * S * d, a - b);
      expect(km.trasmessa).toBeCloseTo(b / den, 12);
      expect(km.riflessa).toBeCloseTo(Math.sinh(b * S * d) / den, 12);
    }
  });

  it('limiti: senza diffusione Beer-Lambert, spessore zero tutto passa, molto spesso R → R∞', () => {
    expect(corpoKubelkaMunk(1.3, 0)).toEqual({ trasmessa: Math.exp(-1.3), riflessa: 0 });
    expect(corpoKubelkaMunk(1.3, 1e-9).trasmessa).toBeCloseTo(Math.exp(-1.3), 6);
    expect(corpoKubelkaMunk(0, 0.8)).toEqual({ trasmessa: 1, riflessa: 0 });
    const spesso = corpoKubelkaMunk(1e4, 0.8);
    expect(spesso.riflessa).toBeCloseTo(0.8, 12);
    expect(spesso.trasmessa).toBe(0);
  });

  it('una parete bianca rimanda indietro molta luce, una che non diffonde quasi niente', () => {
    const bianca = bilancioParete(1.459, 0.25, 1.6, 0, 0.8);
    const limpida = bilancioParete(1.459, 0.25, 1.6, 0, 0);
    expect(bianca.riflessa).toBeGreaterThan(0.5);
    expect(limpida.riflessa).toBeLessThan(0.05);
    expect(bianca.assorbita).toBeLessThan(limpida.assorbita / 3);
  });
});

describe('bocche e aperture della cavità', () => {
  const segmenti = 64;
  /** Area di una bocca del cilindro di prova: poligono regolare inscritto nel cerchio. */
  const bocca = (segmenti / 2) * 80 ** 2 * Math.sin((2 * Math.PI) / segmenti);

  it('una sfera chiusa non ha bocche; un cilindro aperto ne ha due, con l’area dei poligoni', () => {
    expect(areaBocche(triangoli(sfera(100, 2)))).toBeCloseTo(0, 6);
    expect(areaBocche(triangoli(cilindro(80, 200, segmenti, 4)))).toBeCloseTo(2 * bocca, 6);
  });

  it('cilindro aperto: fₐ è la quota d’area delle bocche, non l’angolo solido', () => {
    const tri = triangoli(cilindro(80, 200, segmenti, 4));
    const parete = segmenti * 2 * 80 * Math.sin(Math.PI / segmenti) * 200;
    const r = simulaParalume(sorgente(), tri, [materiale(1.459, 0.5)]);
    expect(r.frazioneAperturaCavita).toBeCloseTo((2 * bocca) / (2 * bocca + parete), 9);
    expect(r.frazioneAperturaCavita).toBeGreaterThan(r.frazioneAngoloSolidoAperta);
  });

  it('una faccia tolta o marcata come foro dà lo stesso risultato (scatola chiusa)', () => {
    const v = (x: number, y: number, z: number): Vec3 => [x * 50, y * 50, z * 50];
    // Cubo di lato 100 mm centrato nell'origine, facce orientate in modo coerente.
    const quadrato = (p: Vec3, q: Vec3, r: Vec3, s: Vec3): [Vec3, Vec3, Vec3][] => [
      [p, q, r],
      [p, r, s],
    ];
    const facce = [
      quadrato(v(-1, -1, -1), v(-1, 1, -1), v(1, 1, -1), v(1, -1, -1)),
      quadrato(v(-1, -1, 1), v(1, -1, 1), v(1, 1, 1), v(-1, 1, 1)),
      quadrato(v(-1, -1, -1), v(1, -1, -1), v(1, -1, 1), v(-1, -1, 1)),
      quadrato(v(-1, 1, -1), v(-1, 1, 1), v(1, 1, 1), v(1, 1, -1)),
      quadrato(v(-1, -1, -1), v(-1, -1, 1), v(-1, 1, 1), v(-1, 1, -1)),
      quadrato(v(1, -1, -1), v(1, 1, -1), v(1, 1, 1), v(1, -1, 1)),
    ];
    const tutte = triangoli(facce.flat());
    const conForo = tutte.map((t, i) => (i >= 10 ? { ...t, aperto: true } : t));
    const senzaFaccia = tutte.slice(0, 10);
    const m = [materiale(1.459, 0.3, 0.7)];
    const a = simulaParalume(sorgente(), conForo, m);
    const b = simulaParalume(sorgente(), senzaFaccia, m);
    expect(a.frazioneAperturaCavita).toBeCloseTo(1 / 6, 12);
    expect(b.frazioneAperturaCavita).toBeCloseTo(1 / 6, 12);
    expect(b.flussoUscitaLm).toBeCloseTo(a.flussoUscitaLm, 9);
  });
});

describe('paralume: casi analitici', () => {
  it('paralume senza materiale (tutto aperto o nessun triangolo): esce il 100% del flusso', () => {
    for (const tri of [triangoli(sfera(100, 2), { aperto: true }), []]) {
      const r = simulaParalume(sorgente(), tri, [materiale(1.459, 1)]);
      expect(r.flussoUscitaLm).toBeCloseTo(1000, 9);
      expect(r.perdita).toBeCloseTo(0, 9);
    }
  });

  it('sfera chiusa senza riflessioni (n = 1): esce Φ · e^(−α·d) (Beer-Lambert)', () => {
    const alpha = 0.6;
    const d = 1.6;
    const r = simulaParalume(sorgente(), triangoli(sfera(100, 4), { spessoreMm: d }), [
      materiale(1, alpha),
    ]);
    expect(r.flussoUscitaLm / 1000).toBeCloseTo(Math.exp(-alpha * d), 3);
    expect(r.ripartizioneLm.daRimbalzi).toBeCloseTo(0, 9);
  });

  it('sfera chiusa con Fresnel: primo passaggio più cavità integrante, T₀ + ρ₀·T_d / (1 − ρ_d)', () => {
    const n = 1.459;
    const alpha = 0.4;
    const d = 1.2;
    const r = simulaParalume(sorgente(), triangoli(sfera(100, 4), { spessoreMm: d }), [
      materiale(n, alpha),
    ]);
    const primo = bilancioParete(n, alpha, d, 0);
    const diff = bilancioPareteDiffusa(n, alpha, d);
    const atteso = primo.trasmessa + (primo.riflessa * diff.trasmessa) / (1 - diff.riflessa);
    expect(r.flussoUscitaLm / 1000).toBeCloseTo(atteso, 3);
    expect(r.frazioneAngoloSolidoAperta).toBeCloseTo(0, 9);
  });

  it('sfera chiusa che diffonde: primo passaggio più cavità, T₀ + ρ₀·T_d / (1 − ρ_d)', () => {
    const [n, alpha, d, rInf] = [1.459, 0.25, 1.6, 0.8];
    const r = simulaParalume(sorgente(), triangoli(sfera(100, 4), { spessoreMm: d }), [
      materiale(n, alpha, rInf),
    ]);
    const primo = bilancioParete(n, alpha, d, 0, rInf);
    const diff = bilancioPareteDiffusa(n, alpha, d, rInf);
    const atteso = primo.trasmessa + (primo.riflessa * diff.trasmessa) / (1 - diff.riflessa);
    expect(r.flussoUscitaLm / 1000).toBeCloseTo(atteso, 3);
  });

  it('un paralume bianco coprente perde poca luce: i rimbalzi la riportano fuori', () => {
    const tri = triangoli(cilindro(80, 220, 64, 8));
    const bianco = simulaParalume(sorgente(), tri, [materiale(1.459, 0.25, 0.8)]);
    const senzaDiffusione = simulaParalume(sorgente(), tri, [materiale(1.459, 0.25, 0)]);
    expect(bianco.perdita).toBeLessThan(0.15);
    expect(bianco.ripartizioneLm.daRimbalzi).toBeGreaterThan(
      5 * senzaDiffusione.ripartizioneLm.daRimbalzi,
    );
  });

  it('i rimbalzi interni aggiungono luce: con le aperture ne esce di più che senza cavità', () => {
    const tri = triangoli(cilindro(80, 200, 64, 4));
    const r = simulaParalume(sorgente(), tri, [materiale(1.459, 0.5)]);
    expect(r.ripartizioneLm.daRimbalzi).toBeGreaterThan(0);
    const senzaCavita = r.ripartizioneLm.diretta + r.ripartizioneLm.trasmessa;
    expect(r.flussoUscitaLm).toBeGreaterThan(senzaCavita);
  });

  it('luminanza di una sfera chiusa: L = Φ·T / (π · 4π r²), uguale ovunque', () => {
    const raggioMm = 100;
    const r = simulaParalume(sorgente(), triangoli(sfera(raggioMm, 4)), [materiale(1, 0.3)]);
    const areaM2 = 4 * Math.PI * (raggioMm / 1000) ** 2;
    const atteso = (1000 * Math.exp(-0.3 * 1.6)) / (Math.PI * areaM2);
    expect(r.luminanzaMediaCdM2 / atteso).toBeCloseTo(1, 2);
    expect(r.luminanzaMassimaCdM2 / atteso).toBeLessThan(1.05);
  });

  it('un materiale grigio non cambia il colore, uno che assorbe il blu lo scalda', () => {
    const tri = triangoli(sfera(100, 2));
    const luce = sorgente({ spettro: spettroCorpoNero(4000) });
    const xyLuce = cromaticita(xyzDaSpettro(luce.spettro));
    const grigio = simulaParalume(luce, tri, [materiale(1.459, 1)]);
    expect(grigio.colore.cromaticita.x).toBeCloseTo(xyLuce.x, 9);
    expect(grigio.colore.cromaticita.y).toBeCloseTo(xyLuce.y, 9);
    const giallo: MaterialeParete = {
      indiceRifrazione: 1.459,
      alphaPerMm: [3, 3, 1, 0.3, 0.3, 0.3, 0.3, 0.3],
      riflettanzaInfinita: bandeUniformi(0),
    };
    const caldo = simulaParalume(luce, tri, [giallo]);
    expect(caldo.colore.temperatura.cctK).toBeLessThan(grigio.colore.temperatura.cctK - 300);
    // Il fattore della banda blu è più basso di quello della banda rossa.
    expect(el(caldo.fattorePerBanda, 0)).toBeLessThan(el(caldo.fattorePerBanda, 7));
  });

  it('senza flusso non esce nulla e non ci sono divisioni per zero', () => {
    const r = simulaParalume(sorgente({ flussoLm: 0 }), triangoli(sfera(100, 1)), [
      materiale(1.459, 1),
    ]);
    expect(r.flussoUscitaLm).toBe(0);
    expect(r.perdita).toBe(0);
    expect(Number.isFinite(r.luminanzaMediaCdM2)).toBe(true);
  });

  it('un materiale inesistente è un errore, non un risultato sbagliato', () => {
    expect(() =>
      simulaParalume(sorgente(), triangoli(sfera(100, 0), { materiale: 3 }), [materiale(1.459, 1)]),
    ).toThrow(RangeError);
  });
});

describe('conservazione dell’energia', () => {
  it('una parete non crea luce: trasmessa + riflessa + assorbita = 1, tutte ≥ 0', () => {
    const rnd = casuale(7);
    for (let k = 0; k < 2000; k++) {
      const n = 1 + rnd() * 1.5;
      const alpha = rnd() * 5;
      const d = rnd() * 5;
      const theta = rnd() * (Math.PI / 2);
      const rInf = rnd() < 0.3 ? 0 : rnd();
      for (const b of [
        bilancioParete(n, alpha, d, theta, rInf),
        bilancioPareteDiffusa(n, alpha, d, rInf),
      ]) {
        expect(b.trasmessa).toBeGreaterThanOrEqual(0);
        expect(b.riflessa).toBeGreaterThanOrEqual(0);
        expect(b.assorbita).toBeGreaterThanOrEqual(0);
        expect(b.trasmessa + b.riflessa + b.assorbita).toBeCloseTo(1, 12);
      }
    }
  });

  it('la luce in uscita dal paralume non supera mai quella in ingresso (200 paralumi casuali)', () => {
    const rnd = casuale(42);
    const forme = [sfera(90, 2), cilindro(70, 180, 24, 3), sfera(60, 1)];
    for (let k = 0; k < 200; k++) {
      const materiali = [0, 1, 2].map(() => ({
        indiceRifrazione: 1 + rnd() * 1.2,
        alphaPerMm: Array.from({ length: N_BANDE }, () => (rnd() < 0.2 ? 0 : rnd() * 4)),
        riflettanzaInfinita: Array.from({ length: N_BANDE }, () => (rnd() < 0.3 ? 0 : rnd())),
      }));
      const tri = el(forme, k % forme.length).map(([a, b, c]) => ({
        a,
        b,
        c,
        aperto: rnd() < 0.3,
        spessoreMm: 0.4 + rnd() * 3,
        materiale: Math.floor(rnd() * 3),
      }));
      const distribuzione =
        rnd() < 0.5
          ? distribuzioneIsotropa
          : distribuzioneDaFascio(
              10 + rnd() * 160,
              normalizza([rnd() - 0.5, rnd() - 0.5, rnd() - 0.5]),
            );
      const luce = sorgente({
        flussoLm: 100 + rnd() * 2000,
        spettro: spettroLampadina({
          cctK: 1800 + rnd() * 5000,
          coloreRgb: rnd() < 0.5 ? null : [rnd(), rnd(), rnd()],
          bianco: rnd(),
        }),
        posizioneMm: [(rnd() - 0.5) * 40, (rnd() - 0.5) * 40, (rnd() - 0.5) * 40],
        distribuzione,
      });
      const r = simulaParalume(luce, tri, materiali);
      expect(r.flussoUscitaLm).toBeLessThanOrEqual(r.flussoIngressoLm * (1 + 1e-12));
      for (const f of r.fattorePerBanda) {
        expect(f).toBeGreaterThanOrEqual(0);
        expect(f).toBeLessThanOrEqual(1 + 1e-12);
      }
      const { diretta, trasmessa, daRimbalzi, assorbita } = r.ripartizioneLm;
      expect(diretta + trasmessa + daRimbalzi + assorbita).toBeCloseTo(r.flussoIngressoLm, 6);
      expect(r.perdita).toBeGreaterThanOrEqual(-1e-12);
    }
  });
});
