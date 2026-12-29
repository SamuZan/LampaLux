import { describe, expect, it } from 'vitest';
import {
  caricaLampadine,
  LAMPADINE,
  lampadinaDbSchema,
  type LampadinaDb,
} from '../src/data/lampadine.ts';
import { ATTACCHI } from '../src/data/schemaLampadina.ts';

/** Database delle lampadine (src/data/bulbs) e suo schema (docs/database.md). */

const valida: LampadinaDb = {
  id: 'prova-e27',
  brand: 'Prova',
  model: 'Lampadina di prova',
  code: 'P1',
  base: 'E27',
  technology: 'led',
  watt: 8,
  lumen: 806,
  control: 'fixed',
  smart: false,
  cctK: 2700,
  cctRangeK: null,
  cri: 80,
  beamAngleDeg: null,
  sizeMm: { d: 60, h: 110 },
  lengthM: null,
  alimentazione: { tipo: 'rete_230V' },
  modulo: null,
  ricaricabile: null,
  maxTempC: null,
  sourceIds: ['scheda-prova'],
  verified: true,
  checkedOn: '2026-10-31',
};

/** Kit LED piatto valido: disco a magneti, driver integrato, CE scritta in una fonte. */
const modulo: NonNullable<LampadinaDb['modulo']> = {
  discoMm: { d: 125, spessore: 30 },
  fissaggio: { tipo: 'magneti', numero: 3, diametroMm: 10, piastrinaFornita: true },
  driver: { tipo: 'integrato' },
  alimentazione: { tipo: 'rete_230V' },
  latoEmissione: 'opposta_al_fissaggio',
  ce: { dichiarata: true, sourceIds: ['dichiarazione-prova'] },
  limiti: {
    nonCoprire: false,
    nonSuSuperficiInfiammabili: false,
    distanzaMinimaOggettiM: null,
    nonVersoAlto: false,
    sourceIds: ['istruzioni-prova'],
  },
};
/** Primo campo degli errori: «modulo» per tutto quello che sta dentro il modulo. */
const campiErrati = (voce: Partial<LampadinaDb>) => errori(voce).map((p) => p.split('.')[0]);

const kit: Partial<LampadinaDb> = {
  base: 'MODULO_LED',
  alimentazione: null,
  modulo,
  sizeMm: { d: 125, h: 30 },
};

const errori = (voce: Partial<LampadinaDb>) =>
  lampadinaDbSchema.safeParse({ ...valida, ...voce }).error?.issues.map((i) => i.path.join('.')) ??
  [];

describe('schema delle lampadine', () => {
  it('accetta una voce completa', () => {
    expect(errori({})).toEqual([]);
  });

  it('ricaricabile è facoltativo, con null per ciò che la scheda non dice (14.4a)', () => {
    // `undefined` sparisce dal JSON, come il campo che manca nei file.
    const senza = JSON.parse(JSON.stringify({ ...valida, ricaricabile: undefined })) as unknown;
    expect(lampadinaDbSchema.parse(senza).ricaricabile).toBeNull();
    const batteria = {
      autonomiaH: null,
      lumenABatteria: null,
      ricarica: null,
      telecomando: null,
      massaG: null,
      sourceIds: ['scheda-prova'],
    };
    expect(errori({ ricaricabile: batteria })).toEqual([]);
    expect(errori({ ricaricabile: { ...batteria, sourceIds: [] } })).toEqual([
      'ricaricabile.sourceIds',
    ]);
    expect(errori({ ricaricabile: { ...batteria, massaG: 0 } })).toEqual(['ricaricabile.massaG']);
    expect(errori({ base: 'LED_STRIP', lengthM: 2, ricaricabile: batteria })).toEqual([
      'ricaricabile',
    ]);
    expect(errori({ ...kit, ricaricabile: batteria })).toEqual(['ricaricabile']);
  });

  it('alimentazione: sempre scritta, una volta sola; la USB solo per le strisce (14.4b)', () => {
    const usb = { tipo: 'usb_5V', correnteMa: null, comando: null } as const;
    const aBatteria = {
      autonomiaH: null,
      lumenABatteria: null,
      ricarica: 'usb',
      telecomando: null,
      massaG: null,
      sourceIds: ['scheda-prova'],
    } as const;
    const soloBatteria = { ricaricabile: { ...aBatteria, sourceIds: ['scheda-prova'] } };
    expect(errori({ base: 'LED_STRIP', lengthM: 1, alimentazione: usb })).toEqual([]);
    expect(errori({ alimentazione: usb })).toEqual(['alimentazione']);
    expect(errori({ alimentazione: null })).toEqual(['alimentazione']);
    expect(errori({ ...kit, alimentazione: { tipo: 'rete_230V' } })).toEqual(['alimentazione']);
    expect(errori(soloBatteria)).toEqual(['alimentazione']);
    expect(errori({ ...soloBatteria, alimentazione: null })).toEqual([]);
    expect(
      errori({ base: 'LED_STRIP', lengthM: 1, alimentazione: { ...usb, correnteMa: 0 } }),
    ).toEqual(['alimentazione.correnteMa']);
  });

  it('una striscia LED richiede la lunghezza, una lampadina no', () => {
    expect(errori({ base: 'LED_STRIP' })).toContain('lengthM');
    expect(errori({ lengthM: 2 })).toContain('lengthM');
    expect(errori({ base: 'LED_STRIP', lengthM: 2, sizeMm: { d: 10, h: null } })).toEqual([]);
  });

  it('il campo modulo è obbligatorio per i kit LED e solo per quelli', () => {
    expect(errori(kit)).toEqual([]);
    expect(errori({ base: 'MODULO_LED' })).toContain('modulo');
    expect(errori({ modulo })).toContain('modulo');
    expect(errori({ base: 'LED_STRIP', lengthM: 2, modulo })).toContain('modulo');
  });

  it('un kit del database deve avere la marcatura CE scritta in una fonte', () => {
    const ce = (valore: unknown) =>
      campiErrati({ ...kit, modulo: { ...modulo, ce: valore } as never });
    expect(ce({ dichiarata: false, sourceIds: ['dichiarazione-prova'] })).toContain('modulo');
    expect(ce({ dichiarata: true, sourceIds: [] })).toContain('modulo');
    expect(ce(undefined)).toContain('modulo');
  });

  it('un kit del database deve avere i limiti delle istruzioni, con la fonte (R9)', () => {
    const limiti = (valore: unknown) =>
      campiErrati({ ...kit, modulo: { ...modulo, limiti: valore } as never });
    expect(limiti(undefined)).toContain('modulo');
    expect(limiti({ ...modulo.limiti, sourceIds: [] })).toContain('modulo');
    expect(limiti({ ...modulo.limiti, distanzaMinimaOggettiM: 0 })).toContain('modulo');
    expect(limiti(modulo.limiti)).toEqual([]);
  });

  it('il modulo ha le misure che servono al fissaggio e al driver', () => {
    const conModulo = (m: Partial<typeof modulo>) =>
      campiErrati({ ...kit, modulo: { ...modulo, ...m } as never });
    expect(conModulo({ discoMm: { d: 0, spessore: 30 } })).toContain('modulo');
    expect(
      conModulo({ fissaggio: { tipo: 'viti', fori: 2, interasseMm: 100, diametroForoMm: 4 } }),
    ).toEqual([]);
    expect(conModulo({ fissaggio: { tipo: 'viti', fori: 1.5 } as never })).toContain('modulo');
    expect(conModulo({ fissaggio: { tipo: 'clip' } })).toEqual([]);
    expect(
      conModulo({
        driver: { tipo: 'esterno', dimensioniMm: { l: 80, w: 30, h: 20 }, cavoMm: null },
        alimentazione: { tipo: 'bassa_tensione', volt: 24 },
      }),
    ).toEqual([]);
    // Driver esterno senza misure: l'inserto non saprebbe quanto fare grande il vano.
    expect(conModulo({ driver: { tipo: 'esterno' } as never })).toContain('modulo');
    expect(conModulo({ alimentazione: { tipo: 'bassa_tensione' } as never })).toContain('modulo');
  });

  it('la CCT è un valore oppure un intervallo crescente, mai entrambi', () => {
    expect(errori({ cctRangeK: [2700, 6500] })).toContain('cctK');
    expect(errori({ control: 'tunable_white', cctK: null, cctRangeK: [6500, 2700] })).toContain(
      'cctRangeK',
    );
  });

  it('il tipo di controllo decide quale CCT serve', () => {
    expect(errori({ control: 'tunable_white' })).toContain('cctRangeK');
    expect(errori({ control: 'dim_to_warm', cctK: null, cctRangeK: [2200, 2700] })).toEqual([]);
    expect(errori({ control: 'dimmable', cctK: null })).toContain('cctK');
    // Una RGB pura può non dichiarare alcun bianco.
    expect(errori({ control: 'rgb', cctK: null })).toEqual([]);
  });

  it('rifiuta valori impossibili e campi mancanti', () => {
    expect(errori({ lumen: 0 })).toContain('lumen');
    expect(errori({ cri: 120 })).toContain('cri');
    expect(errori({ beamAngleDeg: 400 })).toContain('beamAngleDeg');
    expect(errori({ checkedOn: '31/10/2026' })).toContain('checkedOn');
    expect(errori({ sourceIds: [] })).toContain('sourceIds');
    expect(errori({ id: 'Prova E27' })).toContain('id');
  });

  it('caricaLampadine segnala il file che non rispetta lo schema', () => {
    const guasto = { descrizione: '', lampadine: [{ ...valida, watt: -1 }] };
    expect(() => caricaLampadine({ 'rotto.json': guasto })).toThrow(/rotto\.json: .*watt/);
  });

  it('caricaLampadine rifiuta lo stesso id in due file', () => {
    const file = { descrizione: '', lampadine: [valida] };
    expect(() => caricaLampadine({ 'a.json': file, 'b.json': file })).toThrow(
      /b\.json: id "prova-e27" già usato in a\.json/,
    );
  });
});

describe('database delle lampadine', () => {
  it('contiene tra 30 e 50 lampadine valide', () => {
    expect(LAMPADINE.length).toBeGreaterThanOrEqual(30);
    expect(LAMPADINE.length).toBeLessThanOrEqual(50);
  });

  it('copre i produttori richiesti dalla specifica', () => {
    const marche = new Set(LAMPADINE.map((l) => l.brand));
    for (const attesa of [
      /^Philips$/,
      /^Philips Hue$/,
      /^(LEDVANCE|OSRAM)$/,
      /^IKEA$/,
      /^(Xiaomi|Yeelight)$/,
      /^Govee$/,
      /^Nanoleaf$/,
      /Tapo/,
      /^Shelly$/,
    ]) {
      expect(
        [...marche].some((m) => attesa.test(m)),
        String(attesa),
      ).toBe(true);
    }
  });

  it("ha almeno una lampadina per attacco e un'alogena per i controlli termici", () => {
    for (const base of ATTACCHI) {
      expect(
        LAMPADINE.some((l) => l.base === base),
        base,
      ).toBe(true);
    }
    expect(LAMPADINE.some((l) => l.technology === 'halogen')).toBe(true);
  });

  it('ha tra 4 e 8 kit LED piatti, ognuno con la CE scritta in una fonte', () => {
    const kit = LAMPADINE.filter((l) => l.base === 'MODULO_LED');
    expect(kit.length).toBeGreaterThanOrEqual(4);
    expect(kit.length).toBeLessThanOrEqual(8);
    for (const l of kit) {
      expect(l.modulo?.ce.dichiarata, l.id).toBe(true);
      expect(l.modulo?.ce.sourceIds.length, l.id).toBeGreaterThan(0);
      expect(l.modulo?.limiti.sourceIds.length, l.id).toBeGreaterThan(0);
      expect(l.sizeMm?.d, l.id).toBeGreaterThanOrEqual(l.modulo?.discoMm.d ?? Infinity);
    }
    expect(LAMPADINE.filter((l) => l.base !== 'MODULO_LED').every((l) => l.modulo === null)).toBe(
      true,
    );
  });

  it('le strisce LED non hanno un fascio: la simulazione lo leggerebbe come quello di un faretto', () => {
    for (const l of LAMPADINE.filter((x) => x.base === 'LED_STRIP')) {
      expect(l.beamAngleDeg, l.id).toBeNull();
    }
  });

  it('gli id sono unici in tutto il database', () => {
    expect(new Set(LAMPADINE.map((l) => l.id)).size).toBe(LAMPADINE.length);
  });

  it('ha efficienze plausibili (lm/W), per scoprire valori scambiati', () => {
    for (const l of LAMPADINE) {
      const efficienza = l.lumen / l.watt;
      expect(efficienza, l.id).toBeGreaterThan(5);
      expect(efficienza, l.id).toBeLessThan(250);
    }
  });
});
