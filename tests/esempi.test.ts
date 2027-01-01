import { inflateSync } from 'node:zlib';
import Module, { type ManifoldToplevel } from 'manifold-3d';
import { beforeAll, describe, expect, it } from 'vitest';
import { miniaturaEsempio } from '../src/app/miniaturaEsempio.ts';
import file from '../src/data/presets/lampade.json';
import { FILAMENTI } from '../src/data/filamenti.ts';
import { LAMPADINE } from '../src/data/lampadine.ts';
import { profiloStampa } from '../src/data/stampante.ts';
import { mappaRilievo, sviluppoParalume, type Contesto2D } from '../src/geometry/livelli.ts';
import { verificaVarieta } from '../src/geometry/mesh.ts';
import { generaParalume, REGISTRI } from '../src/geometry/pipeline.ts';
import { spostamentoLampadinaMm } from '../src/geometry/attacco.ts';
import { distanzaParete, spazioLibero } from '../src/geometry/spazioLibero.ts';
import { generaSupporto } from '../src/geometry/supporto/index.ts';
import { risolviTexture } from '../src/geometry/texture/sorgente.ts';
import type { MappaGrigi } from '../src/geometry/tipi.ts';
import testi from '../src/i18n/it.json';
import { lampadinaScelta } from '../src/render/luceLampadina.ts';
import { modelloDi } from '../src/store/basiPronte.ts';
import { caricaEsempi, ESEMPI, progettoDaEsempio, type Esempio } from '../src/store/esempi.ts';
import { leggiProgetto, migra } from '../src/store/fileProgetto.ts';
import { VERSIONE_SCHEMA } from '../src/store/schema.ts';

/** Galleria di esempi (compito 7.5): dati, validazione, geometria stampabile sulla A1. */

const perId = (id: string): Esempio => {
  const e = ESEMPI.find((x) => x.id === id);
  if (!e) throw new Error(`Esempio ${id} mancante`);
  return e;
};

describe('file degli esempi', () => {
  it('dieci esempi con id unici e nome e descrizione in it.json per ciascuno', () => {
    const ids = ESEMPI.map((e) => e.id);
    expect(ids).toHaveLength(10);
    expect(new Set(ids).size).toBe(10);
    expect(Object.keys(testi.galleria.descrizioni).sort()).toEqual([...ids].sort());
    expect(Object.keys(testi.galleria.nomi).sort()).toEqual([...ids].sort());
    // I nomi in it.json sono quelli del file: in italiano l'esempio non cambia.
    for (const voce of file.esempi)
      expect(testi.galleria.nomi[voce.id as keyof typeof testi.galleria.nomi]).toBe(
        voce.progetto.meta.nome,
      );
  });

  it('ogni esempio passa migrazione e schema come un file importato', () => {
    for (const voce of file.esempi) {
      const esito = leggiProgetto(voce.progetto);
      expect(esito.ok, voce.id).toBe(true);
    }
  });

  it('un esempio salvato con una versione vecchia dello schema si migra e si apre', () => {
    // Simula il file rimasto alla versione precedente: la migrazione 3 → 4 deve completarlo.
    const voce = file.esempi[0];
    if (!voce) throw new Error('nessun esempio');
    const esportazione: Record<string, unknown> = { ...voce.progetto.export };
    delete esportazione['sistemaMultimateriale'];
    delete esportazione['slicer'];
    const vecchio = { ...voce.progetto, versioneSchema: 3, export: esportazione };
    expect(migra(vecchio)['versioneSchema']).toBe(VERSIONE_SCHEMA);
    expect(leggiProgetto(vecchio).ok).toBe(true);
  });

  it('un esempio non valido ferma il caricamento con un messaggio chiaro', () => {
    expect(() => caricaEsempi({ esempi: [{ id: 'rotto', progetto: { meta: {} } }] })).toThrow(
      /rotto/,
    );
  });

  it('lampadine e filamenti sono voci verified del database, con l’attacco giusto', () => {
    for (const { id, progetto } of ESEMPI) {
      const lampadina = LAMPADINE.find((l) => l.id === progetto.lampadina.bulbId);
      expect(lampadina?.verified, `${id}: lampadina`).toBe(true);
      expect(lampadina?.base, id).toBe(progetto.paralume.attacco.tipo);
      const filamenti = [
        progetto.materiale.filamentId,
        ...progetto.materiale.zone.map((z) => z.filamentId),
      ];
      for (const f of filamenti) {
        expect(FILAMENTI.find((x) => x.id === f)?.verified, `${id}: ${f}`).toBe(true);
      }
      expect(progetto.export.stampante.id, id).toBe('bambu-a1');
    }
  });

  it('ci sono le forme richieste', () => {
    const p = (id: string) => perId(id).progetto;
    const modificatori = (id: string) =>
      p(id)
        .paralume.modificatori.filter((m) => m.attivo)
        .map((m) => m.tipo);
    expect(p('cilindro-voronoi').paralume.profilo.tipo).toBe('cilindro');
    expect(p('cilindro-voronoi').paralume.pattern.tipo).toBe('voronoi');
    expect(p('cono-torsione').paralume.profilo.tipo).toBe('cono');
    expect(modificatori('cono-torsione')).toContain('torsione');
    expect(p('sfera-esagoni').paralume.profilo.tipo).toBe('sfera');
    expect(p('sfera-esagoni').paralume.pattern.tipo).toBe('esagoni');
    expect(p('clessidra-onde').paralume.profilo.tipo).toBe('clessidra');
    expect(modificatori('clessidra-onde')).toContain('onde_verticali');
    const zone = p('clessidra-onde').materiale.zone;
    expect(new Set(zone.map((z) => z.filamentId)).size).toBe(2);
    expect(zone.length).toBeGreaterThan(2);
    const rilievo = p('litofania').paralume.parete.rilievo;
    expect(rilievo.attivo).toBe(true);
    expect(rilievo.livelli.map((l) => l.tipo).sort()).toEqual(['immagine', 'testo']);
    expect(p('piantana-segmenti').lampada.tipo).toBe('piantana');
    expect(p('piantana-segmenti').lampada.piantana.stelo).toMatch(/^segmenti_/);
    // Basi pronte della fase 14 (14.3), mai cambiate dal modello.
    const basi = ESEMPI.filter((e) => e.progetto.lampada.base.modo === 'personalizzata').map(
      (e) => [e.id, modelloDi(e.progetto.lampada.base.personalizzata)?.id],
    );
    expect(Object.fromEntries(basi)).toEqual({
      'clessidra-onde': 'cupola',
      'stella-senza-fili': 'disco',
      'botte-spirale': 'gradini',
      'lumino-griglia': 'prisma',
    });
    // Senza fili solo con una lampadina che ha la batteria dentro.
    const senzaFili = ESEMPI.filter(
      (e) => e.progetto.lampada.alimentazione.tipo === 'lampadina_ricaricabile',
    );
    expect(senzaFili.map((e) => e.id)).toEqual(['stella-senza-fili']);
    for (const e of senzaFili)
      expect(lampadinaScelta(e.progetto.lampadina)?.ricaricabile).not.toBeNull();
    expect(p('fiore-sospeso').lampada.tipo).toBe('sospensione');
    // Un solo esempio con la texture a rilievo sulla base (13.3).
    const conTexture = ESEMPI.filter(
      (e) => e.progetto.lampada.base.texture.sorgente.tipo !== 'nessuna',
    );
    expect(conTexture.map((e) => e.id)).toEqual(['piantana-segmenti']);
  });

  it('progettoDaEsempio: id nuovo, date di oggi, resto uguale', () => {
    const esempio = perId('cono-torsione');
    const adesso = new Date('2027-03-04T10:00:00Z');
    const copia = progettoDaEsempio(esempio, adesso);
    expect(copia.meta.id).not.toBe(esempio.progetto.meta.id);
    expect(copia.meta.creatoIl).toBe(adesso.toISOString());
    expect(copia.simulazione.data).toBe('2027-03-04');
    expect(copia.paralume).toEqual(esempio.progetto.paralume);
    // La copia è indipendente: cambiarla non tocca l'esempio.
    copia.paralume.modificatori.pop();
    expect(esempio.progetto.paralume.modificatori).toHaveLength(1);
  });

  it('miniature: sagoma, viewBox e una fascia per zona colore', () => {
    for (const { id, progetto } of ESEMPI) {
      const m = miniaturaEsempio(progetto);
      const numeri = m.viewBox.split(' ').map(Number);
      expect(numeri.every(Number.isFinite), id).toBe(true);
      expect(m.sagoma).toMatch(/^M.*Z$/);
      expect(m.fasce).toHaveLength(Math.max(1, progetto.materiale.zone.length));
      expect(`${m.sagoma}${m.pieghe}`, id).not.toMatch(/NaN|Infinity/);
      // Tutto il paralume sta dentro il riquadro.
      const [x0 = 0, y0 = 0, larghezza = 0, altezza = 0] = numeri;
      for (const [x = 0, y = 0] of [...m.sagoma.matchAll(/(-?[\d.]+),(-?[\d.]+)/g)].map((c) =>
        c.slice(1).map(Number),
      )) {
        expect(x >= x0 && x <= x0 + larghezza && y >= y0 && y <= y0 + altezza, id).toBe(true);
      }
    }
  });

  it('nelle miniature si vedono punte, spigoli e petali; i paralumi tondi restano lisci', () => {
    const conPieghe = ESEMPI.filter((e) => miniaturaEsempio(e.progetto).pieghe !== '').map(
      (e) => e.id,
    );
    expect(conPieghe).toEqual([
      'cono-torsione',
      'piantana-segmenti',
      'stella-senza-fili',
      'fiore-sospeso',
      'lumino-griglia',
    ]);
  });
});

// ── Immagine della litofania ────────────────────────────────────────────────

/**
 * Decodifica il PNG scritto da scripts/genera-immagine-esempio.mjs: scala di grigi a 8 bit, senza
 * filtri di riga. Un PNG diverso (per esempio una foto incollata) non passa.
 */
function decodificaPngGrigio(dataUrl: string): MappaGrigi {
  const dati = Buffer.from(dataUrl.replace(/^data:image\/png;base64,/, ''), 'base64');
  let pos = 8;
  let larghezza = 0;
  let altezza = 0;
  const idat: Buffer[] = [];
  while (pos < dati.length) {
    const lunghezza = dati.readUInt32BE(pos);
    const tipo = dati.toString('ascii', pos + 4, pos + 8);
    const corpo = dati.subarray(pos + 8, pos + 8 + lunghezza);
    if (tipo === 'IHDR') {
      larghezza = corpo.readUInt32BE(0);
      altezza = corpo.readUInt32BE(4);
      if (corpo[8] !== 8 || corpo[9] !== 0) throw new Error('Atteso grigio a 8 bit');
    }
    if (tipo === 'IDAT') idat.push(corpo);
    pos += 12 + lunghezza;
  }
  const righe = inflateSync(Buffer.concat(idat));
  const valori = new Float32Array(larghezza * altezza);
  for (let y = 0; y < altezza; y++) {
    if (righe[y * (larghezza + 1)] !== 0) throw new Error('Filtro di riga inatteso');
    for (let x = 0; x < larghezza; x++)
      valori[y * larghezza + x] = (righe[y * (larghezza + 1) + 1 + x] ?? 0) / 255;
  }
  return { larghezza, altezza, valori };
}

/** Contesto 2D finto per i testi in Node: ogni carattere è un blocco nero (come in livelli.test). */
function contestoFinto(larghezza: number, altezza: number): Contesto2D {
  const data = new Uint8ClampedArray(larghezza * altezza * 4);
  const ctx: Contesto2D = {
    font: '',
    textAlign: 'center',
    textBaseline: 'middle',
    fillStyle: '#000000',
    fillText(testo, x, y) {
      const corpo = Number(/(\d+(?:\.\d+)?)px/.exec(ctx.font)?.[1] ?? 0);
      const w = testo.length * corpo * 0.6;
      const x0 = ctx.textAlign === 'left' ? x : ctx.textAlign === 'right' ? x - w : x - w / 2;
      for (
        let r = Math.max(0, Math.floor(y - 0.35 * corpo));
        r < Math.min(altezza, y + 0.35 * corpo);
        r++
      )
        for (let c = Math.max(0, Math.floor(x0)); c < Math.min(larghezza, x0 + w); c++)
          data[(r * larghezza + c) * 4 + 3] = 255;
    },
    getImageData: () => ({ data }),
  };
  return ctx;
}

describe('immagine della litofania', () => {
  it('è un PNG in scala di grigi generato, leggero, con chiari e scuri', () => {
    const livello = perId('litofania').progetto.paralume.parete.rilievo.livelli.find(
      (l) => l.tipo === 'immagine',
    );
    const url = livello?.tipo === 'immagine' ? livello.immagineDataUrl : null;
    expect(url).toMatch(/^data:image\/png;base64,/);
    expect(url?.length ?? 0).toBeLessThan(50_000);
    const mappa = decodificaPngGrigio(url ?? '');
    expect([mappa.larghezza, mappa.altezza]).toEqual([384, 160]);
    expect(Math.min(...mappa.valori)).toBeLessThan(0.2);
    expect(Math.max(...mappa.valori)).toBeGreaterThan(0.95);
  });
});

// ── Geometria: paralume e supporto stampabili sulla A1 ─────────────────────

let wasm: ManifoldToplevel;
beforeAll(async () => {
  wasm = await Module();
  wasm.setup();
});

describe.each(ESEMPI.map((e) => [e.id, e] as const))('geometria di «%s»', (_id, esempio) => {
  const { progetto } = esempio;
  const stampa = profiloStampa(progetto.export.stampante);

  it(
    'il paralume si genera senza isole e ogni pezzo entra nel piatto',
    { timeout: 300_000 },
    async () => {
      const { parete } = progetto.paralume;
      const rilievo = parete.rilievo.attivo
        ? (
            await mappaRilievo(parete.rilievo.livelli, sviluppoParalume(progetto.paralume), {
              decodifica: (url) => Promise.resolve(decodificaPngGrigio(url)),
              creaContesto: contestoFinto,
              famigliaFont: (font) => Promise.resolve(font),
              texture: risolviTexture,
            })
          ).mappa
        : null;
      if (parete.rilievo.attivo) expect(rilievo).not.toBeNull();
      const r = generaParalume(
        wasm,
        progetto.paralume,
        'stampa',
        REGISTRI,
        { rilievo },
        {
          dividi: progetto.export.dividiInParti,
          costruisciPezzi: true,
          controllaIsole: true,
          stampa,
        },
      );
      expect(r.isoleSospese?.numero).toBe(0);
      for (const m of r.pezzi.length > 0 ? r.pezzi : [r])
        expect(verificaVarieta(m).manifold).toBe(true);
      expect(r.avvisi).not.toContain('non_entra_nel_piatto');
      expect(r.avvisi).not.toContain('giunzioni_omesse');
      expect(r.avvisi).not.toContain('immagine_mancante');
      // Intorno alla lampadina resta libera la distanza minima dello step 2.
      const lampadina = lampadinaScelta(progetto.lampadina);
      const spazio = lampadina && spazioLibero(progetto.paralume, lampadina);
      if (!spazio || !r.pareteFisica) throw new Error('spazio o parete mancante');
      expect(distanzaParete(spazio, r.pareteFisica, true)).toBeGreaterThanOrEqual(spazio.minimoMm);
      // E la lampadina sta al centro anche con un portalampada tipico.
      expect(spostamentoLampadinaMm(progetto.paralume, lampadina.sizeMm?.h)).toBeCloseTo(0, 9);
      if (r.divisione) {
        expect(r.pezzi.length).toBeGreaterThan(1);
        for (const pezzo of r.pezzi) expect(pezzo.stampa.entraNelPiatto).toBe(true);
      } else {
        expect(r.stampa.entraNelPiatto).toBe(true);
      }
    },
  );

  it('il supporto si genera e ogni parte entra nel piatto', { timeout: 120_000 }, async () => {
    const { lampada, paralume } = progetto;
    // Un esempio con la texture usa un motivo: si risolve anche in Node, senza file.
    const { texture, avvisi } = await risolviTexture(lampada.base.texture.sorgente);
    expect(avvisi).toEqual([]);
    const s = generaSupporto(wasm, lampada, paralume, 'stampa', stampa, null, texture);
    expect(s.texture !== null).toBe(lampada.base.texture.sorgente.tipo !== 'nessuna');
    expect(s.avvisi).not.toContain('non_entra_nel_piatto');
    expect(s.avvisi).not.toContain('stelo_troppo_sottile');
    for (const parte of s.parti) {
      expect(parte.stampa.entraNelPiatto, parte.tipo).toBe(true);
      expect(verificaVarieta(parte).manifold, parte.tipo).toBe(true);
    }
    // Nessuna parte della base o dello stelo ha bisogno di supporti.
    expect(s.avvisi).not.toContain('sbalzi');
    if (progetto.lampada.tipo !== 'sospensione') expect(s.parti.length).toBeGreaterThan(0);
    if (progetto.lampada.tipo === 'piantana')
      expect(s.parti.some((p) => p.tipo === 'segmento_stelo')).toBe(true);
  });
});
