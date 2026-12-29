import { describe, expect, it } from 'vitest';
import { datiDaSupporto } from '../src/confronto/calcolaRisultati.ts';
import { FILAMENTI } from '../src/data/filamenti.ts';
import { PROFILO_PREDEFINITO, SBALZO_MASSIMO_GRADI } from '../src/data/stampante.ts';
import { generaParalume } from '../src/geometry/pipeline.ts';
import { fondoParalume, generaSupporto } from '../src/geometry/supporto/index.ts';
import { misureSupporto, PARETE_MINIMA_MM } from '../src/geometry/supporto/parametri.ts';
import {
  altezzaEffettivaMm,
  altezzaMinimaMm,
  controllaBase,
  correggiBase,
  innestoBase,
  limitaFianco,
  piantaEffettiva,
  puntiFianco,
  raggioCentro,
  raggioFianco,
  REGOLE_BASE,
  sbalzoFiancoGradi,
  versoDiStampa,
  type ContestoBase,
  type EsitoRegola,
  type Fianco,
  type IdRegolaBase,
  type VersoStampa,
} from '../src/geometry/supporto/regoleBase.ts';
import type { ParametriLampada } from '../src/geometry/tipi.ts';
import { calcolaStabilita } from '../src/steps/stabilitaProgetto.ts';
import { creaProgettoPredefinito } from '../src/store/predefiniti.ts';
import {
  basePersonalizzataPredefinita,
  PIANTE_BASE,
  type Alimentazione,
  type BasePersonalizzata,
  type Progetto,
} from '../src/store/schema.ts';
import { manifoldLocale } from './aiuti/calcolatoriLocali.ts';

/** Linee guida della base (compito 14.1). */

const paralume = creaProgettoPredefinito('Prova').paralume;

const contesto = (modifiche: Partial<ContestoBase> = {}): ContestoBase => ({
  stampa: PROFILO_PREDEFINITO,
  fondoParalume: fondoParalume(paralume),
  stabilita: null,
  batteria: null,
  luce: null,
  ...modifiche,
});

type Base = ParametriLampada['base'];

function lampada(
  tipo: ParametriLampada['tipo'],
  base: Partial<Base> = {},
  altro: Partial<ParametriLampada> = {},
): ParametriLampada {
  const p = creaProgettoPredefinito('Prova').lampada;
  return { ...p, tipo, base: { ...p.base, ...base }, ...altro };
}

/** Base personalizzata alta 40 mm (basta per ogni innesto), con la pianta e il fianco dati. */
function disegnata(
  tipo: ParametriLampada['tipo'],
  punti: Fianco['punti'],
  altro: Partial<Base> = {},
  pianta: Partial<BasePersonalizzata['pianta']> = {},
): ParametriLampada {
  const p = basePersonalizzataPredefinita();
  return lampada(tipo, {
    modo: 'personalizzata',
    altezzaMm: 40,
    personalizzata: {
      ...p,
      pianta: { ...p.pianta, ...pianta },
      fianco: { punti, raccordo: 'spigolo' },
    },
    ...altro,
  });
}

function regola(l: ParametriLampada, id: IdRegolaBase, c = contesto()): EsitoRegola {
  const trovata = controllaBase(l, c).find((r) => r.id === id);
  if (!trovata) throw new Error(`Regola assente: ${id}`);
  return trovata;
}

const assente = (l: ParametriLampada, id: IdRegolaBase, c = contesto()) =>
  !controllaBase(l, c).some((r) => r.id === id);

/** La regola non è a posto, e con la sua correzione lo diventa. */
function siCorregge(l: ParametriLampada, id: IdRegolaBase, c = contesto()): ParametriLampada {
  const { esito, correzione } = regola(l, id, c);
  expect(esito).not.toBe('ok');
  if (!correzione) throw new Error(`Senza correzione: ${id}`);
  const corretta = { ...l, ...correzione };
  expect(regola(corretta, id, c).esito).toBe('ok');
  return corretta;
}

/** Numeri pseudocasuali ripetibili (mulberry32). */
function casuale(seme: number) {
  let a = seme;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function fiancoCasuale(caso: () => number): Fianco {
  const n = 2 + Math.floor(caso() * 9);
  const punti = Array.from({ length: n }, (_, i) => ({
    h: i === 0 ? 0 : i === n - 1 ? 1 : caso(),
    r: caso(),
  }));
  return { punti, raccordo: caso() < 0.5 ? 'curva' : 'spigolo' };
}

const DRITTO: Fianco['punti'] = [
  { h: 0, r: 1 },
  { h: 1, r: 1 },
];

describe('altezza minima', () => {
  it('è quella che la geometria usava già, per ogni innesto', () => {
    // Predefiniti: passacavo 8, gioco 0,3, incastro 15, incasso 22 × 8, parete 3, stelo 20.
    const alta = (l: ParametriLampada) => altezzaMinimaMm(l);
    const stelo = (s: ParametriLampada['piantana']['stelo']) =>
      lampada(
        'piantana',
        {},
        { piantana: { altezzaSteloMm: 1200, diametroSteloMm: 20, stelo: s } },
      );
    expect(alta(lampada('terra'))).toBeCloseTo(12 + 3 + 1.6);
    expect(alta(lampada('tavolo'))).toBeCloseTo(15);
    // Femmina: raggio dello stelo meno una parete; foro del cavo 4,15.
    const cono = 10 - 1.6 - 4.15;
    expect(alta(stelo('segmenti_filetto'))).toBeCloseTo(12 + 15 + 0.5 + cono + 1.6);
    expect(alta(stelo('segmenti_baionetta'))).toBeCloseTo(12 + 15 + 0.5 + cono + 1.6);
    expect(alta(stelo('tubo_commerciale'))).toBeCloseTo(12 + 15 + (10.3 - 4.15) + 1.6);
    const parete = { parametri: { spessorePareteBaseMm: 10, diametroPassacavoMm: 4 } };
    expect(alta(lampada('tavolo', { zavorra: 'cavita_sabbia' }, parete))).toBeCloseTo(15);
    // Lo zoccolo non ha la cavità per la sabbia.
    expect(alta(lampada('terra', { zavorra: 'cavita_sabbia' }))).toBeCloseTo(16.6);
  });

  it('con il power bank conta coperchio, spessore, gioco, solco del cavetto e innesto', () => {
    const alimentazione: Alimentazione = {
      tipo: 'power_bank',
      misureMm: { l: 140, w: 70, h: 16 },
      massaG: 220,
      energia: null,
    };
    const alta = (tipo: ParametriLampada['tipo'], diametroMm: number) =>
      altezzaMinimaMm(lampada(tipo, { diametroMm }, { alimentazione }));
    // Rientro e spessore del coperchio, power bank, gioco.
    const cima = 0.8 + 4 + 16 + 1;
    // Accanto al centro: sopra resta il solco del cavetto con la sua parete.
    expect(alta('tavolo', 400)).toBeCloseTo(cima + 5 + PARETE_MINIMA_MM);
    // Sotto l'innesto: sopra ci stanno anche l'incasso del dado e il pieno.
    expect(alta('tavolo', 180)).toBeCloseTo(cima + 8 + 3);
    // Lampada da terra: dado sotto la crociera e sede del paralume.
    expect(alta('terra', 180)).toBeCloseTo(cima + 8 + 3);
    // Non entra: il vano non si fa e l'altezza torna quella di sempre.
    expect(alta('tavolo', 100)).toBeCloseTo(8 + 3);
  });

  it('una base bassa sale al millimetro intero, una giusta non cambia', () => {
    expect(altezzaEffettivaMm(lampada('terra', { altezzaMm: 5 }))).toBe(17);
    expect(altezzaEffettivaMm(lampada('terra', { altezzaMm: 20.5 }))).toBe(20.5);
  });
});

describe('controllaBase: ogni regola nei suoi esiti', () => {
  it('base classica predefinita: tutto a posto, nell’ordine dell’elenco', () => {
    for (const tipo of ['terra', 'tavolo'] as const) {
      const regole = controllaBase(lampada(tipo), contesto());
      expect(regole.map((r) => r.esito)).toEqual(regole.map(() => 'ok'));
      expect(regole.every((r) => r.correzione === null)).toBe(true);
      expect(regole.map((r) => r.id)).toEqual(
        REGOLE_BASE.filter((id) => !['sabbia', 'stabilita', 'batteria', 'luce'].includes(id)),
      );
    }
    expect(controllaBase(lampada('sospensione'), contesto())).toEqual([]);
  });

  it('senza il fondo del paralume lo zoccolo si controlla solo in altezza', () => {
    const regole = controllaBase(lampada('terra'), contesto({ fondoParalume: null }));
    expect(regole.map((r) => r.id)).toEqual(['altezza']);
  });

  it('altezza', () => {
    expect(regola(lampada('piantana', { altezzaMm: 40 }), 'altezza').esito).toBe('ok');
    const bassa = lampada('piantana', { altezzaMm: 20 });
    expect(regola(bassa, 'altezza')).toMatchObject({ esito: 'corretta', valore: 20 });
    expect(siCorregge(bassa, 'altezza').base.altezzaMm).toBe(altezzaEffettivaMm(bassa));
  });

  it('pareti: il fianco che si stringe attorno al dado si allarga', () => {
    expect(regola(disegnata('tavolo', DRITTO), 'pareti').esito).toBe('ok');
    // In basso il raggio è 0,1 × 90 = 9 mm: meno dell'incasso del dado (11 mm).
    const calice = disegnata('tavolo', [
      { h: 0, r: 0.1 },
      { h: 1, r: 1 },
    ]);
    const { valore, limite } = regola(calice, 'pareti');
    expect(valore).toBeCloseTo(9 - 11);
    expect(limite).toBe(PARETE_MINIMA_MM);
    const { fianco } = siCorregge(calice, 'pareti').base.personalizzata;
    expect(fianco.punti[0]?.r).toBeCloseTo(12.6 / 90);
    expect(fianco.punti[1]?.r).toBe(1);
  });

  it('piano: la cima si allarga per l’innesto; il diametro solo se non basta', () => {
    const cupola = disegnata('tavolo', [
      { h: 0, r: 1 },
      { h: 1, r: 0.05 },
    ]);
    const corretta = siCorregge(cupola, 'piano');
    expect(corretta.base.diametroMm).toBe(180);
    expect(corretta.base.personalizzata.fianco.punti[1]?.r).toBeCloseTo(12.6 / 90);

    // Lampada da terra: la pianta deve contenere il paralume da 160 mm.
    expect(regola(disegnata('terra', DRITTO), 'piano').esito).toBe('ok');
    const piccola = disegnata('terra', DRITTO, { diametroMm: 120 });
    // 160 + 2 × (gioco 0,3 + parete 3) = 166,6 mm.
    expect(regola(piccola, 'piano').limite).toBeCloseTo(166.6, 1);
    expect(siCorregge(piccola, 'piano').base.diametroMm).toBe(167);
  });

  it('piano: con «segue il paralume» il diametro non conta, basta la cima intera', () => {
    const l = disegnata('terra', DRITTO, { diametroMm: 80 }, { tipo: 'segue_paralume' });
    expect(regola(l, 'piano').esito).toBe('ok');
    const stretta = disegnata(
      'terra',
      [
        { h: 0, r: 1 },
        { h: 1, r: 0.8 },
      ],
      { diametroMm: 80 },
      { tipo: 'segue_paralume' },
    );
    const { base } = siCorregge(stretta, 'piano');
    expect(base.diametroMm).toBe(80);
    expect(base.personalizzata.fianco.punti[1]?.r).toBe(1);
  });

  it('sbalzi: una clessidra ripida si allarga, un cono no', () => {
    const cono = disegnata('tavolo', [
      { h: 0, r: 1 },
      { h: 1, r: 0.3 },
    ]);
    // Molto svasato verso il basso: si stampa solo diritto.
    expect(regola(cono, 'sbalzi')).toMatchObject({ esito: 'ok', valore: 0 });
    const clessidra = disegnata('tavolo', [
      { h: 0, r: 1 },
      { h: 0.5, r: 0.2 },
      { h: 1, r: 1 },
    ]);
    expect(regola(clessidra, 'sbalzi').limite).toBe(SBALZO_MASSIMO_GRADI);
    siCorregge(clessidra, 'sbalzi');
    // Con la sabbia il cono deve stampare capovolto, e così è troppo ripido.
    const conSabbia = { ...cono, base: { ...cono.base, zavorra: 'cavita_sabbia' as const } };
    siCorregge(conSabbia, 'sbalzi');
  });

  it('cavo: se accanto al canale non c’è posto, la sabbia si toglie', () => {
    const sabbia = { zavorra: 'cavita_sabbia' } as const;
    expect(regola(lampada('tavolo', sabbia), 'cavo').esito).toBe('ok');
    const stretta = disegnata('tavolo', DRITTO, { ...sabbia, diametroMm: 32 });
    expect(regola(stretta, 'cavo').valore).toBeCloseTo(16 - 11 - 6);
    expect(siCorregge(stretta, 'cavo').base.zavorra).toBe('nessuna');
    // A batteria il cavo di rete non c'è: il posto per la sabbia lo dice la regola `sabbia`.
    const aBatteria = { alimentazione: { tipo: 'lampadina_ricaricabile' } } as const;
    expect(assente(lampada('tavolo', {}, aBatteria), 'cavo')).toBe(true);
    expect(assente(lampada('tavolo', {}, aBatteria), 'sabbia')).toBe(true);
    expect(assente(stretta, 'sabbia')).toBe(true);
    expect(regola({ ...stretta, ...aBatteria }, 'sabbia')).toMatchObject({
      esito: 'corretta',
      correzione: { base: { zavorra: 'nessuna' } },
    });
    expect(regola(lampada('tavolo', sabbia, aBatteria), 'sabbia').esito).toBe('ok');
  });

  it('piatto: attenzione con il diametro che entra, rilievo compreso', () => {
    expect(regola(lampada('tavolo', { diametroMm: 256 }), 'piatto').esito).toBe('ok');
    const grande = lampada('tavolo', { diametroMm: 300 });
    expect(regola(grande, 'piatto')).toMatchObject({ esito: 'attenzione', limite: 256 });
    expect(siCorregge(grande, 'piatto').base.diametroMm).toBe(256);
    const { texture } = grande.base;
    const conRilievo = lampada('tavolo', {
      diametroMm: 256,
      texture: { ...texture, sorgente: { tipo: 'catalogo', id: 'mattoni' }, profonditaMm: 1 },
    });
    expect(siCorregge(conRilievo, 'piatto').base.diametroMm).toBe(254);
  });

  it('piatto: niente correzione se la base più piccola non regge il paralume', () => {
    const grande = fondoParalume({ ...paralume, diametroMm: 280 });
    const c = contesto({ fondoParalume: grande });
    const l = disegnata('terra', DRITTO, { diametroMm: 300 });
    expect(regola(l, 'piatto', c)).toMatchObject({ esito: 'attenzione', correzione: null });
    expect(regola(lampada('terra'), 'piatto', c)).toMatchObject({
      esito: 'attenzione',
      correzione: null,
    });
  });

  it('batteria: attenzione, con il diametro che basta se c’è', () => {
    const l = lampada('tavolo', {}, { alimentazione: { tipo: 'lampadina_ricaricabile' } });
    const con = (valoreMm: number, diametroMinimoMm?: number) =>
      contesto({ batteria: { valoreMm, limiteMm: 90, diametroMinimoMm } });
    expect(regola(l, 'batteria', con(100)).esito).toBe('ok');
    expect(regola(l, 'batteria', con(60))).toMatchObject({
      esito: 'attenzione',
      valore: 60,
      limite: 90,
      correzione: null,
    });
    const { correzione } = regola(l, 'batteria', con(60, 220));
    // Il posto per la batteria lo ricalcola chi prepara il contesto.
    expect({ ...l, ...correzione }.base.diametroMm).toBe(220);
    expect(assente(lampada('tavolo'), 'batteria', con(60))).toBe(true);
    expect(assente(l, 'batteria')).toBe(true);
  });

  it('luce: attenzione, si propone un’alimentazione che funziona con la luce scelta', () => {
    const con = (...alimentazioni: Alimentazione['tipo'][]) =>
      contesto({ luce: { alimentazioni } });
    const aBatteria = lampada('tavolo', {}, { alimentazione: { tipo: 'lampadina_ricaricabile' } });
    expect(regola(lampada('tavolo'), 'luce', con('filo')).esito).toBe('ok');
    expect(siCorregge(aBatteria, 'luce', con('filo')).alimentazione).toEqual({ tipo: 'filo' });
    siCorregge(lampada('tavolo'), 'luce', con('lampadina_ricaricabile'));
    // Il power bank ha bisogno delle sue misure: non si propone da solo.
    expect(regola(lampada('tavolo'), 'luce', con('power_bank'))).toMatchObject({
      esito: 'attenzione',
      valore: 'filo',
      limite: 'power_bank',
      correzione: null,
    });
  });

  it('stabilita: con i valori veri di calcolaStabilita, la correzione rende stabile la lampada', async () => {
    const wasm = await manifoldLocale();
    const filamento = FILAMENTI.find((f) => f.densityGcm3 !== null);
    if (!filamento) throw new Error('nessun filamento con densità');
    const p: Progetto = creaProgettoPredefinito('Prova');
    p.materiale.filamentId = filamento.id;
    p.lampada = lampada('piantana', { diametroMm: 220, altezzaMm: 50 });
    p.lampada.piantana.altezzaSteloMm = 1400;
    p.lampada.stabilita.riempimentoBasePercento = 15;
    const esito = generaParalume(wasm, p.paralume, 'anteprima');
    const con = (l: ParametriLampada) => {
      const s = calcolaStabilita(
        { ...p, lampada: l },
        esito,
        datiDaSupporto(generaSupporto(wasm, l, p.paralume, 'anteprima')).datiSupporto,
      );
      if (s.stato !== 'calcolato') throw new Error(s.stato);
      return contesto({ stabilita: s });
    };
    const prima = regola(p.lampada, 'stabilita', con(p.lampada));
    expect(prima.esito).toBe('attenzione');
    const corretta = { ...p.lampada, ...prima.correzione };
    expect(corretta.base.diametroMm).toBeGreaterThan(220);
    expect(regola(corretta, 'stabilita', con(corretta)).esito).toBe('ok');
    // Se nemmeno la base più grande basta, non c'è niente da proporre.
    const senza = contesto({ stabilita: { angoloGradi: 5, diametroMinimoMm: null } });
    expect(regola(p.lampada, 'stabilita', senza).correzione).toBeNull();
  });
});

const ENTRAMBI: readonly VersoStampa[] = ['capovolta', 'diritta'];
const SOLO_CAPOVOLTA: readonly VersoStampa[] = ['capovolta'];

describe('fianco stampabile', () => {
  const f = (raccordo: Fianco['raccordo'], ...r: number[]): Fianco => ({
    punti: r.map((x, i) => ({ h: i / (r.length - 1), r: x })),
    raccordo,
  });

  it('versoDiStampa: 45° esatti vanno bene, oltre no; con una cavità solo capovolta', () => {
    // Raggio 100, altezza 20: 0,2 di raggio relativo sono 20 mm, cioè 45°.
    const versi = (fianco: Fianco) =>
      [ENTRAMBI, SOLO_CAPOVOLTA].map((v) => versoDiStampa(fianco, 20, 100, v));
    expect(versi(f('spigolo', 1, 1))).toEqual(['capovolta', 'capovolta']);
    expect(versi(f('spigolo', 1, 0.8))).toEqual(['capovolta', 'capovolta']);
    expect(versi(f('spigolo', 1, 0.79))).toEqual(['diritta', null]);
    expect(versi(f('spigolo', 0.5, 1))).toEqual(['capovolta', 'capovolta']);
    expect(versi(f('spigolo', 1, 0.5, 1))).toEqual([null, null]);
  });

  it('con la curva conta la pendenza vera, più ripida della corda', () => {
    // La corda tra il secondo e il terzo punto è sotto i 45°, la curva a S no.
    const s = (raccordo: Fianco['raccordo']) => f(raccordo, 1, 1, 0.945, 0.945);
    expect(sbalzoFiancoGradi(s('spigolo'), 20, 100, 'capovolta')).toBeCloseTo(39.5, 1);
    expect(sbalzoFiancoGradi(s('curva'), 20, 100, 'capovolta')).toBeGreaterThan(45);
    expect(versoDiStampa(s('curva'), 20, 100, SOLO_CAPOVOLTA)).toBeNull();
  });

  it('limitaFianco: non tocca un fianco valido e rende valido uno qualsiasi, solo allargandolo', () => {
    const caso = casuale(20261229);
    let validi = 0;
    for (let i = 0; i < 1500; i++) {
      const fianco = fiancoCasuale(caso);
      const altezza = 15 + caso() * 65;
      const raggio = 40 + caso() * 140;
      const versi = caso() < 0.5 ? SOLO_CAPOVOLTA : ENTRAMBI;
      const limitato = limitaFianco(fianco, altezza, raggio, versi);
      if (versoDiStampa(fianco, altezza, raggio, versi)) {
        validi++;
        expect(limitato).toBe(fianco);
        continue;
      }
      const verso = versoDiStampa(limitato, altezza, raggio, versi);
      expect(verso, `caso ${i}`).not.toBeNull();
      expect(limitaFianco(limitato, altezza, raggio, versi)).toBe(limitato);
      const prima = puntiFianco(fianco.punti);
      limitato.punti.forEach((p, k) => {
        expect(p.h).toBe(prima[k]?.h);
        expect(p.r).toBeGreaterThanOrEqual(prima[k]?.r ?? 0);
        expect(p.r).toBeLessThanOrEqual(1);
      });
      // Controllo indipendente: la sagoma campionata fitta, senza le pendenze analitiche.
      const passo = 1 / 400;
      for (let h = 0; h < 1 - passo / 2; h += passo) {
        const dr = raggioFianco(limitato, h + passo) - raggioFianco(limitato, h);
        const cresce = verso === 'diritta' ? dr : -dr;
        expect(cresce * raggio).toBeLessThanOrEqual(passo * altezza * (1 + 1e-6));
      }
    }
    // Il campione contiene tutti e due i casi.
    expect(validi).toBeGreaterThan(20);
    expect(validi).toBeLessThan(1400);
  });

  it('puntiFianco: ordina, porta gli estremi a terra e in cima, senza punti è dritto', () => {
    expect(puntiFianco([])).toEqual(DRITTO);
    expect(puntiFianco([{ h: 0.5, r: 0.4 }])).toEqual(DRITTO);
    expect(
      puntiFianco([
        { h: 0.9, r: 0.4 },
        { h: 0.2, r: 0.8 },
      ]),
    ).toEqual([
      { h: 0, r: 0.8 },
      { h: 1, r: 0.4 },
    ]);
  });
});

describe('correggiBase', () => {
  it('una base già a posto resta lo stesso oggetto', () => {
    const l = lampada('tavolo');
    expect(correggiBase(l, contesto())).toBe(l);
  });

  it('basi casuali: dopo le correzioni nessuna regola è più da correggere', () => {
    const caso = casuale(14);
    const scegli = <T>(v: readonly T[]) => v[Math.floor(caso() * v.length)] as T;
    const c = contesto();
    for (let i = 0; i < 400; i++) {
      const l = disegnata(
        scegli(['terra', 'tavolo', 'piantana'] as const),
        [],
        {
          diametroMm: 40 + caso() * 300,
          altezzaMm: 10 + caso() * 70,
          zavorra: scegli(['nessuna', 'cavita_sabbia'] as const),
        },
        {
          tipo: scegli(PIANTE_BASE),
          proporzione: 0.5 + caso() * 0.5,
          rotazioneDeg: caso() * 360,
        },
      );
      l.base.personalizzata.fianco = fiancoCasuale(caso);
      l.piantana.stelo = scegli(['segmenti_filetto', 'segmenti_baionetta', 'tubo_commerciale']);
      l.piantana.diametroSteloMm = 12 + caso() * 28;
      const corretta = correggiBase(l, c);
      const fuori = controllaBase(corretta, c).filter((r) => r.esito === 'corretta');
      expect(fuori, `caso ${i}`).toEqual([]);
      expect(corretta.base.diametroMm).toBeGreaterThanOrEqual(l.base.diametroMm);
      if (l.tipo === 'terra') continue;
      // Controllo indipendente: in cima il cerchio dell'innesto più la parete sta nella pianta.
      const m = misureSupporto(corretta);
      const serve = raggioCentro(innestoBase(corretta, m), m) + PARETE_MINIMA_MM;
      const { fianco, pianta } = corretta.base.personalizzata;
      const cima = (corretta.base.diametroMm / 2) * raggioFianco(fianco, 1);
      if (piantaEffettiva(corretta).tipo === 'cerchio')
        expect(cima * pianta.proporzione, `caso ${i}`).toBeGreaterThanOrEqual(serve - 0.01);
    }
  });

  it('«segue il paralume» fuori dalla lampada da terra è un cerchio, senza perdere la scelta', () => {
    const l = disegnata('tavolo', DRITTO, {}, { tipo: 'segue_paralume' });
    expect(piantaEffettiva(l).tipo).toBe('cerchio');
    expect(l.base.personalizzata.pianta.tipo).toBe('segue_paralume');
  });
});
