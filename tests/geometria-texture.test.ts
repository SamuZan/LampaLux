import Module, { type Manifold, type ManifoldToplevel } from 'manifold-3d';
import { beforeAll, describe, expect, it } from 'vitest';
import { PROFILO_PREDEFINITO } from '../src/data/stampante.ts';
import { TEXTURE } from '../src/data/texture.ts';
import { verificaVarieta } from '../src/geometry/mesh.ts';
import { PASSO_TEXTURE, QUALITA, REGISTRI } from '../src/geometry/pipeline.ts';
import { generaSupporto } from '../src/geometry/supporto/index.ts';
import { punto, superficieEsterna } from '../src/geometry/superficie.ts';
import { creaFianco } from '../src/geometry/texture/fianco.ts';
import {
  LIMITI_TEXTURE,
  limitaSbalzi,
  MARGINE_LISCIO_MM,
  passoMesh,
  ricampiona,
  ripetizioniSulGiro,
  senzaDoppioni,
  sporgenzaMassima,
  type PuntoContorno,
} from '../src/geometry/texture/rilievo.ts';
import { risolviTexture, type TextureRisolta } from '../src/geometry/texture/sorgente.ts';
import type {
  ParametriLampada,
  ParametriParalume,
  ParteSupporto,
  Punto2,
} from '../src/geometry/tipi.ts';
import testi from '../src/i18n/it.json';
import inglese from '../src/i18n/en.json';
import { leggiProgetto } from '../src/store/fileProgetto.ts';
import { creaProgettoPredefinito } from '../src/store/predefiniti.ts';
import {
  TEXTURE_BASE_PREDEFINITA,
  textureBaseSchema,
  type TextureBase,
} from '../src/store/schema.ts';

/** Texture a rilievo sul fianco di base e zoccolo (compito 13.2). */

let wasm: ManifoldToplevel;
beforeAll(async () => {
  wasm = await Module();
  wasm.setup();
});

const progetto = creaProgettoPredefinito('Prova');
const frazione = (x: number) => x - Math.floor(x);

/** Texture sintetica quadrata, senza parti fini: il passo segue la ripetizione. */
const sintetica = (campiona: TextureRisolta['campiona'], aspetto = 1): TextureRisolta => ({
  campiona,
  aspetto,
  dettaglio: 1,
});
/** Fasce orizzontali con il bordo netto: il caso peggiore per gli sbalzi. */
const gradini = sintetica((_u, v) => (frazione(v) < 0.5 ? 1 : 0));

interface Caso {
  nome: string;
  tipo: ParametriLampada['tipo'];
  base?: Partial<ParametriLampada['base']>;
  sezione?: ParametriParalume['sezione']['tipo'];
}
const CASI: Caso[] = [
  { nome: 'base tonda', tipo: 'tavolo' },
  { nome: 'base tonda con sabbia', tipo: 'tavolo', base: { zavorra: 'cavita_sabbia' } },
  { nome: 'base quadrata', tipo: 'tavolo', base: { forma: 'quadrata' } },
  { nome: 'base della piantana', tipo: 'piantana', base: { altezzaMm: 40 } },
  { nome: 'zoccolo tondo', tipo: 'terra', sezione: 'cerchio' },
  { nome: 'zoccolo a stella', tipo: 'terra', sezione: 'stella' },
  { nome: 'zoccolo poligonale', tipo: 'terra', sezione: 'poligono' },
];

function genera(
  { tipo, base, sezione = 'cerchio' }: Caso,
  texture: TextureRisolta | null,
  impostazioni: Partial<TextureBase> = {},
  qualita: Parameters<typeof generaSupporto>[3] = 'anteprima',
) {
  const lampada: ParametriLampada = {
    ...progetto.lampada,
    tipo,
    base: {
      ...progetto.lampada.base,
      altezzaMm: 30,
      ...base,
      texture: { ...TEXTURE_BASE_PREDEFINITA, profonditaMm: 1.5, ...impostazioni },
    },
  };
  const paralume = { ...progetto.paralume, sezione: { tipo: sezione, parametri: {} } };
  return generaSupporto(wasm, lampada, paralume, qualita, PROFILO_PREDEFINITO, null, texture);
}

const fianco = (r: ReturnType<typeof genera>): ParteSupporto => {
  const parte = r.parti.find((p) => p.tipo === 'base' || p.tipo === 'zoccolo');
  if (!parte) throw new Error('base mancante');
  return parte;
};

const vertici = ({ posizioni }: ParteSupporto) =>
  Array.from({ length: posizioni.length / 3 }, (_, k) => ({
    x: posizioni[k * 3] ?? 0,
    y: posizioni[k * 3 + 1] ?? 0,
    z: posizioni[k * 3 + 2] ?? 0,
  }));

/** Stessa mesh byte per byte (`toEqual` su centinaia di migliaia di numeri costa secondi). */
const uguali = (a: readonly ParteSupporto[], b: readonly ParteSupporto[]) =>
  a.length === b.length &&
  a.every((p, i) => {
    const q = b[i];
    const byte = (m: Float32Array | Uint32Array) =>
      Buffer.from(m.buffer, m.byteOffset, m.byteLength);
    return (
      q !== undefined &&
      byte(p.posizioni).equals(byte(q.posizioni)) &&
      byte(p.indici).equals(byte(q.indici))
    );
  });

const solido = (p: ParteSupporto) =>
  new wasm.Manifold(new wasm.Mesh({ numProp: 3, vertProperties: p.posizioni, triVerts: p.indici }));

/** Confronto alla quota z tra il pezzo liscio e quello lavorato. */
function sezioni(liscio: Manifold, lavorato: Manifold, z: number) {
  const a = liscio.slice(z);
  const b = lavorato.slice(z);
  // Sagoma esterna piena del liscio: tutto ciò che c'è dentro non deve cambiare.
  const sagoma = a
    .toPolygons()
    .map((p) => new wasm.CrossSection([p]))
    .reduce((x, y) => (y.area() > x.area() ? y : x));
  const piu = b.subtract(a);
  return {
    /** Materiale perso rispetto al liscio. */
    perso: a.subtract(b).area(),
    /** Materiale in più dentro la sagoma liscia (cavità, canale, sedi chiuse in parte). */
    chiuso: piu.intersect(sagoma).area(),
    aggiunto: piu.area(),
  };
}

describe('texture nel progetto', () => {
  it('predefinita: nessuna; un progetto senza il campo la riceve senza migrazione', () => {
    expect(progetto.lampada.base.texture).toEqual(TEXTURE_BASE_PREDEFINITA);
    const base: Partial<ParametriLampada['base']> = { ...progetto.lampada.base };
    delete base.texture;
    const esito = leggiProgetto({ ...progetto, lampada: { ...progetto.lampada, base } });
    expect(esito.ok && esito.progetto.lampada.base.texture).toEqual(TEXTURE_BASE_PREDEFINITA);
  });

  it('motivo, catalogo e immagine tornano uguali; un indirizzo al posto dell’immagine no', () => {
    const png = 'data:image/png;base64,AAAA';
    const sorgenti: TextureBase['sorgente'][] = [
      { tipo: 'motivo', id: 'mattoni', parametri: { larghezzaFuga: 0.1 } },
      { tipo: 'catalogo', id: 'mattoni' },
      { tipo: 'immagine', nome: 'tela.png', immagineDataUrl: png },
    ];
    for (const sorgente of sorgenti) {
      const texture = { ...TEXTURE_BASE_PREDEFINITA, sorgente, ruotata: true, invertita: true };
      const base = { ...progetto.lampada.base, texture };
      const p = { ...progetto, lampada: { ...progetto.lampada, base } };
      const esito = leggiProgetto(JSON.parse(JSON.stringify(p)));
      expect(esito.ok && esito.progetto.lampada.base.texture).toEqual(texture);
    }
    const esterna = { tipo: 'immagine', nome: 'x', immagineDataUrl: 'https://esempio.it/a.png' };
    expect(
      textureBaseSchema.parse({ ...TEXTURE_BASE_PREDEFINITA, sorgente: esterna }).sorgente,
    ).toEqual({ ...esterna, immagineDataUrl: null });
  });

  it('profondità e ripetizioni consigliate del catalogo stanno nei limiti', () => {
    for (const t of TEXTURE) {
      for (const campo of ['profonditaMm', 'ripetizioneMm'] as const) {
        expect(t[campo], t.id).toBeGreaterThanOrEqual(LIMITI_TEXTURE[campo].min);
        expect(t[campo], t.id).toBeLessThanOrEqual(LIMITI_TEXTURE[campo].max);
      }
    }
  });

  it('i due avvisi hanno un testo in ogni lingua', () => {
    for (const { geometria } of [testi, inglese])
      for (const codice of ['texture_non_disponibile', 'texture_poco_definita'] as const)
        expect(geometria.avvisi[codice]).toBeTruthy();
  });
});

describe('contorno e spazio libero', () => {
  const quadrato = [
    { x: -20, y: -20 },
    { x: 20, y: -20 },
    { x: 20, y: 20 },
    { x: -20, y: 20 },
  ];

  it('tiene i vertici originali; normale verso fuori, media sugli spigoli', () => {
    const punti = ricampiona(quadrato, 3);
    for (const v of quadrato) expect(punti.some((p) => p.x === v.x && p.y === v.y)).toBe(true);
    for (const p of punti) {
      expect(Math.hypot(p.nx, p.ny)).toBeCloseTo(1, 9);
      expect(p.nx * p.x + p.ny * p.y).toBeGreaterThan(0);
    }
    const spigolo = punti.find((p) => p.x === 20 && p.y === -20);
    expect(spigolo?.nx).toBeCloseTo(Math.SQRT1_2, 9);
    expect(spigolo?.ny).toBeCloseTo(-Math.SQRT1_2, 9);
    // Forma convessa: davanti c'è sempre spazio.
    expect(sporgenzaMassima(punti, 2).every((d) => d === 2)).toBe(true);
  });

  /** Il contorno chiuso si incrocia? */
  function siIncrocia(p: Punto2[]): boolean {
    const lato = (a: Punto2, b: Punto2, c: Punto2) =>
      (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
    const n = p.length;
    for (let i = 0; i < n; i++) {
      for (let j = i + 2; j < n; j++) {
        if (i === 0 && j === n - 1) continue;
        const [a, b, c, d] = [p[i], p[i + 1], p[j], p[(j + 1) % n]];
        if (!a || !b || !c || !d) continue;
        if (lato(a, b, c) * lato(a, b, d) < 0 && lato(c, d, a) * lato(c, d, b) < 0) return true;
      }
    }
    return false;
  }
  const spostati = (punti: PuntoContorno[], d: (j: number) => number) =>
    punti.map((p, j) => ({ x: p.x + p.nx * d(j), y: p.y + p.ny * d(j) }));

  it('negli angoli rientranti si spegne gradualmente e la superficie non si incrocia', () => {
    const intaccato = [
      { x: -20, y: -20 },
      { x: 20, y: -20 },
      { x: 20, y: 20 },
      { x: 4, y: 20 },
      { x: 0, y: 0 },
      { x: -4, y: 20 },
      { x: -20, y: 20 },
    ];
    for (const passo of [0.5, 1.75]) {
      const punti = ricampiona(intaccato, passo);
      // La prova vede davvero l'incrocio quando non si limita niente.
      expect(siIncrocia(spostati(punti, () => 2))).toBe(true);
      const massime = sporgenzaMassima(punti, 2);
      expect(siIncrocia(spostati(punti, (j) => massime[j] ?? 0))).toBe(false);
      expect(siIncrocia(spostati(punti, (j) => (j % 2 ? (massime[j] ?? 0) : 0)))).toBe(false);
      // Cala avvicinandosi al fondo dell'intaglio (0, 0) e resta piena lontano.
      const fianco = punti
        .map((p, j) => ({ p, d: massime[j] ?? 0 }))
        .filter(({ p }) => p.x > 0 && p.x < 4 && p.y > 0 && p.y < 19)
        .sort((a, b) => a.p.y - b.p.y);
      for (let i = 1; i < fianco.length; i++)
        expect(fianco[i]?.d).toBeGreaterThanOrEqual((fianco[i - 1]?.d ?? 0) - 1e-9);
      expect(fianco[0]?.d).toBeLessThan(0.5);
      expect(fianco.at(-1)?.d).toBe(2);
    }
  });

  it('il contorno vero dello zoccolo non si incrocia (stella e nervature)', () => {
    const forme: ParametriParalume[] = [
      { ...progetto.paralume, sezione: { tipo: 'stella', parametri: {} } },
      {
        ...progetto.paralume,
        modificatori: [{ id: 'n', tipo: 'nervature', attivo: true, parametri: {} }],
      },
      // Intagli stretti con lati di lunghezza diversa: conta la distanza dai lati, non dai punti.
      {
        ...progetto.paralume,
        sezione: { tipo: 'stella', parametri: { punte: 14, rientranza: 0.31 } },
        modificatori: [
          { id: 'n', tipo: 'nervature', attivo: true, parametri: { numero: 25, sporgenza: 9 } },
        ],
      },
    ];
    for (const forma of forme) {
      const griglia = superficieEsterna(forma, REGISTRI, QUALITA.anteprima, new Set());
      const fondo = Array.from({ length: griglia.segmenti }, (_, j): [number, number] => {
        const p = punto(griglia, 0, j);
        return [p.x, p.y];
      });
      const [contorno] = new wasm.CrossSection([fondo]).offset(3.3, 'Round', 2, 64).toPolygons();
      const vertici = senzaDoppioni((contorno ?? []).map(([x, y]) => ({ x, y })));
      for (const passo of [0.8, 1.75]) {
        const punti = ricampiona(vertici, passo);
        const massime = sporgenzaMassima(punti, 2);
        expect(siIncrocia(spostati(punti, (j) => massime[j] ?? 0))).toBe(false);
        expect(siIncrocia(spostati(punti, (j) => (j % 3 ? 0 : (massime[j] ?? 0))))).toBe(false);
      }
    }
  });
});

describe('sbalzi, ripetizioni e passo', () => {
  it('cresce al massimo di quanto si sale, nel verso di stampa; calare è libero', () => {
    const quote = [0, 1, 1.5, 2, 2.5, 3, 4];
    const gradino = () => Float64Array.from([0, 0, 2, 2, 2, 0, 0]);
    const punto = [{ x: 90, y: 0, s: 0, nx: 1, ny: 0 }];
    const verticale = { quote, scale: quote.map(() => 1) };
    expect([...limitaSbalzi(gradino(), punto, verticale, false)]).toEqual([
      0, 0, 0.5, 1, 1.5, 0, 0,
    ]);
    expect([...limitaSbalzi(gradino(), punto, verticale, true)]).toEqual([0, 0, 1.5, 1, 0.5, 0, 0]);
  });

  it('ripetizioni intere sul giro; ruotata scambia i lati', () => {
    const r = ripetizioniSulGiro(565, { ripetizioneMm: 20, ruotata: false }, 1.5);
    expect(r.ripetizioni).toBe(28);
    expect(r.larghezzaMm * r.ripetizioni).toBeCloseTo(565, 9);
    expect(r.altezzaMm).toBeCloseTo(r.larghezzaMm * 1.5, 9);
    const ruotata = ripetizioniSulGiro(565, { ripetizioneMm: 20, ruotata: true }, 1.5);
    expect(ruotata.altezzaMm).toBeCloseTo(ruotata.larghezzaMm / 1.5, 9);
    // Mai zero ripetizioni, neanche con una larghezza maggiore del giro.
    expect(ripetizioniSulGiro(30, { ripetizioneMm: 100, ruotata: false }, 1).ripetizioni).toBe(1);
  });

  it('il passo segue dettaglio e ripetizione; il tetto lo allarga e, se troppo, avvisa', () => {
    const lato = 400;
    const quadrato = [
      { x: 0, y: 0 },
      { x: lato, y: 0 },
      { x: lato, y: lato },
      { x: 0, y: lato },
    ];
    const alto80 = creaFianco(
      [
        { z: 0, k: 1 },
        { z: 80, k: 1 },
      ],
      200,
      false,
    );
    const rip = (mm: number) => ({ larghezzaMm: mm, altezzaMm: mm });
    const { stampa } = PASSO_TEXTURE;
    const largo = { ...stampa, triangoliMassimi: 1e9 };
    expect(passoMesh(quadrato, alto80, rip(20), 20, largo).passoMm).toBe(0.5);
    expect(passoMesh(quadrato, alto80, rip(20), 0.8, largo).passoMm).toBeCloseTo(0.4, 9);
    expect(passoMesh(quadrato, alto80, rip(20), 0.01, largo).passoMm).toBe(stampa.passoMinimoMm);
    const stretto = { ...stampa, triangoliMassimi: 20_000 };
    const largaBene = passoMesh(quadrato, alto80, rip(100), 100, stretto);
    expect(largaBene.passoMm).toBeGreaterThan(0.5);
    expect(largaBene.pocoDefinita).toBe(false);
    expect(passoMesh(quadrato, alto80, rip(5), 5, stretto).pocoDefinita).toBe(true);
  });
});

describe('solido con la texture', () => {
  it('senza texture la mesh è identica, qualunque siano gli altri valori', () => {
    for (const caso of CASI) {
      const a = genera(caso, null);
      const b = genera(caso, null, { profonditaMm: 2, ripetizioneMm: 50, ruotata: true });
      expect(a.texture).toBeNull();
      expect(uguali(b.parti, a.parti), caso.nome).toBe(true);
    }
  });

  it.each(CASI)('$nome: chiuso, stesso genus, volume, impronta, quota e interno', async (caso) => {
    const { texture: mattoni } = await risolviTexture({
      tipo: 'motivo',
      id: 'mattoni',
      parametri: {},
    });
    const liscia = genera(caso, null);
    const liscio = fianco(liscia);
    const solidoLiscio = solido(liscio);
    const altezza = Math.max(...vertici(liscio).map((v) => v.z));
    for (const [texture, ruotata] of [
      [mattoni, false],
      [gradini, false],
      [gradini, true],
    ] as const) {
      const r = genera(caso, texture, { ruotata });
      const p = fianco(r);
      expect(verificaVarieta(p).manifold).toBe(true);
      expect(p.genus).toBe(liscio.genus);
      expect(r.quotaParalumeMm).toBe(liscia.quotaParalumeMm);
      expect(r.avvisi).toEqual(liscia.avvisi);

      const t = r.texture;
      if (!t) throw new Error('texture mancante');
      const giro = t.ripetizioni * t.larghezzaMm;
      expect(p.volumeMm3).toBeGreaterThan(liscio.volumeMm3 + 1);
      expect(p.volumeMm3).toBeLessThan(liscio.volumeMm3 + giro * altezza * 1.5);

      // Non più area a sbalzo del liscio, nel verso di stampa della parte.
      expect(p.stampa.areaSbalziMm2).toBeLessThanOrEqual(liscio.stampa.areaSbalziMm2 + 0.01);

      // Impronta: stessa area e stessi estremi.
      const estremi = (punti: readonly (readonly [number, number])[]) =>
        [0, 1].flatMap((k) => {
          const c = punti.map((q) => q[k] ?? 0);
          return [Math.min(...c), Math.max(...c)];
        });
      estremi(r.improntaMm).forEach((v, k) =>
        expect(v).toBeCloseTo(estremi(liscia.improntaMm)[k] ?? NaN, 3),
      );

      // Margini lisci, e niente cambia dentro la sagoma: cavità, canale, sedi e incastri.
      const lavorato = solido(p);
      let aggiunto = 0;
      for (const z of [0.5, 3, 7.3, 14.1, altezza - 5.2, altezza - 0.5]) {
        const s = sezioni(solidoLiscio, lavorato, z);
        expect(s.perso, `perso a z = ${z}`).toBeLessThan(0.05);
        expect(s.chiuso, `chiuso a z = ${z}`).toBeLessThan(0.05);
        if (z < 1 || z > altezza - 1) expect(s.aggiunto).toBeLessThan(0.05);
        aggiunto = Math.max(aggiunto, s.aggiunto);
      }
      expect(aggiunto).toBeGreaterThan(10);
    }
    // Le altre parti (coperchio della sabbia, stelo) non cambiano.
    const altre = (r: typeof liscia) => r.parti.filter((p) => p.tipo !== liscio.tipo);
    expect(uguali(altre(genera(caso, gradini)), altre(liscia))).toBe(true);
  });

  it('la sporgenza massima è la profondità, e il margine è liscio', () => {
    const r = genera(
      CASI[0] as Caso,
      sintetica(() => 1),
      { profonditaMm: 1.2 },
    );
    const raggi = vertici(fianco(r)).map((v) => ({ r: Math.hypot(v.x, v.y), z: v.z }));
    expect(Math.max(...raggi.map((v) => v.r))).toBeCloseTo(90 + 1.2, 3);
    for (const v of raggi) {
      if (v.z <= MARGINE_LISCIO_MM || v.z >= 30 - MARGINE_LISCIO_MM)
        expect(v.r).toBeLessThan(90 + 1e-3);
    }
  });

  it('i valori fuori dai limiti si riportano dentro', () => {
    const r = genera(
      CASI[0] as Caso,
      sintetica(() => 5),
      { profonditaMm: 50, ripetizioneMm: 0.1 },
    );
    const massimo = Math.max(...vertici(fianco(r)).map((v) => Math.hypot(v.x, v.y)));
    expect(massimo).toBeCloseTo(90 + LIMITI_TEXTURE.profonditaMm.max, 3);
    expect(r.texture?.larghezzaMm).toBeGreaterThan(4.9);
  });

  it('verso del disegno: v dall’alto, u da sinistra vista da fuori; ruotata non specchia', () => {
    const caso = { ...(CASI[0] as Caso), base: { altezzaMm: 60 } };
    const opzioni = { ripetizioneMm: 100, profonditaMm: 0.4 };
    // Raggio medio dei vertici del fianco in un riquadro (angolo dal punto 0 del giro, quota).
    const raggio = (
      texture: TextureRisolta,
      ruotata: boolean,
      dentro: (giro: number, z: number) => boolean,
    ) => {
      const r = genera(caso, texture, { ...opzioni, ruotata });
      const n = r.texture?.ripetizioni ?? 1;
      const adatti = vertici(fianco(r))
        .map((v) => ({ v, r: Math.hypot(v.x, v.y) }))
        .filter(({ v, r: raggio }) => {
          const giro = frazione((Math.atan2(v.y, v.x) / (2 * Math.PI) + 1) * n);
          return raggio > 89.8 && v.z > 3 && v.z < 57 && dentro(giro, v.z);
        });
      return adatti.reduce((s, x) => s + x.r, 0) / adatti.length;
    };
    const versoDestra = sintetica((u) => frazione(u));
    const versoBasso = sintetica((_u, v) => frazione(v));
    const sinistra = (giro: number) => giro > 0.1 && giro < 0.3;
    const destra = (giro: number) => giro > 0.7 && giro < 0.9;
    const alto = (_: number, z: number) => z > 45;
    const basso = (_: number, z: number) => z < 15;
    // In senso antiorario visto dall'alto = verso destra per chi guarda da fuori.
    expect(raggio(versoDestra, false, destra)).toBeGreaterThan(
      raggio(versoDestra, false, sinistra) + 0.1,
    );
    expect(raggio(versoBasso, false, basso)).toBeGreaterThan(raggio(versoBasso, false, alto) + 0.1);
    // Girata in senso orario: ciò che era a destra va in basso, ciò che era in basso a sinistra.
    expect(raggio(versoDestra, true, basso)).toBeGreaterThan(raggio(versoDestra, true, alto) + 0.1);
    expect(raggio(versoBasso, true, sinistra)).toBeGreaterThan(
      raggio(versoBasso, true, destra) + 0.1,
    );
  });

  it('invertita scambia pieni e vuoti', () => {
    const caso = CASI[0] as Caso;
    const quasiPiena = sintetica((u) => (frazione(u) < 0.8 ? 1 : 0));
    const dritta = fianco(genera(caso, quasiPiena)).volumeMm3;
    const invertita = fianco(genera(caso, quasiPiena, { invertita: true })).volumeMm3;
    expect(dritta).toBeGreaterThan(invertita + 1000);
  });

  it('il diametro cresce di due volte la profondità: non_entra_nel_piatto ne tiene conto', () => {
    const { x, y } = PROFILO_PREDEFINITO.volumeMm;
    // Il lato entra al millimetro finché il fianco è liscio.
    const caso: Caso = {
      nome: '',
      tipo: 'tavolo',
      base: { forma: 'rotonda', diametroMm: Math.min(x, y) - 1 },
    };
    expect(genera(caso, null).avvisi).not.toContain('non_entra_nel_piatto');
    expect(genera(caso, gradini).avvisi).toContain('non_entra_nel_piatto');
  });

  it('qualità stampa: chiuso, senza sbalzi, sotto il tetto ai triangoli', () => {
    const r = genera(CASI[2] as Caso, gradini, {}, 'stampa');
    const p = fianco(r);
    expect(r.texture?.passoMm).toBe(PASSO_TEXTURE.stampa.passoMm);
    expect(p.genus).toBe(1);
    expect(p.stampa.areaSbalziMm2).toBeLessThan(0.01);
    expect(p.indici.length / 3).toBeLessThan(PASSO_TEXTURE.stampa.triangoliMassimi * 1.05);
  });

  it('ripetizione troppo piccola per il tetto: texture_poco_definita già in anteprima', () => {
    const caso: Caso = { nome: '', tipo: 'tavolo', base: { diametroMm: 360, altezzaMm: 80 } };
    // Immagine larga e bassa: la ripetizione è alta 0,5 mm.
    const striscia = sintetica((_u, v) => frazione(v), 0.1);
    expect(genera(caso, striscia, { ripetizioneMm: 5 }).avvisi).toContain('texture_poco_definita');
    expect(genera(caso, striscia, { ripetizioneMm: 100 }).avvisi).not.toContain(
      'texture_poco_definita',
    );
  });
});
