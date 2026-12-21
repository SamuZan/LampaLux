import Module, { type ManifoldToplevel } from 'manifold-3d';
import { beforeAll, describe, expect, it } from 'vitest';
import { chiudiPieno, verificaVarieta, volumeMesh } from '../src/geometry/mesh.ts';
import { MODIFICATORI } from '../src/geometry/modificatori/index.ts';
import { risolviParametri } from '../src/geometry/parametri.ts';
import { generaParalume, REGISTRI } from '../src/geometry/pipeline.ts';
import { PROFILI } from '../src/geometry/profili/index.ts';
import { SEZIONI } from '../src/geometry/sezioni/index.ts';
import {
  giraUnaVolta,
  puntiPerGiro,
  superficieEsterna,
  type Griglia,
} from '../src/geometry/superficie.ts';
import type {
  DefinizioneProfilo,
  DefinizioneSezione,
  ParametriParalume,
  Punto2,
} from '../src/geometry/tipi.ts';
import { creaProgettoPredefinito } from '../src/store/predefiniti.ts';

/**
 * Test geometrici di profili, sezioni e modificatori (revisione R2). Non basta che la mesh sia
 * chiusa: una forma sbagliata (anelli che si sovrappongono, torsione rigida, nervature mancanti)
 * dà comunque una mesh manifold. Qui si controlla la forma vera.
 */

let wasm: ManifoldToplevel;
beforeAll(async () => {
  wasm = await Module();
  wasm.setup();
});

const qualita = { segmenti: 64, passoVerticaleMm: 1 };

function paralume(modifiche: Partial<ParametriParalume> = {}): ParametriParalume {
  return { ...creaProgettoPredefinito('Prova').paralume, ...modifiche };
}

const areaPoligono = (punti: readonly Punto2[]) =>
  punti.reduce((somma, a, i) => {
    const b = punti[(i + 1) % punti.length] ?? a;
    return somma + (a.x * b.y - b.x * a.y) / 2;
  }, 0);

const raggi = (griglia: Griglia, anello: number) =>
  griglia.punti
    .slice(anello * griglia.segmenti, (anello + 1) * griglia.segmenti)
    .map((p) => Math.hypot(p.x, p.y));

/** Numero di massimi locali in un anello chiuso (per contare lobi e nervature). */
const massimi = (valori: readonly number[]) =>
  valori.filter((v, i) => {
    const prima = valori[(i - 1 + valori.length) % valori.length] ?? v;
    const dopo = valori[(i + 1) % valori.length] ?? v;
    return v > prima && v >= dopo;
  }).length;

describe('profili: forma giusta, non solo mesh chiusa', () => {
  const profilo = (id: string) => PROFILI[id] as DefinizioneProfilo;
  const r = (id: string, h: number, salvati = {}) =>
    profilo(id).raggio(h, risolviParametri(profilo(id).parametri, salvati), []);

  it('sfera: larga 1 a metà, stretta come l apertura in basso e in alto', () => {
    expect(r('sfera', 0.5)).toBeCloseTo(1, 12);
    expect(r('sfera', 0, { apertura: 0.4 })).toBeCloseTo(0.4, 12);
    expect(r('sfera', 1, { apertura: 0.4 })).toBeCloseTo(0.4, 12);
  });

  it('botte: pancia a metà, estremi più stretti', () => {
    expect(r('botte', 0.5)).toBeCloseTo(1, 12);
    expect(r('botte', 0, { estremi: 0.7 })).toBeCloseTo(0.7, 12);
    expect(r('botte', 0.25, { estremi: 0.7 })).toBeCloseTo(0.7 + 0.3 * 0.75, 12);
  });

  it('clessidra: stretta a metà, larga in basso e in alto (non il contrario)', () => {
    expect(r('clessidra', 0)).toBeCloseTo(1, 12);
    expect(r('clessidra', 1)).toBeCloseTo(1, 12);
    expect(r('clessidra', 0.5, { vita: 0.4 })).toBeCloseTo(0.4, 12);
    expect(r('clessidra', 0.5)).toBeLessThan(r('clessidra', 0.2));
  });

  it.each(['sfera', 'botte', 'clessidra'])(
    '%s con i valori predefiniti non è un cilindro, è liscia e resta entro il raggio',
    (id) => {
      expect(Math.abs(r(id, 0) - r(id, 0.5))).toBeGreaterThan(0.1);
      for (let k = 0; k <= 100; k++) {
        const h = k / 100;
        expect(r(id, h)).toBeGreaterThan(0);
        expect(r(id, h)).toBeLessThanOrEqual(1 + 1e-12);
        // Liscia: nessun salto tra due altezze vicine.
        expect(Math.abs(r(id, h) - r(id, Math.min(1, h + 0.01)))).toBeLessThan(0.05);
      }
    },
  );

  it.each(['sfera', 'botte', 'clessidra'])(
    '%s: il volume del solido pieno coincide con l integrale di π·r²',
    (id) => {
      const H = 200;
      const R = 80;
      const p = paralume({
        altezzaMm: H,
        diametroMm: 2 * R,
        profilo: {
          tipo: id as ParametriParalume['profilo']['tipo'],
          parametri: {},
          puntiControllo: [],
        },
      });
      const griglia = superficieEsterna(p, REGISTRI, qualita, new Set());
      const volume = volumeMesh(chiudiPieno(griglia));
      // Integrale di Simpson di area(n-gono di raggio R·r(h)) su h.
      const n = qualita.segmenti;
      const fattore = (n / 2) * Math.sin((2 * Math.PI) / n);
      const passi = 1000;
      let integrale = 0;
      for (let k = 0; k <= passi; k++) {
        const peso = k === 0 || k === passi ? 1 : k % 2 ? 4 : 2;
        integrale += peso * (R * r(id, k / passi)) ** 2;
      }
      const atteso = fattore * H * (integrale / (3 * passi));
      expect(Math.abs(volume - atteso) / atteso).toBeLessThan(5e-4);
    },
  );
});

describe('sezioni: n punti, raggio massimo 1, un solo giro, area giusta', () => {
  const sezione = (id: string) => SEZIONI[id] as DefinizioneSezione;
  const punti = (id: string, n: number, salvati = {}) =>
    sezione(id).punti(n, risolviParametri(sezione(id).parametri, salvati));
  const casi: [string, Record<string, number>][] = [
    ['cerchio', {}],
    ['poligono', { lati: 3 }],
    ['poligono', { lati: 7 }],
    ['poligono', { lati: 24 }],
    ['stella', { punte: 5 }],
    ['stella', { punte: 16, rientranza: 0.25 }],
    ['superellisse', { esponente: 1.5, proporzione: 0.4 }],
    ['superellisse', { esponente: 8 }],
  ];

  it.each(casi)('%s %o rispetta il contratto con n = 60, 64, 256', (id, salvati) => {
    for (const n of [60, 64, 256]) {
      const p = punti(id, n, salvati);
      expect(p).toHaveLength(n);
      expect(Math.max(...p.map((q) => Math.hypot(q.x, q.y)))).toBeCloseTo(1, 9);
      expect(giraUnaVolta(p.map((q) => ({ ...q, z: 0 })))).toBe(true);
      // Il punto i sta all'angolo 2πi/n.
      p.forEach((q, i) => {
        const atteso = (2 * Math.PI * i) / n;
        const differenza = Math.atan2(
          Math.sin(Math.atan2(q.y, q.x) - atteso),
          Math.cos(Math.atan2(q.y, q.x) - atteso),
        );
        expect(Math.abs(differenza)).toBeLessThan(1e-9);
      });
    }
  });

  it('poligono: con n multiplo dei lati l area è esattamente quella del poligono regolare', () => {
    for (const lati of [4, 8, 16]) {
      expect(areaPoligono(punti('poligono', 64, { lati }))).toBeCloseTo(
        (lati / 2) * Math.sin((2 * Math.PI) / lati),
        9,
      );
    }
  });

  it('stella: ha il numero di punte richiesto e l area di una stella a lati dritti', () => {
    const p = punti('stella', 80, { punte: 5, rientranza: 0.5 });
    expect(massimi(p.map((q) => Math.hypot(q.x, q.y)))).toBe(5);
    expect(areaPoligono(p)).toBeCloseTo(5 * 0.5 * Math.sin(Math.PI / 5), 9);
  });

  it('superellisse: esponente 2 e proporzione 1 è un cerchio; la proporzione stringe un asse', () => {
    expect(
      punti('superellisse', 64, { esponente: 2, proporzione: 1 }).every(
        (q) => Math.abs(Math.hypot(q.x, q.y) - 1) < 1e-9,
      ),
    ).toBe(true);
    const stretta = punti('superellisse', 64, { esponente: 4, proporzione: 0.6 });
    const lungo = Math.hypot(stretta[0]?.x ?? 0, stretta[0]?.y ?? 0);
    const corto = Math.hypot(stretta[16]?.x ?? 0, stretta[16]?.y ?? 0);
    expect(corto / lungo).toBeCloseTo(0.6, 9);
  });
});

describe('modificatori: effetto visibile e corretto', () => {
  const R = 50;
  const conModificatore = (tipo: string, parametri: Record<string, number> = {}) =>
    paralume({
      altezzaMm: 100,
      diametroMm: 2 * R,
      modificatori: [
        {
          id: 'm',
          tipo: tipo as ParametriParalume['modificatori'][number]['tipo'],
          attivo: true,
          parametri,
        },
      ],
    });

  it('torsione: la rotazione cresce con l altezza (0 alla base, «gradi» in cima)', () => {
    const g = superficieEsterna(
      conModificatore('torsione', { gradi: 60 }),
      REGISTRI,
      qualita,
      new Set(),
    );
    const angolo = (anello: number) => {
      const p = g.punti[anello * g.segmenti];
      return ((Math.atan2(p?.y ?? 0, p?.x ?? 0) * 180) / Math.PI + 360) % 360;
    };
    expect(angolo(0)).toBeCloseTo(0, 9);
    expect(angolo(50)).toBeCloseTo(30, 9);
    expect(angolo(g.anelli - 1)).toBeCloseTo(60, 9);
  });

  it('onde in altezza: il raggio arriva a R + ampiezza a un quarto d onda', () => {
    const g = superficieEsterna(
      conModificatore('onde_verticali', { ampiezza: 5, onde: 1 }),
      REGISTRI,
      qualita,
      new Set(),
    );
    expect(raggi(g, 25)[0]).toBeCloseTo(R + 5, 9);
    expect(raggi(g, 75)[0]).toBeCloseTo(R - 5, 9);
  });

  it('onde nel giro: tanti lobi quanti richiesti, e l onda si chiude senza scalino', () => {
    const g = superficieEsterna(
      conModificatore('onde_orizzontali', { ampiezza: 4, lobi: 6 }),
      REGISTRI,
      { segmenti: 96, passoVerticaleMm: 10 },
      new Set(),
    );
    const anello = raggi(g, 0);
    expect(massimi(anello)).toBe(6);
    const salti = anello.map((v, i) => Math.abs(v - (anello[(i + 1) % anello.length] ?? v)));
    expect(Math.max(...salti)).toBeLessThan(2);
  });

  it('nervature: tante costole quante richieste, alte quanto la sporgenza', () => {
    const g = superficieEsterna(
      conModificatore('nervature', { numero: 8, sporgenza: 3 }),
      REGISTRI,
      { segmenti: 256, passoVerticaleMm: 10 },
      new Set(),
    );
    const anello = raggi(g, 0);
    expect(massimi(anello)).toBe(8);
    expect(Math.max(...anello)).toBeCloseTo(R + 3, 6);
    expect(Math.min(...anello)).toBeGreaterThanOrEqual(R - 1e-9);
  });

  it('un onda più ampia del paralume non lo ribalta', () => {
    const p = { ...conModificatore('onde_verticali', { ampiezza: 30, onde: 1 }), diametroMm: 40 };
    const g = superficieEsterna(p, REGISTRI, qualita, new Set());
    expect(Math.min(...raggi(g, 75))).toBeGreaterThan(0);
  });

  it.each(Object.keys(MODIFICATORI))(
    '%s con i valori predefiniti cambia davvero la forma e dà una mesh manifold',
    (tipo) => {
      const base = superficieEsterna(
        conModificatore('torsione', { gradi: 0 }),
        REGISTRI,
        qualita,
        new Set(),
      );
      const modificata = superficieEsterna(conModificatore(tipo), REGISTRI, qualita, new Set());
      const diverse = base.punti.some((p, k) => {
        const q = modificata.punti[k];
        return !q || Math.hypot(p.x - q.x, p.y - q.y) > 0.01;
      });
      // La torsione su un cerchio non cambia la forma, solo l'ordine dei punti: va bene così.
      if (tipo !== 'torsione') expect(diverse).toBe(true);
      const r = generaParalume(
        wasm,
        { ...conModificatore(tipo), sezione: { tipo: 'poligono', parametri: { lati: 6 } } },
        'anteprima',
      );
      expect(verificaVarieta(r).manifold).toBe(true);
    },
  );
});

describe('controllo delle forme che si sovrappongono', () => {
  // La sezione «poligono» com'era prima della revisione R2: gli n punti fanno più giri.
  const poligonoSbagliato: DefinizioneSezione = {
    id: 'poligono',
    parametri: [],
    punti: (n) =>
      Array.from({ length: n }, (_, i) => ({
        x: Math.cos((2 * Math.PI * i) / 6),
        y: Math.sin((2 * Math.PI * i) / 6),
      })),
  };

  it('rifiuta un anello che fa più giri (mesh chiusa ma pareti compenetrate)', () => {
    const registri = { ...REGISTRI, sezioni: { ...REGISTRI.sezioni, poligono: poligonoSbagliato } };
    const p = paralume({ sezione: { tipo: 'poligono', parametri: {} } });
    expect(() => generaParalume(wasm, p, qualita, registri)).toThrow(/forma_autointersecante/);
  });

  it('una stella a punte sottili con parete spessa viene rifiutata, non generata storta', () => {
    const p = paralume({
      diametroMm: 60,
      sezione: { tipo: 'stella', parametri: { punte: 16, rientranza: 0.25 } },
      parete: { ...paralume().parete, spessoreMm: 4 },
    });
    expect(() => generaParalume(wasm, p, qualita)).toThrow(/parete_troppo_spessa/);
  });
});

describe('spessore con tanti punti per giro (regressione R2)', () => {
  // Prima della R2 la parete interna si spostava lungo la normale: con 256 punti per giro, vicino
  // alle rientranze della stella gli spostamenti si incrociavano e l'export falliva, mentre
  // l'anteprima (64 punti) funzionava.
  it.each(['cono', 'botte', 'sfera'])(
    '%s con sezione a stella si genera anche in qualità stampa',
    (tipo) => {
      const p = paralume({
        altezzaMm: 220,
        diametroMm: 170,
        profilo: {
          tipo: tipo as ParametriParalume['profilo']['tipo'],
          parametri: {},
          puntiControllo: [],
        },
        sezione: { tipo: 'stella', parametri: { punte: 7, rientranza: 0.7 } },
      });
      const r = generaParalume(wasm, p, 'stampa');
      expect(verificaVarieta(r).manifold).toBe(true);
      expect(r.genus).toBeGreaterThanOrEqual(1);
    },
  );
});

describe('punti per giro adattati ai dettagli', () => {
  it('almeno 12 punti per onda, multipli degli spigoli, entro il massimo', () => {
    expect(puntiPerGiro(64, 1, 0)).toBe(64);
    expect(puntiPerGiro(64, 1, 14)).toBe(168);
    expect(puntiPerGiro(64, 14, 0)).toBe(70);
    expect(puntiPerGiro(64, 14, 14) % 14).toBe(0);
    expect(puntiPerGiro(256, 1, 200)).toBe(1024);
    expect(puntiPerGiro(256, 14, 200) % 14).toBe(0);
    expect(puntiPerGiro(256, 14, 200)).toBeLessThanOrEqual(1024);
  });

  it('anteprima e stampa danno quasi lo stesso paralume anche con stella e nervature', () => {
    const p = paralume({
      altezzaMm: 220,
      diametroMm: 170,
      profilo: { tipo: 'botte', parametri: { estremi: 0.75 }, puntiControllo: [] },
      sezione: { tipo: 'stella', parametri: { punte: 7, rientranza: 0.7 } },
      modificatori: [
        { id: 't', tipo: 'torsione', attivo: true, parametri: { gradi: 90 } },
        { id: 'n', tipo: 'nervature', attivo: true, parametri: { numero: 14, sporgenza: 1.5 } },
      ],
    });
    const anteprima = generaParalume(wasm, p, 'anteprima');
    const stampa = generaParalume(wasm, p, 'stampa');
    expect(Math.abs(anteprima.volumeMm3 - stampa.volumeMm3) / stampa.volumeMm3).toBeLessThan(0.02);
    expect(Math.abs(anteprima.stampa.ingombroMm.x - stampa.stampa.ingombroMm.x)).toBeLessThan(1);
  });
});
