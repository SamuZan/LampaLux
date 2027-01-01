import Module, { type ManifoldToplevel } from 'manifold-3d';
import { beforeAll, describe, expect, it } from 'vitest';
import { LAMPADINE } from '../src/data/lampadine.ts';
import { pareteFisica } from '../src/geometry/pareteFisica.ts';
import { PATTERN } from '../src/geometry/pattern/index.ts';
import { generaParalume, REGISTRI } from '../src/geometry/pipeline.ts';
import type { Griglia } from '../src/geometry/superficie.ts';
import type {
  DefinizionePattern,
  Foro,
  MappaGrigi,
  ParametriParalume,
  PareteFisica,
  Punto2,
} from '../src/geometry/tipi.ts';
import { distribuzioneIsotropa, type Vec3 } from '../src/physics/distribuzione.ts';
import { direzioneTexel, mappaTrasmissione, N_FACCE } from '../src/physics/gobo.ts';
import {
  areaBocche,
  areaTriangolo,
  simulaParalume,
  type MaterialeParete,
  type SorgenteParalume,
} from '../src/physics/paralume.ts';
import { bandeUniformi, N_BANDE, spettroCorpoNero } from '../src/physics/spettro.ts';
import {
  calcolaMappaParalume,
  ClienteMappaParalume,
  type RichiestaMappa,
  type RispostaMappa,
} from '../src/render/clienteMappaParalume.ts';
import { statoIniziale } from '../src/store/luce.ts';
import { creaProgettoPredefinito } from '../src/store/predefiniti.ts';
import { triangoliParete } from '../src/steps/risultatiProgetto.ts';

/**
 * Compito 5.3e: fori del pattern, spessore del rilievo e crociera dell'attacco nella parete fisica
 * (src/geometry/pareteFisica.ts), cubemap nel Web Worker (src/render/clienteMappaParalume.ts).
 */

let wasm: ManifoldToplevel;
beforeAll(async () => {
  wasm = await Module();
  wasm.setup();
});

const sorgente = (posizioneMm: Vec3): SorgenteParalume => ({
  flussoLm: 1000,
  spettro: spettroCorpoNero(3000),
  posizioneMm,
  distribuzione: distribuzioneIsotropa,
});

const materiale = (alpha: number, rInf = 0): MaterialeParete => ({
  indiceRifrazione: 1.5,
  alphaPerMm: bandeUniformi(alpha),
  riflettanzaInfinita: bandeUniformi(rInf),
});

function areaPoligono(contorno: readonly Punto2[]): number {
  let a = 0;
  contorno.forEach((p, k) => {
    const q = contorno[(k + 1) % contorno.length] as Punto2;
    a += p.x * q.y - q.x * p.y;
  });
  return Math.abs(a) / 2;
}

/** Area dei triangoli aperti (o pieni) della parete fisica, eventualmente solo a una quota. */
function area(parete: PareteFisica, aperti: boolean, filtro: (z: number) => boolean = () => true) {
  return triangoliParete(parete, () => 0)
    .filter((t) => t.aperto === aperti && filtro((t.a[2] + t.b[2] + t.c[2]) / 3))
    .reduce((s, t) => s + areaTriangolo(t), 0);
}

/** Cilindro a griglia come quella del worker: raggio r, altezza h. */
function cilindro(r: number, h: number, segmenti: number, anelli: number): Griglia {
  const punti = [];
  for (let i = 0; i < anelli; i++) {
    for (let j = 0; j < segmenti; j++) {
      const a = (2 * Math.PI * j) / segmenti;
      punti.push({ x: r * Math.cos(a), y: r * Math.sin(a), z: (h * i) / (anelli - 1) });
    }
  }
  return { anelli, segmenti, punti };
}

/** Il punto (s, t) è dentro il poligono convesso (coordinate della griglia, antiorario)? */
function dentro(poligono: readonly number[], s: number, t: number): boolean {
  const n = poligono.length / 2;
  for (let k = 0; k < n; k++) {
    const q = ((k + 1) % n) * 2;
    const [ax, ay, bx, by] = [poligono[k * 2], poligono[k * 2 + 1], poligono[q], poligono[q + 1]];
    if (((bx ?? 0) - (ax ?? 0)) * (t - (ay ?? 0)) - ((by ?? 0) - (ay ?? 0)) * (s - (ax ?? 0)) < 0)
      return false;
  }
  return true;
}

describe('fori nella parete fisica', () => {
  const R = 80;
  const H = 220;
  const SEGMENTI = 48;
  const ANELLI = 12;
  const griglia = cilindro(R, H, SEGMENTI, ANELLI);
  // Un rettangolo con i lati a metà delle celle e un rombo (lati obliqui), in coordinate della
  // griglia: s = indice lungo il giro, t = indice dell'anello.
  const rettangolo = [5.3, 3.4, 9.7, 3.4, 9.7, 7.2, 5.3, 7.2];
  const rombo = [30, 3, 34, 5.5, 30, 8, 26, 5.5];
  const parete = pareteFisica(griglia, 1.6, [rettangolo, rombo]);

  it('area aperta = area dei fori, cucitura compresa', () => {
    // Sul cilindro a 48 lati una cella è un rettangolo: lato della corda × passo degli anelli.
    const cella = 2 * R * Math.sin(Math.PI / SEGMENTI) * (H / (ANELLI - 1));
    const attesa = (4.4 * 3.8 + (8 * 5) / 2) * cella;
    expect(area(parete, true)).toBeCloseTo(attesa, 6);
    // Un foro che attraversa la cucitura (s da 46 a 50 = da 46 a 2 del giro dopo).
    const cucitura = pareteFisica(griglia, 1.6, [[46, 2, 50, 2, 50, 4, 46, 4]]);
    expect(area(cucitura, true)).toBeCloseTo(8 * cella, 6);
    // Superficie totale invariata: i pezzi coprono esattamente la parete.
    const piena = pareteFisica(griglia, 1.6);
    expect(area(parete, true) + area(parete, false)).toBeCloseTo(area(piena, false), 6);
  });

  it('le bocche restano quelle in alto e in basso: i vertici dei pezzi combaciano', () => {
    const poligono = (SEGMENTI / 2) * R ** 2 * Math.sin((2 * Math.PI) / SEGMENTI);
    const tri = triangoliParete(parete, () => 0);
    expect(areaBocche(tri)).toBeCloseTo(2 * poligono, 3);
  });

  it('cubemap trasparente esattamente nelle direzioni dei fori', () => {
    const tri = triangoliParete(parete, () => 0);
    const LATO = 64;
    const centro: Vec3 = [0, 0, H / 2];
    // Parete quasi nera: fuori dai fori la mappa vale circa zero.
    const mappa = mappaTrasmissione(sorgente(centro), tri, [materiale(5)], LATO);
    const passoAngolo = (2 * Math.PI) / SEGMENTI;
    /** Aperta (foro o bocca) secondo la geometria, per la direzione d dal centro. */
    const attesa = (d: Vec3): boolean => {
      const phi = (Math.atan2(d[1], d[0]) + 2 * Math.PI) % (2 * Math.PI);
      const j = Math.min(SEGMENTI - 1, Math.floor(phi / passoAngolo));
      const [a0, a1] = [j * passoAngolo, (j + 1) * passoAngolo];
      const [px, py, qx, qy] = [
        R * Math.cos(a0),
        R * Math.sin(a0),
        R * Math.cos(a1),
        R * Math.sin(a1),
      ];
      // Raggio orizzontale (dx, dy)·λ = P + f (Q − P): due equazioni, incognite λ e f.
      const det = d[0] * -(qy - py) + (qx - px) * d[1];
      const f = (d[0] * py - d[1] * px) / det;
      const lambda = (px * -(qy - py) + (qx - px) * py) / det;
      const z = centro[2] + d[2] * lambda;
      const t = z / (H / (ANELLI - 1));
      if (t <= 0 || t >= ANELLI - 1) return true;
      const s = j + f;
      return dentro(rettangolo, s, t) || dentro(rombo, s, t);
    };
    let controllati = 0;
    let neiFori = 0;
    for (let faccia = 0; faccia < N_FACCE; faccia++) {
      for (let r = 0; r < LATO; r++) {
        for (let c = 0; c < LATO; c++) {
          const centroTexel = attesa(direzioneTexel(faccia, c, r, LATO));
          // Texel a cavallo di un bordo: si salta (il texel prende il valore del suo centro).
          const angoli = [-0.5, 0.5].flatMap((dc) =>
            [-0.5, 0.5].map((dr) => attesa(direzioneTexel(faccia, c + dc, r + dr, LATO))),
          );
          if (angoli.some((v) => v !== centroTexel)) continue;
          const k = (faccia * LATO + r) * LATO + c;
          const aperto = (mappa.bande[k * N_BANDE] ?? 0) > 0.5;
          expect(aperto).toBe(centroTexel);
          controllati++;
          // Fori della parete: direzioni sotto il bordo alto e sopra quello basso.
          const d = direzioneTexel(faccia, c, r, LATO);
          if (centroTexel && Math.abs(d[2]) < 0.5) neiFori++;
        }
      }
    }
    expect(controllati).toBeGreaterThan(0.9 * N_FACCE * LATO * LATO);
    expect(neiFori).toBeGreaterThan(100);
  });
});

/** Paralume predefinito (cilindro Ø 160 × 220 mm, parete 1,6 mm) senza attacco. */
function paralume(modifiche: Partial<ParametriParalume> = {}): ParametriParalume {
  const predefinito = creaProgettoPredefinito('Prova').paralume;
  return { ...predefinito, attacco: { ...predefinito.attacco, integrato: false }, ...modifiche };
}

/** Registro con il pattern indicato al posto della griglia, che annota i fori disposti. */
function registroCheAnnota(definizione: DefinizionePattern, fori: Foro[]) {
  return {
    ...REGISTRI,
    pattern: {
      ...REGISTRI.pattern,
      griglia: {
        ...definizione,
        disponi: (...argomenti: Parameters<DefinizionePattern['disponi']>) => {
          const disposti = definizione.disponi(...argomenti);
          fori.push(...disposti);
          return disposti;
        },
      },
    },
  };
}

const conPattern = (parametri: Record<string, number> = {}): Partial<ParametriParalume> => {
  const p = creaProgettoPredefinito('Prova').paralume;
  return { pattern: { ...p.pattern, tipo: 'griglia', parametri } };
};

describe('parete fisica dalla pipeline', () => {
  it('area aperta = area dei fori portata sulla superficie interna, entro l’1%', () => {
    for (const nome of ['voronoi', 'griglia', 'esagoni'] as const) {
      const definizione = PATTERN[nome];
      if (!definizione) throw new Error(nome);
      const fori: Foro[] = [];
      const r = generaParalume(
        wasm,
        paralume(conPattern()),
        'anteprima',
        registroCheAnnota(definizione, fori),
      );
      if (!r.pareteFisica) throw new Error('parete mancante');
      expect(fori.length).toBeGreaterThan(10);
      // Il contorno si misura sul giro esterno: sulla superficie interna (raggio 80 − 1,6) il
      // foro è più stretto nella stessa proporzione dei raggi.
      const rapporto = (80 - 1.6) / 80;
      const attesa = fori.reduce((s, f) => s + areaPoligono(f.contorno), 0) * rapporto;
      const aperta = area(r.pareteFisica, true);
      expect(Math.abs(aperta - attesa) / attesa).toBeLessThan(0.01);
    }
  });

  it('un paralume con molti fori emette più lumen dello stesso paralume pieno', () => {
    const pieno = generaParalume(wasm, paralume(), 'anteprima');
    const forato = generaParalume(
      wasm,
      paralume(conPattern()),
      'anteprima',
      registroCheAnnota(PATTERN.voronoi as DefinizionePattern, []),
    );
    if (!pieno.pareteFisica || !forato.pareteFisica) throw new Error('parete mancante');
    const m = [materiale(0.4, 0.6)];
    const s = sorgente([0, 0, 110]);
    const uscita = (p: PareteFisica) =>
      simulaParalume(
        s,
        triangoliParete(p, () => 0),
        m,
      );
    const a = uscita(pieno.pareteFisica);
    const b = uscita(forato.pareteFisica);
    expect(b.flussoUscitaLm).toBeGreaterThan(a.flussoUscitaLm * 1.05);
    expect(b.frazioneAngoloSolidoAperta).toBeGreaterThan(a.frazioneAngoloSolidoAperta + 0.05);
  });

  it('rilievo: lo spessore cambia triangolo per triangolo, come l’immagine', () => {
    // Immagine 2 × 1: metà sinistra nera (parete più spessa), metà destra bianca.
    const mappa: MappaGrigi = { larghezza: 2, altezza: 1, valori: Float32Array.from([0, 1]) };
    const base = creaProgettoPredefinito('Prova').paralume.parete;
    const r = generaParalume(
      wasm,
      paralume({
        parete: { ...base, rilievo: { ...base.rilievo, attivo: true, profonditaMm: 2 } },
      }),
      { segmenti: 64, passoVerticaleMm: 10, passoRilievoMm: 10 },
      REGISTRI,
      { rilievo: mappa },
    );
    if (!r.pareteFisica) throw new Error('parete mancante');
    const spessori = [...r.pareteFisica.spessoriMm];
    // L'immagine si legge con l'interpolazione bilineare: agli estremi si arriva quasi.
    expect(Math.min(...spessori)).toBeGreaterThanOrEqual(1.6);
    expect(Math.min(...spessori)).toBeLessThan(1.7);
    expect(Math.max(...spessori)).toBeLessThanOrEqual(3.6);
    expect(Math.max(...spessori)).toBeGreaterThan(3.5);
    // Valori arrotondati a 0,01 mm (pochi bilanci diversi nel calcolo della luce).
    expect(spessori.every((s) => Math.abs(s * 100 - Math.round(s * 100)) < 1e-6)).toBe(true);
    // Lungo il giro la parete passa da spessa (pixel nero) a sottile (pixel bianco): spessore
    // medio di otto spicchi.
    const tri = triangoliParete(r.pareteFisica, () => 0);
    const spicchi = Array.from({ length: 8 }, (_, k) => {
      const scelti = tri.filter((t) => {
        const a = Math.atan2(t.a[1] + t.b[1] + t.c[1], t.a[0] + t.b[0] + t.c[0]) + Math.PI;
        return Math.floor((a / (2 * Math.PI)) * 8) % 8 === k;
      });
      return scelti.reduce((s, t) => s + t.spessoreMm, 0) / scelti.length;
    });
    expect(Math.max(...spicchi) - Math.min(...spicchi)).toBeGreaterThan(1);
  });

  it('attacco: la crociera chiude la bocca in basso, aperta tra le razze e nel foro', () => {
    const predefinito = creaProgettoPredefinito('Prova').paralume;
    const conAttacco = (aerazione: boolean) =>
      generaParalume(wasm, { ...predefinito, attacco: { ...predefinito.attacco, aerazione } });
    const razze = conAttacco(true).pareteFisica;
    const disco = conAttacco(false).pareteFisica;
    if (!razze || !disco) throw new Error('parete mancante');
    const inBasso = (z: number) => z < 1e-6;
    // Anello interno a 64 lati (raggio 78,4) = area del disco della crociera.
    const N = 64;
    const anello = (N / 2) * 78.4 ** 2 * Math.sin((2 * Math.PI) / N);
    for (const p of [razze, disco]) {
      expect(area(p, true, inBasso) + area(p, false, inBasso)).toBeCloseTo(anello, 3);
      // La bocca in basso non è più un bordo libero: resta solo quella in alto.
      expect(areaBocche(triangoliParete(p, () => 0))).toBeCloseTo(anello, 3);
      expect(
        triangoliParete(p, () => 0)
          .filter((t) => inBasso(t.a[2]) && inBasso(t.b[2]) && inBasso(t.c[2]))
          .every((t) => t.spessoreMm === 4),
      ).toBe(true);
    }
    // Disco pieno: aperto solo il foro del filetto (E27 con raccordo M10: Ø 10 + 0,4 mm di gioco).
    const foro = (64 / 2) * 5.2 ** 2 * Math.sin((2 * Math.PI) / 64);
    expect(area(disco, true, inBasso)).toBeCloseTo(foro, 3);
    expect(area(razze, true, inBasso)).toBeGreaterThan(0.5 * anello);
    // Con la crociera piena esce meno luce che con le razze.
    const m = [materiale(0.4, 0.6)];
    const s = sorgente([0, 0, 110]);
    const uscita = (p: PareteFisica) =>
      simulaParalume(
        s,
        triangoliParete(p, () => 0),
        m,
      ).flussoUscitaLm;
    expect(uscita(disco)).toBeLessThan(uscita(razze));
  });
});

describe('cubemap nel Web Worker', () => {
  const lampadina = LAMPADINE.find((l) => l.lumen > 0 && l.watt > 0);
  if (!lampadina) throw new Error('database delle lampadine vuoto');
  const progetto = () => {
    const p = creaProgettoPredefinito('Prova');
    return {
      lampadina: { ...p.lampadina, ...statoIniziale(lampadina) },
      materiale: { ...p.materiale, filamentId: 'prusament-pla-pristine-white' },
      modelloImportato: false,
      posizioneAttacco: p.paralume.attacco.posizione,
      modulo: null,
      spostaLampadinaMm: 0,
    };
  };

  it('tempo della cubemap con il pattern Voronoi (e con il rilievo) a qualità anteprima', () => {
    const base = creaProgettoPredefinito('Prova').paralume;
    const casi = {
      voronoi: { ...base, pattern: { ...base.pattern, tipo: 'voronoi' as const } },
      voronoiRilievo: {
        ...base,
        pattern: { ...base.pattern, tipo: 'voronoi' as const },
        parete: { ...base.parete, rilievo: { ...base.parete.rilievo, attivo: true } },
      },
    };
    const grigi: MappaGrigi = {
      larghezza: 64,
      altezza: 64,
      valori: Float32Array.from({ length: 64 * 64 }, (_, k) => (k % 7) / 6),
    };
    for (const [nome, parametri] of Object.entries(casi)) {
      const r = generaParalume(wasm, parametri, 'anteprima', REGISTRI, { rilievo: grigi });
      const inizio = performance.now();
      const esito = calcolaMappaParalume({
        progetto: progetto(),
        lampadina,
        dati: { volumeMm3: r.volumeMm3, pareteFisica: r.pareteFisica },
        lato: 64,
      });
      const ms = performance.now() - inizio;
      console.info(
        `cubemap ${nome}: ${r.pareteFisica?.aperti.length} triangoli, ${ms.toFixed(0)} ms`,
      );
      expect(esito.ok).toBe(true);
      expect(ms).toBeLessThan(10_000);
    }
  });

  it('il cliente tiene solo l’ultima richiesta in attesa', async () => {
    class FintoWorker {
      ricevute: RichiestaMappa[] = [];
      onmessage: ((evento: MessageEvent<RispostaMappa>) => void) | null = null;
      onerror: ((evento: ErrorEvent) => void) | null = null;
      postMessage(messaggio: RichiestaMappa) {
        this.ricevute.push(messaggio);
      }
      terminate() {}
      rispondi(k: number) {
        const richiesta = this.ricevute[k];
        if (!richiesta) throw new Error('nessuna richiesta');
        const risposta: RispostaMappa = {
          id: richiesta.id,
          ok: true,
          risultato: calcolaMappaParalume(richiesta.ingresso),
        };
        this.onmessage?.({ data: risposta } as MessageEvent<RispostaMappa>);
      }
    }
    const worker = new FintoWorker();
    const cliente = new ClienteMappaParalume(worker);
    const ingresso = { progetto: progetto(), lampadina, dati: null, lato: 8 };
    const prima = cliente.calcola(ingresso);
    const seconda = cliente.calcola(ingresso);
    const terza = cliente.calcola(ingresso);
    expect(await seconda).toEqual({ stato: 'superata' });
    worker.rispondi(0);
    expect(await prima).toEqual({
      stato: 'pronto',
      risultato: { ok: false, motivo: 'geometria' },
    });
    expect(worker.ricevute).toHaveLength(2);
    worker.rispondi(1);
    expect((await terza).stato).toBe('pronto');
  });
});
