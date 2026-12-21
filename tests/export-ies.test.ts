import { DataUtils } from 'three';
import { IESLoader } from 'three/examples/jsm/loaders/IESLoader.js';
import { describe, expect, it } from 'vitest';
import {
  campionaGriglia,
  direzioneCGamma,
  flussoLampadaLm,
  intensitaLampada,
  type DatiFileFotometrico,
  type GrigliaFotometrica,
  type LuceLampada,
} from '../src/export/fotometria.ts';
import { fileIes } from '../src/export/ies.ts';
import { fileLdt } from '../src/export/ldt.ts';
import {
  flussoLm,
  intensita,
  type EsitoFotometria,
  type Fotometria,
} from '../src/import/fotometria.ts';
import { leggiIes } from '../src/import/ies.ts';
import { leggiLdt } from '../src/import/ldt.ts';
import { INDICE_RIFRAZIONE_PLA } from '../src/physics/constants.ts';
import {
  distribuzioneDaFascio,
  distribuzioneIsotropa,
  type Distribuzione,
  type Vec3,
} from '../src/physics/distribuzione.ts';
import { mappaTrasmissione } from '../src/physics/gobo.ts';
import type {
  MaterialeParete,
  SorgenteParalume,
  TriangoloParalume,
} from '../src/physics/paralume.ts';
import { bandeUniformi, spettroCorpoNero } from '../src/physics/spettro.ts';

/**
 * Export IES (LM-63-2002) ed EULUMDAT della luce calcolata (src/export). Andata e ritorno: il file
 * scritto si rilegge con i lettori dell'app (src/import) e con IESLoader di three.js, e deve dare
 * lo stesso flusso (entro l'1%) e le stesse intensità direzione per direzione (entro il 2%, con un
 * minimo di un millesimo del massimo per le direzioni quasi buie).
 */

const LATO = 64; // come LATO_GOBO (src/render/clienteMappaParalume.ts)
const FLUSSO = 806;
const spettro = spettroCorpoNero(2700);

const dati: DatiFileFotometrico = {
  nomeProgetto: 'Lampada «Più» – prova',
  lampadina: 'Lampadina di prova E27 806 lm',
  flussoLampadinaLm: FLUSSO,
  potenzaW: 8.5,
  ingombroMm: { x: 160, y: 160, z: 220 },
  data: new Date(2026, 10, 7),
};

const sorgente = (distribuzione: Distribuzione): SorgenteParalume => ({
  flussoLm: FLUSSO,
  spettro,
  posizioneMm: [0, 0, 0],
  distribuzione,
});

/** Luce della lampada come la calcola il worker del gobo. */
const luce = (
  distribuzione: Distribuzione,
  triangoli: TriangoloParalume[] = [],
  materiali: MaterialeParete[] = [],
): LuceLampada => ({
  mappa: mappaTrasmissione(sorgente(distribuzione), triangoli, materiali, LATO),
  spettro,
  flussoLm: FLUSSO,
});

/** Cilindro aperto sopra e sotto, asse z, centrato nell'origine (come in tests/gobo.test.ts). */
function cilindro(raggio: number, altezza: number, segmenti: number, anelli: number) {
  const punto = (i: number, j: number): Vec3 => [
    raggio * Math.cos((2 * Math.PI * i) / segmenti),
    raggio * Math.sin((2 * Math.PI * i) / segmenti),
    -altezza / 2 + (altezza * j) / anelli,
  ];
  const facce: TriangoloParalume[] = [];
  const t = (a: Vec3, b: Vec3, c: Vec3): TriangoloParalume => ({
    a,
    b,
    c,
    aperto: false,
    spessoreMm: 1.6,
    materiale: 0,
  });
  for (let i = 0; i < segmenti; i++) {
    for (let j = 0; j < anelli; j++) {
      facce.push(t(punto(i, j), punto(i + 1, j), punto(i + 1, j + 1)));
      facce.push(t(punto(i, j), punto(i + 1, j + 1), punto(i, j + 1)));
    }
  }
  return facce;
}

const pla: MaterialeParete = {
  indiceRifrazione: INDICE_RIFRAZIONE_PLA,
  alphaPerMm: bandeUniformi(0.4),
  riflettanzaInfinita: bandeUniformi(0.6),
};

function letta(esito: EsitoFotometria): Fotometria {
  if (!esito.ok) throw new Error(`${esito.errore}: ${esito.dettagli.join('; ')}`);
  return esito.fotometria;
}

const massimoGriglia = (g: GrigliaFotometrica) =>
  g.candela.reduce((m, r) => r.reduce((mm, v) => Math.max(mm, v), m), 0);

/** Scarto ammesso: 2% del valore, almeno un millesimo del massimo. */
const vicino = (letto: number, atteso: number, massimo: number) =>
  Math.abs(letto - atteso) <= 0.02 * atteso + 0.001 * massimo;

/** Ogni nodo della griglia di uscita (piani ogni 5°, γ ogni 1°): intensità del file contro l'originale. */
function scartiNodi(
  f: Fotometria,
  originale: (d: Vec3) => number,
  massimo: number,
): { c: number; g: number; letto: number; atteso: number }[] {
  const fuori = [];
  for (let c = 0; c < 360; c += 5) {
    for (let g = 0; g <= 180; g++) {
      const letto = intensita(f, c, g);
      const atteso = originale(direzioneCGamma(c, g));
      if (!vicino(letto, atteso, massimo)) fuori.push({ c, g, letto, atteso });
    }
  }
  return fuori;
}

/**
 * IESLoader di three.js: intensità relativa al massimo nella cella (piano C intero, γ intero 0–179). Il loader
 * riempie solo i piani memorizzati nel file (riflette C con la simmetria e scrive nella cella
 * riflessa), quindi si legge con la stessa riflessione.
 */
function letturaThree(testo: string, piani: readonly number[]): (c: number, g: number) => number {
  // Tipo predefinito del loader: half float, come nella scena.
  const dati = new IESLoader().parse(testo).image.data as Uint16Array;
  const inizio = piani[0] ?? 0;
  const fine = piani.at(-1) ?? 0;
  return (c, g) => {
    let theta = c;
    if (fine - inizio !== 0 && (theta < inizio || theta >= fine)) {
      theta %= fine * 2;
      if (theta > fine) theta = fine * 2 - theta;
    }
    const v = dati[g + theta * 180];
    return v === undefined ? Number.NaN : Math.sqrt(DataUtils.fromHalfFloat(v));
  };
}

/** Andata e ritorno completa di una lampada; restituisce i file letti per controlli aggiuntivi. */
function andataERitorno(l: LuceLampada, simmetriaAttesa: GrigliaFotometrica['simmetria']) {
  const originale = intensitaLampada(l);
  const griglia = campionaGriglia(originale);
  expect(griglia.simmetria).toBe(simmetriaAttesa);
  const massimo = massimoGriglia(griglia);
  const flussoOriginale = flussoLampadaLm(l);

  const testoIes = fileIes(griglia, dati);
  const ies = letta(leggiIes(testoIes));
  expect(ies.simmetria).toBe(simmetriaAttesa === 'nessuna' ? 'nessuna' : simmetriaAttesa);
  expect(ies.flussoLampadeLm).toBeCloseTo(FLUSSO, 6);
  expect(Math.abs(flussoLm(ies) / flussoOriginale - 1)).toBeLessThan(0.01);
  expect(scartiNodi(ies, originale, massimo)).toEqual([]);

  // IESLoader normalizza al massimo ed eleva al quadrato (vedi src/import/ies.ts): la radice per il
  // massimo del file torna alle candele.
  const three = letturaThree(testoIes, ies.pianiCDeg);
  const fuoriThree = [];
  for (let c = 0; c < 360; c += 5) {
    for (let g = 0; g < 180; g++) {
      const letto = three(c, g) * massimo;
      const atteso = originale(direzioneCGamma(c, g));
      if (!vicino(letto, atteso, massimo)) fuoriThree.push({ c, g, letto, atteso });
    }
  }
  expect(fuoriThree).toEqual([]);

  const ldt = letta(leggiLdt(fileLdt(griglia, dati)));
  expect(ldt.simmetria).toBe(simmetriaAttesa);
  expect(Math.abs(flussoLm(ldt) / flussoOriginale - 1)).toBeLessThan(0.01);
  expect(scartiNodi(ldt, originale, massimo)).toEqual([]);
  return { testoIes, ies, ldt, flussoOriginale };
}

describe('export IES ed EULUMDAT', () => {
  it('scrive le parole chiave obbligatorie, [OTHER], i lumen della lampadina e le misure in metri', () => {
    const l = luce(distribuzioneIsotropa);
    const testo = fileIes(campionaGriglia(intensitaLampada(l)), dati);
    const righe = testo.split('\r\n');
    expect(righe[0]).toBe('IESNA:LM-63-2002');
    for (const chiave of ['TEST', 'MANUFAC', 'LUMCAT', 'LUMINAIRE', 'ISSUEDATE']) {
      expect(righe.some((r) => r.startsWith(`[${chiave}] `))).toBe(true);
    }
    expect(righe).toContain('[OTHER] Simulazione Lampalux, non misurata');
    expect(righe).toContain('[ISSUEDATE] 2026-11-07');
    // Testo in ASCII: le lettere accentate perdono l'accento.
    expect(righe).toContain('[LUMINAIRE] Lampada ?Piu? ? prova');
    expect(testo).toMatch(/^[\x20-\x7e\r\n]*$/);
    expect(righe.every((r) => r.length <= 256)).toBe(true);
    const iTilt = righe.indexOf('TILT=NONE');
    // Una lampada da 806 lm, moltiplicatore 1, 181 angoli verticali, tipo C, metri, 0,16 × 0,16 × 0,22.
    expect(righe[iTilt + 1]).toBe('1 806 1 181 1 1 2 0.16 0.16 0.22');
    expect(righe[iTilt + 2]).toBe('1 1 8.5');
    const f = letta(leggiIes(testo));
    expect(f.produttore).toBe('Lampalux');
    expect(f.potenzaW).toBe(8.5);
  });

  it('paralume senza materiale: il file è la distribuzione della lampadina', () => {
    for (const [distribuzione, simmetria] of [
      [distribuzioneIsotropa, 'rotazionale'],
      [distribuzioneDaFascio(120), 'rotazionale'],
      // Fascio inclinato verso +x: speculare solo rispetto al piano C0–C180.
      [distribuzioneDaFascio(90, [1, 0, -1]), 'c0_c180'],
      // Fascio inclinato fuori dai piani principali: nessuna simmetria, piani 0–360°.
      [distribuzioneDaFascio(60, [1, 0.5, -1]), 'nessuna'],
    ] as const) {
      const { ies, flussoOriginale } = andataERitorno(luce(distribuzione), simmetria);
      // Senza parete esce tutto il flusso della lampadina…
      expect(Math.abs(flussoOriginale / FLUSSO - 1)).toBeLessThan(0.001);
      expect(Math.abs(flussoLm(ies) / FLUSSO - 1)).toBeLessThan(0.01);
      // …e ogni direzione ha l'intensità della lampadina nuda, Φ · D(d).
      const massimo = Math.max(...ies.candela.flat());
      const fuori = scartiNodi(ies, (d) => FLUSSO * distribuzione(d), massimo);
      expect(fuori).toEqual([]);
    }
  });

  it('paralume cilindrico in PLA: simmetria a quadranti, flusso e intensità tornano', () => {
    const l = luce(distribuzioneIsotropa, cilindro(80, 220, 48, 6), [pla]);
    const { ies, ldt, flussoOriginale } = andataERitorno(l, 'quadranti');
    expect(ies.pianiCDeg).toEqual(Array.from({ length: 19 }, (_, i) => i * 5));
    // Il paralume assorbe: il flusso del file è minore di quello della lampadina.
    expect(flussoOriginale).toBeLessThan(0.95 * FLUSSO);
    expect(flussoLm(ldt)).toBeCloseTo(flussoLm(ies), -1);
  });

  it('senza simmetria il file IES ha i piani da 0° a 360°', () => {
    const l = luce(distribuzioneDaFascio(60, [1, 0.5, -1]));
    const testo = fileIes(campionaGriglia(intensitaLampada(l)), dati);
    const f = letta(leggiIes(testo));
    expect(f.pianiCDeg[0]).toBe(0);
    expect(f.pianiCDeg.at(-1)).toBe(360);
    expect(f.pianiCDeg).toHaveLength(73);
    expect(f.candela[0]).toEqual(f.candela.at(-1));
  });

  it('LDT: intensità per 1000 lm, LORL e DFF', () => {
    const l = luce(distribuzioneIsotropa, cilindro(80, 220, 48, 6), [pla]);
    const griglia = campionaGriglia(intensitaLampada(l));
    const righe = fileLdt(griglia, dati).split('\r\n');
    expect(righe[2]).toBe('4'); // Isym quadranti
    expect(righe[7]).toBe('Simulazione Lampalux, non misurata');
    const lor = Number(righe[22]);
    expect(Math.abs(lor / 100 - flussoLampadaLm(l) / FLUSSO)).toBeLessThan(0.01);
    // Lampadina isotropa e cilindro simmetrico in altezza: metà del flusso va verso il basso.
    expect(Math.abs(Number(righe[21]) - 50)).toBeLessThan(1);
    expect(righe[28]).toBe('806');
  });
});
