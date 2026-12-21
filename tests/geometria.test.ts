import Module, { type ManifoldToplevel } from 'manifold-3d';
import { beforeAll, describe, expect, it } from 'vitest';
import { chiudiParete, verificaVarieta, volumeMesh } from '../src/geometry/mesh.ts';
import { generaParalume, REGISTRI } from '../src/geometry/pipeline.ts';
import { risolviParametri } from '../src/geometry/parametri.ts';
import { cono } from '../src/geometry/profili/cono.ts';
import { superficieEsterna } from '../src/geometry/superficie.ts';
import { superficieInterna } from '../src/geometry/spessore.ts';
import {
  ErroreGeometria,
  type DefinizioneModificatore,
  type ParametriParalume,
} from '../src/geometry/tipi.ts';
import { creaProgettoPredefinito } from '../src/store/predefiniti.ts';

/**
 * Test della geometria del paralume con manifold-3d vero (WASM in Node).
 * I volumi attesi sono quelli esatti dei poligoni regolari usati dalla mesh: un n-gono di raggio R
 * ha area n/2 · R² · sin(2π/n).
 */

let wasm: ManifoldToplevel;
beforeAll(async () => {
  wasm = await Module();
  wasm.setup();
});

const N = 64;
const qualita = { segmenti: N, passoVerticaleMm: 5 };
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

const conSpessore = (spessoreMm: number) => ({
  ...paralume().parete,
  spessoreMm,
});

describe('cilindro con parete', () => {
  const p = paralume({ altezzaMm: 200, diametroMm: 150, parete: conSpessore(2) });

  it('ha il volume esatto di un guscio a n lati', () => {
    const r = generaParalume(wasm, p, qualita);
    const atteso = (areaNgono(75) - areaNgono(73)) * 200;
    expect(r.volumeMm3).toBeCloseTo(atteso, 0);
    expect(Math.abs(r.volumeMm3 - atteso) / atteso).toBeLessThan(1e-4);
  });

  it('è manifold: per manifold-3d e per il controllo topologico indipendente', () => {
    const r = generaParalume(wasm, p, qualita);
    expect(r.genus).toBe(1);
    const verifica = verificaVarieta(r);
    expect(verifica.manifold).toBe(true);
    expect(verifica.genus).toBe(1);
  });

  it('ha la base piatta a z = 0 e il bordo alto a z = altezza', () => {
    const r = generaParalume(wasm, p, qualita);
    const z = r.posizioni.filter((_, k) => k % 3 === 2);
    expect(Math.min(...z)).toBe(0);
    expect(Math.max(...z)).toBeCloseTo(200, 4);
    expect(new Set(z).size).toBe(2);
  });

  it('il volume calcolato da noi coincide con quello di manifold-3d', () => {
    const r = generaParalume(wasm, p, qualita);
    expect(volumeMesh(r)).toBeCloseTo(r.volumeMm3, 0);
  });

  it('con la qualità «stampa» si avvicina al cilindro vero', () => {
    const r = generaParalume(wasm, p, 'stampa');
    const vero = Math.PI * (75 ** 2 - 73 ** 2) * 200;
    expect(Math.abs(r.volumeMm3 - vero) / vero).toBeLessThan(2e-4);
  });
});

describe('cono con parete', () => {
  const H = 180;
  const R = 80;
  const t = 1.6;
  const rapporto = 0.5;
  const p = paralume({
    altezzaMm: H,
    diametroMm: 2 * R,
    parete: conSpessore(t),
    profilo: { tipo: 'cono', parametri: { rapportoAlto: rapporto }, puntiControllo: [] },
  });

  it('ha il volume esatto di un tronco di piramide a n lati, con spessore perpendicolare alla parete', () => {
    const r = generaParalume(wasm, p, qualita);
    const rBasso = R;
    const rAlto = R * rapporto;
    // Spostamento orizzontale = t / cos(φ), con tan(φ) = (rBasso − rAlto) / H.
    const orizzontale = t * Math.sqrt(1 + ((rBasso - rAlto) / H) ** 2);
    const tronco = (a: number, b: number) =>
      (H / 3) * (areaNgono(a) + areaNgono(b) + areaNgono(Math.sqrt(a * b)));
    const atteso = tronco(rBasso, rAlto) - tronco(rBasso - orizzontale, rAlto - orizzontale);
    expect(Math.abs(r.volumeMm3 - atteso) / atteso).toBeLessThan(1e-4);
    expect(verificaVarieta(r).manifold).toBe(true);
  });

  it('a imbuto (rapporto > 1) il raggio massimo è in alto', () => {
    const valori = risolviParametri(cono.parametri, { rapportoAlto: 2 });
    expect(cono.raggio(1, valori, [])).toBe(1);
    expect(cono.raggio(0, valori, [])).toBe(0.5);
  });

  it('il rapporto fuori range viene limitato', () => {
    expect(risolviParametri(cono.parametri, { rapportoAlto: 99 })['rapportoAlto']).toBe(2);
    expect(risolviParametri(cono.parametri, {})['rapportoAlto']).toBe(0.6);
  });
});

describe('controlli ed errori', () => {
  it('rifiuta una parete più spessa del raggio', () => {
    const p = paralume({ diametroMm: 10, parete: conSpessore(6) });
    expect(() => generaParalume(wasm, p, qualita)).toThrow(ErroreGeometria);
  });

  it('rifiuta un cono la cui parete si richiuderebbe in alto', () => {
    const p = paralume({
      diametroMm: 40,
      parete: conSpessore(5),
      profilo: { tipo: 'cono', parametri: { rapportoAlto: 0.2 }, puntiControllo: [] },
    });
    try {
      generaParalume(wasm, p, qualita);
      expect.unreachable('doveva fallire');
    } catch (errore) {
      expect((errore as ErroreGeometria).codice).toBe('parete_troppo_spessa');
    }
  });

  it('rifiuta misure non positive', () => {
    expect(() => generaParalume(wasm, paralume({ altezzaMm: 0 }), qualita)).toThrow(
      /misure_non_valide/,
    );
  });

  it('per le fasi non ancora implementate usa la forma di base e lo segnala', () => {
    const p = paralume({
      profilo: { tipo: 'sfera', parametri: {}, puntiControllo: [] },
      sezione: { tipo: 'stella', parametri: {} },
      pattern: { ...paralume().pattern, tipo: 'griglia' },
      modificatori: [{ id: 'm1', tipo: 'torsione', attivo: true, parametri: {} }],
    });
    // Registro senza pattern: simula un tipo salvato nel progetto ma non implementato.
    const r = generaParalume(wasm, p, qualita, { ...REGISTRI, pattern: {} });
    expect(r.avvisi).toContain('pattern_non_disponibile');
    expect(r.numeroFori).toBe(0);
    expect(verificaVarieta(r).manifold).toBe(true);
  });
});

describe('architettura: i modificatori si inseriscono nella pipeline', () => {
  // Modificatore di prova: allarga ogni anello del 10%. Il volume deve crescere di 1,1².
  const allarga: DefinizioneModificatore = {
    id: 'allarga',
    parametri: [
      { chiave: 'fattore', predefinito: 1.1, min: 1, max: 2, passo: 0.1, unita: 'rapporto' },
    ],
    applica: (anello, _h, valori) =>
      anello.map((q) => ({
        x: q.x * (valori['fattore'] ?? 1),
        y: q.y * (valori['fattore'] ?? 1),
        z: q.z,
      })),
  };
  const registri = { ...REGISTRI, modificatori: { torsione: allarga } };

  it('applica i modificatori attivi e salta quelli disattivati', () => {
    const base = paralume({ altezzaMm: 100, diametroMm: 100, parete: conSpessore(1) });
    const attivo = {
      ...base,
      modificatori: [{ id: 'a', tipo: 'torsione' as const, attivo: true, parametri: {} }],
    };
    const spento = {
      ...base,
      modificatori: [{ id: 'a', tipo: 'torsione' as const, attivo: false, parametri: {} }],
    };
    const vBase = generaParalume(wasm, base, qualita, registri).volumeMm3;
    const vSpento = generaParalume(wasm, spento, qualita, registri).volumeMm3;
    const r = generaParalume(wasm, attivo, qualita, registri);
    expect(vSpento).toBeCloseTo(vBase, 3);
    // Esterno ×1,1, interno a 1 mm dall'esterno: area esterna ×1,21, interna = (55 − 1)².
    const atteso = (areaNgono(55) - areaNgono(54)) * 100;
    expect(Math.abs(r.volumeMm3 - atteso) / atteso).toBeLessThan(1e-3);
    expect(r.avvisi).not.toContain('modificatore_non_disponibile');
    expect(verificaVarieta(r).manifold).toBe(true);
  });

  it('con un modificatore la superficie usa più anelli (uno ogni passo verticale)', () => {
    const avvisi = new Set<never>();
    const p = {
      ...paralume({ altezzaMm: 100 }),
      modificatori: [{ id: 'a', tipo: 'torsione' as const, attivo: true, parametri: {} }],
    };
    expect(superficieEsterna(paralume({ altezzaMm: 100 }), registri, qualita, avvisi).anelli).toBe(
      2,
    );
    expect(superficieEsterna(p, registri, qualita, avvisi).anelli).toBe(21);
  });
});

describe('verifica topologica', () => {
  it('riconosce una mesh aperta', () => {
    const avvisi = new Set<never>();
    const esterna = superficieEsterna(paralume(), REGISTRI, qualita, avvisi);
    const mesh = chiudiParete(esterna, superficieInterna(esterna, 2, avvisi));
    const aperta = {
      posizioni: mesh.posizioni,
      indici: mesh.indici.slice(0, mesh.indici.length - 6),
    };
    expect(verificaVarieta(mesh).manifold).toBe(true);
    expect(verificaVarieta(aperta).manifold).toBe(false);
    expect(verificaVarieta(aperta).spigoliProblematici).toBeGreaterThan(0);
  });
});

describe('export STL binario', () => {
  it('ha la struttura del formato e si rilegge con gli stessi triangoli', async () => {
    const { meshInStlBinario } = await import('../src/export/stl.ts');
    const r = generaParalume(
      wasm,
      paralume({ altezzaMm: 120, diametroMm: 90, parete: conSpessore(1.2) }),
      qualita,
    );
    const stl = meshInStlBinario(r, 'prova àèì');
    const vista = new DataView(stl);
    const triangoli = vista.getUint32(80, true);
    expect(triangoli).toBe(r.indici.length / 3);
    expect(stl.byteLength).toBe(84 + triangoli * 50);
    // Intestazione ASCII che non inizia con «solid».
    const intestazione = String.fromCharCode(...new Uint8Array(stl, 0, 30));
    expect(intestazione.startsWith('solid')).toBe(false);
    expect(intestazione).toMatch(/^Lampalux STL binario/);

    // Rilettura: normali unitarie e uscenti, volume uguale a quello della mesh.
    let volume = 0;
    for (let t = 0; t < triangoli; t++) {
      const base = 84 + t * 50;
      const f = (k: number) => vista.getFloat32(base + k * 4, true);
      expect(Math.hypot(f(0), f(1), f(2))).toBeCloseTo(1, 5);
      const [ax, ay, az, bx, by, bz, cx, cy, cz] = [3, 4, 5, 6, 7, 8, 9, 10, 11].map(f) as [
        number,
        number,
        number,
        number,
        number,
        number,
        number,
        number,
        number,
      ];
      volume +=
        (ax * (by * cz - bz * cy) - ay * (bx * cz - bz * cx) + az * (bx * cy - by * cx)) / 6;
    }
    expect(volume).toBeCloseTo(r.volumeMm3, 0);
  });
});
