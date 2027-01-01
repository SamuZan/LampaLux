import type { CrossSection, Manifold, ManifoldToplevel } from 'manifold-3d';
import { beforeAll, describe, expect, it } from 'vitest';
import { verificaVarieta } from '../src/geometry/mesh.ts';
import { fondoParalume, generaSupporto } from '../src/geometry/supporto/index.ts';
import {
  BORDO_ZOCCOLO_MM,
  misureSupporto,
  PARETE_MINIMA_MM,
} from '../src/geometry/supporto/parametri.ts';
import {
  altezzaMinimaMm,
  contornoPianta,
  correggiBase,
  innestoBase,
  piantaEffettiva,
  quoteFianco,
  raggioCentro,
  raggioFianco,
  versoDiStampa,
  versiPossibili,
  type Fianco,
} from '../src/geometry/supporto/regoleBase.ts';
import { PROFILO_PREDEFINITO } from '../src/data/stampante.ts';
import type { ParametriLampada, ParteSupporto, Qualita } from '../src/geometry/tipi.ts';
import { creaProgettoPredefinito } from '../src/store/predefiniti.ts';
import {
  basePersonalizzataPredefinita,
  PIANTE_BASE,
  type BasePersonalizzata,
  type Progetto,
} from '../src/store/schema.ts';
import { miniaturaEsempio } from '../src/app/miniaturaEsempio.ts';
import { baseProvvisoria } from '../src/render/misureLampada.ts';
import { raggioIngombroLampada } from '../src/render/stanza.ts';
import { manifoldLocale } from './aiuti/calcolatoriLocali.ts';
import { limiteTempoMs } from './limiteTempo.ts';

/** Corpo della base personalizzata (compito 14.2a). */

let wasm: ManifoldToplevel;
beforeAll(async () => {
  wasm = await manifoldLocale();
});

const { lampada: LAMPADA, paralume: PARALUME } = creaProgettoPredefinito('Prova');
const TIPI = ['terra', 'tavolo', 'piantana'] as const;

const FIANCHI: Record<string, Fianco> = {
  dritto: {
    punti: [
      { h: 0, r: 1 },
      { h: 1, r: 1 },
    ],
    raccordo: 'spigolo',
  },
  svasato: {
    punti: [
      { h: 0, r: 0.8 },
      { h: 1, r: 1 },
    ],
    raccordo: 'spigolo',
  },
  gradini: {
    punti: [
      { h: 0, r: 1 },
      { h: 0.33, r: 1 },
      { h: 0.34, r: 0.8 },
      { h: 0.66, r: 0.8 },
      { h: 0.67, r: 0.6 },
      { h: 1, r: 0.6 },
    ],
    raccordo: 'spigolo',
  },
  cupola: {
    punti: [
      { h: 0, r: 1 },
      { h: 0.5, r: 0.87 },
      { h: 0.8, r: 0.6 },
      { h: 1, r: 0.25 },
    ],
    raccordo: 'curva',
  },
  libera: {
    punti: [
      { h: 0, r: 0.9 },
      { h: 0.3, r: 0.6 },
      { h: 0.7, r: 0.95 },
      { h: 1, r: 0.7 },
    ],
    raccordo: 'curva',
  },
};

interface Scelte {
  base?: Partial<ParametriLampada['base']>;
  pianta?: Partial<BasePersonalizzata['pianta']>;
  uscitaCavoDeg?: number;
}

function disegnata(
  tipo: ParametriLampada['tipo'],
  fianco: Fianco,
  { base, pianta, uscitaCavoDeg = 0 }: Scelte = {},
): ParametriLampada {
  const p = basePersonalizzataPredefinita();
  return {
    ...LAMPADA,
    tipo,
    base: {
      ...LAMPADA.base,
      altezzaMm: 40,
      modo: 'personalizzata',
      personalizzata: { pianta: { ...p.pianta, ...pianta }, fianco, uscitaCavoDeg },
      ...base,
    },
  };
}

const genera = (
  l: ParametriLampada,
  qualita: Qualita = 'anteprima',
  paralume: Progetto['paralume'] = PARALUME,
) => generaSupporto(wasm, l, paralume, qualita);

/** La lampada che la geometria costruisce davvero. */
const costruita = (l: ParametriLampada) =>
  correggiBase(l, {
    stampa: PROFILO_PREDEFINITO,
    fondoParalume: l.tipo === 'terra' ? fondoParalume(PARALUME) : null,
    stabilita: null,
    batteria: null,
    luce: null,
  });

function corpo(parti: ParteSupporto[]): ParteSupporto {
  const p = parti.find((x) => x.tipo === 'base' || x.tipo === 'zoccolo');
  if (!p) throw new Error('Manca la base');
  return p;
}

const altezzaDi = (p: ParteSupporto) => {
  let max = 0;
  for (let k = 2; k < p.posizioni.length; k += 3) max = Math.max(max, p.posizioni[k] ?? 0);
  return max;
};

/** Esegue `prova` liberando poi gli oggetti WASM registrati con `tieni`. */
function conMemoria(prova: (tieni: <T extends { delete(): void }>(o: T) => T) => void) {
  const oggetti: { delete(): void }[] = [];
  try {
    prova((o) => {
      oggetti.push(o);
      return o;
    });
  } finally {
    for (const o of oggetti) o.delete();
  }
}

const solido = (p: ParteSupporto): Manifold =>
  new wasm.Manifold(new wasm.Mesh({ numProp: 3, vertProperties: p.posizioni, triVerts: p.indici }));

/** Contorno esterno atteso a una quota, ricavato dai dati e non dalla mesh. */
function contornoAtteso(
  l: ParametriLampada,
  quota: number,
  tieni: <T extends { delete(): void }>(o: T) => T,
): CrossSection {
  const k = raggioFianco(l.base.personalizzata.fianco, quota / l.base.altezzaMm);
  const pianta = piantaEffettiva(l);
  if (pianta.tipo === 'segue_paralume') {
    const m = misureSupporto(l);
    const fondo = tieni(new wasm.CrossSection([fondoParalume(PARALUME)]));
    return tieni(tieni(fondo.offset(m.gioco + m.parete, 'Round', 2, 64)).scale(k));
  }
  const r = (l.base.diametroMm / 2) * k;
  return tieni(
    new wasm.CrossSection([
      contornoPianta(pianta, 64).contorno.map(([x, y]): [number, number] => [x * r, y * r]),
    ]),
  );
}

/** Tra due anelli della curva l'anteprima va dritta: scarto ammesso sul raggio (mm). */
const SCARTO_CURVA_MM = 0.3;

describe('ogni pianta × fianco × tipo di lampada', () => {
  for (const tipo of TIPI)
    for (const zavorra of tipo === 'terra'
      ? (['nessuna'] as const)
      : (['nessuna', 'cavita_sabbia'] as const))
      for (const pianta of PIANTE_BASE)
        it(`${tipo}, ${pianta}, ${zavorra}`, () => {
          for (const [nome, fianco] of Object.entries(FIANCHI)) {
            const l = disegnata(tipo, fianco, {
              base: { zavorra },
              pianta: { tipo: pianta, proporzione: 0.8, rotazioneDeg: 20 },
              uscitaCavoDeg: 200,
            });
            const r = genera(l);
            const c = costruita(l);
            const p = corpo(r.parti);
            for (const x of r.parti) expect(verificaVarieta(x).manifold, nome).toBe(true);
            expect(r.avvisi, nome).not.toContain('sbalzi');
            expect(p.genus, nome).toBe(1);
            expect(altezzaDi(p), nome).toBeCloseTo(c.base.altezzaMm, 3);
            conMemoria((tieni) => {
              const s = tieni(solido(p));
              expect(tieni(s.decompose()[0] as Manifold).volume(), nome).toBeCloseTo(s.volume(), 0);
              const m = misureSupporto(c);
              const canale = tieni(
                tieni(
                  tieni(wasm.CrossSection.square([500, m.passacavo + 0.1])).translate([
                    0,
                    -m.passacavo / 2 - 0.05,
                  ]),
                ).rotate(200),
              );
              const H = c.base.altezzaMm;
              for (const t of [0.02, 0.15, 0.3, 0.45, 0.6, 0.75, 0.9, 0.98]) {
                const dove = `${nome} a ${t}`;
                const esterno = contornoAtteso(c, t * H, tieni);
                const sezione = tieni(s.slice(t * H));
                // Niente sporge dal contorno disegnato…
                expect(
                  tieni(sezione.subtract(tieni(esterno.offset(SCARTO_CURVA_MM)))).area(),
                  dove,
                ).toBeLessThan(0.5);
                // …e ogni vuoto, canale a parte, sta ad almeno una parete dal bordo.
                const vuoto = tieni(tieni(esterno.subtract(sezione)).subtract(canale));
                const pulito = tieni(tieni(vuoto.offset(-SCARTO_CURVA_MM)).offset(SCARTO_CURVA_MM));
                const conParete = tieni(pulito.offset(PARETE_MINIMA_MM - SCARTO_CURVA_MM));
                expect(tieni(conParete.subtract(esterno)).area(), dove).toBeLessThan(0.05);
              }
            });
          }
        }, 60000);
});

describe('pianta e fianco', () => {
  it('fianco dritto e «segue il paralume» = zoccolo standard', () => {
    const base = { ...LAMPADA.base, altezzaMm: 30 };
    const standard = corpo(genera({ ...LAMPADA, tipo: 'terra', base }).parti);
    const l = disegnata('terra', FIANCHI['dritto'] as Fianco, {
      base: { altezzaMm: 30 },
      pianta: { tipo: 'segue_paralume' },
    });
    const p = corpo(genera(l).parti);
    expect(p.volumeMm3).toBeCloseTo(standard.volumeMm3, 0);
    expect(p.capovolta).toBe(false);
  });

  it('cerchio dritto = base standard rotonda, per tavolo e piantana', () => {
    for (const tipo of ['tavolo', 'piantana'] as const) {
      const base = { ...LAMPADA.base, altezzaMm: 40, zavorra: 'cavita_sabbia' as const };
      const a = genera({ ...LAMPADA, tipo, base });
      const b = genera(disegnata(tipo, FIANCHI['dritto'] as Fianco, { base }));
      expect(b.parti.map((p) => p.tipo)).toEqual(a.parti.map((p) => p.tipo));
      b.parti.forEach((p, i) => {
        const atteso = a.parti[i]?.volumeMm3 ?? 0;
        expect(Math.abs(p.volumeMm3 / atteso - 1)).toBeLessThan(1e-4);
      });
      expect(b.quotaParalumeMm).toBe(a.quotaParalumeMm);
      expect(b.zavorra?.volumeMm3).toBeCloseTo(a.zavorra?.volumeMm3 ?? 0, -1);
    }
  });

  it('impronta a terra: misura massima, proporzione, rotazione e raggio in basso', () => {
    const l = disegnata('tavolo', FIANCHI['svasato'] as Fianco, {
      base: { diametroMm: 200 },
      pianta: { tipo: 'cerchio', proporzione: 0.5, rotazioneDeg: 90 },
    });
    const { improntaMm, diametroBaseMm } = genera(l);
    // In basso il fianco è 0,8; girata di 90°, la misura lunga sta lungo y.
    expect(Math.max(...improntaMm.map((p) => p[1]))).toBeCloseTo(80, 1);
    // Dal lato opposto all'uscita del cavo, che taglia il bordo.
    expect(Math.min(...improntaMm.map((p) => p[0]))).toBeCloseTo(-40, 1);
    expect(diametroBaseMm).toBe(200);
  });

  it('gli spigoli del fianco restano alle quote disegnate; la curva ha anelli fitti dove è piatta', () => {
    const g = FIANCHI['gradini'] as Fianco;
    expect(quoteFianco(g, 40, 90, 4)).toEqual(g.punti.map((p) => p.h));
    const piatta: Fianco = {
      punti: [
        { h: 0, r: 1 },
        { h: 0.9, r: 0.95 },
        { h: 1, r: 0.3 },
      ],
      raccordo: 'curva',
    };
    const q = quoteFianco(piatta, 40, 90, 4);
    expect(q).toContain(0.9);
    expect(q[0]).toBe(0);
    expect(q.at(-1)).toBe(1);
    expect(q.filter((h) => h > 0.9).length).toBeGreaterThan(10);
    q.slice(1).forEach((h, i) => expect(h).toBeGreaterThan(q[i] ?? 1));
  });

  it('la lampada da terra allarga una pianta più piccola del paralume', () => {
    const l = disegnata('terra', FIANCHI['dritto'] as Fianco, {
      base: { diametroMm: 80 },
      pianta: { tipo: 'cerchio' },
    });
    const r = genera(l);
    const m = misureSupporto(l);
    expect(r.diametroBaseMm).toBeGreaterThanOrEqual(PARALUME.diametroMm + 2 * (m.gioco + m.parete));
    expect(r.quotaParalumeMm).toBe(40 - BORDO_ZOCCOLO_MM);
  });
});

describe('verso di stampa', () => {
  it('capovolta se si può; i gradini solo diritta, con il soffitto dell incasso a cono', () => {
    expect(corpo(genera(disegnata('tavolo', FIANCHI['svasato'] as Fianco)).parti).capovolta).toBe(
      true,
    );
    const l = disegnata('tavolo', FIANCHI['gradini'] as Fianco);
    const p = corpo(genera(l).parti);
    expect(p.capovolta).toBe(false);
    conMemoria((tieni) => {
      const m = misureSupporto(l);
      const s = tieni(solido(p));
      /** Mezza larghezza del vuoto al centro, lontano dal canale (che va verso +x). */
      const raggio = (z: number) => {
        const raggi = tieni(s.slice(z))
          .toPolygons()
          .flat()
          .filter(([x, y]) => x < -2 && Math.abs(y) < 1.5)
          .map(([x]) => -x);
        return Math.min(...raggi);
      };
      expect(raggio(m.incasso.profondita - 0.5)).toBeCloseTo(m.incasso.diametro / 2, 0);
      expect(raggio(m.incasso.profondita + 3)).toBeCloseTo(m.incasso.diametro / 2 - 3, 0);
      expect(raggio(m.incasso.profondita + 10)).toBeCloseTo(m.raggioRaccordo, 0);
    });
  });

  it('con la sabbia i gradini si addolciscono e la base resta capovolta', () => {
    const l = disegnata('tavolo', FIANCHI['gradini'] as Fianco, {
      base: { zavorra: 'cavita_sabbia' },
    });
    const r = genera(l);
    expect(corpo(r.parti).capovolta).toBe(true);
    expect(r.parti.map((p) => p.tipo)).toContain('coperchio_zavorra');
    expect(r.avvisi).toEqual([]);
  });

  it('una base bassa stampata diritta si alza anche per il soffitto a cono', () => {
    const l = disegnata('tavolo', FIANCHI['gradini'] as Fianco, { base: { altezzaMm: 15 } });
    const m = misureSupporto(l);
    const cono = m.incasso.diametro / 2 - m.raggioRaccordo;
    expect(altezzaMinimaMm(l)).toBeCloseTo(m.incasso.profondita + cono + 3);
    const dritta = disegnata('tavolo', FIANCHI['dritto'] as Fianco, { base: { altezzaMm: 15 } });
    expect(altezzaMinimaMm(dritta)).toBeCloseTo(15);
    const r = genera(l);
    expect(r.avvisi).toContain('base_alzata');
    expect(r.avvisi).not.toContain('sbalzi');
  });

  it('la lampada da terra si stampa sempre diritta: uno svasato troppo largo si corregge', () => {
    const fianco: Fianco = {
      punti: [
        { h: 0, r: 0.3 },
        { h: 1, r: 1 },
      ],
      raccordo: 'spigolo',
    };
    const l = disegnata('terra', fianco, { base: { diametroMm: 250, altezzaMm: 30 } });
    const versi = versiPossibili(l);
    expect(versi).toEqual(['diritta']);
    expect(versoDiStampa(fianco, 30, 125, versi)).toBeNull();
    const r = genera(l);
    expect(corpo(r.parti).capovolta).toBe(false);
    expect(r.avvisi).not.toContain('sbalzi');
  });
});

describe('interno', () => {
  const sonda = (gradi: number, da: number, a: number, r: number, z: number) =>
    // Barra tonda lungo la direzione `gradi`, da `da` a `a` mm dal centro, alla quota z.
    wasm.Manifold.cylinder(a - da, r, r, 32)
      .rotate([0, 90, 0])
      .translate([da, 0, z])
      .rotate([0, 0, gradi]);

  for (const tipo of TIPI)
    for (const gradi of [0, 90, 200])
      it(`${tipo}: il cavo esce a ${gradi}° e da nessun altra parte`, () => {
        for (const fianco of [FIANCHI['dritto'], FIANCHI['cupola']] as Fianco[])
          for (const zavorra of ['nessuna', 'cavita_sabbia'] as const) {
            const l = disegnata(tipo, fianco, { uscitaCavoDeg: gradi, base: { zavorra } });
            const p = corpo(genera(l).parti);
            const { passacavo } = misureSupporto(l);
            const r = passacavo / 2 - 0.1;
            conMemoria((tieni) => {
              const s = tieni(solido(p));
              const comune = (g: number) =>
                tieni(s.intersect(tieni(sonda(g, 0, 150, r, passacavo / 2)))).volume();
              expect(comune(gradi)).toBeLessThan(0.01);
              for (const altrove of [60, 120, 180, 270])
                expect(comune(gradi + altrove)).toBeGreaterThan(50);
            });
          }
      });

  it('la sabbia non incontra il canale, e il coperchio entra nel vano', () => {
    const l = disegnata('piantana', FIANCHI['libera'] as Fianco, {
      base: { zavorra: 'cavita_sabbia', diametroMm: 260 },
      uscitaCavoDeg: 200,
    });
    const r = genera(l);
    const coperchio = r.parti.find((p) => p.tipo === 'coperchio_zavorra');
    if (!coperchio) throw new Error('Manca il coperchio');
    conMemoria((tieni) => {
      const c = tieni(solido(coperchio));
      expect(tieni(c.intersect(tieni(solido(corpo(r.parti))))).volume()).toBeLessThan(0.01);
      expect(tieni(c.intersect(tieni(sonda(200, 0, 150, 6, 1)))).volume()).toBeLessThan(0.01);
    });
    expect(r.zavorra?.volumeMm3).toBeGreaterThan(0);
  });

  it('piantana: incastro libero, lo stelo entra dall alto', () => {
    for (const stelo of ['segmenti_filetto', 'segmenti_baionetta', 'tubo_commerciale'] as const)
      for (const fianco of Object.values(FIANCHI)) {
        const l = {
          ...disegnata('piantana', fianco),
          piantana: { ...LAMPADA.piantana, stelo },
        };
        const p = corpo(genera(l).parti);
        const m = misureSupporto(l);
        const innesto = innestoBase(l, m);
        const nucleo =
          innesto && 'giunto' in innesto ? innesto.giunto.raggioNucleo : raggioCentro(innesto, m);
        const H = altezzaDi(p);
        conMemoria((tieni) => {
          const perno = tieni(
            tieni(wasm.Manifold.cylinder(m.incastro, nucleo - 0.05, nucleo - 0.05, 64)).translate([
              0,
              0,
              H - m.incastro,
            ]),
          );
          expect(tieni(tieni(solido(p)).intersect(perno)).volume()).toBeLessThan(0.01);
        });
      }
  });

  it('terra: sotto la crociera c è posto per il dado, anche con il fianco stretto', () => {
    const vita: Fianco = {
      punti: [
        { h: 0, r: 0.6 },
        { h: 0.5, r: 0.05 },
        { h: 1, r: 1 },
      ],
      raccordo: 'curva',
    };
    const l = disegnata('terra', vita, { base: { altezzaMm: 200 } });
    const p = corpo(genera(l).parti);
    const m = misureSupporto(l);
    conMemoria((tieni) => {
      const dado = tieni(wasm.Manifold.cylinder(200, m.incasso.diametro / 2 - 0.1, undefined, 64));
      expect(tieni(tieni(solido(p)).intersect(dado)).volume()).toBeLessThan(0.01);
    });
  });
});

describe('qualità di stampa e tempi', () => {
  it('«segue il paralume» a stella in stampa: un pezzo solo, senza schegge', () => {
    // Lo zoccolo standard qui ha genus −6: `offset` lascia vertici quasi doppi nelle rientranze.
    for (const diametroMm of [160, 200, 350]) {
      const paralume: Progetto['paralume'] = {
        ...PARALUME,
        diametroMm,
        sezione: { tipo: 'stella', parametri: {} },
      };
      for (const nome of ['dritto', 'cupola'] as const) {
        const l = disegnata('terra', FIANCHI[nome] as Fianco, {
          base: { altezzaMm: 30 },
          pianta: { tipo: 'segue_paralume' },
        });
        const p = corpo(genera(l, 'stampa', paralume).parti);
        expect(p.genus, `${nome} ${diametroMm}`).toBe(1);
      }
    }
  }, 30000);

  it('piantana a baionetta stampata diritta: nessuno sbalzo attorno al perno', () => {
    const l = {
      ...disegnata('piantana', FIANCHI['gradini'] as Fianco),
      piantana: { ...LAMPADA.piantana, stelo: 'segmenti_baionetta' as const },
    };
    const r = genera(l, 'stampa');
    expect(corpo(r.parti).capovolta).toBe(false);
    expect(r.avvisi).toEqual([]);
  });

  it('anteprima sotto i 300 ms (nella piantana il tempo è quasi tutto dello stelo filettato)', () => {
    for (const tipo of ['terra', 'tavolo'] as const) {
      const l = disegnata(tipo, FIANCHI['libera'] as Fianco, {
        base: { diametroMm: 360, altezzaMm: 80, zavorra: 'cavita_sabbia' },
        pianta: { tipo: 'stella' },
      });
      // Il minimo di tre: gli altri test girano insieme a questo.
      const tempi = [0, 1, 2].map(() => genera(l).tempoMs);
      expect(Math.min(...tempi), tipo).toBeLessThan(limiteTempoMs(300));
    }
  });
});

describe('dove la base si disegna senza la geometria vera', () => {
  const progetto = (l: ParametriLampada): Progetto => ({
    ...creaProgettoPredefinito('Prova'),
    lampada: l,
  });

  it('miniatura: rettangolo per la standard, sagoma vera per la personalizzata', () => {
    expect(miniaturaEsempio(progetto({ ...LAMPADA, tipo: 'tavolo' })).base).toBeNull();
    const l = disegnata('tavolo', FIANCHI['gradini'] as Fianco, {
      base: { diametroMm: 200 },
      pianta: { tipo: 'cerchio', proporzione: 0.5, rotazioneDeg: 90 },
    });
    const m = miniaturaEsempio(progetto(l));
    expect(m.rettangoli).toEqual([]);
    // Girata di 90° si vede dal lato corto: 100 mm in basso, 60 in cima.
    expect(m.base).toMatch(/^M50,0 /);
    expect(m.base).toContain('L30,-40');
    const terra = disegnata('terra', FIANCHI['dritto'] as Fianco, {
      pianta: { tipo: 'segue_paralume' },
    });
    expect(miniaturaEsempio(progetto(terra)).base).toMatch(/^M\d/);
  });

  it('forma provvisoria dell anteprima', () => {
    expect(baseProvvisoria(LAMPADA.base).lati).toBe(48);
    expect(baseProvvisoria({ ...LAMPADA.base, forma: 'quadrata' }).lati).toBe(4);
    const { base } = disegnata('tavolo', FIANCHI['svasato'] as Fianco, {
      pianta: { proporzione: 0.6, rotazioneDeg: 180 },
      base: { diametroMm: 200 },
    });
    const b = baseProvvisoria(base);
    expect(b.raggioBasso).toBeCloseTo(0.08);
    expect(b.raggioAlto).toBeCloseTo(0.1);
    expect(b.giro).toBeCloseTo(Math.PI);
    expect(b.proporzione).toBe(0.6);
  });

  it('ingombro nella stanza: conta la base da terra più larga del paralume', () => {
    const larga = disegnata('terra', FIANCHI['dritto'] as Fianco, {
      base: { diametroMm: 300 },
      pianta: { tipo: 'cerchio' },
    });
    expect(raggioIngombroLampada(larga, PARALUME)).toBeCloseTo(0.15);
    const standard = { ...larga, base: { ...larga.base, modo: 'standard' as const } };
    expect(raggioIngombroLampada(standard, PARALUME)).toBeCloseTo(PARALUME.diametroMm / 2000);
  });
});
