import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import sharp from 'sharp';
import { beforeAll, describe, expect, it } from 'vitest';
import { tipoMime } from '../desktop/percorsi.ts';
import {
  CATEGORIE_TEXTURE,
  TEXTURE,
  catalogoTextureSchema,
  textureSchema,
  urlTexture,
} from '../src/data/texture.ts';
import catalogo from '../src/data/texture/catalogo.json';
import en from '../src/i18n/en.json';
import it_ from '../src/i18n/it.json';
import { LINGUE, type Lingua } from '../src/i18n/lingua.ts';

/** Compito 13.1a: catalogo delle texture a rilievo (dati, immagini, licenze, offline). */

const RADICE = resolve(__dirname, '..');
const CARTELLA = join(RADICE, 'src/data/texture');
const LIMITE_BYTE = 1.5 * 1024 * 1024;
const TESTI: Record<Lingua, { texture: { nomi: object; categorie: object } }> = { it: it_, en };

describe('catalogo delle texture: dati', () => {
  it('rispetta lo schema e ha circa 16 voci', () => {
    expect(catalogoTextureSchema.safeParse(catalogo).error?.issues ?? []).toEqual([]);
    expect(TEXTURE.length).toBeGreaterThanOrEqual(14);
  });

  it('id e pagine di origine sono unici', () => {
    expect(new Set(TEXTURE.map((t) => t.id)).size).toBe(TEXTURE.length);
    expect(new Set(TEXTURE.map((t) => t.origine.url)).size).toBe(TEXTURE.length);
  });

  it('è ammessa solo la licenza CC0-1.0, solo dai due siti scelti', () => {
    const [prima] = TEXTURE;
    if (!prima) throw new Error('catalogo vuoto');
    const con = (origine: object) =>
      textureSchema.safeParse({ ...prima, origine: { ...prima.origine, ...origine } }).success;
    expect(con({})).toBe(true);
    expect(con({ licenza: 'CC-BY-4.0' })).toBe(false);
    expect(con({ url: 'https://example.com/a/bark' })).toBe(false);
  });

  it('ogni lingua ha il nome di ogni texture e di ogni categoria, e nessuno in più', () => {
    for (const lingua of LINGUE) {
      const { nomi, categorie } = TESTI[lingua].texture;
      expect(Object.keys(nomi).sort(), lingua).toEqual(TEXTURE.map((t) => t.id).sort());
      expect(Object.keys(categorie).sort(), lingua).toEqual([...CATEGORIE_TEXTURE].sort());
      for (const testo of [...Object.values(nomi), ...Object.values(categorie)])
        expect(testo).not.toBe('');
    }
  });
});

describe('catalogo delle texture: immagini', () => {
  const immagini = new Map<string, Uint8Array>();
  beforeAll(async () => {
    for (const { file } of TEXTURE) {
      const { data, info } = await sharp(join(CARTELLA, file))
        .extractChannel(0)
        .raw()
        .toBuffer({ resolveWithObject: true });
      expect([info.width, info.height], file).toEqual([512, 512]);
      immagini.set(file, data);
    }
  });

  it('i file nella cartella sono esattamente quelli in elenco', () => {
    const presenti = readdirSync(CARTELLA).filter((f) => f !== 'catalogo.json');
    expect(presenti.sort()).toEqual(TEXTURE.map((t) => t.file).sort());
  });

  it('il peso totale sta in 1,5 MiB', () => {
    const totale = TEXTURE.reduce((s, t) => s + statSync(join(CARTELLA, t.file)).size, 0);
    expect(totale).toBeLessThanOrEqual(LIMITE_BYTE);
  });

  it('il contrasto è disteso su 0-1', () => {
    for (const [file, pixel] of immagini) {
      const ordinati = Uint8Array.from(pixel).sort();
      expect(ordinati[Math.floor(ordinati.length * 0.005)], file).toBeLessThan(40);
      expect(ordinati[Math.floor(ordinati.length * 0.995)], file).toBeGreaterThan(215);
    }
  });

  it('nessun dislivello largo: le zone hanno tutte circa la stessa altezza media', () => {
    const ZONE = 4;
    for (const [file, pixel] of immagini) {
      const medie = new Array<number>(ZONE ** 2).fill(0);
      pixel.forEach((p, i) => {
        const zona = Math.floor((i % 512) / 128) + ZONE * Math.floor(i / 512 / 128);
        medie[zona] = (medie[zona] ?? 0) + p / 128 ** 2;
      });
      expect(Math.max(...medie) - Math.min(...medie), file).toBeLessThan(25);
    }
  });

  it('si ripetono: il salto alla giunta non supera quello più grande dentro l’immagine', () => {
    const L = 512;
    for (const [file, pixel] of immagini) {
      const grigio = (x: number, y: number) => pixel[(y % L) * L + (x % L)] ?? 0;
      /** Differenza media tra la riga (o colonna) `k` e la successiva; k = L − 1 è la giunta. */
      const salto = (k: number, verticale: boolean) => {
        let somma = 0;
        for (let i = 0; i < L; i++)
          somma += verticale
            ? Math.abs(grigio(k, i) - grigio(k + 1, i))
            : Math.abs(grigio(i, k) - grigio(i, k + 1));
        return somma / L;
      };
      for (const verticale of [true, false]) {
        const interni = Array.from({ length: L - 1 }, (_, k) => salto(k, verticale));
        // +1 livello di grigio su 255: arrotondamento e compressione.
        expect(salto(L - 1, verticale), `${file} verticale=${verticale}`).toBeLessThanOrEqual(
          Math.max(...interni) + 1,
        );
      }
    }
  });
});

describe('catalogo delle texture: app, offline e crediti', () => {
  it('ogni texture ha il suo indirizzo, mai un’immagine dentro il codice', () => {
    for (const t of TEXTURE) {
      expect(urlTexture(t), t.id).toContain(t.file);
      expect(urlTexture(t), t.id).not.toMatch(/^data:/);
    }
    expect(readFileSync(join(RADICE, 'src/data/texture.ts'), 'utf8')).toContain('no-inline');
  });

  it('l’estensione è nella precache e ha il tipo MIME nel programma per Windows', () => {
    const configurazione = readFileSync(join(RADICE, 'vite.config.ts'), 'utf8');
    const estensioni = /globPatterns: \['\*\*\/\*\.\{([^}]+)\}'\]/.exec(configurazione)?.[1];
    expect(estensioni?.split(',')).toContain('webp');
    for (const t of TEXTURE) expect(tipoMime(t.file)).toBe('image/webp');
  });

  it('THIRD_PARTY_LICENSES.txt cita ogni texture', () => {
    const testo = readFileSync(join(RADICE, 'public/THIRD_PARTY_LICENSES.txt'), 'utf8');
    const assenti = TEXTURE.filter(
      ({ origine: o }) => !testo.includes(`${o.nome} – ${o.autore} – ${o.licenza} – ${o.url}`),
    );
    expect(
      assenti.map((t) => t.id),
      'Eseguire `npm run licenses`',
    ).toEqual([]);
  });
});
