import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { LAMPADINE } from '../src/data/lampadine.ts';
import { lampadinaUtenteSchema, LIMITI_NON_DICHIARATI } from '../src/data/schemaLampadina.ts';
import { leggiIes } from '../src/import/ies.ts';
import {
  elencoVisibile,
  filtraLampadine,
  filtriVuoti,
  lumenMassimi,
  lumenVisibili,
  opzioniFiltro,
  QUALSIASI,
  scegliFiltro,
  tendineVisibili,
} from '../src/steps/filtriLampadine.ts';
import { leggiProgetto } from '../src/store/fileProgetto.ts';
import {
  bozzaConFotometria,
  bozzaVuota,
  creaLampadina,
  nuovoIdLampadina,
  type Bozza,
} from '../src/store/lampadineUtente.ts';
import { creaProgettoPredefinito } from '../src/store/predefiniti.ts';

/** Lampadine inserite dall'utente (form dello step 3) e filtri dell'elenco. */

const bozza = (modifiche: Partial<Bozza>): Bozza => ({
  ...bozzaVuota(),
  brand: 'Marca',
  model: 'Modello',
  watt: '8,5',
  lumen: '806',
  cctK: '2700',
  ...modifiche,
});
const crea = (modifiche: Partial<Bozza>) =>
  creaLampadina(bozza(modifiche), 'utente-prova', '2026-10-31');
const errori = (modifiche: Partial<Bozza>) => {
  const esito = crea(modifiche);
  return esito.ok ? [] : [...esito.errori].sort();
};

describe('form della lampadina personalizzata', () => {
  it('ricaricabile: i campi vuoti restano non dichiarati, e solo se ha un attacco (14.4a)', () => {
    const di = (modifiche: Partial<Bozza>) => {
      const esito = crea(modifiche);
      return esito.ok ? esito.lampadina.ricaricabile : esito.errori;
    };
    expect(di({})).toBeNull();
    expect(di({ ricaricabile: true })).toEqual({
      autonomiaH: null,
      lumenABatteria: null,
      ricarica: null,
      telecomando: null,
      massaG: null,
      sourceIds: [],
    });
    expect(
      di({ ricaricabile: true, autonomia: '4,5', lumenABatteria: '300', ricarica: 'usb' }),
    ).toMatchObject({ autonomiaH: 4.5, lumenABatteria: 300, ricarica: 'usb' });
    expect(di({ ricaricabile: true, massa: '-1', autonomia: 'boh' })).toEqual([
      'autonomia',
      'massa',
    ]);
    expect(di({ ricaricabile: true, base: 'LED_STRIP', lengthM: '2' })).toBeNull();
  });

  it('alimentazione: rete, USB solo per le strisce, mai doppia (14.4b)', () => {
    const di = (modifiche: Partial<Bozza>) => {
      const esito = crea(modifiche);
      return esito.ok ? esito.lampadina.alimentazione : esito.errori;
    };
    const striscia = { base: 'LED_STRIP', lengthM: '1,5' } as const;
    expect(di({})).toEqual({ tipo: 'rete_230V' });
    expect(di({ usb: true })).toEqual({ tipo: 'rete_230V' });
    expect(di({ ...striscia, usb: true })).toEqual({
      tipo: 'usb_5V',
      correnteMa: null,
      comando: null,
    });
    expect(di({ ...striscia, usb: true, corrente: '300', comando: 'cavo' })).toEqual({
      tipo: 'usb_5V',
      correnteMa: 300,
      comando: 'cavo',
    });
    expect(di({ ...striscia, usb: true, corrente: '-3' })).toEqual(['corrente']);
    expect(di({ ricaricabile: true, ricarica: 'usb' })).toBeNull();
  });

  it('una lampadina salvata prima del 14.4b resta valida', () => {
    const esito = crea({});
    if (!esito.ok) throw new Error('bozza non valida');
    // `undefined` sparisce dal JSON, come il campo che manca nei progetti vecchi.
    const vecchia = JSON.parse(
      JSON.stringify({ ...esito.lampadina, alimentazione: undefined }),
    ) as unknown;
    expect(lampadinaUtenteSchema.parse(vecchia).alimentazione).toBeNull();
  });

  it('crea una lampadina valida, con la virgola decimale e i facoltativi vuoti a null', () => {
    const esito = crea({ code: '  ', cri: '' });
    expect(esito.ok).toBe(true);
    if (!esito.ok) return;
    expect(esito.lampadina).toMatchObject({
      id: 'utente-prova',
      watt: 8.5,
      lumen: 806,
      cctK: 2700,
      cctRangeK: null,
      code: null,
      cri: null,
      sizeMm: null,
      lengthM: null,
      origine: 'misura_utente',
      fotometria: null,
      checkedOn: '2026-10-31',
    });
  });

  it('segnala i campi obbligatori vuoti e i numeri scritti male', () => {
    expect(errori({ brand: ' ', model: '', watt: '', lumen: 'tanti' })).toEqual([
      'brand',
      'lumen',
      'model',
      'watt',
    ]);
    expect(errori({ lumen: '-5' })).toEqual(['lumen']);
    expect(errori({ cri: '120' })).toEqual(['cri']);
  });

  it('chiede la CCT giusta per il tipo di controllo', () => {
    expect(errori({ control: 'dimmable', cctK: '' })).toEqual(['cctK']);
    expect(errori({ control: 'rgb', cctK: '' })).toEqual([]);
    expect(errori({ control: 'tunable_white', cctMin: '', cctMax: '' })).toEqual([
      'cctMax',
      'cctMin',
    ]);
    expect(errori({ control: 'tunable_white', cctMin: '6500', cctMax: '2700' })).toEqual([
      'cctMin',
    ]);
    const esito = crea({ control: 'rgbcct', cctMin: '2000', cctMax: '6500' });
    expect(esito.ok && esito.lampadina.cctRangeK).toEqual([2000, 6500]);
    expect(esito.ok && esito.lampadina.cctK).toBeNull();
  });

  it('dimensioni: l’altezza senza diametro è un errore; la striscia vuole la lunghezza', () => {
    expect(errori({ altezza: '110' })).toEqual(['diametro']);
    expect(errori({ base: 'LED_STRIP', diametro: '10' })).toEqual(['lengthM']);
    const striscia = crea({ base: 'LED_STRIP', diametro: '10', lengthM: '2' });
    expect(striscia.ok && striscia.lampadina).toMatchObject({
      lengthM: 2,
      sizeMm: { d: 10, h: null },
    });
  });

  it('kit LED: chiede le misure del disco e quelle del fissaggio scelto, CE non verificata', () => {
    const kit = { base: 'MODULO_LED' as const, discoD: '125', discoSpessore: '30' };
    expect(errori({ base: 'MODULO_LED' })).toEqual(['discoD', 'discoSpessore']);
    const magneti = crea({ ...kit, magnetiNumero: '3', piastrina: 'no', ce: true });
    expect(magneti.ok && magneti.lampadina.modulo).toEqual({
      discoMm: { d: 125, spessore: 30 },
      fissaggio: { tipo: 'magneti', numero: 3, diametroMm: null, piastrinaFornita: false },
      driver: { tipo: 'integrato' },
      alimentazione: { tipo: 'rete_230V' },
      latoEmissione: 'opposta_al_fissaggio',
      ce: { dichiarata: true, sourceIds: [] },
      // Il form non chiede i limiti delle istruzioni: restano «non dichiarati».
      limiti: LIMITI_NON_DICHIARATI,
    });
    expect(magneti.ok && magneti.lampadina.origine).toBe('misura_utente');
    expect(errori({ ...kit, fissaggio: 'viti', viteFori: '2,5' })).toEqual(['viteFori']);
    expect(errori({ ...kit, driver: 'esterno', driverL: '80' }).sort()).toEqual([
      'driverH',
      'driverW',
    ]);
    expect(errori({ ...kit, alimentazione: 'bassa_tensione' })).toEqual(['volt']);
    const esterno = crea({
      ...kit,
      fissaggio: 'viti',
      viteInterasse: '100',
      driver: 'esterno',
      driverL: '80',
      driverW: '30',
      driverH: '20',
      alimentazione: 'bassa_tensione',
      volt: '24',
    });
    expect(esterno.ok && esterno.lampadina.modulo).toMatchObject({
      fissaggio: { tipo: 'viti', fori: null, interasseMm: 100, diametroForoMm: null },
      driver: { tipo: 'esterno', dimensioniMm: { l: 80, w: 30, h: 20 }, cavoMm: null },
      alimentazione: { tipo: 'bassa_tensione', volt: 24 },
    });
    // Le altre lampadine non hanno il modulo, anche se la bozza ne conserva i campi.
    const e27 = crea({ ...kit, base: 'E27' });
    expect(e27.ok && e27.lampadina.modulo).toBeNull();
  });

  it('il file IES compila flusso, potenza e nomi senza cancellare quelli già scritti', () => {
    const testo = readFileSync(
      join(import.meta.dirname, 'fixtures', 'fotometria', 'isotropa-1000lm.ies'),
      'utf-8',
    );
    const esito = leggiIes(testo);
    if (!esito.ok) throw new Error(esito.errore);
    const vuota = bozzaConFotometria(bozzaVuota(), 'isotropa.ies', esito.fotometria);
    expect(vuota).toMatchObject({
      brand: 'Lampalux (file di prova)',
      model: 'Sorgente isotropa ideale',
      lumen: '1000',
      watt: '8',
      beamAngleDeg: '',
    });
    const scritta = bozzaConFotometria(bozza({ brand: 'Mia' }), 'isotropa.ies', esito.fotometria);
    expect(scritta.brand).toBe('Mia');
    const lampadina = creaLampadina(scritta, 'utente-ies', '2026-10-31');
    expect(lampadina.ok && lampadina.lampadina.fotometria?.nomeFile).toBe('isotropa.ies');
  });

  it('gli id nuovi sono validi e non possono coincidere con quelli del database', () => {
    const id = nuovoIdLampadina();
    expect(id).toMatch(/^utente-[a-z0-9]+$/);
    expect(LAMPADINE.some((l) => l.id.startsWith('utente-'))).toBe(false);
  });
});

describe('lampadine personalizzate nel progetto', () => {
  it('un progetto salvato prima di questo campo si apre con l’elenco vuoto', () => {
    const progetto = creaProgettoPredefinito('Prova');
    const vecchia: Record<string, unknown> = { ...progetto.lampadina };
    delete vecchia['personalizzate'];
    const esito = leggiProgetto({ ...progetto, lampadina: vecchia });
    expect(esito.ok && esito.progetto.lampadina.personalizzate).toEqual([]);
  });

  it('una lampadina personalizzata salvata prima dei kit LED si apre con modulo null', () => {
    const creata = crea({});
    if (!creata.ok) throw new Error(creata.errori.join());
    const vecchia: Record<string, unknown> = { ...creata.lampadina };
    delete vecchia['modulo'];
    const progetto = creaProgettoPredefinito('Prova');
    const esito = leggiProgetto({
      ...progetto,
      lampadina: { ...progetto.lampadina, personalizzate: [vecchia] },
    });
    expect(esito.ok && esito.progetto.lampadina.personalizzate[0]?.modulo).toBeNull();
  });

  it('una lampadina personalizzata con la sua distribuzione si salva e si rilegge', () => {
    const testo = readFileSync(
      join(import.meta.dirname, 'fixtures', 'fotometria', 'isotropa-1000lm.ies'),
      'utf-8',
    );
    const ies = leggiIes(testo);
    if (!ies.ok) throw new Error(ies.errore);
    const creata = creaLampadina(
      bozzaConFotometria(bozza({}), 'f.ies', ies.fotometria),
      'utente-a',
      '2026-10-31',
    );
    if (!creata.ok) throw new Error(creata.errori.join());
    const progetto = creaProgettoPredefinito('Prova');
    const salvato = JSON.parse(
      JSON.stringify({
        ...progetto,
        lampadina: { ...progetto.lampadina, personalizzate: [creata.lampadina] },
      }),
    ) as unknown;
    const esito = leggiProgetto(salvato);
    expect(esito.ok && esito.progetto.lampadina.personalizzate[0]).toEqual(creata.lampadina);
  });
});

describe('filtri dell’elenco', () => {
  it('senza filtri mostra tutto; ogni filtro restringe', () => {
    expect(filtraLampadine(LAMPADINE, filtriVuoti())).toHaveLength(LAMPADINE.length);
    const smart = filtraLampadine(LAMPADINE, { ...filtriVuoti(), smart: 'si' });
    const nonSmart = filtraLampadine(LAMPADINE, { ...filtriVuoti(), smart: 'no' });
    expect(smart.length + nonSmart.length).toBe(LAMPADINE.length);
    expect(smart.every((l) => l.smart)).toBe(true);
    const gu10 = filtraLampadine(LAMPADINE, { ...filtriVuoti(), base: 'GU10', control: 'rgbcct' });
    expect(gu10.length).toBeGreaterThan(0);
    expect(gu10.every((l) => l.base === 'GU10' && l.control === 'rgbcct')).toBe(true);
    const lumen = filtraLampadine(LAMPADINE, { ...filtriVuoti(), lumenMin: 800, lumenMax: 1000 });
    expect(lumen.every((l) => l.lumen >= 800 && l.lumen <= 1000)).toBe(true);
  });

  it('il filtro per attacco trova i kit LED piatti, e solo quelli', () => {
    expect(opzioniFiltro(LAMPADINE, filtriVuoti(), 'base')).toContain('MODULO_LED');
    const kit = filtraLampadine(LAMPADINE, { ...filtriVuoti(), base: 'MODULO_LED' });
    expect(kit.length).toBeGreaterThanOrEqual(4);
    expect(kit.every((l) => l.base === 'MODULO_LED' && l.modulo !== null)).toBe(true);
    const f = scegliFiltro(filtriVuoti(), 'brand', 'LEDVANCE');
    expect(opzioniFiltro(LAMPADINE, f, 'base')).toContain('MODULO_LED');
  });

  it('il limite del cursore dei lumen copre la lampadina più potente', () => {
    const massimo = lumenMassimi(LAMPADINE);
    expect(massimo % 100).toBe(0);
    expect(LAMPADINE.every((l) => l.lumen <= massimo)).toBe(true);
  });

  it('le tendine compaiono una alla volta e l’elenco solo dopo il produttore', () => {
    let f = filtriVuoti();
    expect(tendineVisibili(f)).toBe(1);
    expect(elencoVisibile(f)).toBe(false);
    f = scegliFiltro(f, 'brand', 'IKEA');
    expect(tendineVisibili(f)).toBe(2);
    expect(elencoVisibile(f)).toBe(true);
    f = scegliFiltro(f, 'base', QUALSIASI);
    expect(tendineVisibili(f)).toBe(3);
    f = scegliFiltro(f, 'control', QUALSIASI);
    expect(lumenVisibili(f)).toBe(false);
    f = scegliFiltro(f, 'smart', QUALSIASI);
    expect(tendineVisibili(f)).toBe(4);
    expect(lumenVisibili(f)).toBe(true);
    // «Tutti» non restringe.
    expect(filtraLampadine(LAMPADINE, f).every((l) => l.brand === 'IKEA')).toBe(true);
    expect(filtraLampadine(LAMPADINE, f).length).toBe(
      LAMPADINE.filter((l) => l.brand === 'IKEA').length,
    );
  });

  it('le opzioni dipendono dai filtri già scelti', () => {
    const tutti = opzioniFiltro(LAMPADINE, filtriVuoti(), 'base');
    const f = scegliFiltro(filtriVuoti(), 'brand', 'V-TAC');
    const vtac = opzioniFiltro(LAMPADINE, f, 'base');
    expect(vtac).toEqual(
      [...new Set(LAMPADINE.filter((l) => l.brand === 'V-TAC').map((l) => l.base))].sort(),
    );
    expect(vtac.length).toBeLessThan(tutti.length);
    // Le opzioni di una tendina non dipendono da quelle che vengono dopo.
    const conBase = scegliFiltro(f, 'base', 'E27');
    expect(opzioniFiltro(LAMPADINE, conBase, 'base')).toEqual(vtac);
    expect(opzioniFiltro(LAMPADINE, conBase, 'control')).toEqual(['fixed']);
    expect(opzioniFiltro(LAMPADINE, filtriVuoti(), 'smart')).toEqual(['si', 'no']);
  });

  it('cambiare un filtro azzera quelli successivi e i lumen', () => {
    let f = scegliFiltro(filtriVuoti(), 'brand', 'IKEA');
    f = scegliFiltro(f, 'base', 'GU10');
    f = scegliFiltro(f, 'control', 'rgbcct');
    f = { ...f, lumenMin: 400 };
    const g = scegliFiltro(f, 'brand', 'Philips Hue');
    expect(g).toEqual({ ...filtriVuoti(), brand: 'Philips Hue' });
  });
});
