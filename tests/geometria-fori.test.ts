import Module, { type ManifoldToplevel } from 'manifold-3d';
import { beforeAll, describe, expect, it } from 'vitest';
import { grigio, mappaDaRgba } from '../src/geometry/immagine.ts';
import { verificaVarieta } from '../src/geometry/mesh.ts';
import { risolviParametri } from '../src/geometry/parametri.ts';
import { FORO_MINIMO_MM, goccia } from '../src/geometry/pattern/comune.ts';
import { PATTERN } from '../src/geometry/pattern/index.ts';
import { generaParalume, REGISTRI } from '../src/geometry/pipeline.ts';
import {
  PUNTI_SPLINE_PREDEFINITI,
  RAGGIO_MINIMO,
  raggioSpline,
} from '../src/geometry/profili/spline.ts';
import type {
  ContestoPattern,
  MappaGrigi,
  ParametriParalume,
  Punto2,
} from '../src/geometry/tipi.ts';
import { creaProgettoPredefinito } from '../src/store/predefiniti.ts';
import { limiteTempoMs } from './limiteTempo.ts';

/**
 * Test del compito 2.5: profilo a curva libera, pattern di fori, rilievo (spessore variabile) e
 * vase mode. I test con la pipeline usano manifold-3d vero (WASM in Node).
 */

let wasm: ManifoldToplevel;
beforeAll(async () => {
  wasm = await Module();
  wasm.setup();
});

const N = 64;
const qualita = { segmenti: N, passoVerticaleMm: 5, passoRilievoMm: 5 };
const areaNgono = (raggio: number) => (N / 2) * raggio * raggio * Math.sin((2 * Math.PI) / N);

/** Paralume predefinito senza attacco: questi test controllano la forma (l'attacco ha i suoi). */
function paralume(modifiche: Partial<ParametriParalume> = {}): ParametriParalume {
  const predefinito = creaProgettoPredefinito('Prova').paralume;
  return {
    ...predefinito,
    attacco: { ...predefinito.attacco, integrato: false },
    ...modifiche,
  };
}

const mappaUniforme = (valore: number): MappaGrigi => ({
  larghezza: 2,
  altezza: 2,
  valori: new Float32Array(4).fill(valore),
});

function area(contorno: readonly Punto2[]): number {
  let a = 0;
  contorno.forEach((p, k) => {
    const q = contorno[(k + 1) % contorno.length] as Punto2;
    a += p.x * q.y - q.x * p.y;
  });
  return a / 2;
}

// ── Profilo a curva libera ──────────────────────────────────────────────────

describe('profilo a curva libera (spline)', () => {
  const punti = [
    { h: 0, r: 0.5 },
    { h: 0.3, r: 1 },
    { h: 0.6, r: 0.4 },
    { h: 1, r: 0.7 },
  ];

  it('passa per tutti i punti di controllo', () => {
    for (const p of punti) expect(raggioSpline(p.h, punti)).toBeCloseTo(p.r, 9);
  });

  it('tra due punti non va oltre i loro valori (nessuno «sbordo»)', () => {
    for (let k = 0; k < punti.length - 1; k++) {
      const a = punti[k] as (typeof punti)[number];
      const b = punti[k + 1] as (typeof punti)[number];
      for (let t = 0; t <= 1; t += 0.01) {
        const r = raggioSpline(a.h + (b.h - a.h) * t, punti);
        expect(r).toBeGreaterThanOrEqual(Math.min(a.r, b.r) - 1e-9);
        expect(r).toBeLessThanOrEqual(Math.max(a.r, b.r) + 1e-9);
      }
    }
  });

  it('ordina i punti, limita il raggio e usa i predefiniti se i punti sono meno di due', () => {
    const disordinati = [
      { h: 1, r: 5 },
      { h: 0, r: 0 },
    ];
    expect(raggioSpline(0, disordinati)).toBe(RAGGIO_MINIMO);
    expect(raggioSpline(1, disordinati)).toBe(1);
    expect(raggioSpline(0, [{ h: 0.5, r: 0.2 }])).toBe(PUNTI_SPLINE_PREDEFINITI[0]?.r);
  });

  it('con due punti a raggio 1 è un cilindro: volume esatto', () => {
    const p = paralume({
      altezzaMm: 100,
      diametroMm: 100,
      profilo: {
        tipo: 'spline',
        parametri: {},
        puntiControllo: [
          { h: 0, r: 1 },
          { h: 1, r: 1 },
        ],
      },
      parete: { ...paralume().parete, spessoreMm: 2 },
    });
    const r = generaParalume(wasm, p, qualita);
    const atteso = (areaNgono(50) - areaNgono(48)) * 100;
    expect(Math.abs(r.volumeMm3 - atteso) / atteso).toBeLessThan(1e-4);
  });

  it('genera un solido manifold con i punti predefiniti', () => {
    const p = paralume({ profilo: { tipo: 'spline', parametri: {}, puntiControllo: [] } });
    const r = generaParalume(wasm, p, qualita);
    expect(r.avvisi).not.toContain('profilo_non_disponibile');
    expect(r.genus).toBe(1);
    expect(verificaVarieta(r).manifold).toBe(true);
  });
});

// ── Disposizione dei fori (senza WASM) ──────────────────────────────────────

function contesto(modifiche: Partial<ContestoPattern> = {}): ContestoPattern {
  return {
    altezzaMm: 200,
    perimetroMm: () => Math.PI * 150,
    densita: () => 0.5,
    immagine: mappaUniforme(1),
    ...modifiche,
  };
}

describe('pattern di fori: disposizione', () => {
  for (const [id, definizione] of Object.entries(PATTERN)) {
    describe(id, () => {
      const valori = risolviParametri(definizione.parametri, {});
      const fori = definizione.disponi(contesto(), valori);

      it('produce fori stampabili e antiorari', () => {
        expect(fori.length).toBeGreaterThan(0);
        for (const f of fori) {
          expect(area(f.contorno)).toBeGreaterThan(0);
          expect(Math.sqrt(area(f.contorno))).toBeGreaterThan(FORO_MINIMO_MM * 0.5);
          expect(f.u).toBeGreaterThanOrEqual(0);
          expect(f.u).toBeLessThan(1);
        }
      });

      it('lascia piene le fasce dei margini in basso e in alto', () => {
        const m = valori['margineMm'] ?? 0;
        for (const f of fori) {
          for (const p of f.contorno) {
            const z = f.h * 200 + p.y;
            expect(z).toBeGreaterThanOrEqual(m - 1e-6);
            expect(z).toBeLessThanOrEqual(200 - m + 1e-6);
          }
        }
      });

      it('con densità 0 non fa fori', () => {
        expect(definizione.disponi(contesto({ densita: () => 0 }), valori)).toEqual([]);
      });

      it('la densità variabile in altezza fa fori più grandi dove è più alta', () => {
        const crescente = definizione.disponi(contesto({ densita: (h) => h }), valori);
        const bassi = crescente.filter((f) => f.h < 0.4).map((f) => area(f.contorno));
        const alti = crescente.filter((f) => f.h > 0.6).map((f) => area(f.contorno));
        const media = (v: number[]) => v.reduce((a, b) => a + b, 0) / Math.max(v.length, 1);
        expect(media(alti)).toBeGreaterThan(media(bassi));
      });
    });
  }

  it('griglia: tra due fori della stessa riga resta almeno la costola', () => {
    const valori = risolviParametri(PATTERN['griglia']?.parametri ?? [], {
      passoMm: 10,
      costolaMm: 1.5,
    });
    const fori = PATTERN['griglia']?.disponi(contesto({ densita: () => 1 }), valori) ?? [];
    const riga = fori.filter((f) => f.h === fori[0]?.h);
    const larghezza = Math.max(...goccia(10 - 1.5).map((p) => p.x)) * 2;
    const distanza = ((riga[1]?.u ?? 0) - (riga[0]?.u ?? 0)) * Math.PI * 150;
    expect(distanza - larghezza).toBeGreaterThanOrEqual(1.5 - 1e-9);
  });

  it('voronoi: stesso seme stesso disegno, seme diverso disegno diverso', () => {
    const def = PATTERN['voronoi'];
    if (!def) throw new Error('voronoi mancante');
    const a = def.disponi(contesto(), risolviParametri(def.parametri, { seme: 3 }));
    const b = def.disponi(contesto(), risolviParametri(def.parametri, { seme: 3 }));
    const c = def.disponi(contesto(), risolviParametri(def.parametri, { seme: 4 }));
    expect(a).toEqual(b);
    expect(a).not.toEqual(c);
  });

  it('immagine: senza immagine niente fori, più chiaro = fori più grandi', () => {
    const def = PATTERN['immagine'];
    if (!def) throw new Error('immagine mancante');
    const valori = risolviParametri(def.parametri, {});
    expect(def.disponi(contesto({ immagine: null }), valori)).toEqual([]);
    const chiaro = def.disponi(contesto({ immagine: mappaUniforme(1) }), valori);
    const scuro = def.disponi(contesto({ immagine: mappaUniforme(0.3) }), valori);
    expect(area(chiaro[0]?.contorno ?? [])).toBeGreaterThan(area(scuro[0]?.contorno ?? []));
  });
});

// ── Immagini ────────────────────────────────────────────────────────────────

describe('immagini in scala di grigi', () => {
  it('converte RGBA in grigi: trasparente = bianco', () => {
    const mappa = mappaDaRgba(new Uint8ClampedArray([0, 0, 0, 255, 0, 0, 0, 0]), 2, 1);
    expect([...mappa.valori]).toEqual([0, 1]);
  });

  it('legge con interpolazione bilineare e si ripete in orizzontale', () => {
    const mappa: MappaGrigi = { larghezza: 2, altezza: 1, valori: new Float32Array([0, 1]) };
    expect(grigio(mappa, 0.25, 0.5)).toBeCloseTo(0);
    expect(grigio(mappa, 0.75, 0.5)).toBeCloseTo(1);
    expect(grigio(mappa, 0.5, 0.5)).toBeCloseTo(0.5);
    expect(grigio(mappa, 1.25, 0.5)).toBeCloseTo(0);
  });
});

// ── Pipeline: fori, rilievo, vase mode ──────────────────────────────────────

describe('fori nella parete', () => {
  const base = paralume({
    altezzaMm: 200,
    diametroMm: 150,
    parete: { ...paralume().parete, spessoreMm: 2 },
  });

  for (const id of Object.keys(PATTERN)) {
    it(`${id}: solido manifold con un buco passante per foro`, () => {
      const p: ParametriParalume = {
        ...base,
        pattern: { ...base.pattern, tipo: id as ParametriParalume['pattern']['tipo'] },
      };
      const r = generaParalume(wasm, p, qualita, REGISTRI, { pattern: mappaUniforme(0.8) });
      expect(r.numeroFori).toBeGreaterThan(0);
      expect(r.genus).toBe(1 + r.numeroFori);
      expect(verificaVarieta(r).manifold).toBe(true);
      expect(r.avvisi).not.toContain('pattern_non_disponibile');
    });
  }

  it('il volume tolto è l area dei fori per lo spessore (entro il 3%)', () => {
    const def = PATTERN['griglia'];
    if (!def) throw new Error('griglia mancante');
    const p: ParametriParalume = { ...base, pattern: { ...base.pattern, tipo: 'griglia' } };
    const pieno = generaParalume(wasm, base, qualita);
    const forato = generaParalume(wasm, p, qualita);
    const fori = def.disponi(
      { ...contesto(), perimetroMm: () => N * 2 * 75 * Math.sin(Math.PI / N) },
      risolviParametri(def.parametri, {}),
    );
    expect(forato.numeroFori).toBe(fori.length);
    const atteso = fori.reduce((s, f) => s + area(f.contorno), 0) * 2;
    const tolto = pieno.volumeMm3 - forato.volumeMm3;
    expect(Math.abs(tolto - atteso) / atteso).toBeLessThan(0.03);
  });

  it('pattern da immagine senza immagine: nessun foro e avviso', () => {
    const p: ParametriParalume = { ...base, pattern: { ...base.pattern, tipo: 'immagine' } };
    const r = generaParalume(wasm, p, qualita);
    expect(r.numeroFori).toBe(0);
    expect(r.avvisi).toContain('immagine_mancante');
    expect(r.volumeMm3).toBeCloseTo(generaParalume(wasm, base, qualita).volumeMm3, 3);
  });

  it('densità 0: avviso «nessun_foro»', () => {
    const p: ParametriParalume = {
      ...base,
      pattern: { ...base.pattern, tipo: 'esagoni', densitaBasso: 0, densitaAlto: 0 },
    };
    expect(generaParalume(wasm, p, qualita).avvisi).toContain('nessun_foro');
  });

  it('fori grandi anche su forme curve e torte (sfera + superellisse + torsione)', () => {
    const p = paralume({
      profilo: { tipo: 'sfera', parametri: {}, puntiControllo: [] },
      sezione: { tipo: 'superellisse', parametri: { allungamentoOrizzontale: 1.5 } },
      modificatori: [{ id: 'm1', tipo: 'torsione', attivo: true, parametri: {} }],
      // Celle di Voronoi grandi (circa 35 mm): il prisma deve seguire la curva della parete.
      pattern: { ...base.pattern, tipo: 'voronoi', densitaBasso: 0.2, densitaAlto: 0.9 },
    });
    const r = generaParalume(wasm, p, qualita);
    expect(r.numeroFori).toBeGreaterThan(0);
    expect(r.genus).toBe(1 + r.numeroFori);
    expect(verificaVarieta(r).manifold).toBe(true);
  });

  it('anteprima del paralume predefinito con fori in tempi accettabili', () => {
    const p = paralume({ pattern: { ...paralume().pattern, tipo: 'esagoni' } });
    const r = generaParalume(wasm, p, 'anteprima');
    expect(r.numeroFori).toBeGreaterThan(50);
    expect(r.tempoMs).toBeLessThan(limiteTempoMs(5000));
  });
});

describe('rilievo (litofania): spessore variabile', () => {
  const base = paralume({ altezzaMm: 100, diametroMm: 100 });
  const conRilievo = (profonditaMm: number): ParametriParalume => ({
    ...base,
    parete: {
      modalita: 'spessore',
      spessoreMm: 1,
      rilievo: { attivo: true, profonditaMm, livelli: [] },
    },
  });

  it('immagine nera: spessore + profondità ovunque; bianca: solo lo spessore', () => {
    const nero = generaParalume(wasm, conRilievo(2), qualita, REGISTRI, {
      rilievo: mappaUniforme(0),
    });
    const bianco = generaParalume(wasm, conRilievo(2), qualita, REGISTRI, {
      rilievo: mappaUniforme(1),
    });
    // Con il rilievo i punti per anello aumentano: π·100 / 5 mm → 64 resta il minimo.
    expect(Math.abs(nero.volumeMm3 - (areaNgono(50) - areaNgono(47)) * 100)).toBeLessThan(1);
    expect(Math.abs(bianco.volumeMm3 - (areaNgono(50) - areaNgono(49)) * 100)).toBeLessThan(1);
    expect(verificaVarieta(nero).manifold).toBe(true);
  });

  it('un gradiente dà un volume intermedio', () => {
    const gradiente: MappaGrigi = { larghezza: 1, altezza: 2, valori: new Float32Array([0, 1]) };
    const r = generaParalume(wasm, conRilievo(2), qualita, REGISTRI, { rilievo: gradiente });
    expect(r.volumeMm3).toBeGreaterThan((areaNgono(50) - areaNgono(49)) * 100 + 1);
    expect(r.volumeMm3).toBeLessThan((areaNgono(50) - areaNgono(47)) * 100 - 1);
  });

  it('aumenta la risoluzione in base al passo del rilievo', () => {
    const r = generaParalume(wasm, conRilievo(1), { ...qualita, passoRilievoMm: 1 }, REGISTRI, {
      rilievo: mappaUniforme(0.5),
    });
    // π · 100 mm / 1 mm = 315 punti per anello, 100 anelli: molti più vertici della griglia base.
    expect(r.posizioni.length / 3).toBeGreaterThan(2 * 315 * 100);
  });

  it('senza immagine: spessore uniforme e avviso', () => {
    const r = generaParalume(wasm, conRilievo(2), qualita);
    expect(r.avvisi).toContain('immagine_mancante');
    expect(Math.abs(r.volumeMm3 - (areaNgono(50) - areaNgono(49)) * 100)).toBeLessThan(1);
  });

  it('con i fori: manifold', () => {
    const p: ParametriParalume = {
      ...conRilievo(1.5),
      pattern: { ...base.pattern, tipo: 'griglia' },
    };
    const gradiente: MappaGrigi = {
      larghezza: 3,
      altezza: 1,
      valori: new Float32Array([0, 0.5, 1]),
    };
    const r = generaParalume(wasm, p, qualita, REGISTRI, { rilievo: gradiente });
    expect(r.genus).toBe(1 + r.numeroFori);
    expect(verificaVarieta(r).manifold).toBe(true);
  });
});

describe('vase mode', () => {
  const vase = (modifiche: Partial<ParametriParalume> = {}) => {
    const p = paralume({ altezzaMm: 200, diametroMm: 150, ...modifiche });
    return { ...p, parete: { ...p.parete, modalita: 'vase_mode' as const } };
  };

  it('è un solido pieno: genus 0, volume dell intera sagoma', () => {
    const r = generaParalume(wasm, vase(), qualita);
    expect(r.genus).toBe(0);
    expect(Math.abs(r.volumeMm3 - areaNgono(75) * 200) / (areaNgono(75) * 200)).toBeLessThan(1e-4);
    expect(verificaVarieta(r).manifold).toBe(true);
  });

  it('ignora fori e rilievo e lo segnala', () => {
    const p = vase({ pattern: { ...paralume().pattern, tipo: 'griglia' } });
    p.parete = { ...p.parete, rilievo: { attivo: true, profonditaMm: 1, livelli: [] } };
    const r = generaParalume(wasm, p, qualita);
    expect(r.numeroFori).toBe(0);
    expect(r.avvisi).toEqual(
      expect.arrayContaining(['pattern_ignorato_vase_mode', 'rilievo_ignorato_vase_mode']),
    );
  });

  it('funziona con forme complesse (spline + superellisse + torsione)', () => {
    const r = generaParalume(
      wasm,
      vase({
        profilo: { tipo: 'spline', parametri: {}, puntiControllo: [] },
        sezione: { tipo: 'superellisse', parametri: { allungamentoOrizzontale: 1.5 } },
        modificatori: [{ id: 'm1', tipo: 'torsione', attivo: true, parametri: {} }],
      }),
      qualita,
    );
    expect(r.genus).toBe(0);
    expect(verificaVarieta(r).manifold).toBe(true);
  });

  it('non controlla lo spessore della parete (lo decide lo slicer)', () => {
    const p = vase({ diametroMm: 20 });
    p.parete = { ...p.parete, spessoreMm: 15 };
    expect(() => generaParalume(wasm, p, qualita)).not.toThrow();
  });
});
