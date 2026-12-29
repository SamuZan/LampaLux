import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import sharp from 'sharp';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import creditiManuali from '../src/data/credits.manual.json';
import { TEXTURE } from '../src/data/texture.ts';
import { decodificaImmagine, IMMAGINI_IN_MEMORIA } from '../src/geometry/decodificaImmagine.ts';
import { mappaDaRgba } from '../src/geometry/immagine.ts';
import { PASSO_TEXTURE } from '../src/geometry/pipeline.ts';
import { campionaMappa, campionaMotivo, mappaMotivo } from '../src/geometry/texture/campiona.ts';
import { MOTIVI } from '../src/geometry/texture/index.ts';
import { risolviTexture } from '../src/geometry/texture/sorgente.ts';
import type { MappaGrigi, ValoriParametri } from '../src/geometry/tipi.ts';
import en from '../src/i18n/en.json';
import it_ from '../src/i18n/it.json';
import { MASSIMO_LIVELLI } from '../src/store/schema.ts';

/**
 * Compito 13.1b: motivi geometrici, campionatore e lettura delle texture. I primi quattro test dei
 * motivi sono adattati da Texgrove (crates/texgrove-core/src/pattern.rs, MIT, vedi motivi.ts).
 */

const RADICE = resolve(__dirname, '..');

const motivo = (id: string) => {
  const m = MOTIVI[id];
  if (!m) throw new Error(`Manca il motivo ${id}`);
  return m;
};

/** Ogni motivo con i parametri predefiniti, tutti al minimo e tutti al massimo. */
const CASI = Object.values(MOTIVI).flatMap((m) =>
  (m.parametri.length ? (['predefinito', 'min', 'max'] as const) : (['predefinito'] as const)).map(
    (quale) => {
      const valori: ValoriParametri = Object.fromEntries(
        m.parametri.map((d) => [d.chiave, d[quale]]),
      );
      return { nome: `${m.id} (${quale})`, m, valori, h: campionaMotivo(m, valori) };
    },
  ),
);

describe('motivi geometrici', () => {
  it('sono 13, con l’id uguale alla chiave', () => {
    expect(Object.keys(MOTIVI)).toHaveLength(13);
    for (const [id, m] of Object.entries(MOTIVI)) expect(m.id).toBe(id);
  });

  it.each(CASI)('$nome: sta in 0-1, lo usa quasi tutto e si ripete', ({ h }) => {
    let minimo = Infinity;
    let massimo = -Infinity;
    let scarto = 0;
    for (let j = 0; j < 64; j++) {
      for (let i = 0; i < 64; i++) {
        const [u, v] = [(i + 0.37) / 64, (j + 0.61) / 64];
        const a = h(u, v);
        minimo = Math.min(minimo, a);
        massimo = Math.max(massimo, a);
        for (const [du, dv] of [
          [1, 0],
          [0, 1],
          [-2, 3],
        ] as const)
          scarto = Math.max(scarto, Math.abs(h(u + du, v + dv) - a));
      }
    }
    expect(minimo).toBeGreaterThanOrEqual(0);
    expect(minimo).toBeLessThan(0.2);
    expect(massimo).toBeLessThanOrEqual(1);
    expect(massimo).toBeGreaterThan(0.85);
    expect(scarto).toBeLessThan(1e-9);
  });

  it.each(CASI)('$nome: nessun salto al bordo della ripetizione', ({ h }) => {
    for (let i = 0; i < 97; i++) {
      const t = i / 97;
      expect(Math.abs(h(-1e-4, t) - h(1e-4, t))).toBeLessThan(0.02);
      expect(Math.abs(h(t, -1e-4) - h(t, 1e-4))).toBeLessThan(0.02);
    }
  });

  it('valori noti: la godronatura è fatta di piramidi, il nido d’ape è più alto che largo', () => {
    const godronatura = campionaMotivo(motivo('godronatura'));
    expect(godronatura(0.5, 0)).toBe(1);
    expect(godronatura(0, 0)).toBe(0);
    expect(godronatura(0.25, 0)).toBe(0.5);
    const mappa = mappaMotivo(motivo('esagoni'), {}, 64);
    expect([mappa.larghezza, mappa.altezza]).toEqual([64, 111]);
    expect(motivo('esagoni').aspetto).toBeCloseTo(1.732, 3);
    const esagoni = campionaMotivo(motivo('esagoni'));
    expect(esagoni(0, 0)).toBe(1);
    expect(esagoni(0.5, 0)).toBe(0);
    expect(esagoni(0.5, 0.5)).toBe(1);
  });

  it('cellule: stesso disegno dell’originale (hash a 32 bit)', () => {
    // Valori calcolati a parte, con interi esatti, dalla formula di pattern.rs.
    const cellule = campionaMotivo(motivo('cellule'));
    for (const [u, v, atteso] of [
      [0.26, 0.23, 0.452],
      [0.84, 0.48, 0.2835],
      [0.39, 0.8, 0.5965],
      [0.97, 0.44, 0.2025],
      [0.35, 0.59, 0.4177],
    ] as const)
      expect(cellule(u, v)).toBeCloseTo(atteso, 3);
  });

  it('stesso disegno a ogni esecuzione', () => {
    for (const m of Object.values(MOTIVI))
      expect(mappaMotivo(m, {}, 48)).toEqual(mappaMotivo(m, {}, 48));
  });

  it('dettaglio: come nell’originale con i predefiniti, più fine con fughe strette', () => {
    const attesi = {
      righe: 0.5,
      godronatura: 0.25,
      millerighe: 0.25,
      bolle: 0.2,
      intreccio: 0.15,
      strisce: 0.08,
      esagoni: 0.06,
      mattoni: 0.06,
      cellule: 0.04,
    };
    for (const [id, atteso] of Object.entries(attesi))
      expect(motivo(id).dettaglio({}), id).toBeCloseTo(atteso, 10);
    for (const { m, valori } of CASI) expect(m.dettaglio(valori)).toBeGreaterThan(0);
    expect(motivo('mattoni').dettaglio({ larghezzaFuga: 0.02 })).toBe(0.02);
  });

  it('la fuga allarga davvero il solco e i valori fuori limite si riportano dentro', () => {
    const pieno = (id: string, larghezzaFuga: number) => {
      const { valori } = mappaMotivo(motivo(id), { larghezzaFuga }, 64);
      return valori.reduce((s, x) => s + x, 0) / valori.length;
    };
    for (const id of ['esagoni', 'cellule', 'mattoni']) {
      const [fuga] = motivo(id).parametri;
      if (!fuga) throw new Error(`${id} senza parametri`);
      expect(pieno(id, fuga.max), id).toBeLessThan(pieno(id, fuga.min));
      expect(pieno(id, 99), id).toBe(pieno(id, fuga.max));
    }
  });

  it('squame: la punta è verso il basso e sotto c’è il gradino', () => {
    const squame = campionaMotivo(motivo('squame'));
    // Fila con la punta a u = 0,5, v = 0,4: si sale scendendo, poi si cade.
    expect(squame(0.5, 0.2)).toBeLessThan(squame(0.5, 0.35));
    expect(squame(0.5, 0.35)).toBeGreaterThan(0.85);
    expect(squame(0.5, 0.401)).toBeLessThan(0.05);
  });

  it('foglie: nervatura incisa al centro, sfondo liscio, colonne con la punta opposta', () => {
    const foglie = campionaMotivo(motivo('foglie'));
    expect(foglie(0.25, 0.5)).toBeLessThan(foglie(0.3, 0.55));
    // Vicino alla punta (in alto) la foglia è più stretta che vicino al gambo.
    expect(foglie(0.4, 0.2)).toBe(0);
    expect(foglie(0.4, 0.8)).toBeGreaterThan(0.3);
    for (const [u, v] of [
      [0.3, 0.55],
      [0.4, 0.8],
      [0.12, 0.31],
    ] as const)
      expect(foglie(u + 0.5, 0.5 - v)).toBeCloseTo(foglie(u, v), 9);
  });

  it('fibra di carbonio: ogni nastro passa sopra due, un posto più in là a ogni fila', () => {
    const carbonio = campionaMotivo(motivo('carbonio'));
    // Centro del tratto verticale del primo nastro: lungo due file, poi passa sotto.
    expect(carbonio(0.125, 0.25)).toBe(1);
    expect(carbonio(0.125, 0)).toBe(0);
    for (const [u, v] of [
      [0.11, 0.07],
      [0.42, 0.63],
      [0.8, 0.33],
    ] as const)
      expect(carbonio(u + 0.25, v - 0.25)).toBeCloseTo(carbonio(u, v), 9);
  });

  it('ogni parametro ha limiti sensati e i testi in ogni lingua', () => {
    for (const m of Object.values(MOTIVI)) {
      expect(m.parametri.length).toBeLessThanOrEqual(2);
      for (const d of m.parametri) {
        expect(d.min).toBeLessThan(d.max);
        expect(d.predefinito).toBeGreaterThanOrEqual(d.min);
        expect(d.predefinito).toBeLessThanOrEqual(d.max);
        for (const testi of [it_, en]) {
          const voci: Record<string, { etichetta: string; aiuto: string } | undefined> =
            testi.geometria.parametri;
          expect(voci[d.chiave]?.etichetta, d.chiave).toBeTruthy();
          expect(voci[d.chiave]?.aiuto, d.chiave).toBeTruthy();
        }
      }
    }
  });
});

describe('campionatore di una mappa', () => {
  it('legge i pixel al centro, con la riga 0 in alto, e si ripete nei due versi', () => {
    const mappa: MappaGrigi = {
      larghezza: 2,
      altezza: 2,
      valori: Float32Array.of(0, 0.25, 0.5, 1),
    };
    const h = campionaMappa(mappa);
    expect([h(0.25, 0.25), h(0.75, 0.25), h(0.25, 0.75), h(0.75, 0.75)]).toEqual([0, 0.25, 0.5, 1]);
    // Sul bordo: media tra l'ultimo e il primo pixel, in orizzontale e in verticale.
    expect(h(0, 0.25)).toBeCloseTo(0.125, 6);
    expect(h(0.25, 0)).toBeCloseTo(0.25, 6);
    expect(h(-2.75, 5.75)).toBeCloseTo(0.5, 6);
  });

  it('mappa ripetibile: nessun salto alla giunzione', () => {
    const lato = 64;
    const valori = Float32Array.from({ length: lato * lato }, (_, k) => {
      const [x, y] = [(k % lato) / lato, Math.floor(k / lato) / lato];
      return 0.5 + 0.25 * Math.sin(2 * Math.PI * x) + 0.25 * Math.cos(2 * Math.PI * y);
    });
    const h = campionaMappa({ larghezza: lato, altezza: lato, valori });
    for (let i = 0; i < 97; i++) {
      const t = i / 97;
      expect(Math.abs(h(1 - 1e-4, t) - h(1e-4, t))).toBeLessThan(1e-3);
      expect(Math.abs(h(t, 1 - 1e-4) - h(t, 1e-4))).toBeLessThan(1e-3);
    }
  });

  it('trasparente: bianco per il paralume, 0 per le texture', () => {
    const rgba = Uint8ClampedArray.of(255, 255, 255, 0, 255, 255, 255, 255);
    expect([...mappaDaRgba(rgba, 2, 1).valori]).toEqual([1, 1]);
    expect([...mappaDaRgba(rgba, 2, 1, 0).valori]).toEqual([0, 1]);
  });
});

/** Il minimo di un browser che serve a decodificaImmagine.ts, con sharp che legge i pixel. */
interface BitmapFinta {
  width: number;
  height: number;
  dati: Buffer;
  close: () => void;
}
class TelaFinta {
  constructor(
    readonly width: number,
    readonly height: number,
  ) {}
  getContext() {
    let dati: Buffer = Buffer.alloc(0);
    return {
      drawImage: (b: BitmapFinta) => void (dati = b.dati),
      getImageData: () => ({ data: new Uint8ClampedArray(dati) }),
    };
  }
}

async function dataUrl(rgba: number[], larghezza: number, altezza: number): Promise<string> {
  const png = await sharp(Buffer.from(rgba), {
    raw: { width: larghezza, height: altezza, channels: 4 },
  })
    .png()
    .toBuffer();
  return `data:image/png;base64,${png.toString('base64')}`;
}

describe('sorgente della texture', () => {
  const fetchFinto = vi.fn(async (url: string) =>
    url.startsWith('data:')
      ? new Response(Buffer.from(url.slice(url.indexOf(',') + 1), 'base64'))
      : new Response(readFileSync(join(RADICE, url.replace(/\?.*$/, '')))),
  );
  beforeEach(() => {
    fetchFinto.mockClear();
    vi.stubGlobal('fetch', fetchFinto);
    vi.stubGlobal('OffscreenCanvas', TelaFinta);
    vi.stubGlobal('createImageBitmap', async (blob: Blob): Promise<BitmapFinta> => {
      const { data, info } = await sharp(Buffer.from(await blob.arrayBuffer()))
        .ensureAlpha()
        .toColourspace('srgb')
        .raw()
        .toBuffer({ resolveWithObject: true });
      return { width: info.width, height: info.height, dati: data, close: () => undefined };
    });
  });
  afterEach(() => vi.unstubAllGlobals());

  const NON_DISPONIBILE = { texture: null, avvisi: ['texture_non_disponibile'] };

  it('nessuna: liscio, senza avvisi', async () => {
    expect(await risolviTexture({ tipo: 'nessuna' })).toEqual({ texture: null, avvisi: [] });
  });

  it('motivo: la sua funzione, con aspetto e dettaglio', async () => {
    const { texture, avvisi } = await risolviTexture({
      tipo: 'motivo',
      id: 'esagoni',
      parametri: { larghezzaFuga: 0.05 },
    });
    expect(avvisi).toEqual([]);
    expect(texture?.aspetto).toBe(Math.sqrt(3));
    expect(texture?.dettaglio).toBe(0.05);
    expect(texture?.campiona(0, 0)).toBe(1);
    expect(fetchFinto).not.toHaveBeenCalled();
  });

  it('id sconosciuto: nessuna texture e avviso, senza richieste', async () => {
    for (const id of ['inesistente', 'constructor', '../catalogo.json', 'https://example.com/a']) {
      expect(await risolviTexture({ tipo: 'motivo', id, parametri: {} }), id).toEqual(
        NON_DISPONIBILE,
      );
      expect(await risolviTexture({ tipo: 'catalogo', id }), id).toEqual(NON_DISPONIBILE);
    }
    expect(fetchFinto).not.toHaveBeenCalled();
    for (const testi of [it_, en])
      expect(testi.geometria.avvisi.texture_non_disponibile).toBeTruthy();
  });

  it('ogni texture del catalogo si legge dai file dell’app, una volta sola', async () => {
    for (const { id } of TEXTURE) {
      const { texture, avvisi } = await risolviTexture({ tipo: 'catalogo', id });
      expect(avvisi, id).toEqual([]);
      expect(texture?.aspetto).toBe(1);
      // Alla ripetizione tipica (60 mm) l'anteprima usa il passo minimo, la stampa quello normale.
      const mezzoDettaglioMm = ((texture?.dettaglio ?? 0) * 60) / 2;
      expect(mezzoDettaglioMm).toBeLessThanOrEqual(PASSO_TEXTURE.anteprima.passoMinimoMm);
      expect(mezzoDettaglioMm).toBeGreaterThanOrEqual(PASSO_TEXTURE.stampa.passoMm);
      const altezza = texture?.campiona(0.3, 0.7) ?? -1;
      expect(altezza).toBeGreaterThanOrEqual(0);
      expect(altezza).toBeLessThanOrEqual(1);
    }
    expect(fetchFinto).toHaveBeenCalledTimes(TEXTURE.length);
    const ultima = TEXTURE.at(-1);
    if (!ultima) throw new Error('catalogo vuoto');
    await risolviTexture({ tipo: 'catalogo', id: ultima.id });
    expect(fetchFinto).toHaveBeenCalledTimes(TEXTURE.length);
  });

  it('file del catalogo mancante: avviso, e la volta dopo si riprova', async () => {
    const id = TEXTURE[0]?.id ?? '';
    // Fuori dalla memoria: la riempie con altre immagini.
    for (let k = 0; k < IMMAGINI_IN_MEMORIA; k++)
      await decodificaImmagine(await dataUrl([k, k, k, 255], 1, 1));
    fetchFinto.mockResolvedValueOnce(new Response('', { status: 404 }));
    expect(await risolviTexture({ tipo: 'catalogo', id })).toEqual(NON_DISPONIBILE);
    expect((await risolviTexture({ tipo: 'catalogo', id })).texture).not.toBeNull();
  });

  it('immagine propria: trasparente = liscio, senza confondersi con il paralume', async () => {
    const immagineDataUrl = await dataUrl([255, 255, 255, 0, 255, 255, 255, 255], 1, 2);
    const paralume = await decodificaImmagine(immagineDataUrl);
    const { texture } = await risolviTexture({ tipo: 'immagine', nome: 'prova', immagineDataUrl });
    expect([...paralume.valori]).toEqual([1, 1]);
    expect(texture?.aspetto).toBe(2);
    expect(texture?.campiona(0.5, 0.25)).toBe(0);
    expect(texture?.campiona(0.5, 0.75)).toBe(1);
  });

  it('immagine non incorporata o illeggibile: avviso, e nessuna richiesta a indirizzi', async () => {
    for (const immagineDataUrl of [null, 'https://example.com/a.png', '/src/x.webp', 'blob:x'])
      expect(await risolviTexture({ tipo: 'immagine', nome: 'x', immagineDataUrl })).toEqual(
        NON_DISPONIBILE,
      );
    await expect(decodificaImmagine('https://example.com/a.png')).rejects.toThrow();
    expect(fetchFinto).not.toHaveBeenCalled();
    expect(
      await risolviTexture({
        tipo: 'immagine',
        nome: 'x',
        immagineDataUrl: 'data:image/png;base64,AAAA',
      }),
    ).toEqual(NON_DISPONIBILE);
  });

  it('in memoria stanno insieme pattern, tutti i livelli del rilievo e la texture', async () => {
    expect(IMMAGINI_IN_MEMORIA).toBeGreaterThanOrEqual(1 + MASSIMO_LIVELLI + 1);
    const url = await dataUrl([9, 9, 9, 255], 1, 1);
    const prima = decodificaImmagine(url);
    // Quella appena riusata resta, anche se era la più vecchia.
    for (let k = 0; k < IMMAGINI_IN_MEMORIA - 1; k++)
      await decodificaImmagine(await dataUrl([100 + k, 0, 0, 255], 1, 1));
    expect(decodificaImmagine(url)).toBe(prima);
    await decodificaImmagine(await dataUrl([200, 0, 0, 255], 1, 1));
    expect(decodificaImmagine(url)).toBe(prima);
  });
});

describe('crediti del codice adattato', () => {
  it('Texgrove: voce nei crediti, file esistente e attribuzione in testa', () => {
    const voce = creditiManuali.riferimenti.find((r) => r.id === 'texgrove');
    expect(voce?.licenza).toBe('MIT');
    const file = /^Codice adattato in: `(.+)`$/.exec(voce?.uso ?? '')?.[1] ?? '';
    expect(existsSync(join(RADICE, file))).toBe(true);
    const testa = readFileSync(join(RADICE, file), 'utf8').slice(0, 900);
    for (const testo of [
      'github.com/DonDavis-vibe/Texgrove',
      '6c4c05a7a1f0ae945ed424ed73d15a380777c299',
      'licenza MIT',
      '© 2026 Davis (German Redneck Engineering)',
    ])
      expect(testa).toContain(testo);
  });

  it('THIRD_PARTY_LICENSES.txt contiene il testo della licenza MIT di Texgrove', () => {
    const unisci = (s: string) => s.replace(/\r\n/g, '\n').trim();
    const licenza = unisci(
      readFileSync(join(RADICE, 'scripts/licenze-codice-adattato/texgrove.txt'), 'utf8'),
    );
    expect(licenza).toContain('Copyright (c) 2026 Davis (German Redneck Engineering)');
    expect(licenza).toContain('Permission is hereby granted, free of charge');
    const testo = unisci(readFileSync(join(RADICE, 'public/THIRD_PARTY_LICENSES.txt'), 'utf8'));
    expect(testo, 'Eseguire `npm run licenses`').toContain(licenza);
  });
});
