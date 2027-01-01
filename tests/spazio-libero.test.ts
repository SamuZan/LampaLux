import { describe, expect, it } from 'vitest';
import type { ModuloLed } from '../src/data/schemaLampadina.ts';
import {
  distanzaLampadinaDiffusore,
  quotaSorgenteMm,
  sorgenteModulo,
} from '../src/geometry/attacco.ts';
import {
  distanzaModello,
  distanzaParete,
  occupatoDallaBase,
  postoPortalampada,
  profiloSpazio,
  spazioLibero,
} from '../src/geometry/spazioLibero.ts';
import { LAMPADINE } from '../src/data/lampadine.ts';
import { progettoLuce } from '../src/steps/risultatiProgetto.ts';
import { creaProgettoPredefinito } from '../src/store/predefiniti.ts';

/** Volume da lasciare libero intorno alla lampadina (src/geometry/spazioLibero.ts). */

const base = creaProgettoPredefinito('Prova').paralume;
const paralume = {
  ...base,
  altezzaMm: 200,
  attacco: { ...base.attacco, distanzaMinimaMm: 30 },
};
const E27 = { base: 'E27' as const, sizeMm: { d: 60, h: 110 }, modulo: null };

/** Un triangolo verticale (o piano) a distanza `r` dall'asse. */
const triangolo = (punti: number[], aperto = 0) => ({
  posizioni: Float64Array.from(punti),
  aperti: Uint8Array.from([aperto]),
  spessoriMm: Float64Array.from([1]),
});

describe('spazio da lasciare libero', () => {
  it('è la lampadina a metà altezza più la distanza minima', () => {
    const s = spazioLibero(paralume, E27);
    expect(s).toEqual({ raggio: 30, da: 45, a: 155, minimoMm: 30, verso: null });
    if (!s) return;
    const profilo = profiloSpazio(s);
    expect(Math.max(...profilo.map(([r]) => r))).toBeCloseTo(60, 6);
    expect(profilo[0]).toEqual([0, 15]);
    expect(profilo[profilo.length - 1]).toEqual([0, 185]);
  });

  it('senza misure dichiarate non si inventa', () => {
    expect(spazioLibero(paralume, { ...E27, sizeMm: null })).toBeNull();
  });

  it('con la striscia LED è la colonna, sul lato dell’attacco', () => {
    const attacco = { ...paralume.attacco, tipo: 'LED_STRIP' as const, parametri: {} };
    const striscia = { base: 'LED_STRIP' as const, sizeMm: null, modulo: null };
    const basso = spazioLibero(
      { ...paralume, attacco: { ...attacco, posizione: 'basso' } },
      striscia,
    );
    const alto = spazioLibero(
      { ...paralume, attacco: { ...attacco, posizione: 'alto' } },
      striscia,
    );
    expect(basso).toMatchObject({ raggio: 15, da: 4, a: 124 });
    expect(alto).toMatchObject({ raggio: 15, da: 76, a: 196 });
  });

  it('con un kit LED piatto conta solo davanti alla faccia', () => {
    const lampadina = LAMPADINE.find((l) => l.modulo);
    const modulo = lampadina?.modulo as ModuloLed;
    const s = spazioLibero(paralume, { base: 'MODULO_LED', sizeMm: null, modulo });
    const { quotaMm, verso } = sorgenteModulo(paralume, modulo);
    expect(s).toMatchObject({ da: quotaMm, a: quotaMm, verso: verso === 'alto' ? 1 : -1 });
  });

  it('misura la distanza dalla parete, senza contare fori e piani dell’attacco', () => {
    const s = spazioLibero(paralume, E27);
    if (!s) throw new Error('spazio mancante');
    const verticale = [75, -1, 90, 75, 1, 90, 75, 0, 110];
    expect(distanzaParete(s, triangolo(verticale), true)).toBeCloseTo(45, 1);
    expect(distanzaParete(s, triangolo(verticale, 1), true)).toBe(Infinity);
    const piano = [0, 0, 40, 10, 0, 40, 0, 10, 40];
    expect(distanzaParete(s, triangolo(piano), true)).toBe(Infinity);
    expect(distanzaParete(s, triangolo(piano), false)).toBeCloseTo(5, 6);
  });

  it('trova il punto più vicino anche in mezzo a un triangolo grande', () => {
    const s = spazioLibero(paralume, E27);
    if (!s) throw new Error('spazio mancante');
    // Parete piana a 50 mm dall'asse: nessuno dei suoi vertici è il punto più vicino.
    const grande = [50, -300, -200, 50, 300, -200, 50, 0, 700];
    expect(distanzaParete(s, triangolo(grande), true)).toBeCloseTo(20, 1);
  });

  it('di un modello importato lascia fuori ciò che sta oltre l’attacco', () => {
    const s = spazioLibero(paralume, E27);
    if (!s) throw new Error('spazio mancante');
    const mesh = {
      // Un sostegno sotto la lampadina (z < 45) e una parete a 70 mm.
      posizioni: Float32Array.from([
        ...[0, 0, 40, 10, 0, 40, 0, 10, 40],
        ...[70, -5, 90, 70, 5, 90, 70, 0, 110],
      ]),
      indici: Uint32Array.from([0, 1, 2, 3, 4, 5]),
    };
    expect(distanzaModello(s, mesh, 'basso')).toBeCloseTo(40, 1);
    expect(distanzaModello(s, mesh, 'alto')).toBeCloseTo(5, 1);
  });
});

describe('posizione vera della lampadina', () => {
  const lunga = { ...E27, sizeMm: { d: 60, h: 140 } };
  const con = (modifiche: Partial<typeof paralume.attacco>) => ({
    ...paralume,
    attacco: {
      ...paralume.attacco,
      tipo: 'E27' as const,
      fissaggio: 'raccordo' as const,
      parametri: {},
      ...modifiche,
    },
  });
  const basso = con({ posizione: 'basso' });
  const alto = con({ posizione: 'alto' });

  it('al centro se ci sta, altrimenti dove la porta il portalampada', () => {
    expect(quotaSorgenteMm(basso, E27)).toBe(100);
    // Crociera 4 + portalampada 61,3 − innesto 27 + mezza lampadina 70.
    expect(quotaSorgenteMm(basso, lunga)).toBeCloseTo(108.3, 6);
    expect(quotaSorgenteMm(alto, lunga)).toBeCloseTo(91.7, 6);
  });

  it('resta al centro quando il portalampada non si conosce', () => {
    expect(quotaSorgenteMm(basso, null)).toBe(100);
    expect(quotaSorgenteMm(basso, { ...lunga, sizeMm: null })).toBe(100);
    for (const m of [
      { fissaggio: 'ghiera' as const },
      { integrato: false },
      { tipo: 'G9' as const },
    ])
      expect(quotaSorgenteMm(con(m), lunga)).toBe(100);
  });

  it('spazio libero, luce e diffusore usano la stessa quota', () => {
    for (const p of [basso, alto]) {
      const quota = quotaSorgenteMm(p, lunga);
      const s = spazioLibero(p, lunga);
      expect(((s?.da ?? 0) + (s?.a ?? 0)) / 2).toBeCloseTo(quota, 9);
    }
    const progetto = creaProgettoPredefinito('Prova');
    const lampadina = { ...LAMPADINE.find((l) => l.base === 'E27'), ...lunga, id: 'lunga' };
    progetto.lampadina = {
      ...progetto.lampadina,
      bulbId: 'lunga',
      personalizzate: [lampadina] as unknown as typeof progetto.lampadina.personalizzate,
    };
    expect(progettoLuce({ ...progetto, paralume: basso }).spostaLampadinaMm).toBeCloseTo(8.3, 6);
    expect(progettoLuce({ ...progetto, paralume: alto }).spostaLampadinaMm).toBeCloseTo(-8.3, 6);
    // Chiusura sopra la lampadina: la distanza è la stessa con l'attacco sopra o sotto.
    const diffusore = {
      ...paralume.diffusore,
      attivo: true,
      chiusura: 'disco' as const,
      diametroMm: 130,
      altezzaMm: 185,
    };
    const distanze = [basso, alto].map(
      (p) => distanzaLampadinaDiffusore({ ...p, diffusore }, lunga.sizeMm, null)?.distanzaMm ?? NaN,
    );
    expect(distanze[0]).toBeCloseTo(distanze[1] ?? NaN, 9);
    // Cima della lampadina a 178,3 mm, sotto il disco.
    expect(distanze[0]).toBeCloseTo(4 + 185 - diffusore.spessoreMm - 178.3, 6);
  });
});

describe('spazi già occupati', () => {
  const { lampada } = creaProgettoPredefinito('Prova');
  const supporto = {
    quotaParalumeMm: 20,
    improntaMm: [
      [90, 0],
      [0, 90],
      [-90, 0],
      [0, -90],
    ] as [number, number][],
    powerBank: null,
  };

  it('il portalampada E27 sta sopra la crociera e la lampadina gli entra dentro', () => {
    const s = spazioLibero(paralume, E27);
    if (!s) throw new Error('spazio mancante');
    const attacco = { ...paralume.attacco, tipo: 'E27' as const, parametri: {} };
    const basso = { ...paralume, attacco: { ...attacco, posizione: 'basso' as const } };
    // Bocca a 45 + 27 mm, corpo e cappuccio alti 43,8 + 17,5 mm, poi il tubetto fino alla crociera.
    const [corpo, tubetto] = postoPortalampada(basso, s)?.parti ?? [];
    expect(corpo?.raggio).toBe(19.25);
    expect(corpo?.da).toBeCloseTo(10.7, 6);
    expect(corpo?.a).toBeCloseTo(72, 6);
    expect(tubetto).toMatchObject({ raggio: 5, da: 4 });
    expect(tubetto?.a).toBeCloseTo(10.7, 6);
    const alto = { ...paralume, attacco: { ...attacco, posizione: 'alto' as const } };
    const [specchiato] = postoPortalampada(alto, s)?.parti ?? [];
    expect(specchiato?.da).toBeCloseTo(128, 6);
    expect(specchiato?.a).toBeCloseTo(189.3, 6);
    // Lampadina più lunga: prima si sposta dal centro, poi non entra più.
    const lunga = { ...E27, sizeMm: { d: 60, h: 140 } };
    const prova = (altezza: number) => {
      const p = { ...basso, altezzaMm: altezza };
      const spazio = spazioLibero(p, lunga);
      return spazio && postoPortalampada(p, spazio);
    };
    const spostata = prova(200);
    expect(spostata?.senzaPosto).toBe(false);
    expect(spostata?.spostaMm).toBeCloseTo(8.3, 6);
    expect(spostata?.parti).toHaveLength(1);
    expect(spostata?.parti[0]?.da).toBe(4);
    expect(prova(217)?.spostaMm).toBe(0);
    // Crociera 4 + portalampada 61,3 − innesto 27 + lampadina 140 = 178,3 mm.
    expect(prova(170)).toMatchObject({ parti: [], senzaPosto: true, alzaMm: 9 });
    expect(prova(179)?.senzaPosto).toBe(false);
    expect(
      postoPortalampada({ ...basso, attacco: { ...attacco, integrato: false } }, s),
    ).toBeNull();
  });

  it('con la ghiera, o senza misure, mostra solo il posto del portalampada', () => {
    const s = spazioLibero(paralume, E27);
    if (!s) throw new Error('spazio mancante');
    const attacco = { ...paralume.attacco, posizione: 'basso' as const, parametri: {} };
    for (const modo of [
      { tipo: 'E27' as const, fissaggio: 'ghiera' as const },
      { tipo: 'GU10' as const, fissaggio: 'raccordo' as const },
    ]) {
      const p = { ...paralume, attacco: { ...attacco, ...modo } };
      expect(postoPortalampada(p, s)?.parti).toMatchObject([{ da: 4, a: 45 }]);
      expect(postoPortalampada(p, { ...s, da: 2 })).toEqual({
        parti: [],
        senzaPosto: true,
        alzaMm: null,
        spostaMm: 0,
      });
    }
  });

  it('con il filo c’è il cavo fino al bordo e un pezzo fuori, con il power bank la sua scatola', () => {
    const tavolo = { ...lampada, tipo: 'tavolo' as const };
    const filo = occupatoDallaBase({ ...tavolo, alimentazione: { tipo: 'filo' } }, supporto);
    expect(filo.map((o) => o.tipo)).toEqual(['cavo', 'cavo', 'cavo']);
    expect(filo[1]).toMatchObject({ centro: [45, 0, 6], misure: [90, 8, 12] });
    // Fuori: dal bordo in poi, appoggiato al piano.
    expect(filo[2]).toMatchObject({ centro: [115, 0, 3.15], misure: [50, 6.3, 6.3], tondo: true });
    const alimentazione = {
      tipo: 'power_bank' as const,
      misureMm: { l: 60, w: 100, h: 20 },
      massaG: 200,
      energia: null,
    };
    const batteria = occupatoDallaBase(
      { ...tavolo, alimentazione },
      { ...supporto, powerBank: { baricentroMm: [10, 0, 15] } },
    );
    expect(batteria.map((o) => o.tipo)).toEqual(['cavo', 'power_bank']);
    expect(batteria[1]).toMatchObject({ misure: [100, 60, 20], centro: [10, 0, 15] });
    expect(
      occupatoDallaBase({ ...tavolo, alimentazione: { tipo: 'lampadina_ricaricabile' } }, supporto),
    ).toEqual([]);
  });
});
