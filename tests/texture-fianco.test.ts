import type { ManifoldToplevel } from 'manifold-3d';
import { beforeAll, describe, expect, it } from 'vitest';
import { PROFILO_PREDEFINITO } from '../src/data/stampante.ts';
import { verificaVarieta } from '../src/geometry/mesh.ts';
import { PASSO_TEXTURE } from '../src/geometry/pipeline.ts';
import { generaSupporto } from '../src/geometry/supporto/index.ts';
import { raggioFianco, type Fianco } from '../src/geometry/supporto/regoleBase.ts';
import { creaFianco, creaGiri } from '../src/geometry/texture/fianco.ts';
import { MARGINE_LISCIO_MM } from '../src/geometry/texture/rilievo.ts';
import type { TextureRisolta } from '../src/geometry/texture/sorgente.ts';
import type { ParametriLampada, ParteSupporto, Qualita } from '../src/geometry/tipi.ts';
import { creaProgettoPredefinito } from '../src/store/predefiniti.ts';
import {
  basePersonalizzataPredefinita,
  PIANTE_BASE,
  TEXTURE_BASE_PREDEFINITA,
  type BasePersonalizzata,
  type TextureBase,
} from '../src/store/schema.ts';
import { manifoldLocale } from './aiuti/calcolatoriLocali.ts';
import { limiteTempoMs } from './limiteTempo.ts';

/** Texture sul fianco della base personalizzata, che cambia raggio (compito 14.2b). */

const progetto = creaProgettoPredefinito('Prova');

const spigolo = (...punti: [number, number][]): Fianco => ({
  punti: punti.map(([h, r]) => ({ h, r })),
  raccordo: 'spigolo',
});
const DRITTO = spigolo([0, 1], [1, 1]);
const SVASATO = spigolo([0, 0.8], [1, 1]);
const GRADINI = spigolo([0, 1], [0.33, 1], [0.34, 0.8], [0.66, 0.8], [0.67, 0.6], [1, 0.6]);
const CUPOLA: Fianco = {
  punti: [
    { h: 0, r: 1 },
    { h: 0.5, r: 0.87 },
    { h: 0.8, r: 0.6 },
    { h: 1, r: 0.25 },
  ],
  raccordo: 'curva',
};
const LIBERA: Fianco = {
  punti: [
    { h: 0, r: 0.9 },
    { h: 0.3, r: 0.6 },
    { h: 0.7, r: 0.95 },
    { h: 1, r: 0.7 },
  ],
  raccordo: 'curva',
};
const FIANCHI = { svasato: SVASATO, gradini: GRADINI, cupola: CUPOLA };

const sintetica = (campiona: TextureRisolta['campiona']): TextureRisolta => ({
  campiona,
  aspetto: 1,
  dettaglio: 1,
});
const frazione = (x: number) => x - Math.floor(x);
const piena = sintetica(() => 1);
/** Riquadri dal bordo netto: pareti in ogni direzione, il caso peggiore per gli sbalzi. */
const scacchi = sintetica((u, v) => (frazione(u) < 0.5 === frazione(v) < 0.5 ? 1 : 0));

interface Scelte {
  tipo?: ParametriLampada['tipo'];
  base?: Partial<ParametriLampada['base']>;
  pianta?: Partial<BasePersonalizzata['pianta']>;
  uscitaCavoDeg?: number;
  texture?: Partial<TextureBase>;
  qualita?: Qualita;
}

let wasm: ManifoldToplevel;

function genera(
  fianco: Fianco,
  texture: TextureRisolta | null,
  { tipo = 'tavolo', base, pianta, uscitaCavoDeg = 0, qualita, texture: scelte }: Scelte = {},
) {
  const p = basePersonalizzataPredefinita();
  const lampada: ParametriLampada = {
    ...progetto.lampada,
    tipo,
    base: {
      ...progetto.lampada.base,
      altezzaMm: 40,
      modo: 'personalizzata',
      personalizzata: {
        pianta: { ...p.pianta, tipo: 'cerchio', ...pianta },
        fianco,
        uscitaCavoDeg,
      },
      ...base,
      texture: { ...TEXTURE_BASE_PREDEFINITA, profonditaMm: 1.5, ...scelte },
    },
  };
  const r = generaSupporto(
    wasm,
    lampada,
    progetto.paralume,
    qualita,
    PROFILO_PREDEFINITO,
    null,
    texture,
  );
  const parte = r.parti.find((x) => x.tipo === 'base' || x.tipo === 'zoccolo');
  if (!parte) throw new Error('Manca la base');
  return { ...r, parte };
}

const vertici = ({ posizioni }: ParteSupporto) =>
  Array.from({ length: posizioni.length / 3 }, (_, k) => ({
    x: posizioni[k * 3] ?? 0,
    y: posizioni[k * 3 + 1] ?? 0,
    z: posizioni[k * 3 + 2] ?? 0,
  }));

beforeAll(async () => {
  wasm = await manifoldLocale();
});

/** Una striscia del fianco dalla parte opposta all'uscita del cavo: (raggio, z). */
const striscia = (parte: ParteSupporto) =>
  vertici(parte)
    .filter(({ x, y }) => x < 0 && Math.abs(y) < 1.5)
    .map(({ x, y, z }) => ({ r: Math.hypot(x, y), z }));

/**
 * Distanza con segno dal fianco liscio di una pianta tonda, nel piano (raggio, z): positiva fuori.
 * Ricavata dai dati, non dalla mesh.
 */
function distanzaDalLiscio(fianco: Fianco, raggioMm: number, altezzaMm: number) {
  const n = 2000;
  const nodi = Array.from({ length: n + 1 }, (_, i) => ({
    r: raggioFianco(fianco, i / n) * raggioMm,
    z: (i / n) * altezzaMm,
  }));
  return (r: number, z: number) => {
    let minima = Infinity;
    for (let i = 0; i < n; i++) {
      const [a, b] = [nodi[i], nodi[i + 1]];
      if (!a || !b) continue;
      const [dr, dz] = [b.r - a.r, b.z - a.z];
      const t = Math.min(1, Math.max(0, ((r - a.r) * dr + (z - a.z) * dz) / (dr * dr + dz * dz)));
      minima = Math.min(minima, Math.hypot(r - a.r - t * dr, z - a.z - t * dz));
    }
    return r >= raggioFianco(fianco, z / altezzaMm) * raggioMm ? minima : -minima;
  };
}

describe('giri della mesh lungo il fianco', () => {
  it('fianco dritto: bordi, margini e passo costante', () => {
    const { quote, scale, pesi } = creaGiri(
      creaFianco(
        [
          { z: 0, k: 1 },
          { z: 20, k: 1 },
        ],
        90,
        false,
      ),
      2,
    );
    expect(quote).toEqual([0, 1, 3, 5, 7, 9, 11, 13, 15, 17, 19, 20]);
    expect(new Set(scale)).toEqual(new Set([1]));
    expect(new Set(pesi)).toEqual(new Set([1]));
  });

  it('inclinato: il passo si misura lungo il fianco e gli spigoli restano', () => {
    // 30 mm in alto e 40 in fuori: 50 mm di fianco.
    const nodi = [
      { z: 0, k: 1 },
      { z: 30, k: 0.6 },
      { z: 60, k: 0.6 },
    ];
    const fianco = creaFianco(nodi, 100, true);
    expect(fianco.lunghezzaMm).toBeCloseTo(80, 9);
    const { quote, lungo } = creaGiri(fianco, 1);
    expect(quote).toContain(30);
    for (let i = 1; i < lungo.length; i++)
      expect((lungo[i] ?? 0) - (lungo[i - 1] ?? 0)).toBeLessThanOrEqual(
        // Il margine liscio è un tratto solo.
        i === 1 || i === lungo.length - 1 ? 5 / 3 + 1e-9 : 1 + 1e-9,
      );
  });

  it('su un gradino il peso va a zero, piano piano ai due lati', () => {
    const nodi = GRADINI.punti.map(({ h, r }) => ({ z: h * 40, k: r }));
    const { quote, pesi } = creaGiri(creaFianco(nodi, 90, true), 0.5);
    quote.forEach((z, i) => {
      if (z >= 0.33 * 40 && z <= 0.34 * 40) expect(pesi[i]).toBe(0);
      if (z > 3 && z < 10) expect(pesi[i]).toBe(1);
      if (i > 1 && i < quote.length - 1)
        expect(Math.abs((pesi[i] ?? 0) - (pesi[i - 1] ?? 0))).toBeLessThan(0.3);
    });
  });
});

describe('rilievo su un fianco che cambia raggio', () => {
  it('fianco dritto = base standard con la stessa texture', () => {
    const { parte, texture } = genera(DRITTO, scacchi);
    const base = {
      ...progetto.lampada.base,
      altezzaMm: 40,
      texture: { ...TEXTURE_BASE_PREDEFINITA, profonditaMm: 1.5 },
    };
    const lampada = { ...progetto.lampada, tipo: 'tavolo' as const, base };
    const standard = generaSupporto(
      wasm,
      lampada,
      progetto.paralume,
      'anteprima',
      PROFILO_PREDEFINITO,
      null,
      scacchi,
    );
    expect(texture?.ripetizioni).toBe(standard.texture?.ripetizioni);
    expect(texture?.larghezzaMm).toBeCloseTo(standard.texture?.larghezzaMm ?? 0, 6);
    expect(parte.volumeMm3 / (standard.parti[0]?.volumeMm3 ?? 0)).toBeCloseTo(1, 5);
  });

  it.each(Object.entries(FIANCHI))(
    '%s: sporge della profondità, misurata lungo la normale, e mai di più',
    (_nome, fianco) => {
      for (const profonditaMm of [0.6, 2]) {
        const { parte, diametroBaseMm } = genera(fianco, piena, {
          texture: { profonditaMm },
          qualita: 'stampa',
        });
        const raggio = (diametroBaseMm ?? 0) / 2;
        const distanza = distanzaDalLiscio(fianco, raggio, 40);
        let massima = 0;
        for (const { r, z } of striscia(parte)) {
          const d = distanza(r, z);
          massima = Math.max(massima, d);
          if (z <= MARGINE_LISCIO_MM || z >= 40 - MARGINE_LISCIO_MM) expect(d).toBeLessThan(0.02);
        }
        expect(massima).toBeCloseTo(profonditaMm, 1);
        expect(massima).toBeLessThan(profonditaMm + 0.02);
      }
    },
  );

  it('i ripiani dei gradini restano lisci', () => {
    const { parte, diametroBaseMm } = genera(GRADINI, piena, { qualita: 'stampa' });
    const R = (diametroBaseMm ?? 0) / 2;
    const distanza = distanzaDalLiscio(GRADINI, R, 40);
    // I due bordi del ripiano: quello esterno e l'angolo con il gradino di sopra.
    const bordi = striscia(parte).filter(
      ({ r, z }) => z > 0.33 * 40 - 0.01 && z < 0.34 * 40 + 0.01 && r > 0.8 * R - 1,
    );
    expect(bordi.length).toBeGreaterThan(5);
    for (const { r, z } of bordi) expect(Math.abs(distanza(r, z))).toBeLessThan(0.02);
    // Il gradino di sopra torna pieno a metà altezza.
    const pieni = striscia(parte).filter(({ z }) => z > 18 && z < 22);
    expect(Math.max(...pieni.map(({ r }) => r))).toBeCloseTo(0.8 * R + 1.5, 1);
  });

  it('l’altezza della ripetizione si misura lungo il fianco; le ripetizioni sul giro sono intere', () => {
    // Fasce orizzontali su un cono: 30 mm in alto, 40 in dentro = 50 mm di fianco.
    const cono = spigolo([0, 1], [1, 0.6]);
    const fasce = sintetica((_u, v) => (frazione(v) < 0.5 ? 1 : 0));
    const { parte, texture } = genera(cono, fasce, {
      base: { diametroMm: 200, altezzaMm: 30 },
      texture: { ripetizioneMm: 10, profonditaMm: 0.4 },
      qualita: 'stampa',
    });
    if (!texture) throw new Error('Manca la texture');
    expect(Number.isInteger(texture.ripetizioni)).toBe(true);
    expect(texture.ripetizioni * texture.larghezzaMm).toBeCloseTo(2 * Math.PI * 100, 0);
    const distanza = distanzaDalLiscio(cono, 100, 30);
    const quote = new Map<string, number>();
    for (const { r, z } of striscia(parte)) {
      if (r > 58 && z > 1.5 && z < 28.5) quote.set(z.toFixed(4), distanza(r, z));
    }
    const ordinate = [...quote].sort((a, b) => Number(a[0]) - Number(b[0])).map(([, d]) => d > 0.2);
    const fronti = ordinate.filter((v, i) => i > 0 && v !== ordinate[i - 1]).length;
    // Circa 45 mm di fianco utile / 10 mm: 9 fronti; in verticale sarebbero 5.
    expect(fronti).toBeGreaterThanOrEqual(8);
    expect(fronti).toBeLessThanOrEqual(10);
  });

  it('la zona liscia segue l’uscita del cavo', () => {
    for (const uscitaCavoDeg of [0, 90, 200]) {
      const { parte } = genera(DRITTO, piena, { uscitaCavoDeg });
      const a = (-uscitaCavoDeg * Math.PI) / 180;
      const bordo = vertici(parte)
        .filter(({ z }) => z > 3 && z < 8)
        .map(({ x, y }) => ({
          x: x * Math.cos(a) - y * Math.sin(a),
          y: x * Math.sin(a) + y * Math.cos(a),
        }))
        .filter(({ x, y }) => x > 0 && Math.abs(y) <= 4 && Math.hypot(x, y) > 85);
      for (const { x, y } of bordo) expect(Math.hypot(x, y)).toBeLessThan(90.01);
      expect(parte.genus).toBe(1);
    }
  });
});

describe('stampabile e chiuso', () => {
  it('ogni pianta, con riquadri dal bordo netto e pattern ruotato', () => {
    for (const tipo of ['tavolo', 'terra', 'piantana'] as const)
      for (const pianta of PIANTE_BASE)
        for (const [nome, fianco] of Object.entries({ ...FIANCHI, dritto: DRITTO, libera: LIBERA }))
          for (const ruotata of [false, true]) {
            const r = genera(fianco, scacchi, {
              tipo,
              pianta: { tipo: pianta, proporzione: 0.7, rotazioneDeg: 20 },
              uscitaCavoDeg: 200,
              texture: { profonditaMm: 2, ruotata },
            });
            const caso = `${tipo}, ${pianta}, ${nome}, ruotata ${ruotata}`;
            expect(verificaVarieta(r.parte).manifold, caso).toBe(true);
            expect(r.parte.genus, caso).toBe(1);
            expect(r.avvisi, caso).not.toContain('sbalzi');
          }
  }, 120_000);
});

describe('tempi', () => {
  it('base da 360 × 80 mm: anteprima sotto 300 ms, stampa sotto 3 s e sotto il tetto', () => {
    const scelte: Scelte = { base: { diametroMm: 360, altezzaMm: 80 } };
    const tempi = [0, 1, 2].map(() => genera(CUPOLA, scacchi, scelte).tempoMs);
    expect(Math.min(...tempi)).toBeLessThan(limiteTempoMs(300));
    const stampa = genera(CUPOLA, scacchi, { ...scelte, qualita: 'stampa' });
    expect(stampa.tempoMs).toBeLessThan(limiteTempoMs(3000));
    expect(stampa.parte.indici.length / 3).toBeLessThan(
      PASSO_TEXTURE.stampa.triangoliMassimi * 1.05,
    );
  }, 30_000);
});
