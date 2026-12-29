import { describe, expect, it } from 'vitest';
import { LAMPADINE } from '../src/data/lampadine.ts';
import dati from '../src/data/powerbank.json';
import { autonomiaPowerBankH, filePowerBankSchema, POWER_BANK } from '../src/data/powerbank.ts';
import type { Lampadina, ModuloLed } from '../src/data/schemaLampadina.ts';
import { alimentazioneLuce, alimentazioniLampadina } from '../src/store/alimentazione.ts';
import { alimentazioneSchema } from '../src/store/schema.ts';

/** Luci USB a 5 V e power bank: dati e autonomia (compito 14.4b). */

const USB = LAMPADINE.filter((l) => alimentazioneLuce(l).tipo === 'usb_5V');

describe('alimentazioneLuce', () => {
  it('risponde per tutto il database, d’accordo con i campi della scheda', () => {
    for (const l of LAMPADINE) {
      const { tipo } = alimentazioneLuce(l);
      const attesa = l.modulo
        ? 'rete_230V'
        : l.ricaricabile?.ricarica === 'usb'
          ? 'batteria'
          : l.alimentazione?.tipo;
      expect(tipo, l.id).toBe(attesa);
      // Una lampadina con l'attacco non va mai con un power bank.
      if (l.base !== 'LED_STRIP')
        expect(alimentazioniLampadina(l), l.id).not.toContain('power_bank');
    }
  });

  it('ci sono da 3 a 6 luci USB, che vanno solo con il power bank', () => {
    expect(USB.length).toBeGreaterThanOrEqual(3);
    expect(USB.length).toBeLessThanOrEqual(6);
    for (const l of USB) expect(alimentazioniLampadina(l), l.id).toEqual(['power_bank']);
  });

  it('kit LED: si legge da modulo; 5 V con il driver esterno resta un kit da rete', () => {
    const kit = LAMPADINE.find((l) => l.modulo);
    if (!kit?.modulo) throw new Error('nessun kit');
    const { modulo } = kit;
    const con = (volt: number, driver: ModuloLed['driver']): Lampadina => ({
      ...kit,
      modulo: { ...modulo, driver, alimentazione: { tipo: 'bassa_tensione', volt } },
    });
    const esterno = {
      tipo: 'esterno',
      dimensioniMm: { l: 80, w: 30, h: 20 },
      cavoMm: null,
    } as const;
    expect(alimentazioneLuce(con(5, { tipo: 'integrato' })).tipo).toBe('usb_5V');
    expect(alimentazioneLuce(con(24, { tipo: 'integrato' })).tipo).toBe('rete_230V');
    expect(alimentazioneLuce(con(5, esterno)).tipo).toBe('rete_230V');
  });

  it('senza il campo (lampadine vecchie dell’utente) vale la rete', () => {
    const l = LAMPADINE.find((x) => x.base === 'E27' && !x.ricaricabile);
    if (!l) throw new Error('nessuna E27');
    expect(alimentazioneLuce({ ...l, alimentazione: null }).tipo).toBe('rete_230V');
  });
});

describe('power bank', () => {
  const [primo] = dati.powerbank;
  const valido = (modifiche: object) =>
    filePowerBankSchema.safeParse({ descrizione: '', powerbank: [{ ...primo, ...modifiche }] })
      .success;

  it('lo schema rifiuta misure non in ordine, valori impossibili e voci senza fonte', () => {
    expect(valido({})).toBe(true);
    expect(valido({ capacitaNominaleMah: null, correnteMaxMa: null })).toBe(true);
    expect(valido({ misureMm: { l: 15, w: 73, h: 138 } })).toBe(false);
    expect(valido({ massaG: 0 })).toBe(false);
    expect(valido({ sourceIds: [] })).toBe(false);
    expect(valido({ bassoConsumo: { modo: 'si_spegne', sourceIds: [] } })).toBe(false);
    expect(
      filePowerBankSchema.safeParse({ descrizione: '', powerbank: [primo, primo] }).success,
    ).toBe(false);
  });

  it('da 4 a 6 modelli, che si possono mettere nel progetto così come sono', () => {
    expect(POWER_BANK.length).toBeGreaterThanOrEqual(4);
    expect(POWER_BANK.length).toBeLessThanOrEqual(6);
    for (const p of POWER_BANK) {
      const { misureMm, massaG, capacitaNominaleMah: energia } = p;
      const alimentazione = { tipo: 'power_bank', misureMm, massaG, energia };
      expect(alimentazioneSchema.safeParse(alimentazione).success, p.id).toBe(true);
    }
  });

  it('la capacità nominale non è quella delle celle, scritta nel nome', () => {
    for (const p of POWER_BANK) {
      const celle = Number(/\d{4,5}/.exec(p.model)?.[0] ?? NaN);
      if (p.capacitaNominaleMah !== null && !Number.isNaN(celle)) {
        // 3,7 V ÷ 5 V = 0,74, meno le perdite.
        expect(p.capacitaNominaleMah, p.id).toBeLessThan(celle * 0.74);
      }
    }
  });

  it('autonomia: capacità in uscita × 5 V ÷ watt, nessuna stima senza capacità', () => {
    // 6000 mAh a 5 V sono 30 Wh.
    expect(autonomiaPowerBankH(6000, 1.5)).toBeCloseTo(20);
    expect(autonomiaPowerBankH(6000, 10)).toBeCloseTo(3);
    expect(autonomiaPowerBankH(null, 1.5)).toBeNull();
  });
});
