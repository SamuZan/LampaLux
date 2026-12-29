import Module, { type ManifoldToplevel } from 'manifold-3d';
import { beforeAll, describe, expect, it } from 'vitest';
import { PROFILO_PREDEFINITO } from '../src/data/stampante.ts';
import { fondoParalume, generaSupporto } from '../src/geometry/supporto/index.ts';
import {
  controllaBase,
  internoBase,
  type ContestoBase,
} from '../src/geometry/supporto/regoleBase.ts';
import testiEn from '../src/i18n/en.json';
import testiIt from '../src/i18n/it.json';
import {
  adattaMisure,
  conModello,
  conTipo,
  fiancoSenzaRilievo,
  raggioMinimoA,
  uscitaInRientranza,
} from '../src/steps/base/baseProgetto.ts';
import {
  basiSchema,
  disegnoPersonale,
  FIANCHI_PRONTI,
  MODELLI_BASE,
  modelloDi,
} from '../src/store/basiPronte.ts';
import { creaProgettoPredefinito } from '../src/store/predefiniti.ts';
import { basePersonalizzataPredefinita, type Progetto } from '../src/store/schema.ts';
import { aggiungiPunto, spostaPunto } from '../src/ui/puntiCurva.ts';

/** Modelli e calcoli dell'editor della base (compito 14.3); i componenti in base-interfaccia. */

type Lampada = Progetto['lampada'];
const TIPI = ['terra', 'tavolo', 'piantana'] as const;

function contesto(paralume = creaProgettoPredefinito('Prova').paralume): ContestoBase {
  return {
    stampa: PROFILO_PREDEFINITO,
    fondoParalume: fondoParalume(paralume),
    stabilita: null,
    batteria: null,
    luce: null,
  };
}

function lampada(tipo: Lampada['tipo'], base: Partial<Lampada['base']> = {}): Lampada {
  const l = creaProgettoPredefinito('Prova').lampada;
  return { ...l, tipo, base: { ...l.base, ...base } };
}

const modello = (id: string) => {
  const m = MODELLI_BASE.find((x) => x.id === id);
  if (!m) throw new Error(`Modello mancante: ${id}`);
  return m;
};

const fuori = (l: Lampada, c = contesto()) =>
  controllaBase(l, c).flatMap((r) => (r.esito === 'ok' ? [] : [r.id]));

let wasm: ManifoldToplevel;
beforeAll(async () => {
  wasm = await Module();
  wasm.setup();
});

describe('basi.json', () => {
  it('cinque modelli e cinque fianchi, con id unici e un nome in ogni lingua', () => {
    expect(new Set(MODELLI_BASE.map((m) => m.id)).size).toBe(5);
    expect(new Set(FIANCHI_PRONTI.map((m) => m.id)).size).toBe(5);
    for (const { passoTipo } of [testiIt, testiEn]) {
      const { modelli, fianchi } = passoTipo.base;
      for (const m of MODELLI_BASE) expect(modelli[m.id].nome).toBeTruthy();
      for (const f of FIANCHI_PRONTI) expect(fianchi[f.id]).toBeTruthy();
    }
  });

  it('un file rovinato non passa la validazione', () => {
    expect(basiSchema.safeParse({ descrizione: '', modelli: [{ id: 'disco' }] }).success).toBe(
      false,
    );
  });

  it.each(MODELLI_BASE.flatMap((m) => TIPI.map((tipo) => [m.id, tipo] as const)))(
    '%s, %s: con le sue misure nessuna regola fuori posto, e la mesh è stampabile',
    (id, tipo) => {
      const m = modello(id);
      const l = lampada(tipo, {
        modo: 'personalizzata',
        personalizzata: m.personalizzata,
        ...m.misure[tipo],
      });
      expect(fuori(l)).toEqual([]);
      // Con il paralume predefinito le misure del file non hanno bisogno di adattarsi.
      expect(conModello(lampada(tipo), m, contesto())).toEqual(l);
      const { paralume } = creaProgettoPredefinito('Prova');
      const r = generaSupporto(wasm, l, paralume, 'anteprima');
      expect(r.avvisi).toEqual([]);
      const corpo = r.parti.find((p) => p.tipo === 'base' || p.tipo === 'zoccolo');
      expect(corpo?.genus).toBe(1);
    },
  );
});

describe('applicare un modello', () => {
  it('si riconosce, anche con le chiavi in un altro ordine; un punto spostato lo rende tuo', () => {
    const p = modello('prisma').personalizzata;
    const { tipo, parametri, proporzione, rotazioneDeg } = p.pianta;
    const riletto = { ...p, pianta: { rotazioneDeg, proporzione, parametri, tipo } };
    expect(modelloDi(riletto)?.id).toBe('prisma');
    expect(disegnoPersonale(riletto)).toBe(false);
    expect(disegnoPersonale(basePersonalizzataPredefinita())).toBe(false);
    const punti = spostaPunto(p.fianco.punti, 1, { h: 1, r: 0.8 });
    expect(disegnoPersonale({ ...p, fianco: { ...p.fianco, punti } })).toBe(true);
  });

  it('da terra si allarga con il paralume, senza cambiare disegno', () => {
    const c = contesto({ ...creaProgettoPredefinito('Prova').paralume, diametroMm: 220 });
    for (const m of MODELLI_BASE) {
      const l = conModello(lampada('terra'), m, c);
      expect(l.base.diametroMm).toBeGreaterThan(m.misure.terra.diametroMm);
      expect(modelloDi(l.base.personalizzata)?.id).toBe(m.id);
      expect(controllaBase(l, c).filter((r) => r.esito === 'corretta')).toEqual([]);
    }
  });

  it('un paralume troppo largo si ferma al massimo dello slider', () => {
    const c = contesto({ ...creaProgettoPredefinito('Prova').paralume, diametroMm: 500 });
    expect(conModello(lampada('terra'), modello('cupola'), c).base.diametroMm).toBe(360);
  });

  it('un incastro più lungo alza la base', () => {
    const l = { ...lampada('piantana'), parametri: { lunghezzaIncastroMm: 40 } };
    expect(adattaMisure(l, contesto()).base.altezzaMm).toBeGreaterThan(55);
  });

  it('conserva uscita del cavo e texture; toglie la sabbia solo dove non ci sta', () => {
    const l = lampada('piantana', { zavorra: 'cavita_sabbia' });
    l.base.personalizzata.uscitaCavoDeg = 90;
    const disco = conModello(l, modello('disco'), contesto()).base;
    expect(disco.zavorra).toBe('cavita_sabbia');
    expect(disco.personalizzata.uscitaCavoDeg).toBe(90);
    expect(disco.texture).toEqual(l.base.texture);
    expect(conModello(l, modello('cupola'), contesto()).base.zavorra).toBe('nessuna');
  });

  it('cambiando tipo prende le misure del tipo nuovo, ma non tocca quelle scelte a mano', () => {
    const m = modello('disco');
    const c = () => contesto();
    const tavolo = conModello(lampada('tavolo'), m, contesto());
    expect(conTipo(tavolo, 'piantana', c).base).toMatchObject(m.misure.piantana);
    const aMano = { ...tavolo, base: { ...tavolo.base, diametroMm: 215 } };
    expect(conTipo(aMano, 'piantana', c).base).toEqual(aMano.base);
    expect(conTipo(tavolo, 'sospensione', c).base).toEqual(tavolo.base);
    expect(conTipo(lampada('tavolo'), 'terra', c)).toEqual(lampada('terra'));
  });
});

describe('ciò che sta dentro', () => {
  const interno = (l: Lampada) => {
    const i = internoBase(l, contesto());
    if (!i) throw new Error('Senza base');
    return i;
  };

  it('ogni tipo ha i suoi ingombri, tutti dentro la base', () => {
    const con = (tipo: Lampada['tipo'], zavorra: Lampada['base']['zavorra'] = 'nessuna') => {
      const l = conModello(lampada(tipo), modello('disco'), contesto());
      return interno({ ...l, base: { ...l.base, zavorra } });
    };
    const tipi = (i: ReturnType<typeof con>) => [...new Set(i.ingombri.map((x) => x.tipo))].sort();
    expect(tipi(con('terra'))).toEqual(['canale', 'sede', 'vuoto']);
    expect(tipi(con('tavolo'))).toEqual(['canale', 'innesto']);
    expect(tipi(con('piantana', 'cavita_sabbia'))).toEqual(['canale', 'innesto', 'sabbia']);
    for (const i of [con('terra'), con('tavolo'), con('piantana', 'cavita_sabbia')])
      for (const x of i.ingombri) {
        expect(x.aRaggioMm).toBeLessThanOrEqual(i.raggioMm);
        expect(x.aMm).toBeLessThanOrEqual(i.altezzaMm);
      }
    expect(internoBase(lampada('sospensione'), contesto())).toBeNull();
  });

  it('un punto non entra nella zona vietata; se la taglia il tratto fra due punti, la regola lo corregge', () => {
    const l = conModello(lampada('piantana'), modello('disco'), contesto());
    const { minimi } = interno(l);
    const minimo = (h: number) => raggioMinimoA(minimi, h);
    let { punti } = l.base.personalizzata.fianco;
    for (let i = 0; i < punti.length; i++)
      punti = spostaPunto(punti, i, { h: punti[i]?.h ?? 0, r: 0 }, minimo);
    // In cima ci sta l'incastro dello stelo: 8,4 mm più una parete, su 125.
    expect(punti.at(-1)?.r).toBeCloseTo(10 / 125);
    const { personalizzata } = l.base;
    const stretta: Lampada = {
      ...l,
      base: {
        ...l.base,
        personalizzata: { ...personalizzata, fianco: { punti, raccordo: 'spigolo' } },
      },
    };
    const esiti = controllaBase(stretta, contesto());
    expect(esiti.find((r) => r.id === 'piano')?.esito).toBe('ok');
    const pareti = esiti.find((r) => r.id === 'pareti');
    expect(pareti?.esito).toBe('corretta');
    const corretta = controllaBase({ ...stretta, ...pareti?.correzione }, contesto());
    expect(corretta.filter((r) => r.esito === 'corretta')).toEqual([]);
  });

  it('dice quanto è lungo il solco del cavo dove il fianco è più basso del canale', () => {
    const disco = conModello(lampada('tavolo'), modello('disco'), contesto());
    expect(interno(disco).solcoMm).toBe(0);
    const { personalizzata } = disco.base;
    const punti = [
      { h: 0, r: 1 },
      { h: 1, r: 0.5 },
    ];
    const cono: Lampada = {
      ...disco,
      base: {
        ...disco.base,
        altezzaMm: 40,
        personalizzata: { ...personalizzata, fianco: { punti, raccordo: 'spigolo' } },
      },
    };
    // 12 mm di canale su 40 di altezza: il fianco lì è al 85% di 95 mm.
    expect(interno(cono).solcoMm).toBeCloseTo(0.15 * 95);
  });
});

describe('note dell’editor', () => {
  it('cavo su una punta della stella: propone la rientranza più vicina', () => {
    const p = basePersonalizzataPredefinita();
    const stella = (uscitaCavoDeg: number, rotazioneDeg = 0, proporzione = 1) =>
      uscitaInRientranza({
        ...p,
        pianta: { tipo: 'stella', parametri: { punte: 5 }, proporzione, rotazioneDeg },
        uscitaCavoDeg,
      });
    expect([36, 324]).toContain(stella(0));
    expect(stella(36)).toBeNull();
    expect(stella(10)).toBe(36);
    expect(stella(-10)).toBe(324);
    expect(stella(36, 36)).not.toBeNull();
    // Schiacciata, la prima rientranza è più vicina all'asse lungo.
    expect(stella(8, 0, 0.5)).toBe(20);
    expect(uscitaInRientranza(p)).toBeNull();
  });

  it('dove la texture può mancare: ripiani e fianchi già a 45°', () => {
    const con = (id: string) =>
      fiancoSenzaRilievo(conModello(lampada('tavolo'), modello(id), contesto()));
    expect(con('disco')).toEqual({ ripiani: false, sbalzi: false });
    expect(con('gradini').ripiani).toBe(true);
    expect(fiancoSenzaRilievo(lampada('tavolo'))).toEqual({ ripiani: false, sbalzi: false });
    const svaso = lampada('tavolo', { modo: 'personalizzata', altezzaMm: 40, diametroMm: 180 });
    svaso.base.zavorra = 'cavita_sabbia';
    svaso.base.personalizzata.fianco = {
      punti: [
        { h: 0, r: 1 },
        { h: 1, r: 1 - 38 / 90 },
      ],
      raccordo: 'spigolo',
    };
    expect(fiancoSenzaRilievo(svaso)).toEqual({ ripiani: false, sbalzi: true });
  });

  it('un punto aggiunto su un fianco a spigoli resta sul tratto dritto', () => {
    const punti = [
      { h: 0, r: 1 },
      { h: 1, r: 0.5 },
    ];
    const esito = aggiungiPunto(punti, undefined, (h) => 1 - h / 2);
    expect(esito?.punti[1]).toEqual({ h: 0.5, r: 0.75 });
  });
});
