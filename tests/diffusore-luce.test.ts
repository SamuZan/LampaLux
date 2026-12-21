import Module, { type ManifoldToplevel } from 'manifold-3d';
import { beforeAll, describe, expect, it } from 'vitest';
import { FILAMENTI } from '../src/data/filamenti.ts';
import { LAMPADINE } from '../src/data/lampadine.ts';
import {
  misureDiffusore,
  pareteDiffusore,
  quoteGuida,
  type PianoGuida,
} from '../src/geometry/diffusore.ts';
import { LARGHEZZA_LINEA_MM } from '../src/geometry/pattern/comune.ts';
import { generaParalume } from '../src/geometry/pipeline.ts';
import type { PareteFisica } from '../src/geometry/tipi.ts';
import { INDICE_RIFRAZIONE_PLA } from '../src/physics/constants.ts';
import { distribuzioneIsotropa, type Vec3 } from '../src/physics/distribuzione.ts';
import {
  angoloPenombra,
  larghezzaPenombraMm,
  mappaTrasmissione,
  mediaSfera,
  texelDaDirezione,
} from '../src/physics/gobo.ts';
import { frazioneNonDiffusa } from '../src/physics/parete.ts';
import {
  areaBocche,
  simulaParalume,
  type MaterialeParete,
  type SorgenteParalume,
  type TriangoloParalume,
} from '../src/physics/paralume.ts';
import { bandeUniformi, N_BANDE, spettroCorpoNero } from '../src/physics/spettro.ts';
import { controlloTermico } from '../src/physics/termico.ts';
import { statoIniziale } from '../src/store/luce.ts';
import { creaProgettoPredefinito } from '../src/store/predefiniti.ts';
import { DIFFUSORE_PREDEFINITO, type Diffusore } from '../src/store/schema.ts';
import {
  calcolaLuce,
  ingressoLuce,
  progettoLuce,
  triangoliParete,
} from '../src/steps/risultatiProgetto.ts';
import { datiTermici } from '../src/steps/termicoProgetto.ts';

/**
 * Diffusore nella fisica a due strati (compito 9.2b): bilancio con due cavità accoppiate, penombra
 * del gobo con la sorgente estesa, controllo termico della parete del diffusore.
 */

let wasm: ManifoldToplevel;
beforeAll(async () => {
  wasm = await Module();
  wasm.setup();
});

const ALTEZZA = 200;
const CENTRO: Vec3 = [0, 0, ALTEZZA / 2];

const sorgente = (campi: Partial<SorgenteParalume> = {}): SorgenteParalume => ({
  flussoLm: 1000,
  spettro: spettroCorpoNero(2700),
  posizioneMm: CENTRO,
  distribuzione: distribuzioneIsotropa,
  ...campi,
});

const materiale = (n: number, alpha: number, rInf = 0): MaterialeParete => ({
  indiceRifrazione: n,
  alphaPerMm: bandeUniformi(alpha),
  riflettanzaInfinita: bandeUniformi(rInf),
});

/** PLA bianco coprente: assorbe poco, diffonde molto. */
const BIANCO = materiale(INDICE_RIFRAZIONE_PLA, 0.6, 0.85);

/**
 * Paralume cilindrico aperto sopra e sotto (asse z, da 0 ad ALTEZZA), con i vertici in comune.
 * `finestra(angolo, z)` decide quali triangoli sono fori.
 */
function cilindro(
  raggio: number,
  segmenti = 96,
  anelli = 20,
  finestra: (angolo: number, z: number) => boolean = () => false,
): TriangoloParalume[] {
  const p = (i: number, j: number): Vec3 => {
    const a = (2 * Math.PI * (i % segmenti)) / segmenti;
    return [raggio * Math.cos(a), raggio * Math.sin(a), (ALTEZZA * j) / anelli];
  };
  const tri: TriangoloParalume[] = [];
  for (let i = 0; i < segmenti; i++) {
    for (let j = 0; j < anelli; j++) {
      const aperto = finestra((2 * Math.PI * (i + 0.5)) / segmenti, (ALTEZZA * (j + 0.5)) / anelli);
      const base = { aperto, spessoreMm: 1.6, materiale: 0 };
      tri.push({ a: p(i, j), b: p(i + 1, j), c: p(i + 1, j + 1), ...base });
      tri.push({ a: p(i, j), b: p(i + 1, j + 1), c: p(i, j + 1), ...base });
    }
  }
  return tri;
}

/** Guida già controllata per un diffusore (quote dal piatto, crociera spessa 4 mm). */
function guida(d: Partial<Diffusore>): PianoGuida {
  const misure = misureDiffusore({ ...DIFFUSORE_PREDEFINITO, attivo: true, ...d });
  const { bordo, cima } = quoteGuida(misure, 4);
  return {
    misure,
    raggioForo: misure.raggioInterno - 2,
    raggioFuori: misure.raggio + 2,
    cima,
    bordo,
  };
}

/** Diffusore come triangoli della fisica, materiale `indice`. */
function diffusore(d: Partial<Diffusore>, indice = 1): TriangoloParalume[] {
  return triangoliParete(pareteDiffusore(guida(d), 'basso', ALTEZZA), () => indice);
}

const sottile: Partial<Diffusore> = {
  diametroMm: 100,
  altezzaMm: 150,
  spessoreMm: 0.4,
  chiusura: 'disco',
};

describe('parete fisica del diffusore', () => {
  it('tubo aperto: due bocche; disco o cupola: una; quote del paralume', () => {
    const aperto = diffusore({ ...sottile, chiusura: 'aperto' });
    const r = misureDiffusore({ ...DIFFUSORE_PREDEFINITO, ...sottile }).raggioInterno;
    const cerchio = 64 * 0.5 * r * r * Math.sin((2 * Math.PI) / 64);
    expect(areaBocche(aperto)).toBeCloseTo(2 * cerchio, 6);
    expect(areaBocche(diffusore(sottile))).toBeCloseTo(cerchio, 6);
    expect(areaBocche(diffusore({ ...sottile, chiusura: 'cupola' }))).toBeCloseTo(cerchio, 6);
    // Disco: faccia interna a bordo + altezza − spessore (dal piatto).
    const zMax = (t: TriangoloParalume[]) =>
      Math.max(...t.flatMap((x) => [x.a[2], x.b[2], x.c[2]]));
    expect(zMax(diffusore(sottile))).toBeCloseTo(4 + 150 - 0.4, 9);
    // Con l'attacco in alto le quote si leggono dal bordo alto del paralume.
    const alto = triangoliParete(pareteDiffusore(guida(sottile), 'alto', ALTEZZA), () => 1);
    const zMin = Math.min(...alto.flatMap((x) => [x.a[2], x.b[2], x.c[2]]));
    expect(zMin).toBeCloseTo(ALTEZZA - (4 + 150 - 0.4), 9);
  });

  it('in vase mode lo spessore è una linea dello slicer', () => {
    const vase = pareteDiffusore(
      guida({ chiusura: 'aperto', dentino: false, spessoreMm: 2 }),
      'basso',
      ALTEZZA,
    );
    expect(vase.spessoriMm[0]).toBeCloseTo(LARGHEZZA_LINEA_MM, 9);
    const pieno = pareteDiffusore(guida({ chiusura: 'disco', spessoreMm: 2 }), 'basso', ALTEZZA);
    expect(pieno.spessoriMm[0]).toBe(2);
  });
});

describe('due strati: diffusore poi paralume', () => {
  const paralume = cilindro(100);

  it('senza diffusore il risultato è quello di sempre', () => {
    const a = simulaParalume(sorgente(), paralume, [BIANCO]);
    const b = simulaParalume(sorgente(), paralume, [BIANCO], []);
    expect(b.flussoUscitaLm).toBe(a.flussoUscitaLm);
    expect(a.diffusore).toBeNull();
    expect(a.ripartizioneLm.assorbitaDiffusore).toBe(0);
    expect(a.ripartizioneLm.assorbitaParalume).toBeCloseTo(a.ripartizioneLm.assorbita, 6);
  });

  it('diffusore trasparente e sottile → risultati quasi uguali al caso senza', () => {
    const senza = simulaParalume(sorgente(), paralume, [BIANCO]);
    // Trasparente: PLA senza diffusione con TD molto lungo (α piccola), 0,4 mm.
    const trasparente = materiale(INDICE_RIFRAZIONE_PLA, 0.002, 0);
    const con = simulaParalume(sorgente(), paralume, [BIANCO, trasparente], diffusore(sottile));
    expect(con.flussoUscitaLm / senza.flussoUscitaLm).toBeGreaterThan(0.95);
    expect(con.flussoUscitaLm / senza.flussoUscitaLm).toBeLessThan(1.05);
    expect(con.ripartizioneLm.assorbitaDiffusore).toBeLessThan(0.02 * con.flussoIngressoLm);
    expect(con.luminanzaMediaCdM2 / senza.luminanzaMediaCdM2).toBeGreaterThan(0.9);
    expect(con.luminanzaMediaCdM2 / senza.luminanzaMediaCdM2).toBeLessThan(1.1);
    expect(Math.abs(con.colore.temperatura.cctK - senza.colore.temperatura.cctK)).toBeLessThan(30);
    // Con n = 1 e α = 0 il diffusore non toglie nulla.
    const invisibile = simulaParalume(
      sorgente(),
      paralume,
      [BIANCO, materiale(1, 0)],
      diffusore(sottile),
    );
    expect(invisibile.ripartizioneLm.assorbitaDiffusore).toBeCloseTo(0, 9);
  });

  it('diffusore opaco e spesso → lumen molto più bassi, persi nel diffusore', () => {
    const senza = simulaParalume(sorgente(), paralume, [BIANCO]);
    const opaco = materiale(INDICE_RIFRAZIONE_PLA, 3, 0.3);
    const con = simulaParalume(
      sorgente(),
      paralume,
      [BIANCO, opaco],
      diffusore({ ...sottile, spessoreMm: 3 }),
    );
    expect(con.flussoUscitaLm).toBeLessThan(0.1 * senza.flussoUscitaLm);
    expect(con.ripartizioneLm.assorbitaDiffusore).toBeGreaterThan(0.85 * con.flussoIngressoLm);
    // Diffusore aperto in cima: la luce verso l'alto passa dalla bocca, il resto resta bloccato.
    const aperto = simulaParalume(
      sorgente(),
      paralume,
      [BIANCO, opaco],
      diffusore({ ...sottile, spessoreMm: 3, chiusura: 'aperto' }),
    );
    expect(aperto.flussoUscitaLm).toBeGreaterThan(con.flussoUscitaLm);
    expect(aperto.flussoUscitaLm).toBeLessThan(0.5 * senza.flussoUscitaLm);
  });

  it('diffusore bianco: lumen poco più bassi, superficie del paralume più uniforme', () => {
    const senza = simulaParalume(sorgente(), paralume, [BIANCO]);
    const con = simulaParalume(
      sorgente(),
      paralume,
      [BIANCO, BIANCO],
      diffusore({ ...sottile, spessoreMm: 0.8 }),
    );
    expect(con.flussoUscitaLm).toBeLessThan(senza.flussoUscitaLm);
    expect(con.flussoUscitaLm).toBeGreaterThan(0.6 * senza.flussoUscitaLm);
    // Il punto più luminoso del paralume scende di più della media: la luce arriva diffusa.
    expect(con.luminanzaMassimaCdM2 / con.luminanzaMediaCdM2).toBeLessThan(
      senza.luminanzaMassimaCdM2 / senza.luminanzaMediaCdM2,
    );
    expect(con.diffusore?.luminanzaMediaCdM2 ?? 0).toBeGreaterThan(0);
  });

  it('conservazione dell’energia: uscita + assorbita nel paralume + nel diffusore = emessa', () => {
    let seme = 7;
    const caso = () => {
      seme = (seme * 16807) % 2147483647;
      return seme / 2147483647;
    };
    const chiusure: Diffusore['chiusura'][] = ['aperto', 'disco', 'cupola'];
    for (let k = 0; k < 30; k++) {
      const finestra = caso() < 0.5 ? (a: number) => Math.cos(a * 6) > 0.6 : () => false;
      const par = cilindro(80 + caso() * 60, 48, 10, finestra);
      const mat = (): MaterialeParete => ({
        indiceRifrazione: 1 + caso() * 0.6,
        alphaPerMm: Array.from({ length: N_BANDE }, () => caso() * 3),
        riflettanzaInfinita: Array.from({ length: N_BANDE }, () => caso() * 0.95),
      });
      const d = diffusore({
        diametroMm: 40 + caso() * 60,
        altezzaMm: 60 + caso() * 120,
        spessoreMm: 0.4 + caso() * 3,
        chiusura: chiusure[k % 3],
      });
      const r = simulaParalume(sorgente(), par, [mat(), mat()], d);
      const { assorbitaParalume, assorbitaDiffusore } = r.ripartizioneLm;
      expect(r.flussoUscitaLm + assorbitaParalume + assorbitaDiffusore).toBeCloseTo(1000, 6);
      expect(r.flussoUscitaLm).toBeLessThanOrEqual(1000 + 1e-9);
      for (const f of r.fattorePerBanda) {
        expect(f).toBeGreaterThanOrEqual(0);
        expect(f).toBeLessThanOrEqual(1 + 1e-12);
      }
    }
  });
});

describe('luce non diffusa', () => {
  it('materiale che non diffonde: passa tutta dritta; PLA bianco: quasi niente', () => {
    expect(frazioneNonDiffusa(INDICE_RIFRAZIONE_PLA, 0.5, 0.8, 0.3, 0)).toBe(1);
    const bianco = frazioneNonDiffusa(INDICE_RIFRAZIONE_PLA, 0.6, 0.8, 0, 0.85);
    // S = α·2R∞/(1 − R∞²), e^(−S·d) a incidenza normale.
    expect(bianco).toBeCloseTo(Math.exp((-0.6 * 2 * 0.85 * 0.8) / (1 - 0.85 ** 2)), 12);
    expect(bianco).toBeLessThan(0.1);
    // Di sbieco il percorso è più lungo: meno luce non diffusa.
    expect(frazioneNonDiffusa(INDICE_RIFRAZIONE_PLA, 0.6, 0.8, 1, 0.85)).toBeLessThan(bianco);
  });

  it('diffusore trasparente: dai fori si vede ancora la lampadina; bianco: no', () => {
    const paralume = cilindro(100);
    const trasparente = simulaParalume(
      sorgente(),
      paralume,
      [BIANCO, materiale(INDICE_RIFRAZIONE_PLA, 0.002, 0)],
      diffusore(sottile),
    );
    expect(trasparente.diffusore?.quotaNonDiffusa).toBeCloseTo(1, 9);
    const bianco = simulaParalume(
      sorgente(),
      paralume,
      [BIANCO, BIANCO],
      diffusore({ ...sottile, spessoreMm: 0.8 }),
    );
    expect(bianco.diffusore?.quotaNonDiffusa ?? 1).toBeLessThan(0.1);
  });
});

describe('gobo con il diffusore', () => {
  const LATO = 32;
  // Finestra larga 90° attorno a +x, alta come il paralume tranne i bordi.
  const finestra = (a: number, z: number) => Math.cos(a) > Math.SQRT1_2 && z > 20 && z < 180;
  const paralume = cilindro(100, 96, 20, finestra);
  const piccolo = diffusore({ diametroMm: 60, altezzaMm: 150, spessoreMm: 0.8, chiusura: 'disco' });

  /** Profilo lungo l'equatore (banda 3) e larghezza della rampa tra il 10% e il 90%. */
  function rampa(bande: Float32Array): number {
    const valori: { a: number; v: number }[] = [];
    for (let g = 0; g <= 90; g += 1) {
      const a = (g * Math.PI) / 180;
      const { faccia, colonna, riga } = texelDaDirezione([Math.cos(a), Math.sin(a), 0], LATO);
      valori.push({ a: g, v: bande[((faccia * LATO + riga) * LATO + colonna) * N_BANDE + 3] ?? 0 });
    }
    const alto = valori[0]?.v ?? 0;
    const basso = valori[valori.length - 1]?.v ?? 0;
    const soglia = (f: number) => valori.find((x) => x.v < basso + f * (alto - basso))?.a ?? NaN;
    return soglia(0.1) - soglia(0.9);
  }

  it('penombra più larga: la sorgente estesa sfuma il bordo della finestra', () => {
    const senza = mappaTrasmissione(sorgente(), paralume, [BIANCO], LATO);
    const con = mappaTrasmissione(sorgente(), paralume, [BIANCO, BIANCO], LATO, piccolo);
    expect(senza.penombra ?? null).toBeNull();
    const p = con.penombra;
    expect(p).toBeTruthy();
    if (!p) return;
    // Diametro della superficie interna del diffusore, distanza ≈ raggio del paralume.
    expect(p.diametroMm).toBeCloseTo(2 * (30 - 0.8), 6);
    expect(p.distanzaParalumeMm).toBeGreaterThan(100);
    expect(p.distanzaParalumeMm).toBeLessThan(140);
    // Stessa regola dei triangoli simili di «ricrea l'ombra».
    expect(p.angoloRad).toBeCloseTo(
      2 *
        Math.atan(
          larghezzaPenombraMm(p.diametroMm, p.distanzaParalumeMm + 1, p.distanzaParalumeMm) / 2,
        ),
      12,
    );
    const largaSenza = rampa(senza.bande);
    const largaCon = rampa(con.bande);
    expect(largaCon).toBeGreaterThan(largaSenza + 8);
    // La finestra si vede ancora: dentro più luce che sulla parete piena.
    const { faccia, colonna, riga } = texelDaDirezione([1, 0, 0], LATO);
    const { faccia: f2, colonna: c2, riga: r2 } = texelDaDirezione([-1, 0, 0], LATO);
    const v = (f: number, r: number, c: number) =>
      con.bande[((f * LATO + r) * LATO + c) * N_BANDE + 3] ?? 0;
    expect(v(faccia, riga, colonna)).toBeGreaterThan(1.5 * v(f2, r2, c2));
  });

  it('diffusore più grande → penombra più larga; energia uguale al bilancio', () => {
    expect(angoloPenombra(120, 100)).toBeGreaterThan(angoloPenombra(60, 100));
    const con = mappaTrasmissione(sorgente(), paralume, [BIANCO, BIANCO], LATO, piccolo);
    const bilancio = simulaParalume(sorgente({ flussoLm: 1 }), paralume, [BIANCO, BIANCO], piccolo);
    mediaSfera(con).forEach((m, b) => {
      expect(m).toBeCloseTo(bilancio.fattorePerBanda[b] ?? NaN, 1);
      expect(Math.abs(m / (bilancio.fattorePerBanda[b] ?? 1) - 1)).toBeLessThan(0.03);
    });
  });

  it('diffusore trasparente: il bordo della finestra resta nitido', () => {
    const senza = mappaTrasmissione(sorgente(), paralume, [BIANCO], LATO);
    const trasparente = materiale(INDICE_RIFRAZIONE_PLA, 0.002, 0);
    const con = mappaTrasmissione(sorgente(), paralume, [BIANCO, trasparente], LATO, piccolo);
    expect(Math.abs(rampa(con.bande) - rampa(senza.bande))).toBeLessThanOrEqual(3);
  });

  it('diffusore aperto: la luce diretta verso l’alto resta nitida', () => {
    const aperto = diffusore({
      diametroMm: 60,
      altezzaMm: 150,
      spessoreMm: 0.8,
      chiusura: 'aperto',
    });
    const m = mappaTrasmissione(sorgente(), paralume, [BIANCO, BIANCO], LATO, aperto);
    const su = texelDaDirezione([0, 0, 1], LATO);
    // Dalla bocca del diffusore e del paralume: almeno l'intensità della lampadina nuda.
    expect(
      m.bande[((su.faccia * LATO + su.riga) * LATO + su.colonna) * N_BANDE + 3],
    ).toBeGreaterThan(1);
  });
});

describe('controllo termico del diffusore', () => {
  it('PLA vicino a una lampadina calda → avviso sul diffusore, il paralume lontano no', () => {
    const esito = controlloTermico({
      potenzaW: 10,
      tecnologia: 'led',
      distanzaMm: 150,
      aerazione: true,
      tgC: 60,
      maxTempLampadinaC: null,
      diffusore: { distanzaMm: 35, tgC: 60, aerazione: false },
    });
    expect(esito.motivi).not.toContain('parete_sopra_tg');
    expect(esito.motivi).toContain('diffusore_sopra_tg');
    expect(esito.livello).toBe('problema');
    expect(esito.temperaturaDiffusoreC ?? 0).toBeGreaterThan(esito.temperaturaPareteC);
    // Stesso modello della parete: T = T_amb + P / (4π r² h), una faccia senza aerazione.
    expect(esito.temperaturaDiffusoreC ?? 0).toBeCloseTo(
      25 + 10 / (4 * Math.PI * 0.035 ** 2 * 5),
      6,
    );
    // Lontano e aperto con l'aerazione: nessun avviso.
    const lontano = controlloTermico({
      potenzaW: 10,
      tecnologia: 'led',
      distanzaMm: 150,
      aerazione: true,
      tgC: 60,
      maxTempLampadinaC: null,
      diffusore: { distanzaMm: 140, tgC: 60, aerazione: true },
    });
    expect(lontano.livello).toBe('ok');
    const senzaTg = controlloTermico({
      potenzaW: 10,
      tecnologia: 'led',
      distanzaMm: 150,
      aerazione: true,
      tgC: 60,
      maxTempLampadinaC: null,
      diffusore: { distanzaMm: 140, tgC: null, aerazione: true },
    });
    expect(senzaTg.motivi).toContain('tg_diffusore_sconosciuta');
  });

  it('dal progetto: lampadina del database dentro un diffusore stretto in PLA', () => {
    const lampadina = LAMPADINE.find(
      (l) => l.base === 'E27' && l.sizeMm?.h != null && l.watt >= 8 && l.technology === 'led',
    );
    const pla = FILAMENTI.find((f) => f.type === 'PLA' && f.tgC !== null);
    expect(lampadina).toBeTruthy();
    expect(pla).toBeTruthy();
    if (!lampadina?.sizeMm || !pla) return;
    const p = creaProgettoPredefinito('Prova');
    const progetto = {
      lampadina: { ...p.lampadina, ...statoIniziale(lampadina), bulbId: lampadina.id },
      materiale: { ...p.materiale, filamentId: pla.id },
      paralume: {
        ...p.paralume,
        attacco: { ...p.paralume.attacco, aerazione: false },
        diffusore: {
          ...DIFFUSORE_PREDEFINITO,
          attivo: true,
          diametroMm: lampadina.sizeMm.d + 6,
          // Abbastanza alto da scavalcare la lampadina (a metà paralume): il disco non la tocca.
          altezzaMm: p.paralume.altezzaMm,
          chiusura: 'disco' as const,
        },
      },
    };
    const dati = datiTermici(progetto);
    expect(dati.ok).toBe(true);
    if (!dati.ok) return;
    expect(dati.diffusore?.tocca).toBe(false);
    expect(dati.diffusore?.tgC).toBe(pla.tgC);
    expect(dati.diffusore?.aerazione).toBe(false);
    expect(dati.esito.temperaturaDiffusoreC ?? 0).toBeGreaterThan(dati.esito.temperaturaPareteC);
    expect(dati.esito.motivi).toContain('diffusore_sopra_tg');
    // Diffusore spento: nessun controllo.
    const spento = datiTermici({
      ...progetto,
      paralume: { ...progetto.paralume, diffusore: DIFFUSORE_PREDEFINITO },
    });
    expect(spento.ok && spento.diffusore).toBe(null);

    // Compito 9.2c: il disco che attraversa la lampadina non dà una temperatura (prima la distanza
    // veniva portata a 1 mm e la stima diventava di migliaia di gradi), ma `tocca`.
    const basso = datiTermici({
      ...progetto,
      paralume: {
        ...progetto.paralume,
        diffusore: { ...progetto.paralume.diffusore, altezzaMm: 100 },
      },
    });
    expect(basso.ok).toBe(true);
    if (!basso.ok) return;
    expect(basso.diffusore?.tocca).toBe(true);
    expect(basso.diffusore?.distanzaMm).toBeNull();
    expect(basso.esito.temperaturaDiffusoreC ?? null).toBeNull();
    expect(basso.esito.motivi).not.toContain('diffusore_sopra_tg');
  });
});

describe('dal progetto alla luce', () => {
  const qualita = { segmenti: 64, passoVerticaleMm: 10 };

  it('la geometria passa la parete del diffusore; la luce la usa con il suo filamento', () => {
    const p = creaProgettoPredefinito('Prova');
    const lampadina = LAMPADINE.find((l) => l.base === 'E27' && l.sizeMm !== null);
    if (!lampadina) throw new Error('nessuna lampadina E27');
    const base = {
      ...p,
      lampadina: { ...p.lampadina, ...statoIniziale(lampadina), bulbId: lampadina.id },
      materiale: { ...p.materiale, filamentId: 'prusament-pla-pristine-white' },
    };
    const conDiffusore = {
      ...base,
      paralume: {
        ...base.paralume,
        diametroMm: 220,
        diffusore: { ...DIFFUSORE_PREDEFINITO, attivo: true, diametroMm: 120 },
      },
    };
    const geo = generaParalume(wasm, conDiffusore.paralume, qualita);
    expect(geo.pareteDiffusore).not.toBeNull();
    const spenta = generaParalume(
      wasm,
      { ...conDiffusore.paralume, diffusore: DIFFUSORE_PREDEFINITO },
      qualita,
    );
    expect(spenta.pareteDiffusore).toBeNull();

    const dati = (g: {
      volumeMm3: number;
      pareteFisica: PareteFisica | null;
      pareteDiffusore: PareteFisica | null;
    }) => ({
      volumeMm3: g.volumeMm3,
      pareteFisica: g.pareteFisica,
      pareteDiffusore: g.pareteDiffusore,
    });
    const ingresso = ingressoLuce(progettoLuce(conDiffusore), lampadina, dati(geo));
    expect(ingresso.ok).toBe(true);
    if (!ingresso.ok) return;
    expect(ingresso.diffusore.length).toBeGreaterThan(0);
    expect(ingresso.diffusore[0]?.materiale).toBe(ingresso.materiali.length - 1);

    const con = calcolaLuce(progettoLuce(conDiffusore), lampadina, dati(geo));
    const senza = calcolaLuce(progettoLuce(conDiffusore), lampadina, dati(spenta));
    expect(con.ok && senza.ok).toBe(true);
    if (!con.ok || !senza.ok) return;
    expect(con.paralume.ripartizioneLm.assorbitaDiffusore).toBeGreaterThan(0);
    expect(con.paralume.flussoUscitaLm).toBeLessThan(senza.paralume.flussoUscitaLm);
    // Filamento del diffusore che non esiste: la luce non si calcola, come per il paralume.
    const r = calcolaLuce(
      { ...progettoLuce(conDiffusore), filamentoDiffusore: 'inesistente' },
      lampadina,
      dati(geo),
    );
    expect(r).toEqual({ ok: false, motivo: 'materiale' });
  });
});
