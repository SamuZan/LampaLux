import Module, { type ManifoldToplevel } from 'manifold-3d';
import { beforeAll, describe, expect, it } from 'vitest';
import { FILAMENTI } from '../src/data/filamenti.ts';
import { contenuto3mf } from '../src/export/3mf/index.ts';
import { cilindroPienoDa, guidaDiffusore } from '../src/export/diffusore.ts';
import { zipDaStampare } from '../src/export/pezzi.ts';
import { generaParalume } from '../src/geometry/pipeline.ts';
import { generaSupporto } from '../src/geometry/supporto/index.ts';
import type { MeshIndicizzata } from '../src/geometry/tipi.ts';
import testi from '../src/i18n/it.json';
import { creaProgettoPredefinito } from '../src/store/predefiniti.ts';
import { DIFFUSORE_PREDEFINITO, type Diffusore, type Progetto } from '../src/store/schema.ts';

/** Diffusore nell'export: guida di stampa e montaggio, oggetto del 3MF, vase mode (compito 9.2c). */

const t = testi.esportazioneDiffusore;
const PARALUME_ID = 'bambu-pla-basic-jade-white';
const DIFFUSORE_ID = 'bambu-pla-translucent-teal';

function progetto(diffusore: Partial<Diffusore> = {}): Progetto {
  const p = creaProgettoPredefinito('Prova diffusore');
  return {
    ...p,
    lampada: { ...p.lampada, tipo: 'sospensione' },
    materiale: { ...p.materiale, filamentId: PARALUME_ID },
    paralume: {
      ...p.paralume,
      diametroMm: 200,
      diffusore: { ...DIFFUSORE_PREDEFINITO, attivo: true, ...diffusore },
    },
  };
}

const testoDi = (p: Progetto, stampato = true) =>
  guidaDiffusore(p, stampato)
    .flatMap((s) => [s.titolo ?? '', ...s.righe.map((r) => r.testo)])
    .join('\n');

const nomeFilamento = (id: string) => {
  const f = FILAMENTI.find((x) => x.id === id);
  return `${f?.brand} ${f?.line} ${f?.colorName}`;
};

/** Volume con segno (teorema della divergenza): positivo se le normali guardano fuori. */
function volume(m: MeshIndicizzata): number {
  let v = 0;
  const p = m.posizioni;
  for (let k = 0; k < m.indici.length; k += 3) {
    const [a, b, c] = [m.indici[k], m.indici[k + 1], m.indici[k + 2]].map((i) => (i ?? 0) * 3) as [
      number,
      number,
      number,
    ];
    const ax = p[a] ?? 0, ay = p[a + 1] ?? 0, az = p[a + 2] ?? 0; // prettier-ignore
    const bx = p[b] ?? 0, by = p[b + 1] ?? 0, bz = p[b + 2] ?? 0; // prettier-ignore
    const cx = p[c] ?? 0, cy = p[c + 1] ?? 0, cz = p[c + 2] ?? 0; // prettier-ignore
    v += (ax * (by * cz - bz * cy) - ay * (bx * cz - bz * cx) + az * (bx * cy - by * cx)) / 6;
  }
  return v;
}

describe('guida del diffusore', () => {
  it('spento o senza guida: niente', () => {
    expect(guidaDiffusore(progetto({ attivo: false }), true)).toEqual([]);
    expect(guidaDiffusore(progetto(), false)).toEqual([]);
  });

  it('pressione con dentino: «premi fino allo scatto»', () => {
    const testo = testoDi(progetto());
    expect(testo).toContain(t.sezioneStampa);
    expect(testo).toContain(t.sezioneMontaggio);
    expect(testo).toContain(t.passi.lampadina);
    expect(testo).toContain(t.passi.scatto);
    expect(testo).toContain(t.passi.togliPressione);
    expect(testo).not.toContain(t.passi.baionetta);
  });

  it('pressione senza dentino: attrito; baionetta: «appoggia e ruota» di 30°', () => {
    expect(testoDi(progetto({ dentino: false }))).toContain(t.passi.pressione);
    const baionetta = testoDi(progetto({ incastro: 'baionetta' }));
    expect(baionetta).toContain('Appoggia e ruota');
    expect(baionetta).toContain('30°');
    expect(baionetta).toContain(t.passi.togliBaionetta);
    expect(baionetta).not.toContain(t.passi.scatto);
  });

  it('filamento: il suo, oppure quello del paralume detto come tale', () => {
    expect(testoDi(progetto({ filamentoId: DIFFUSORE_ID }))).toContain(nomeFilamento(DIFFUSORE_ID));
    const comeParalume = testoDi(progetto());
    expect(comeParalume).toContain(nomeFilamento(PARALUME_ID) + t.comeParalume);
  });

  it('orientamento e vase mode', () => {
    expect(testoDi(progetto({ chiusura: 'disco' }))).toContain(t.discoSulPiatto);
    expect(testoDi(progetto({ chiusura: 'cupola' }))).toContain(t.bordoSulPiatto);
    expect(testoDi(progetto({ dentino: false }))).toContain(t.vaseMode);
  });
});

describe('cilindro pieno per la vase mode', () => {
  it('stesso raggio e altezza del tubo, chiuso, normali verso fuori', () => {
    // Tubo di prova: due anelli di punti (r = 30 e 29,6 mm) da z = 2 a z = 52.
    const posizioni: number[] = [];
    for (const r of [30, 29.6])
      for (const z of [2, 52])
        for (let i = 0; i < 16; i++) {
          const a = (2 * Math.PI * i) / 16;
          posizioni.push(r * Math.cos(a), r * Math.sin(a), z);
        }
    const tubo = { posizioni: new Float32Array(posizioni), indici: new Uint32Array() };
    const n = 256;
    const pieno = cilindroPienoDa(tubo, n);
    const atteso = 0.5 * n * Math.sin((2 * Math.PI) / n) * 30 * 30 * 50;
    expect(volume(pieno)).toBeCloseTo(atteso, 0);
    // Ogni spigolo è usato da due triangoli, nei due versi: superficie chiusa e orientata.
    const spigoli = new Map<string, number>();
    for (let k = 0; k < pieno.indici.length; k += 3) {
      for (let e = 0; e < 3; e++) {
        const a = pieno.indici[k + e] ?? 0;
        const b = pieno.indici[k + ((e + 1) % 3)] ?? 0;
        spigoli.set(`${a}-${b}`, (spigoli.get(`${a}-${b}`) ?? 0) + 1);
      }
    }
    for (const [chiave, volte] of spigoli) {
      const [a, b] = chiave.split('-');
      expect(volte).toBe(1);
      expect(spigoli.get(`${b}-${a}`)).toBe(1);
    }
  });
});

describe('diffusore negli export', () => {
  let wasm: ManifoldToplevel;
  beforeAll(async () => {
    wasm = await Module();
    wasm.setup();
  });
  const qualita = { segmenti: 32, passoVerticaleMm: 20 };
  const genera = (p: Progetto) => ({
    paralume: generaParalume(wasm, p.paralume, qualita),
    supporto: generaSupporto(wasm, p.lampada, p.paralume, qualita),
  });
  const nomeParte = testi.geometria.parti.diffusore;

  it('STL: diffusore nello zip e montaggio in pezzi.txt', () => {
    const p = progetto();
    const { paralume, supporto } = genera(p);
    expect(supporto.parti.map((x) => x.tipo)).toContain('diffusore');
    const { zip, voci } = zipDaStampare('Prova', paralume, supporto, guidaDiffusore(p, true));
    expect(voci.map((v) => v.nome)).toContain(nomeParte);
    const testo = new TextDecoder().decode(zip);
    expect(testo).toContain('diffusore.stl');
    expect(testo).toContain(t.passi.scatto);
  });

  it('3MF: oggetto separato con il suo filamento, montaggio nelle istruzioni', () => {
    const p = progetto({ filamentoId: DIFFUSORE_ID });
    const c = contenuto3mf({ progetto: p, ...genera(p), nomeBase: 'prova' });
    const piatto = c.piatti.find((x) => x.piatto.oggetti.some((o) => o.nome === nomeParte));
    const oggetto = piatto?.piatto.oggetti.find((o) => o.nome === nomeParte);
    const filamento = piatto?.piatto.filamenti[oggetto?.volumi[0]?.filamento ?? -1];
    expect(filamento?.id).toBe(DIFFUSORE_ID);
    // Con il dentino niente vase mode: sta con le altre parti.
    expect(piatto?.piatto.impostazioni.vaseMode).toBe(false);
    expect(c.istruzioni).toContain(t.sezioneMontaggio);
    expect(c.istruzioni).toContain(nomeFilamento(DIFFUSORE_ID));
  });

  it('3MF in vase mode: piatto a sé con la spirale e il cilindro pieno', () => {
    const p = progetto({ dentino: false, filamentoId: DIFFUSORE_ID });
    const { paralume, supporto } = genera(p);
    const c = contenuto3mf({ progetto: p, paralume, supporto, nomeBase: 'prova' });
    const piatto = c.piatti.find((x) => x.piatto.oggetti.some((o) => o.nome === nomeParte));
    expect(piatto?.piatto.impostazioni.vaseMode).toBe(true);
    expect(piatto?.piatto.oggetti.map((o) => o.nome)).toEqual([nomeParte]);
    // Il paralume resta su un piatto normale.
    expect(c.piatti.some((x) => !x.piatto.impostazioni.vaseMode)).toBe(true);
    const mesh = piatto?.piatto.oggetti[0]?.volumi[0]?.mesh as MeshIndicizzata;
    const tubo = supporto.parti.find((x) => x.tipo === 'diffusore');
    expect(volume(mesh)).toBeGreaterThan(5 * (tubo?.volumeMm3 ?? Infinity));
    expect(c.istruzioni).toContain('vase mode');
  });
});
