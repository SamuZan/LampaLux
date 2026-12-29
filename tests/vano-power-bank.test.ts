import type { Manifold, ManifoldToplevel } from 'manifold-3d';
import { beforeAll, describe, expect, it } from 'vitest';
import { datiDaSupporto } from '../src/confronto/calcolaRisultati.ts';
import { FILAMENTI } from '../src/data/filamenti.ts';
import { POWER_BANK } from '../src/data/powerbank.ts';
import { PROFILO_PREDEFINITO } from '../src/data/stampante.ts';
import { verificaVarieta } from '../src/geometry/mesh.ts';
import { generaParalume } from '../src/geometry/pipeline.ts';
import { fondoParalume, generaSupporto } from '../src/geometry/supporto/index.ts';
import { misureSupporto, PARETE_MINIMA_MM } from '../src/geometry/supporto/parametri.ts';
import {
  PARAMETRI_POWER_BANK,
  RIENTRO_COPERCHIO_MM,
  posizioneVano,
} from '../src/geometry/supporto/postoVano.ts';
import {
  controllaBase,
  correggiBase,
  direzioneUscita,
  postoVano,
  type ContestoBase,
  type PostoVano,
} from '../src/geometry/supporto/regoleBase.ts';
import type { ParametriLampada, ParteSupporto, RisultatoSupporto } from '../src/geometry/tipi.ts';
import testi from '../src/i18n/it.json';
import { calcolaStabilita } from '../src/steps/stabilitaProgetto.ts';
import { creaProgettoPredefinito } from '../src/store/predefiniti.ts';
import { basePersonalizzataPredefinita, type BasePersonalizzata } from '../src/store/schema.ts';
import { manifoldLocale } from './aiuti/calcolatoriLocali.ts';

/** Vano del power bank (compito 14.4c). */

let wasm: ManifoldToplevel;
beforeAll(async () => {
  wasm = await manifoldLocale();
});

const { lampada: LAMPADA, paralume: PREDEFINITO } = creaProgettoPredefinito('Prova');
/** Largo in basso quanto basta per ogni power bank del database (lampada da terra). */
const PARALUME = { ...PREDEFINITO, diametroMm: 200 };
const TIPI = ['terra', 'tavolo', 'piantana'] as const;

const modello = (id: string) => {
  const p = POWER_BANK.find((x) => x.id === id);
  if (!p) throw new Error(id);
  return p;
};
const SOTTILE = modello('varta-energy-5000');
const SPESSO = modello('xiaomi-mi-pb3-ultra-compact');

type Misure = { l: number; w: number; h: number };

function lampada(
  tipo: ParametriLampada['tipo'],
  misureMm: Misure,
  base: Partial<ParametriLampada['base']> = {},
  altro: Partial<ParametriLampada> = {},
): ParametriLampada {
  return {
    ...LAMPADA,
    tipo,
    alimentazione: { tipo: 'power_bank', misureMm, massaG: 200, energia: null },
    ...altro,
    base: { ...LAMPADA.base, diametroMm: 200, ...base },
  };
}

const disegno = (
  fianco: BasePersonalizzata['fianco'],
  uscitaCavoDeg: number,
  pianta: Partial<BasePersonalizzata['pianta']> = {},
): Partial<ParametriLampada['base']> => {
  const p = basePersonalizzataPredefinita();
  return {
    modo: 'personalizzata',
    personalizzata: { pianta: { ...p.pianta, ...pianta }, fianco, uscitaCavoDeg },
  };
};

const FIANCHI: Record<string, BasePersonalizzata['fianco']> = {
  dritto: {
    punti: [
      { h: 0, r: 1 },
      { h: 1, r: 1 },
    ],
    raccordo: 'spigolo',
  },
  cupola: {
    punti: [
      { h: 0, r: 1 },
      { h: 0.6, r: 0.9 },
      { h: 1, r: 0.6 },
    ],
    raccordo: 'curva',
  },
};

const contesto = (l: ParametriLampada, paralume = PARALUME): ContestoBase => ({
  stampa: PROFILO_PREDEFINITO,
  fondoParalume: l.tipo === 'terra' ? fondoParalume(paralume) : null,
  stabilita: null,
  batteria: null,
  luce: null,
});

const regolaBatteria = (l: ParametriLampada, paralume = PARALUME) => {
  const r = controllaBase(l, contesto(l, paralume)).find((x) => x.id === 'batteria');
  if (!r) throw new Error('Manca la regola');
  return r;
};

/** Applica la proposta di `batteria`, come il pulsante «Sistema», se serve. */
const sistemata = (l: ParametriLampada): ParametriLampada => ({
  ...l,
  ...regolaBatteria(l).correzione,
});

const costruita = (l: ParametriLampada, paralume = PARALUME) =>
  l.base.modo === 'personalizzata' ? correggiBase(l, contesto(l, paralume)) : l;

const genera = (l: ParametriLampada, paralume = PARALUME) => generaSupporto(wasm, l, paralume);

const parte = (r: RisultatoSupporto, ...tipi: ParteSupporto['tipo'][]): ParteSupporto => {
  const p = r.parti.find((x) => tipi.includes(x.tipo));
  if (!p) throw new Error(`Manca ${tipi.join()}`);
  return p;
};

type Tieni = <T extends { delete(): void }>(o: T) => T;
function conMemoria(prova: (tieni: Tieni) => void) {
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

/** Base e coperchio montato, girati così che la finestra guardi verso +x. */
function pezzi(l: ParametriLampada, r: RisultatoSupporto, tieni: Tieni) {
  const solido = (p: ParteSupporto) => {
    const mesh = new wasm.Mesh({ numProp: 3, vertProperties: p.posizioni, triVerts: p.indici });
    const s = tieni(tieni(new wasm.Manifold(mesh)).rotate([0, 0, -direzioneUscita(l)]));
    return tieni(s.translate([0, 0, p.quoteMontaggioMm[0] ?? 0]));
  };
  return {
    base: solido(parte(r, 'base', 'zoccolo')),
    coperchio: solido(parte(r, 'coperchio_batteria')),
  };
}

/** Il power bank nudo, al centro del vano; `giu` lo allunga verso il basso: è il percorso d'ingresso. */
function batteria({ l, w, h }: Misure, p: PostoVano, tieni: Tieni, giu = 0): Manifold {
  const [x, z] = [p.finestraMm - p.misure.lunghezza / 2, p.misure.fondo - giu];
  return tieni(tieni(wasm.Manifold.cube([l, w, h + giu])).translate([x - l / 2, -w / 2, z]));
}

/** Volume in comune (mm³). */
const urto = (a: Manifold, b: Manifold, tieni: Tieni) => tieni(a.intersect(b)).volume();
const NULLO = 0.05;

function postoDi(l: ParametriLampada, paralume = PARALUME): PostoVano {
  const c = costruita(l, paralume);
  const p = postoVano(c, contesto(c, paralume).fondoParalume);
  if (!p) throw new Error('Il vano non entra');
  return p;
}

function controlla(l: ParametriLampada, misure: Misure, nome: string) {
  const r = genera(l);
  const posto = postoDi(l);
  expect(r.avvisi, nome).not.toContain('sbalzi');
  expect(r.avvisi, nome).not.toContain('power_bank_non_entra');
  for (const p of r.parti) expect(verificaVarieta(p).manifold, `${nome} ${p.tipo}`).toBe(true);
  conMemoria((tieni) => {
    const { base, coperchio } = pezzi(l, r, tieni);
    for (const s of [base, coperchio]) {
      const intero = tieni(s.decompose()[0] as Manifold);
      expect(intero.volume(), `${nome}: un pezzo solo`).toBeCloseTo(s.volume(), 0);
    }
    const pb = batteria(misure, posto, tieni);

    // Entra dal basso e a coperchio chiuso non urta niente.
    expect(urto(base, batteria(misure, posto, tieni, 100), tieni), nome).toBeLessThan(NULLO);
    expect(urto(coperchio, pb, tieni), nome).toBeLessThan(NULLO);
    expect(urto(coperchio, base, tieni), nome).toBeLessThan(NULLO);

    // Non esce: né dal fondo né di lato, nemmeno appoggiato a un angolo della finestra.
    const chiuso = tieni(base.add(coperchio));
    const mosso = (x: number, y: number, z: number) =>
      urto(chiuso, tieni(pb.translate([x, y, z])), tieni);
    expect(mosso(0, 0, -1), nome).toBeGreaterThan(1);
    const spostamenti: [number, number][] = [
      [3, 0],
      [3, 1],
      [3, -1],
      [-3, 0],
      [0, 3],
      [0, -3],
    ];
    for (const [x, y] of spostamenti)
      expect(mosso(x, y, 0), `${nome} verso ${x},${y}`).toBeGreaterThan(1);

    // Il coperchio si infila dalle linguette (y−), inclinato, e poi si chiude.
    const { larghezza } = posto.misure;
    const cerniera = [0, -larghezza / 2, 4] as const;
    const inclinato = (gradi: number, indietro: number) =>
      tieni(
        tieni(
          tieni(coperchio.translate([0, -cerniera[1], -cerniera[2]])).rotate([-gradi, 0, 0]),
        ).translate([0, cerniera[1] + indietro, cerniera[2]]),
      );
    for (const [gradi, indietro] of [
      [5, 2],
      [5, 1],
      [5, 0.3],
      [4, 0],
      [2, 0],
      [1, 0],
    ] as const)
      expect(
        urto(base, inclinato(gradi, indietro), tieni),
        `${nome} a ${gradi}°, ${indietro} mm`,
      ).toBeLessThan(1);
    // Chiuso, dal lato delle linguette non scende.
    expect(urto(base, tieni(coperchio.translate([0, 0, -1.5])), tieni), nome).toBeGreaterThan(1);

    // La base poggia sul suo bordo: il coperchio resta più in alto.
    expect(base.boundingBox().min[2], nome).toBeCloseTo(0, 5);
    expect(coperchio.boundingBox().min[2], nome).toBeCloseTo(RIENTRO_COPERCHIO_MM, 5);

    // Pareti: niente materiale più sottile di quattro linee, a meno di spigoli vivi e smussi.
    const m = misureSupporto(l);
    const H = base.boundingBox().max[2];
    for (let z = 0.5; z < Math.min(H - 0.5, posto.misure.cima + 8); z += 2.3) {
      const sezione = tieni(base.slice(z));
      const raggio = PARETE_MINIMA_MM / 2 - 0.02;
      const aperta = tieni(tieni(sezione.offset(-raggio, 'Round')).offset(raggio + 0.02, 'Round'));
      const sottile = tieni(tieni(sezione.subtract(aperta)).offset(-0.2, 'Round'));
      expect(sottile.area(), `${nome}: parete sottile a ${z.toFixed(1)} mm`).toBeLessThan(1);
    }
    expect(m.parete).toBeGreaterThan(PARETE_MINIMA_MM);
  });
  return { r, posto };
}

describe('parametri', () => {
  it('ogni parametro ha i testi e il predefinito nei limiti', () => {
    const nomi = testi.geometria.parametri as Record<string, { etichetta: string; aiuto: string }>;
    for (const p of PARAMETRI_POWER_BANK) {
      expect(nomi[p.chiave]?.etichetta, p.chiave).toBeTruthy();
      expect(nomi[p.chiave]?.aiuto, p.chiave).toBeTruthy();
      expect(p.predefinito).toBeGreaterThanOrEqual(p.min);
      expect(p.predefinito).toBeLessThanOrEqual(p.max);
    }
  });
});

describe('posizioneVano', () => {
  const quadrato = [
    [50, 50],
    [-50, 50],
    [-50, -50],
    [50, -50],
  ] as const;
  const riquadri = [{ x: [-20, 0], y: [-5, 5] }] as const;
  it('la più lontana che lascia il margine, anche girata', () => {
    const vincoli = [{ contorno: quadrato, margine: 3, riquadri }];
    expect(posizioneVano(vincoli, 0, -100, 100)).toBeCloseTo(47);
    expect(posizioneVano(vincoli, 90, -100, 100)).toBeCloseTo(47);
    // A 45° toccano gli angoli del riquadro: x + 5 = 47·√2.
    expect(posizioneVano(vincoli, 45, -100, 100)).toBeCloseTo(47 * Math.SQRT2 - 5, 1);
    expect(posizioneVano(vincoli, 0, -100, 10)).toBe(10);
  });
  it('null se non entra o se resterebbe tutto fuori', () => {
    expect(posizioneVano([{ contorno: quadrato, margine: 46, riquadri }], 0, -100, 100)).toBeNull();
    expect(posizioneVano([{ contorno: quadrato, margine: 3, riquadri }], 0, 80, 200)).toBeNull();
  });
});

describe('vano, coperchio e power bank', () => {
  for (const tipo of TIPI)
    for (const pb of POWER_BANK)
      it(`${tipo}, base classica, ${pb.id}`, () => {
        for (const forma of ['rotonda', 'quadrata'] as const)
          controlla(sistemata(lampada(tipo, pb.misureMm, { forma })), pb.misureMm, forma);
      }, 60000);

  for (const tipo of TIPI)
    for (const [nome, fianco] of Object.entries(FIANCHI))
      it(`${tipo}, base personalizzata, ${nome}`, () => {
        for (const pianta of ['cerchio', 'poligono', 'stella', 'superellisse'] as const)
          for (const pb of [SOTTILE, SPESSO]) {
            const base = disegno(fianco, 200, { tipo: pianta, rotazioneDeg: 20 });
            const l = sistemata(lampada(tipo, pb.misureMm, base));
            controlla(l, pb.misureMm, `${pianta} ${pb.id}`);
          }
      }, 120000);

  it('piantana con baionetta e con tubo commerciale', () => {
    for (const stelo of ['segmenti_baionetta', 'tubo_commerciale'] as const)
      for (const diametroMm of [200, 250]) {
        const piantana = { ...LAMPADA.piantana, stelo };
        const l = lampada('piantana', SPESSO.misureMm, { diametroMm }, { piantana });
        controlla(l, SPESSO.misureMm, `${stelo} ${diametroMm}`);
      }
  }, 60000);

  it('lampada da terra con la base che segue il paralume', () => {
    const base = disegno(FIANCHI['dritto'] as BasePersonalizzata['fianco'], 90, {
      tipo: 'segue_paralume',
    });
    controlla(lampada('terra', SPESSO.misureMm, base), SPESSO.misureMm, 'segue');
  });
});

describe('posizione', () => {
  it('accanto al centro se c’è posto, altrimenti sotto l’innesto con la base più alta', () => {
    const larga = lampada('tavolo', SPESSO.misureMm, { diametroMm: 250 });
    const stretta = lampada('tavolo', SPESSO.misureMm, { diametroMm: 160 });
    expect(postoDi(larga).posizione).toBe('accanto');
    expect(postoDi(stretta).posizione).toBe('sotto');
    const [a, b] = [genera(larga), genera(stretta)];
    expect(b.quotaParalumeMm).toBeGreaterThan(a.quotaParalumeMm);
    expect(b.avvisi).toContain('base_alzata');
  });

  it('il cavetto passa: dalla finestra al centro, senza materiale in mezzo', () => {
    for (const diametroMm of [160, 250]) {
      const l = lampada('tavolo', SPESSO.misureMm, { diametroMm });
      const { misure, finestraMm } = postoDi(l);
      conMemoria((tieni) => {
        const { base } = pezzi(l, genera(l), tieni);
        const lato = misure.cavetto - 0.2;
        const tratto = (da: number, a: number, z: number, spesso = lato) =>
          tieni(
            tieni(wasm.Manifold.cube([a - da, spesso, spesso])).translate([da, -spesso / 2, z]),
          );
        const x0 = finestraMm - misure.lunghezza;
        // Nel solco sopra il power bank…
        expect(urto(base, tratto(Math.max(x0, 0), finestraMm, misure.cima), tieni)).toBeLessThan(
          NULLO,
        );
        // …e, accanto, giù lungo la discesa fino al centro.
        if (x0 > 0) expect(urto(base, tratto(0, x0, 0, 8.8), tieni)).toBeLessThan(NULLO);
      });
    }
  });

  it('non entra: niente vano, avviso, e la proposta di diametro applicata funziona', () => {
    for (const tipo of ['tavolo', 'piantana'] as const) {
      const l = lampada(tipo, SOTTILE.misureMm, { diametroMm: 120 });
      const r = genera(l);
      expect(r.avvisi).toContain('power_bank_non_entra');
      expect(r.powerBank).toBeNull();
      expect(r.parti.map((p) => p.tipo)).not.toContain('coperchio_batteria');
      const regola = regolaBatteria(l);
      expect(regola).toMatchObject({ esito: 'attenzione', valore: 120 });
      const dopo = { ...l, ...regola.correzione };
      expect(dopo.base.diametroMm).toBe(regola.limite);
      expect(regolaBatteria(dopo).esito).toBe('ok');
      expect(genera(dopo).avvisi).not.toContain('power_bank_non_entra');
      // È davvero il minimo.
      const poco = { ...dopo, base: { ...dopo.base, diametroMm: dopo.base.diametroMm - 1 } };
      expect(regolaBatteria(poco).esito).toBe('attenzione');
    }
  });

  it('terra: se il paralume è stretto in basso si dice quanto serve, senza correzione', () => {
    const l = lampada('terra', SOTTILE.misureMm);
    const stretto = { ...PREDEFINITO, diametroMm: 120 };
    const regola = regolaBatteria(l, stretto);
    expect(regola).toMatchObject({ esito: 'attenzione', correzione: null });
    expect(genera(l, stretto).avvisi).toContain('power_bank_non_entra');
    const largo = {
      ...PREDEFINITO,
      diametroMm: 120 * (Number(regola.limite) / Number(regola.valore)),
    };
    expect(regolaBatteria(l, largo).esito).toBe('ok');
    expect(genera(l, largo).avvisi).not.toContain('power_bank_non_entra');
  });
});

describe('sabbia, texture e stabilità', () => {
  it('la sabbia riempie ciò che resta, con una parete intera attorno al vano', () => {
    const l = lampada('tavolo', SPESSO.misureMm, {
      diametroMm: 250,
      altezzaMm: 40,
      zavorra: 'cavita_sabbia',
    });
    const { r, posto } = controlla(l, SPESSO.misureMm, 'sabbia');
    const senza = genera({ ...l, alimentazione: { tipo: 'filo' } });
    expect(r.zavorra?.volumeMm3).toBeGreaterThan(0);
    expect(r.zavorra?.volumeMm3).toBeLessThan(senza.zavorra?.volumeMm3 ?? 0);
    conMemoria((tieni) => {
      const { misure, finestraMm } = posto;
      const parete = misureSupporto(l).parete - 0.05;
      const p = parte(r, 'coperchio_zavorra');
      const mesh = new wasm.Mesh({ numProp: 3, vertProperties: p.posizioni, triVerts: p.indici });
      const coperchio = tieni(new wasm.Manifold(mesh));
      // Un vano allungato di una parete, prima in x e poi in y (gli angoli della parete sono tondi).
      for (const [dx, dy] of [
        [parete, 0],
        [0, parete],
      ] as const) {
        const [lungo, largo] = [misure.lunghezza + 2 * dx, misure.larghezza + 2 * dy];
        const zona = tieni(
          tieni(wasm.Manifold.cube([lungo, largo, 5])).translate([
            finestraMm - misure.lunghezza - dx,
            -largo / 2,
            -1,
          ]),
        );
        expect(urto(coperchio, zona, tieni)).toBeLessThan(NULLO);
      }
    });
  });

  it('la texture resta liscia attorno alla finestra e non lascia sbalzi', () => {
    const texture = {
      ...LAMPADA.base.texture,
      sorgente: { tipo: 'catalogo' as const, id: 'onde' },
      profonditaMm: 1.5,
    };
    // Rilievo pieno ovunque: ciò che resta liscio lo decide solo la finestra.
    const piena = { aspetto: 1, dettaglio: 0.25, campiona: () => 1 };
    for (const tipo of TIPI) {
      const l = lampada(tipo, SPESSO.misureMm, { diametroMm: 240, texture });
      const r = generaSupporto(wasm, l, PARALUME, 'anteprima', PROFILO_PREDEFINITO, null, piena);
      expect(r.avvisi, tipo).not.toContain('sbalzi');
      expect(r.texture, tipo).not.toBeNull();
      for (const p of r.parti) expect(verificaVarieta(p).manifold, tipo).toBe(true);
      const { posizioni } = parte(r, 'base', 'zoccolo');
      const { cima, finestra } = postoDi(l).misure;
      let liscio = 0;
      for (let k = 0; k < posizioni.length; k += 3) {
        const [x, y, z] = [posizioni[k] ?? 0, posizioni[k + 1] ?? 0, posizioni[k + 2] ?? 0];
        if (x > 0 && Math.abs(y) <= finestra / 2 + 1 && z <= cima)
          liscio = Math.max(liscio, Math.hypot(x, y));
      }
      const m = misureSupporto(l);
      const pieno = tipo === 'terra' ? PARALUME.diametroMm / 2 + m.gioco + m.parete : 120;
      expect(liscio, tipo).toBeLessThan(pieno + 0.2);
    }
  });

  it('a filo e con la lampadina ricaricabile non c’è né vano né coperchio', () => {
    for (const tipo of ['filo', 'lampadina_ricaricabile'] as const) {
      const r = genera({ ...LAMPADA, tipo: 'tavolo', alimentazione: { tipo } });
      expect(r.powerBank).toBeNull();
      expect(r.parti.map((p) => p.tipo)).toEqual(['base']);
    }
  });

  it('il baricentro si sposta verso la finestra, con la massa del power bank', () => {
    const filamento = FILAMENTI.find((f) => f.densityGcm3 !== null);
    if (!filamento) throw new Error('nessun filamento con densità');
    const p = creaProgettoPredefinito('Prova');
    p.materiale.filamentId = filamento.id;
    const paralume = generaParalume(wasm, p.paralume, 'anteprima');
    const calcola = (massaG: number) => {
      const l = lampada('tavolo', SPESSO.misureMm, {
        diametroMm: 250,
        ...disegno(FIANCHI['dritto'] as BasePersonalizzata['fianco'], 90),
      });
      if (l.alimentazione.tipo === 'power_bank') l.alimentazione.massaG = massaG;
      const r = genera(l, p.paralume);
      const s = calcolaStabilita({ ...p, lampada: l }, paralume, datiDaSupporto(r).datiSupporto);
      if (s.stato !== 'calcolato') throw new Error(s.stato);
      return { s, r };
    };
    const [leggero, pesante] = [calcola(1), calcola(337)];
    const [x, y] = pesante.r.powerBank?.baricentroMm ?? [0, 0];
    expect(x).toBeCloseTo(0, 5);
    expect(y).toBeGreaterThan(40);
    expect(pesante.s.massaTotaleG - leggero.s.massaTotaleG).toBeCloseTo(336, 3);
    expect(pesante.s.baricentroMm[1]).toBeGreaterThan(leggero.s.baricentroMm[1] + 5);
    expect(pesante.s.baricentroMm[0]).toBeCloseTo(0, 1);
  });
});
