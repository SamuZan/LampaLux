import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import creditiManuali from '../src/data/credits.manual.json';
import { TEXTURE } from '../src/data/texture.ts';
import { ClienteGeometria, type PortaWorker } from '../src/geometry/cliente.ts';
import type { RichiestaGeometria } from '../src/geometry/protocollo.ts';
import { mappaMotivo } from '../src/geometry/texture/campiona.ts';
import { QUOTA_DETTAGLI_FINI, quotaDettagliFini } from '../src/geometry/texture/editor/dettagli.ts';
import { punteggioGiunta } from '../src/geometry/texture/editor/giunta.ts';
import {
  applicaRicetta,
  RICETTA_NEUTRA,
  ricettaTextureSchema,
  STRISCIA_PREDEFINITA,
  type RicettaTexture,
} from '../src/geometry/texture/editor/ricetta.ts';
import { sfumaBordi, specchia } from '../src/geometry/texture/editor/ripetibile.ts';
import {
  areaRitaglio,
  ritaglia,
  ruota,
  type Rotazione,
} from '../src/geometry/texture/editor/ritaglio.ts';
import { sfoca } from '../src/geometry/texture/editor/sfocatura.ts';
import {
  gradini,
  inverti,
  regolaLivelli,
  uniformaLuce,
} from '../src/geometry/texture/editor/toni.ts';
import { MOTIVI } from '../src/geometry/texture/index.ts';
import type { MappaGrigi } from '../src/geometry/tipi.ts';

/** Compito 13.5a: funzioni dell'editor delle texture, su immagini sintetiche. */

const RADICE = resolve(__dirname, '..');

function crea(l: number, a: number, f: (x: number, y: number) => number): MappaGrigi {
  const valori = Float32Array.from({ length: l * a }, (_, k) => f(k % l, Math.floor(k / l)));
  return { larghezza: l, altezza: a, valori };
}

const at = (m: MappaGrigi, x: number, y: number) => m.valori[y * m.larghezza + x] ?? NaN;
const media = (v: ArrayLike<number>) => Array.from(v).reduce((a, b) => a + b, 0) / v.length;
const ricetta = (modifiche: Partial<RicettaTexture>): RicettaTexture => ({
  ...RICETTA_NEUTRA,
  ...modifiche,
});

function correlazione(a: MappaGrigi, b: MappaGrigi): number {
  const [ma, mb] = [media(a.valori), media(b.valori)];
  let [ab, aa, bb] = [0, 0, 0];
  a.valori.forEach((v, k) => {
    const [x, y] = [v - ma, (b.valori[k] ?? 0) - mb];
    ab += x * y;
    aa += x * x;
    bb += y * y;
  });
  return ab / Math.sqrt(aa * bb);
}

/** Generatore con seme (mulberry32): le prove danno sempre lo stesso risultato. */
function casuale(seme: number): () => number {
  let s = seme;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32;
  };
}

/** Finta foto che non si ripete: grana, onde di periodo non intero e una sfumatura di luce. */
function foto(l: number, a: number): MappaGrigi {
  const caso = casuale(7);
  return crea(
    l,
    a,
    (x, y) =>
      0.35 +
      0.12 * Math.sin(x / 7.3) * Math.cos(y / 5.1) +
      0.3 * (x / l) +
      0.1 * (y / a) +
      0.03 * caso(),
  );
}

/** Differenza media e massima tra le colonne (o righe) `k` e `j`. */
function salto(m: MappaGrigi, k: number, j: number, colonne: boolean) {
  const d = Array.from({ length: colonne ? m.altezza : m.larghezza }, (_, i) =>
    Math.abs(colonne ? at(m, k, i) - at(m, j, i) : at(m, i, k) - at(m, i, j)),
  );
  return { medio: media(d), massimo: Math.max(...d) };
}

/** Il salto sulla giunta non supera il più grande tra pixel vicini dentro l'immagine. */
function controllaGiunta(m: MappaGrigi) {
  for (const colonne of [true, false]) {
    const n = colonne ? m.larghezza : m.altezza;
    const interni = Array.from({ length: n - 1 }, (_, k) => salto(m, k, k + 1, colonne));
    const giunta = salto(m, n - 1, 0, colonne);
    expect(giunta.medio).toBeLessThanOrEqual(Math.max(...interni.map((s) => s.medio)));
    expect(giunta.massimo).toBeLessThanOrEqual(Math.max(...interni.map((s) => s.massimo)));
  }
}

describe('ritaglio e rotazione', () => {
  const m = crea(3, 2, (x, y) => y * 3 + x); // 0 1 2 / 3 4 5

  it('ruota in senso orario; quattro quarti di giro tornano all’originale', () => {
    expect(ruota(m, 90)).toEqual({
      larghezza: 2,
      altezza: 3,
      valori: Float32Array.of(3, 0, 4, 1, 5, 2),
    });
    let giro = m;
    for (const gradi of [90, 180, 270] as Rotazione[]) {
      giro = ruota(giro, 90);
      expect(ruota(m, gradi), `${gradi}°`).toEqual(giro);
    }
    expect(ruota(giro, 90)).toEqual(m);
  });

  it('ritaglia il riquadro chiesto', () => {
    const r = { x: 1 / 3, y: 0.5, larghezza: 2 / 3, altezza: 0.5, quadrato: false };
    expect(ritaglia(m, r)).toEqual({ larghezza: 2, altezza: 1, valori: Float32Array.of(4, 5) });
  });

  it('quadrato: il più grande al centro del riquadro, con lati uguali in pixel', () => {
    const intero = { ...RICETTA_NEUTRA.ritaglio, quadrato: true };
    expect(areaRitaglio(301, 200, intero)).toEqual({ x: 50, y: 0, larghezza: 200, altezza: 200 });
  });

  it('un riquadro che esce o è sottilissimo resta dentro, con almeno un pixel', () => {
    const r = { x: 0.9, y: 1, larghezza: 0.5, altezza: 0.0001, quadrato: false };
    expect(areaRitaglio(100, 50, r)).toEqual({ x: 50, y: 49, larghezza: 50, altezza: 1 });
  });

  it('la rotazione viene prima del ritaglio', () => {
    const ritaglio = { x: 0, y: 0, larghezza: 1, altezza: 1 / 3, quadrato: false };
    const grigi = crea(3, 2, (x, y) => (y * 3 + x) / 5);
    const esito = applicaRicetta(grigi, ricetta({ rotazione: 90, ritaglio }));
    expect([...esito.valori]).toEqual([expect.closeTo(0.6, 6), 0]);
  });
});

describe('sfocatura', () => {
  it.each([0.3, 0.8, 2, 3.7, 9])('sigma %d: somma invariata e varianza giusta', (sigma) => {
    const n = 101;
    const punto = crea(n, n, (x, y) => (x === 50 && y === 50 ? 1 : 0));
    const s = sfoca(punto, sigma, 'ripeti');
    let [somma, varianza] = [0, 0];
    s.valori.forEach((v, k) => {
      somma += v;
      varianza += v * ((k % n) - 50) ** 2;
    });
    expect(somma).toBeCloseTo(1, 4);
    expect(varianza / sigma ** 2).toBeCloseTo(1, 2);
  });

  it('un’immagine uniforme resta uguale con tutti e due i bordi, anche più piccola del raggio', () => {
    const piatta = crea(5, 3, () => 0.4);
    for (const bordo of ['specchio', 'ripeti'] as const)
      for (const v of sfoca(piatta, 20, bordo).valori) expect(v).toBeCloseTo(0.4, 5);
  });

  it('ripeti: spostare l’immagine e poi sfocare è come sfocare e poi spostare', () => {
    const m = foto(40, 30);
    const sposta = (q: MappaGrigi) => crea(40, 30, (x, y) => at(q, (x + 13) % 40, (y + 8) % 30));
    const a = sfoca(sposta(m), 3, 'ripeti');
    const b = sposta(sfoca(m, 3, 'ripeti'));
    a.valori.forEach((v, k) => expect(v).toBeCloseTo(b.valori[k] ?? NaN, 5));
  });
});

describe('uniforma la luce', () => {
  const L = 256;
  const disegno = crea(L, L, (x, y) => 0.5 + 0.15 * Math.sign(Math.sin(x / 4) * Math.sin(y / 4)));
  const conOmbra = crea(L, L, (x, y) => at(disegno, x, y) + 0.4 * (x / L - 0.5));
  /** Differenza tra la luce media del quarto destro e del quarto sinistro. */
  const sbilancio = (m: MappaGrigi) => {
    const quarto = (da: number) =>
      media(Array.from({ length: (L / 4) * L }, (_, k) => at(m, da + (k % (L / 4)), k >> 6)));
    return Math.abs(quarto((3 * L) / 4) - quarto(0));
  };

  it('toglie la sfumatura senza cancellare il disegno', () => {
    const esito = uniformaLuce(conOmbra, 1, 'specchio');
    expect(sbilancio(conOmbra)).toBeGreaterThan(0.25);
    expect(sbilancio(esito)).toBeLessThan(0.1 * sbilancio(conOmbra));
    expect(correlazione(conOmbra, disegno)).toBeLessThan(0.85);
    expect(correlazione(esito, disegno)).toBeGreaterThan(0.98);
    const ampiezza = (m: MappaGrigi) => Math.sqrt(media(m.valori.map((v) => (v - 0.5) ** 2)));
    expect(ampiezza(esito) / ampiezza(disegno)).toBeGreaterThan(0.9);
  });

  it('conserva il grigio medio; l’intensità dosa l’effetto', () => {
    const intero = uniformaLuce(conOmbra, 1, 'specchio');
    expect(media(intero.valori)).toBeCloseTo(media(conOmbra.valori), 3);
    const meta = uniformaLuce(conOmbra, 0.5, 'specchio');
    meta.valori.forEach((v, k) =>
      expect(v).toBeCloseTo(((conOmbra.valori[k] ?? 0) + (intero.valori[k] ?? 0)) / 2, 5),
    );
  });

  it('un’immagine che si ripete già resta ripetibile', () => {
    const cellule = MOTIVI['cellule'];
    if (!cellule) throw new Error('Manca il motivo cellule');
    controllaGiunta(applicaRicetta(mappaMotivo(cellule, {}, 200), ricetta({ uniformaLuce: 1 })));
  });
});

describe('livelli, inversione e gradini', () => {
  const rampa = crea(1001, 1, (x) => x / 1000);

  it('nero e bianco diventano 0 e 1, i mezzitoni schiariscono o scuriscono', () => {
    const m = regolaLivelli(rampa, { nero: 0.2, bianco: 0.6, mezzitoni: 1 });
    expect([100, 200, 400, 600, 900].map((x) => at(m, x, 0))).toEqual(
      [0, 0, 0.5, 1, 1].map((v) => expect.closeTo(v, 5)),
    );
    const meta = (mezzitoni: number) =>
      at(regolaLivelli(rampa, { nero: 0, bianco: 1, mezzitoni }), 500, 0);
    expect(meta(2)).toBeCloseTo(Math.SQRT1_2, 5);
    expect(meta(0.5)).toBeCloseTo(0.25, 5);
  });

  it('inverti due volte torna all’originale', () => {
    inverti(inverti(rampa)).valori.forEach((v, k) => expect(v).toBeCloseTo(k / 1000, 6));
  });

  it.each([2, 3, 4, 5, 6, 7, 8])('%d gradini: altezze equidistanti in fasce uguali', (n) => {
    const { valori } = gradini(rampa, n);
    const altezze = [...new Set(valori)].sort((a, b) => a - b);
    expect(altezze).toEqual(Array.from({ length: n }, (_, k) => expect.closeTo(k / (n - 1), 6)));
    for (const h of altezze)
      expect(Math.abs(valori.filter((v) => v === h).length - 1001 / n)).toBeLessThan(2);
  });

  it.each(['sfuma', 'specchio'] as const)(
    'i gradini restano nel numero giusto con «%s»',
    (tipo) => {
      const ripetizione = tipo === 'sfuma' ? { tipo, striscia: STRISCIA_PREDEFINITA } : { tipo };
      const livelli = { nero: 0.3, bianco: 0.8, mezzitoni: 1 };
      const esito = applicaRicetta(
        foto(120, 90),
        ricetta({ ripetizione, livelli, sfocaturaPx: 1, gradini: 4, invertita: true }),
      );
      expect(new Set(esito.valori).size).toBe(4);
    },
  );
});

describe('rendi ripetibile', () => {
  it.each([0.05, 0.25, 0.4, 0.5])('striscia %d: la giunta è come i pixel vicini', (striscia) => {
    const originale = foto(200, 151);
    expect(punteggioGiunta(originale).siRipeteBene).toBe(false);
    const m = sfumaBordi(originale, striscia);
    expect([m.larghezza, m.altezza]).toEqual([
      200 - Math.floor(200 * striscia),
      151 - Math.floor(151 * striscia),
    ]);
    controllaGiunta(m);
    expect(punteggioGiunta(m).siRipeteBene).toBe(true);
  });

  it('sfumatura lineare; fuori dalla striscia l’immagine non cambia', () => {
    const m = sfumaBordi(
      crea(8, 1, (x) => (x >= 4 ? 1 : 0)),
      0.5,
    );
    expect([...m.valori]).toEqual([1, 0.75, 0.5, 0.25]);
    const originale = foto(100, 80);
    const esito = sfumaBordi(originale, 0.25);
    for (let y = 20; y < 60; y++)
      for (let x = 25; x < 75; x++) expect(at(esito, x, y)).toBe(at(originale, x, y));
  });

  it('non crea gradini da 8 bit', () => {
    const m = sfumaBordi(
      crea(2000, 1, (x) => (x < 1000 ? 0.5 : 0.52)),
      0.5,
    );
    expect(new Set(m.valori).size).toBeGreaterThan(900);
  });

  it('specchio esatto: il doppio per lato, giunta con salto zero', () => {
    const originale = foto(31, 20);
    const m = specchia(originale);
    expect([m.larghezza, m.altezza]).toEqual([62, 40]);
    for (let y = 0; y < 40; y++)
      for (let x = 0; x < 62; x++)
        expect(at(m, x, y)).toBe(at(originale, Math.min(x, 61 - x), Math.min(y, 39 - y)));
    expect(punteggioGiunta(m)).toEqual({ orizzontale: 0, verticale: 0, siRipeteBene: true });
  });

  it('nella ricetta la giunta resta buona anche dopo sfocatura e livelli', () => {
    controllaGiunta(
      applicaRicetta(
        foto(160, 120),
        ricetta({
          uniformaLuce: 1,
          ripetizione: { tipo: 'sfuma', striscia: STRISCIA_PREDEFINITA },
          sfocaturaPx: 2,
          livelli: { nero: 0.3, bianco: 0.8, mezzitoni: 1.5 },
        }),
      ),
    );
  });
});

describe('punteggio della giunta', () => {
  // Un test per immagine: tutte insieme supererebbero il tempo massimo quando il computer è carico.
  it.each(TEXTURE)('distingue «$id» dal suo ritaglio', async (t) => {
    const { data, info } = await sharp(join(RADICE, 'src/data/texture', t.file))
      .extractChannel(0)
      .raw()
      .toBuffer({ resolveWithObject: true });
    const m = crea(info.width, info.height, (x, y) => (data[y * info.width + x] ?? 0) / 255);
    expect(punteggioGiunta(m).siRipeteBene, t.id).toBe(true);
    const r = { x: 0.1, y: 0.13, larghezza: 0.63, altezza: 0.71, quadrato: false };
    const pezzo = ritaglia(m, r);
    expect(punteggioGiunta(pezzo).siRipeteBene, `${t.id} ritagliata`).toBe(false);
    const sfumata = sfumaBordi(pezzo, STRISCIA_PREDEFINITA);
    expect(punteggioGiunta(sfumata).siRipeteBene, `${t.id} sfumata`).toBe(true);
    // Alla ripetizione consigliata i dettagli si stampano, a 5 mm quasi mai. Solo «venature» è
    // fine anche così (nota in 13.3); «assi» ha poche fughe sottili a ogni misura.
    const fini = (mm: number) =>
      quotaDettagliFini(m, (0.4 / mm) * m.larghezza) > QUOTA_DETTAGLI_FINI;
    expect(fini(t.ripetizioneMm), `${t.id} alla sua misura`).toBe(t.id === 'venature');
    expect(fini(5), `${t.id} a 5 mm`).toBe(t.id !== 'assi');
  });

  it('i motivi geometrici si ripetono bene', () => {
    for (const m of Object.values(MOTIVI))
      expect(punteggioGiunta(mappaMotivo(m, {}, 256)).siRipeteBene, m.id).toBe(true);
  });

  it('indica il verso sbagliato; immagini lisce o di un pixel non danno problemi', () => {
    const p = punteggioGiunta(crea(64, 64, (x) => x / 64));
    expect(p.orizzontale).toBeGreaterThan(10);
    expect(p.verticale).toBe(0);
    for (const n of [1, 16])
      expect(punteggioGiunta(crea(n, n, () => 0.5))).toEqual({
        orizzontale: 0,
        verticale: 0,
        siRipeteBene: true,
      });
  });
});

describe('ricetta', () => {
  it('neutra: immagine uguale, in una mappa nuova', () => {
    const originale = foto(50, 30);
    const copia = originale.valori.slice();
    const esito = applicaRicetta(originale, RICETTA_NEUTRA);
    expect(esito).toEqual(originale);
    // Il worker trasferisce il risultato: l'originale, tenuto in memoria, non deve svuotarsi.
    expect(esito.valori.buffer).not.toBe(originale.valori.buffer);
    expect(originale.valori).toEqual(copia);
  });

  it('con tutto attivo l’originale non cambia e il risultato sta in 0-1', () => {
    const originale = foto(90, 70);
    const copia = originale.valori.slice();
    const { valori } = applicaRicetta(originale, TUTTO);
    expect(originale.valori).toEqual(copia);
    expect(valori.every((v) => v >= 0 && v <= 1)).toBe(true);
  });

  it('valori fuori limite rifiutati', () => {
    expect(ricettaTextureSchema.safeParse(RICETTA_NEUTRA).success).toBe(true);
    expect(ricettaTextureSchema.safeParse(TUTTO).success).toBe(true);
    const sbagliate: unknown[] = [
      { rotazione: 45 },
      { ritaglio: { ...RICETTA_NEUTRA.ritaglio, larghezza: 0 } },
      { uniformaLuce: 1.1 },
      { ripetizione: { tipo: 'sfuma', striscia: 0.6 } },
      { ripetizione: { tipo: 'sfuma', striscia: 0.04 } },
      { sfocaturaPx: Number.NaN },
      { livelli: { nero: 0.5, bianco: 0.5, mezzitoni: 1 } },
      { gradini: 1 },
      { gradini: 9 },
      { gradini: 2.5 },
      { sconosciuto: true },
    ];
    for (const s of sbagliate) {
      const r = { ...RICETTA_NEUTRA, ...(s as Partial<RicettaTexture>) };
      expect(ricettaTextureSchema.safeParse(r).success, JSON.stringify(s)).toBe(false);
      expect(() => applicaRicetta(foto(4, 4), r)).toThrow();
    }
  });

  it.each(['sfuma', 'specchio'] as const)('512 × 512 con «%s» entro il tempo massimo', (tipo) => {
    const originale = foto(512, 512);
    const r: RicettaTexture = tipo === 'sfuma' ? TUTTO : { ...TUTTO, ripetizione: { tipo } };
    // 200 ms è il requisito su un computer normale. Le macchine di GitHub (CI) sono più lente e
    // condivise: lì il limite è triplo, e ferma solo un rallentamento vero.
    const limiteMs = process.env['CI'] ? 600 : 200;
    // Conta la prova migliore, fino a venti: gli altri test in parallelo non devono falsare la misura.
    let migliore = Infinity;
    for (let i = 0; i < 20 && migliore >= limiteMs; i++) {
      const inizio = performance.now();
      applicaRicetta(originale, r);
      migliore = Math.min(migliore, performance.now() - inizio);
    }
    expect(migliore).toBeLessThan(limiteMs);
  });
});

/** Ogni operazione attiva. */
const TUTTO: RicettaTexture = {
  rotazione: 90,
  ritaglio: { x: 0, y: 0, larghezza: 1, altezza: 1, quadrato: true },
  uniformaLuce: 1,
  ripetizione: { tipo: 'sfuma', striscia: STRISCIA_PREDEFINITA },
  sfocaturaPx: 2,
  livelli: { nero: 0.2, bianco: 0.8, mezzitoni: 1.4 },
  invertita: true,
  gradini: 8,
};

describe('worker', () => {
  it('il cliente manda immagine e ricetta', () => {
    const ricevute: RichiestaGeometria[] = [];
    const porta: PortaWorker = {
      postMessage: (m) => void ricevute.push(m),
      onmessage: null,
      onerror: null,
      terminate: () => {},
    };
    void new ClienteGeometria(porta).elaboraTexture('data:image/png;base64,AA', TUTTO);
    expect(ricevute[0]?.lavoro).toEqual({
      tipo: 'texture',
      immagineDataUrl: 'data:image/png;base64,AA',
      ricetta: TUTTO,
    });
  });
});

describe('crediti di img2texture', () => {
  it('voce nei crediti, file esistente e attribuzione in testa', () => {
    const voce = creditiManuali.riferimenti.find((r) => r.id === 'img2texture');
    expect(voce?.licenza).toBe('MIT');
    const file = /^Codice adattato in: `(.+)`$/.exec(voce?.uso ?? '')?.[1] ?? '';
    expect(existsSync(join(RADICE, file))).toBe(true);
    const testa = readFileSync(join(RADICE, file), 'utf8').slice(0, 900);
    for (const testo of [
      'github.com/rtmigo/img2texture',
      '71987fff89b9b6d0f17aa2332eb986522c9c7a87',
      'licenza MIT',
      '© 2021 Artёm iG',
    ])
      expect(testa).toContain(testo);
  });

  it('THIRD_PARTY_LICENSES.txt contiene il testo della licenza MIT', () => {
    const leggi = (percorso: string) =>
      readFileSync(join(RADICE, percorso), 'utf8').replace(/\r\n/g, '\n').trim();
    const licenza = leggi('scripts/licenze-codice-adattato/img2texture.txt');
    expect(licenza).toContain('Copyright (c) 2021 Artёm iG');
    expect(licenza).toContain('Permission is hereby granted, free of charge');
    const testo = leggi('public/THIRD_PARTY_LICENSES.txt');
    expect(testo, 'Eseguire `npm run licenses`').toContain(licenza);
  });
});
