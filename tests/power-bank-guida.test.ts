import type { ManifoldToplevel } from 'manifold-3d';
import { beforeAll, describe, expect, it } from 'vitest';
import { LAMPADINE } from '../src/data/lampadine.ts';
import { POWER_BANK } from '../src/data/powerbank.ts';
import type { Lampadina } from '../src/data/schemaLampadina.ts';
import { sezioniInRighe } from '../src/export/3mf/guida.ts';
import { guidaAlimentazione, righePowerBank } from '../src/export/alimentazione.ts';
import { zipDaStampare } from '../src/export/pezzi.ts';
import { passaggioStriscia } from '../src/geometry/passaggioStriscia.ts';
import { generaParalume } from '../src/geometry/pipeline.ts';
import { generaSupporto } from '../src/geometry/supporto/index.ts';
import { misureSupporto } from '../src/geometry/supporto/parametri.ts';
import { internoBase, postoVano } from '../src/geometry/supporto/regoleBase.ts';
import testi from '../src/i18n/it.json';
import { contestoBase } from '../src/steps/base/contestoBase.ts';
import {
  datiPowerBank,
  modelloPowerBank,
  modiAccensione,
  passaA,
} from '../src/store/alimentazione.ts';
import { leggiProgetto } from '../src/store/fileProgetto.ts';
import { statoIniziale } from '../src/store/luce.ts';
import { creaProgettoPredefinito } from '../src/store/predefiniti.ts';
import type { Progetto } from '../src/store/schema.ts';
import { manifoldLocale } from './aiuti/calcolatoriLocali.ts';
import { leggiZip } from './aiuti/zip.ts';

/** Power bank: scelta, passaggio della striscia, istruzioni ed export (compito 14.4d). */

const USB = LAMPADINE.filter((l) => l.alimentazione?.tipo === 'usb_5V');
const RETE = LAMPADINE.find((l) => l.base === 'E27' && !l.ricaricabile) as Lampadina;
const trova = (id: string) => LAMPADINE.find((l) => l.id === id) as Lampadina;
const PARMIDA = trova('parmida-cob-usb-2m-3000k');
const FLEX = trova('ledvance-flex-cob-usb-1-5m-830');
type Modello = (typeof POWER_BANK)[number];
const modello = (prova: (m: Modello) => boolean): Modello => {
  const m = POWER_BANK.find(prova);
  if (!m) throw new Error('modello assente');
  return m;
};
const TIPI = ['terra', 'tavolo', 'piantana'] as const;
const p = testi.esportazioneAlimentazione;
const CON_VANO = { powerBank: true, sabbia: false };

function progetto(
  tipo: Progetto['lampada']['tipo'],
  luce: Lampadina | null = FLEX,
  modello = POWER_BANK[0],
): Progetto {
  const nuovo = creaProgettoPredefinito('Prova');
  nuovo.lampada.tipo = tipo;
  if (modello) nuovo.lampada.alimentazione = { tipo: 'power_bank', ...datiPowerBank(modello) };
  nuovo.paralume.attacco.tipo = 'LED_STRIP';
  if (luce) nuovo.lampadina = { ...nuovo.lampadina, ...statoIniziale(luce) };
  return nuovo;
}
const testo = (x: Progetto, vano = true) => {
  const g = guidaAlimentazione(x, { powerBank: vano, sabbia: false });
  return sezioniInRighe([...g.sezioni, { titolo: null, righe: g.precauzioni }]).join('\n');
};

describe('cambiare alimentazione', () => {
  it('le misure del power bank si ritrovano, anche passando dal filo', () => {
    const dati = {
      misureMm: { l: 111, w: 66, h: 12 },
      massaG: 199,
      energia: null,
    };
    let l = {
      ...creaProgettoPredefinito('x').lampada,
      alimentazione: { tipo: 'power_bank' as const, ...dati },
    } as Progetto['lampada'];
    for (const tipo of ['lampadina_ricaricabile', 'filo', 'power_bank'] as const)
      l = { ...l, ...passaA(l, tipo) };
    expect(l.alimentazione).toEqual({ tipo: 'power_bank', ...dati });
  });

  it('la prima volta parte da un modello dell’elenco; i progetti di prima si aprono', () => {
    const nuovo = creaProgettoPredefinito('x');
    const { lampada } = nuovo;
    const { alimentazione } = passaA(lampada, 'power_bank');
    if (alimentazione.tipo !== 'power_bank') throw new Error();
    expect(modelloPowerBank(alimentazione)).not.toBeNull();
    const vecchio = structuredClone(nuovo) as { lampada: Partial<Progetto['lampada']> };
    delete vecchio.lampada.powerBank;
    const letto = leggiProgetto(vecchio);
    expect(letto.ok && letto.progetto.lampada.powerBank).toBeNull();
  });

  it('ogni modello si riconosce dai suoi dati', () => {
    for (const m of POWER_BANK) expect(modelloPowerBank(datiPowerBank(m))?.id).toBe(m.id);
  });
});

describe('righe del power bank', () => {
  const VARTA = modello((m) => m.id === 'varta-energy-10000');
  const TPLINK = modello((m) => m.capacitaNominaleMah === null);
  const righe = (luce: Lampadina | null, m: Modello | null, energia = 1) =>
    righePowerBank(luce, { energia: m ? m.capacitaNominaleMah : energia, modello: m }).map(
      (r) => r.testo,
    );

  it('autonomia dai mAh in uscita, assente senza capacità nominale', () => {
    // 5920 mAh × 5 V = 29,6 Wh; ÷ 1,5 W = 19,7 h.
    expect(righe(FLEX, VARTA)[0]).toContain('circa 20 ore');
    expect(righe(FLEX, TPLINK)[0]).toBe(p.powerBank.autonomiaIgnota);
    expect(righe(null, VARTA)).toHaveLength(1);
  });

  it('corrente: basta, non basta, non si sa', () => {
    expect(righe(PARMIDA, TPLINK)[1]).toContain('2 A e il power bank ne dà fino a 2,10');
    expect(righe(PARMIDA, { ...TPLINK, correnteMaxMa: 1000 })[1]).toContain('Attenzione');
    expect(righe(PARMIDA, null)[1]).toContain('controlla che la presa');
  });

  it('spegnimento: solo ciò che il produttore dichiara', () => {
    const xiaomi = modello((m) => m.bassoConsumo !== null);
    expect(righe(null, xiaomi)).toEqual([p.powerBank.spegnimento.modalita_dedicata]);
    expect(righe(null, VARTA)).toEqual([p.powerBank.spegnimento.ignoto]);
  });

  it('come si accende', () => {
    const { lampada } = progetto('tavolo');
    const con = (comando: 'telecomando' | 'cavo' | 'nessuno' | null): Lampadina => ({
      ...FLEX,
      alimentazione: { tipo: 'usb_5V', correnteMa: null, comando },
    });
    expect(modiAccensione(con('telecomando'), lampada)).toEqual(['telecomando_usb']);
    expect(modiAccensione(con('cavo'), lampada)).toEqual(['tasti_cavo']);
    expect(modiAccensione(con('nessuno'), lampada)).toEqual(['power_bank']);
    expect(modiAccensione(con(null), lampada)).toEqual(['usb_ignoto']);
  });
});

describe('la striscia passa dal vano al paralume', () => {
  const misure = (l: Lampadina) => l.sizeMm as { d: number; h: number | null };

  it.each(TIPI)('%s: la correzione basta per ogni luce USB del database', (tipo) => {
    for (const l of USB) {
      const x = progetto(tipo, l);
      const prima = passaggioStriscia(x.lampada, x.paralume, misure(l));
      expect(prima.colonna).toBe(true);
      if (prima.passa) continue;
      if (!prima.correzione) throw new Error(l.id);
      x.lampada.parametri = prima.correzione.lampada;
      x.paralume.attacco.parametri = prima.correzione.paralume;
      expect(passaggioStriscia(x.lampada, x.paralume, misure(l)).passa, l.id).toBe(true);
    }
  });

  it('foro chiuso, striscia troppo larga e paralume senza colonna', () => {
    const x = progetto('tavolo');
    x.paralume.attacco.passacavo = false;
    const chiuso = passaggioStriscia(x.lampada, x.paralume, misure(FLEX));
    expect(chiuso.foroMm).toBe(0);
    expect(chiuso.correzione).not.toBeNull();
    expect(passaggioStriscia(x.lampada, x.paralume, { d: 20, h: 2 }).correzione).toBeNull();
    x.paralume.attacco.tipo = 'E27';
    expect(passaggioStriscia(x.lampada, x.paralume, misure(FLEX)).colonna).toBe(false);
  });

  it('il foro della base segue il passacavo solo con il power bank', () => {
    const { lampada } = progetto('tavolo');
    lampada.parametri = { diametroPassacavoMm: 12 };
    const largo = misureSupporto(lampada).raggioRaccordo;
    const filo = misureSupporto({ ...lampada, alimentazione: { tipo: 'filo' } }).raggioRaccordo;
    expect(largo - filo).toBeCloseTo(1);
  });
});

describe('disegno del fianco', () => {
  it('mostra il vano dove lo mette la geometria', () => {
    for (const tipo of TIPI) {
      const x = progetto(tipo);
      x.paralume.diametroMm = 240;
      const contesto = contestoBase(x);
      const posto = postoVano(x.lampada, contesto.fondoParalume);
      const vano = internoBase(x.lampada, contesto)?.ingombri.find((o) => o.tipo === 'vano');
      expect(vano?.aRaggioMm, tipo).toBe(posto?.finestraMm);
      expect(vano?.aMm).toBe(posto?.misure.cima);
    }
  });
});

describe('istruzioni ed export', () => {
  it.each(TIPI)('%s: cose da comprare, passi numerati e avvertenze', (tipo) => {
    const g = guidaAlimentazione(progetto(tipo), CON_VANO);
    expect(g.sezioni.map((s) => s.titolo)).toEqual([
      p.sezioneComprare,
      p.sezioneMontaggio.power_bank,
      p.sezioneAccensione,
    ]);
    const passi = g.sezioni[1]?.righe.map((r) => r.testo) ?? [];
    const numeri = passi.flatMap((x) => /^(\d+)\./.exec(x)?.[1] ?? []).map(Number);
    expect(numeri.length).toBeGreaterThan(8);
    expect(numeri).toEqual(numeri.map((_, i) => i + 1));
    const tutto = testo(progetto(tipo));
    for (const parola of ['1 vite', 'Varta', '4099854448874', 'celle sciolte', 'gonfia'])
      expect(tutto).toContain(parola);
    expect(tutto).not.toContain('portalampada');
    expect(tutto).not.toMatch(/\{\w+\}|\[\[/);
  });

  it('il cavo della piantana deve essere lungo quanto lo stelo', () => {
    const cm = (tipo: Progetto['lampada']['tipo']) =>
      Number(/almeno (\d+) cm/.exec(testo(progetto(tipo)))?.[1]);
    expect(cm('piantana')).toBeGreaterThanOrEqual(120);
    expect(cm('tavolo')).toBeLessThan(30);
  });

  it('avvisa se il vano non c’è o la luce non va bene', () => {
    const senza = testo(progetto('tavolo'), false);
    expect(senza).toContain(p.vanoAssente);
    expect(senza).not.toContain('1 vite');
    const rete = testo(progetto('tavolo', RETE));
    expect(rete).toContain('a 230 V');
    expect(rete).toContain(p.comprare.luceDaScegliere);
    expect(rete).not.toContain(p.sezioneAccensione);
    expect(guidaAlimentazione(progetto('sospensione'), CON_VANO).sezioni).toEqual([]);
  });

  describe('file', () => {
    let wasm: ManifoldToplevel;
    beforeAll(async () => {
      wasm = await manifoldLocale();
    });

    it('lo ZIP ha il coperchio e l’elenco dei pezzi con vite e power bank', () => {
      const x = progetto('tavolo');
      const paralume = generaParalume(wasm, x.paralume, 'anteprima');
      const supporto = generaSupporto(wasm, x.lampada, x.paralume);
      const { sezioni } = guidaAlimentazione(x, CON_VANO);
      const { zip } = zipDaStampare('Prova', paralume, supporto, sezioni);
      const file = leggiZip(zip);
      expect([...file.keys()]).toContain('coperchio-del-power-bank.stl');
      const elenco = new TextDecoder().decode(file.get(testi.esportazione.nomeElenco));
      expect(elenco).toContain('1 vite per plastica');
      expect(elenco).toContain('Varta Power Bank Energy 5000');
    });
  });
});
