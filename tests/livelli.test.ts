import Module, { type ManifoldToplevel } from 'manifold-3d';
import { beforeAll, describe, expect, it } from 'vitest';
import { grigio } from '../src/geometry/immagine.ts';
import {
  componiLivelli,
  dimensioniComposizione,
  mappaRilievo,
  rasterizzaTesto,
  sviluppoParalume,
  type Contesto2D,
  type DipendenzeLivelli,
  type LivelloRaster,
  type Sviluppo,
} from '../src/geometry/livelli.ts';
import { generaParalume, REGISTRI } from '../src/geometry/pipeline.ts';
import { risolviTexture } from '../src/geometry/texture/sorgente.ts';
import type { MappaGrigi, ParametriParalume } from '../src/geometry/tipi.ts';
import {
  conLivelloAggiunto,
  conLivelloDuplicato,
  conLivelloModificato,
  conLivelloSpostato,
  limitaLivello,
} from '../src/store/azioniLivelli.ts';
import { leggiProgetto } from '../src/store/fileProgetto.ts';
import {
  creaProgettoPredefinito,
  livelloImmagineIntero,
  nuovoLivelloTesto,
} from '../src/store/predefiniti.ts';
import {
  MASSIMO_LIVELLI,
  PESO_MASSIMO_IMMAGINI_LIVELLI,
  VERSIONE_SCHEMA,
  livelliRilievoSchema,
  type LivelloRilievo,
  type LivelloTesto,
} from '../src/store/schema.ts';

/** Test del compito 2.12a: livelli del rilievo (migrazione, composizione, testi, geometria). */

const PNG = 'data:image/png;base64,iVBORw0KGgo=';
const uniforme = (valore: number, l = 4, a = 4): MappaGrigi => ({
  larghezza: l,
  altezza: a,
  valori: new Float32Array(l * a).fill(valore),
});
/** Nero a sinistra, bianco a destra (due colonne). */
const metaNera: MappaGrigi = { larghezza: 2, altezza: 1, valori: new Float32Array([0, 1]) };

/** Paralume sviluppato comodo: 400 × 200 mm → mappa 800 × 400 px (2 px/mm). */
const sviluppo: Sviluppo = { giroMm: 400, altezzaMm: 200 };
const dim = dimensioniComposizione(sviluppo);

const raster = (modifiche: Partial<LivelloRaster>): LivelloRaster => ({
  mappa: uniforme(0),
  u: 0.5,
  v: 0.5,
  larghezza: 0.1,
  altezza: 0.1,
  rotazioneDeg: 0,
  ...modifiche,
});

/** Riquadro dei pixel più scuri di `soglia`, in mm (x da sinistra, y dal basso). */
function riquadroScuro(mappa: MappaGrigi, soglia = 0.5) {
  const { larghezza: W, altezza: H } = mappa;
  let xMin = Infinity;
  let xMax = -Infinity;
  let yMin = Infinity;
  let yMax = -Infinity;
  let conta = 0;
  for (let r = 0; r < H; r++)
    for (let c = 0; c < W; c++) {
      if ((mappa.valori[r * W + c] ?? 1) >= soglia) continue;
      conta++;
      const x = ((c + 0.5) / W) * sviluppo.giroMm;
      const y = (1 - (r + 0.5) / H) * sviluppo.altezzaMm;
      xMin = Math.min(xMin, x);
      xMax = Math.max(xMax, x);
      yMin = Math.min(yMin, y);
      yMax = Math.max(yMax, y);
    }
  return { xMin, xMax, yMin, yMax, conta };
}

/**
 * Contesto 2D finto per Node: ogni `fillText` riempie di nero il riquadro che occuperebbe il
 * testo (larghezza 0,6 · corpo per carattere, altezza 0,7 · corpo centrata sulla riga). Prova
 * posizione, righe e allineamento; i glifi veri li disegna il browser (verifica a mano nel browser).
 */
function contestoFinto(registro: { font: string[] } = { font: [] }) {
  return (larghezza: number, altezza: number): Contesto2D => {
    const data = new Uint8ClampedArray(larghezza * altezza * 4);
    const ctx: Contesto2D = {
      font: '',
      textAlign: 'start',
      textBaseline: 'alphabetic',
      fillStyle: '#000000',
      fillText(testo, x, y) {
        registro.font.push(ctx.font);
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
  };
}

const dipendenze = (modifiche: Partial<DipendenzeLivelli> = {}): DipendenzeLivelli => ({
  decodifica: () => Promise.resolve(uniforme(0)),
  creaContesto: contestoFinto(),
  famigliaFont: (font) => Promise.resolve(`Font ${font}`),
  texture: risolviTexture,
  ...modifiche,
});

const testo = (modifiche: Partial<LivelloTesto> = {}): LivelloTesto => ({
  ...nuovoLivelloTesto('CIAO'),
  u: 0.5,
  v: 0.5,
  larghezza: 0.5,
  altezza: 0.25,
  dimensioneMm: 30,
  ...modifiche,
});

// ── Migrazione ──────────────────────────────────────────────────────────────

describe('migrazione 2 → 3', () => {
  const versione2 = (immagineDataUrl: string | null) => {
    const p = creaProgettoPredefinito('Vecchio');
    const { livelli: _tolti, ...rilievo } = p.paralume.parete.rilievo;
    void _tolti;
    return {
      ...p,
      versioneSchema: 2,
      paralume: {
        ...p.paralume,
        parete: { ...p.paralume.parete, rilievo: { ...rilievo, attivo: true, immagineDataUrl } },
      },
    };
  };

  it("l'immagine unica diventa un livello che fa tutto il giro e tutta l'altezza", () => {
    const esito = leggiProgetto(versione2(PNG));
    expect(esito.ok).toBe(true);
    if (!esito.ok) return;
    expect(esito.progetto.versioneSchema).toBe(VERSIONE_SCHEMA);
    const { rilievo } = esito.progetto.paralume.parete;
    expect(rilievo).not.toHaveProperty('immagineDataUrl');
    expect(rilievo.attivo).toBe(true);
    expect(rilievo.livelli).toHaveLength(1);
    expect(rilievo.livelli[0]).toMatchObject({
      tipo: 'immagine',
      u: 0.5,
      v: 0.5,
      larghezza: 1,
      altezza: 1,
      rotazioneDeg: 0,
      visibile: true,
      immagineDataUrl: PNG,
    });
  });

  it('senza immagine: nessun livello', () => {
    const esito = leggiProgetto(versione2(null));
    expect(esito.ok && esito.progetto.paralume.parete.rilievo.livelli).toEqual([]);
  });

  it('il livello migrato compone la stessa mappa di prima', async () => {
    // Gradiente orizzontale e verticale, letto come lo leggeva la pipeline (grigio con u che si ripete).
    const l = 64;
    const a = 32;
    const originale: MappaGrigi = {
      larghezza: l,
      altezza: a,
      valori: Float32Array.from({ length: l * a }, (_, k) => {
        const c = k % l;
        const r = Math.floor(k / l);
        return 0.5 + 0.3 * Math.sin((2 * Math.PI * c) / l) + 0.2 * (r / (a - 1) - 0.5);
      }),
    };
    const s = sviluppoParalume({ diametroMm: 160, altezzaMm: 220 });
    const { mappa } = await mappaRilievo([livelloImmagineIntero(PNG)], s, {
      ...dipendenze(),
      decodifica: () => Promise.resolve(originale),
    });
    expect(mappa).not.toBeNull();
    if (!mappa) return;
    let scarto = 0;
    for (let i = 0; i <= 50; i++)
      for (let j = 0; j <= 100; j++)
        scarto = Math.max(
          scarto,
          Math.abs(grigio(mappa, j / 100, i / 50) - grigio(originale, j / 100, i / 50)),
        );
    // Solo l'arrotondamento del ricampionamento: meno del 2% della profondità del rilievo.
    expect(scarto).toBeLessThan(0.02);
  });
});

// ── Composizione ────────────────────────────────────────────────────────────

describe('composizione dei livelli', () => {
  it('nessun livello → null', () => {
    expect(componiLivelli([], sviluppo)).toBeNull();
  });

  it('posizione: il livello sta dove dicono u e v (v dal basso)', () => {
    const mappa = componiLivelli([raster({ u: 0.25, v: 0.75 })], sviluppo);
    expect(mappa).not.toBeNull();
    if (!mappa) return;
    expect(mappa.larghezza).toBe(dim.larghezza);
    const q = riquadroScuro(mappa);
    // Centro (100 mm, 150 mm), lati 40 × 20 mm: entro un pixel (0,5 mm).
    expect(q.xMin).toBeCloseTo(80, 0);
    expect(q.xMax).toBeCloseTo(120, 0);
    expect(q.yMin).toBeCloseTo(140, 0);
    expect(q.yMax).toBeCloseTo(160, 0);
    // Fuori resta bianco.
    expect(grigio(mappa, 0.75, 0.5)).toBe(1);
  });

  it('scala: larghezza doppia → riquadro largo il doppio', () => {
    const uno = riquadroScuro(componiLivelli([raster({ larghezza: 0.1 })], sviluppo) as MappaGrigi);
    const due = riquadroScuro(componiLivelli([raster({ larghezza: 0.2 })], sviluppo) as MappaGrigi);
    expect(due.xMax - due.xMin).toBeCloseTo(2 * (uno.xMax - uno.xMin) + 0.5, 0);
    expect(due.yMax - due.yMin).toBeCloseTo(uno.yMax - uno.yMin, 5);
  });

  it('rotazione di 90°: misure vere scambiate, e la metà nera di sinistra va in basso', () => {
    // 40 × 20 mm, nero a sinistra; ruotato di 90° in senso antiorario: 20 × 40 mm, nero in basso.
    const livello = raster({ mappa: metaNera, larghezza: 0.1, altezza: 0.1 });
    const dritto = riquadroScuro(componiLivelli([livello], sviluppo) as MappaGrigi, 0.25);
    const ruotato = componiLivelli([{ ...livello, rotazioneDeg: 90 }], sviluppo) as MappaGrigi;
    const tutto = riquadroScuro(
      componiLivelli(
        [{ ...livello, mappa: uniforme(0), rotazioneDeg: 90 }],
        sviluppo,
      ) as MappaGrigi,
    );
    // Distanza tra i centri dei pixel estremi: lato vero meno un pixel (0,5 mm).
    expect(Math.abs(tutto.xMax - tutto.xMin - 19.5)).toBeLessThanOrEqual(0.5);
    expect(Math.abs(tutto.yMax - tutto.yMin - 39.5)).toBeLessThanOrEqual(0.5);
    const nero = riquadroScuro(ruotato, 0.25);
    expect(nero.yMax).toBeLessThan(100);
    expect(nero.yMin).toBeCloseTo(80, 0);
    // Senza rotazione il nero era a sinistra del centro.
    expect(dritto.xMax).toBeLessThan(200);
  });

  it('cucitura: un livello che la attraversa continua dall’altra parte', () => {
    const mappa = componiLivelli([raster({ u: 0.98 })], sviluppo) as MappaGrigi;
    // Da 0,93 a 1,03 del giro: a destra fino al bordo, a sinistra fino a 0,03.
    expect(grigio(mappa, 0.95, 0.5)).toBeLessThan(0.01);
    expect(grigio(mappa, 0.01, 0.5)).toBeLessThan(0.01);
    expect(grigio(mappa, 0.05, 0.5)).toBe(1);
    expect(grigio(mappa, 0.5, 0.5)).toBe(1);
  });

  it('dove si sovrappongono vince il più scuro, in qualunque ordine', () => {
    const chiaro = raster({ mappa: uniforme(0.6), larghezza: 0.2 });
    const scuro = raster({ mappa: uniforme(0.3), u: 0.55 });
    for (const ordine of [
      [chiaro, scuro],
      [scuro, chiaro],
    ]) {
      const mappa = componiLivelli(ordine, sviluppo) as MappaGrigi;
      expect(grigio(mappa, 0.56, 0.5)).toBeCloseTo(0.3, 5);
      expect(grigio(mappa, 0.43, 0.5)).toBeCloseTo(0.6, 5);
    }
  });

  it('salta livelli nascosti, immagini mancanti e testi vuoti; segnala le illeggibili', async () => {
    const livelli: LivelloRilievo[] = [
      { ...livelloImmagineIntero(PNG), visibile: false },
      livelloImmagineIntero(null),
      testo({ contenuto: '  \n ' }),
    ];
    expect((await mappaRilievo(livelli, sviluppo, dipendenze())).mappa).toBeNull();
    const rotta = await mappaRilievo([livelloImmagineIntero(PNG)], sviluppo, {
      ...dipendenze(),
      decodifica: () => Promise.reject(new Error('no')),
    });
    expect(rotta).toEqual({ mappa: null, avvisi: ['immagine_non_leggibile'] });
  });
});

// ── Testi ───────────────────────────────────────────────────────────────────

describe('livelli di testo', () => {
  it('il testo produce pixel scuri dentro il suo rettangolo, bianco fuori', async () => {
    const registro = { font: [] as string[] };
    const { mappa, avvisi } = await mappaRilievo([testo()], sviluppo, {
      ...dipendenze(),
      creaContesto: contestoFinto(registro),
    });
    expect(avvisi).toEqual([]);
    expect(mappa).not.toBeNull();
    if (!mappa) return;
    const q = riquadroScuro(mappa);
    expect(q.conta).toBeGreaterThan(100);
    // Rettangolo 200 × 50 mm centrato in (200, 100); «CIAO» a 30 mm ≈ 72 × 21 mm.
    expect(q.xMin).toBeGreaterThan(100);
    expect(q.xMax).toBeLessThan(300);
    expect(q.xMax - q.xMin).toBeCloseTo(72, -1);
    expect(q.yMax - q.yMin).toBeCloseTo(21, -1);
    // Font del progetto, grassetto come peso 700, corpo in px = mm × 2 × 2 (sovracampionato).
    expect(registro.font[0]).toBe('700 120px "Font atkinson", sans-serif');
  });

  it('righe, interlinea e allineamento', () => {
    const s: Sviluppo = { giroMm: 100, altezzaMm: 100 };
    const l = testo({
      contenuto: 'AB\nAB',
      larghezza: 1,
      altezza: 1,
      dimensioneMm: 10,
      interlinea: 2,
      allineamento: 'sinistra',
    });
    const mappa = rasterizzaTesto(l, s, 1, contestoFinto(), 'x');
    // 1 px/mm × 2: 200 × 200 px. Righe a ±10 mm dal centro → y = 80 e 120 px; testo a sinistra.
    const scuro = (c: number, r: number) => (mappa.valori[r * mappa.larghezza + c] ?? 1) < 0.5;
    expect(scuro(5, 80)).toBe(true);
    expect(scuro(5, 120)).toBe(true);
    expect(scuro(5, 100)).toBe(false);
    expect(scuro(195, 80)).toBe(false);
    const destra = rasterizzaTesto({ ...l, allineamento: 'destra' }, s, 1, contestoFinto(), 'x');
    expect((destra.valori[80 * 200 + 195] ?? 1) < 0.5).toBe(true);
  });

  it('font che non si carica: avviso e testo scritto lo stesso', async () => {
    const { mappa, avvisi } = await mappaRilievo([testo()], sviluppo, {
      ...dipendenze(),
      famigliaFont: () => Promise.reject(new Error('rete')),
    });
    expect(avvisi).toEqual(['font_non_disponibile']);
    expect(riquadroScuro(mappa as MappaGrigi).conta).toBeGreaterThan(100);
  });
});

// ── Geometria ───────────────────────────────────────────────────────────────

describe('la parete è più spessa sotto il testo', () => {
  let wasm: ManifoldToplevel;
  beforeAll(async () => {
    wasm = await Module();
    wasm.setup();
  });

  it('spessore + profondità sotto le lettere, spessore base altrove', async () => {
    const predefinito = creaProgettoPredefinito('Prova').paralume;
    const p: ParametriParalume = {
      ...predefinito,
      altezzaMm: 100,
      diametroMm: 100,
      attacco: { ...predefinito.attacco, integrato: false },
      parete: {
        modalita: 'spessore',
        spessoreMm: 1,
        rilievo: { attivo: true, profonditaMm: 2, livelli: [] },
      },
    };
    // Testo in basso (v = 0,25): 0,7 · 20 mm = 14 mm di altezza → z da 18 a 32 mm.
    const livello = testo({ v: 0.25, dimensioneMm: 20, contenuto: 'LUCE' });
    const { mappa } = await mappaRilievo([livello], sviluppoParalume(p), dipendenze());
    const r = generaParalume(
      wasm,
      p,
      { segmenti: 64, passoVerticaleMm: 2, passoRilievoMm: 2 },
      REGISTRI,
      {
        rilievo: mappa,
      },
    );
    const parete = r.pareteFisica;
    expect(parete).not.toBeNull();
    if (!parete) return;
    let spessi = 0;
    for (let t = 0; t < parete.spessoriMm.length; t++) {
      const s = parete.spessoriMm[t] ?? 0;
      const z =
        ((parete.posizioni[t * 9 + 2] ?? 0) +
          (parete.posizioni[t * 9 + 5] ?? 0) +
          (parete.posizioni[t * 9 + 8] ?? 0)) /
        3;
      if (s > 2) {
        spessi++;
        expect(z).toBeGreaterThan(14);
        expect(z).toBeLessThan(36);
      } else if (z > 40 || z < 10) {
        expect(s).toBeCloseTo(1, 2);
      }
    }
    expect(spessi).toBeGreaterThan(10);
  });
});

// ── Limiti e azioni ─────────────────────────────────────────────────────────

describe('limiti e azioni dei livelli', () => {
  it('lo schema rifiuta troppi livelli, immagini troppo pesanti e id ripetuti', () => {
    const molti = Array.from({ length: MASSIMO_LIVELLI + 1 }, () => nuovoLivelloTesto('a'));
    expect(livelliRilievoSchema.safeParse(molti.slice(1)).success).toBe(true);
    expect(livelliRilievoSchema.safeParse(molti).success).toBe(false);
    const grande = `data:image/png;base64,${'A'.repeat(2_500_000)}`;
    const pesanti = [1, 2, 3].map(() => livelloImmagineIntero(grande));
    expect(livelliRilievoSchema.safeParse(pesanti.slice(0, 2)).success).toBe(true);
    expect(livelliRilievoSchema.safeParse(pesanti).success).toBe(false);
    const t = nuovoLivelloTesto('a');
    expect(livelliRilievoSchema.safeParse([t, t]).success).toBe(false);
    // Le azioni rifiutano prima di arrivare allo schema.
    expect(conLivelloAggiunto(molti.slice(1), nuovoLivelloTesto('b'))).toEqual({
      ok: false,
      motivo: 'troppi_livelli',
    });
    expect(conLivelloAggiunto(pesanti.slice(0, 2), livelloImmagineIntero(grande))).toMatchObject({
      ok: false,
      motivo: 'immagini_troppo_pesanti',
    });
    expect(PESO_MASSIMO_IMMAGINI_LIVELLI).toBeGreaterThan(2 * 2_500_000);
  });

  it('i valori restano nei limiti dello schema', () => {
    const l = limitaLivello({
      ...nuovoLivelloTesto('x'),
      u: 1.25,
      v: 2,
      larghezza: 0,
      rotazioneDeg: 270,
      dimensioneMm: 1000,
    });
    expect(l.u).toBeCloseTo(0.25, 10);
    expect(l.v).toBe(1);
    expect(l.larghezza).toBe(0.01);
    expect(l.rotazioneDeg).toBe(-90);
    expect(l.dimensioneMm).toBe(300);
    expect(livelliRilievoSchema.safeParse([l]).success).toBe(true);
  });

  it('modifica, sposta, duplica', () => {
    const a = livelloImmagineIntero(PNG);
    const b = nuovoLivelloTesto('b');
    const modificato = conLivelloModificato([a, b], b.id, {
      contenuto: 'ciao',
      immagineDataUrl: PNG,
    });
    expect(modificato.ok && modificato.livelli[1]).toMatchObject({ contenuto: 'ciao' });
    expect(modificato.ok && modificato.livelli[1]).not.toHaveProperty('immagineDataUrl');
    expect(conLivelloSpostato([a, b], b.id, 0).map((l) => l.id)).toEqual([b.id, a.id]);
    const duplicato = conLivelloDuplicato([a, b], a.id);
    expect(duplicato.ok && duplicato.livelli.length).toBe(3);
    if (duplicato.ok) {
      expect(duplicato.livelli[1]?.id).not.toBe(a.id);
      expect(duplicato.livelli[1]).toMatchObject({ tipo: 'immagine', immagineDataUrl: PNG });
    }
  });
});
