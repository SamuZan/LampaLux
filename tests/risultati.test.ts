import { describe, expect, it } from 'vitest';
import { LAMPADINE } from '../src/data/lampadine.ts';
import { pareteFisica } from '../src/geometry/pareteFisica.ts';
import type { Griglia } from '../src/geometry/superficie.ts';
import { areaBocche } from '../src/physics/paralume.ts';
import type { DatiParalume } from '../src/store/esitoGeometria.ts';
import { lumenStimati, statoIniziale } from '../src/store/luce.ts';
import { creaProgettoPredefinito } from '../src/store/predefiniti.ts';
import type { Progetto } from '../src/store/schema.ts';
import { calcolaRisultati, triangoliParete } from '../src/steps/risultatiProgetto.ts';

/** Pannello dei risultati (step 6): dati del progetto → fisica, energia, filamento. */

/** Parete cilindrica di raggio r e altezza h, come la griglia del worker. */
function cilindro(r: number, h: number, segmenti = 48, anelli = 12): Griglia {
  const punti = [];
  for (let i = 0; i < anelli; i++) {
    for (let j = 0; j < segmenti; j++) {
      const a = (2 * Math.PI * j) / segmenti;
      punti.push({ x: r * Math.cos(a), y: r * Math.sin(a), z: (h * i) / (anelli - 1) });
    }
  }
  return { anelli, segmenti, punti };
}

const lampadina = LAMPADINE.find((l) => l.watt > 0 && l.lumen > 0);
if (!lampadina) throw new Error('database delle lampadine vuoto');

const GRIGLIA = cilindro(80, 220);
const PARETE = pareteFisica(GRIGLIA, 1.6);
const DATI: DatiParalume = { volumeMm3: 50_000, pareteFisica: PARETE };

function progetto(modifica: (p: Progetto) => Progetto = (p) => p): Progetto {
  const p = creaProgettoPredefinito('Prova');
  return modifica({
    ...p,
    lampadina: { ...p.lampadina, ...statoIniziale(lampadina as NonNullable<typeof lampadina>) },
    materiale: { ...p.materiale, filamentId: 'prusament-pla-pristine-white' },
  });
}

describe('parete dalla griglia del worker', () => {
  it('due triangoli per quadrilatero, con due bocche chiuse dagli anelli estremi', () => {
    const tri = triangoliParete(PARETE, () => 0);
    expect(tri).toHaveLength(2 * (GRIGLIA.anelli - 1) * GRIGLIA.segmenti);
    const poligono = (GRIGLIA.segmenti / 2) * 80 ** 2 * Math.sin((2 * Math.PI) / GRIGLIA.segmenti);
    expect(areaBocche(tri)).toBeCloseTo(2 * poligono, 6);
    expect(tri.every((t) => t.spessoreMm === 1.6 && !t.aperto)).toBe(true);
  });

  it('il materiale segue l’altezza relativa del triangolo (zone AMS)', () => {
    const tri = triangoliParete(PARETE, (z) => (z < 0.5 ? 0 : 1));
    const sopra = tri.filter((t) => t.materiale === 1);
    // La fila a metà altezza si divide: il triangolo con due vertici in basso resta sotto.
    expect(sopra.length).toBe(tri.length / 2);
    expect(sopra.every((t) => (t.a[2] + t.b[2] + t.c[2]) / 3 > 100)).toBe(true);
  });
});

describe('luce in uscita', () => {
  it('senza lampadina, spenta, senza materiale o senza forma: dice cosa manca', () => {
    const vuoto = creaProgettoPredefinito('Vuoto');
    vuoto.lampadina.bulbId = null;
    expect(calcolaRisultati(vuoto, DATI, null).luce).toEqual({ ok: false, motivo: 'lampadina' });
    const spenta = progetto((p) => ({ ...p, lampadina: { ...p.lampadina, acceso: false } }));
    expect(calcolaRisultati(spenta, DATI, null).luce).toEqual({ ok: false, motivo: 'spenta' });
    const senza = progetto((p) => ({ ...p, materiale: { ...p.materiale, filamentId: null } }));
    expect(calcolaRisultati(senza, DATI, null).luce).toEqual({ ok: false, motivo: 'materiale' });
    expect(calcolaRisultati(progetto(), null, null).luce).toEqual({
      ok: false,
      motivo: 'geometria',
    });
    expect(calcolaRisultati(progetto(), { ...DATI, pareteFisica: null }, null).luce).toEqual({
      ok: false,
      motivo: 'modello_importato',
    });
  });

  it('un filamento senza TD (nemmeno stimato) chiede la calibrazione', () => {
    const p = progetto((q) => ({
      ...q,
      materiale: { ...q.materiale, filamentId: 'bambu-pla-translucent-teal' },
    }));
    expect(calcolaRisultati(p, DATI, null).luce).toEqual({ ok: false, motivo: 'senza_td' });
  });

  it('lumen emessi = step 3; in uscita mai di più; colore e luminanza calcolati', () => {
    const p = progetto();
    const r = calcolaRisultati(p, DATI, null);
    expect(r.flussoEmessoLm).toBeCloseTo(lumenStimati(lampadina, p.lampadina), 9);
    if (!r.luce.ok) throw new Error(r.luce.motivo);
    const { paralume } = r.luce;
    expect(paralume.flussoIngressoLm).toBeCloseTo(r.flussoEmessoLm ?? NaN, 9);
    expect(paralume.flussoUscitaLm).toBeLessThanOrEqual(paralume.flussoIngressoLm);
    // Bianco coprente con le bocche aperte: si perde poco.
    expect(paralume.perdita).toBeGreaterThan(0);
    expect(paralume.perdita).toBeLessThan(0.3);
    expect(paralume.luminanzaMediaCdM2).toBeGreaterThan(0);
    expect(paralume.colore.schermo.hex).toMatch(/^#[0-9a-f]{6}$/);
  });

  it('un materiale calibrato e le zone AMS entrano nel calcolo', () => {
    const base = calcolaRisultati(progetto(), DATI, null);
    const scuro = progetto((p) => ({
      ...p,
      materiale: {
        ...p.materiale,
        zone: [{ id: 'z1', filamentId: 'prusament-pla-jet-black', da: 0, a: 1 }],
      },
    }));
    const r = calcolaRisultati(scuro, DATI, null);
    if (!base.luce.ok || !r.luce.ok) throw new Error('luce non calcolata');
    expect(r.luce.paralume.ripartizioneLm.trasmessa).toBeLessThan(
      base.luce.paralume.ripartizioneLm.trasmessa / 2,
    );
  });

  it('i fori della parete fisica fanno uscire più luce', () => {
    // Un foro rettangolare largo 20 colonne e alto 5 anelli (coordinate della griglia).
    const foro = [10, 3, 30, 3, 30, 8, 10, 8];
    const conForo: DatiParalume = { ...DATI, pareteFisica: pareteFisica(GRIGLIA, 1.6, [foro]) };
    const pieno = calcolaRisultati(progetto(), DATI, null).luce;
    const forato = calcolaRisultati(progetto(), conForo, null).luce;
    if (!pieno.ok || !forato.ok) throw new Error('luce non calcolata');
    expect(forato.paralume.flussoUscitaLm).toBeGreaterThan(pieno.paralume.flussoUscitaLm);
    expect(forato.paralume.ripartizioneLm.diretta).toBeGreaterThan(
      pieno.paralume.ripartizioneLm.diretta,
    );
  });
});

describe('energia e filamento', () => {
  it('energia in un anno = W × ore × 365; il costo solo con il prezzo impostato', () => {
    const p = progetto();
    const r = calcolaRisultati(p, DATI, null);
    const kwh = (lampadina.watt / 1000) * p.simulazione.costi.oreUsoGiorno * 365;
    expect(r.energia?.kwhAnno).toBeCloseTo(kwh, 9);
    expect(r.energia?.costoAnnoEuro).toBeNull();
    const conPrezzo = progetto((q) => ({
      ...q,
      simulazione: {
        ...q.simulazione,
        costi: { ...q.simulazione.costi, prezzoEnergiaEuroKwh: 0.3 },
      },
    }));
    expect(calcolaRisultati(conPrezzo, DATI, null).energia?.costoAnnoEuro).toBeCloseTo(
      kwh * 0.3,
      9,
    );
  });

  it('grammi = volume × densità; il supporto è contato pieno; costo con il prezzo al kg', () => {
    const p = progetto((q) => ({
      ...q,
      materiale: { ...q.materiale, filamentId: 'bambu-pla-basic-red' },
      simulazione: {
        ...q.simulazione,
        costi: { ...q.simulazione.costi, prezzoFilamentoEuroKg: 20 },
      },
    }));
    const f = calcolaRisultati(p, DATI, 100_000).filamento;
    if (!f) throw new Error('densità mancante');
    expect(f.densitaGcm3).toBe(1.24);
    expect(f.grammiParalume).toBeCloseTo(62, 9);
    expect(f.grammiSupportoMassimi).toBeCloseTo(124, 9);
    expect(f.costoParalumeEuro).toBeCloseTo(1.24, 9);
    expect(f.sourceIds.length).toBeGreaterThan(0);
  });

  it('in vase mode il paralume è una linea di parete, non il solido pieno', () => {
    const p = progetto((q) => ({
      ...q,
      materiale: { ...q.materiale, filamentId: 'bambu-pla-basic-red' },
      paralume: { ...q.paralume, parete: { ...q.paralume.parete, modalita: 'vase_mode' } },
    }));
    const f = calcolaRisultati(p, DATI, null).filamento;
    const lato = 2 * 80 * Math.sin(Math.PI / GRIGLIA.segmenti);
    const area = GRIGLIA.segmenti * lato * 220;
    expect(f?.vaseMode).toBe(true);
    expect(f?.grammiParalume).toBeCloseTo((area * 0.4 * 1.24) / 1000, 6);
  });

  it('senza densità dichiarata non si inventano grammi', () => {
    const p = progetto();
    p.materiale.filamentId = 'prusament-pla-premium-mystic-green';
    expect(calcolaRisultati(p, DATI, null).filamento).toBeNull();
  });
});
