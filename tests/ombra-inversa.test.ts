import Module, { type ManifoldToplevel } from 'manifold-3d';
import { beforeAll, describe, expect, it } from 'vitest';
import { FORO_MINIMO_MM } from '../src/geometry/pattern/comune.ts';
import {
  apri,
  componentiParete,
  confrontaOmbra,
  contrastoAtteso,
  contrastoBasso,
  contrastoSimulato,
  ombraPredefinita,
  ombraSimulata,
  proiettaSullaParete,
  puntoSuperficie,
  ricreaOmbra,
  superficieMedia,
  trasmissioneParete,
  type MetricaMaschera,
  type ParametriOmbra,
  type RisultatoOmbra,
  type ScenaOmbra,
} from '../src/geometry/ombraInversa.ts';
import { larghezzaPenombraMm } from '../src/physics/gobo.ts';
import { generaParalume, REGISTRI } from '../src/geometry/pipeline.ts';
import type { MappaGrigi, ParametriParalume } from '../src/geometry/tipi.ts';
import { distribuzioneIsotropa, type Vec3 } from '../src/physics/distribuzione.ts';
import { mappaTrasmissione } from '../src/physics/gobo.ts';
import type { MaterialeParete } from '../src/physics/paralume.ts';
import { bandeUniformi, N_BANDE, spettroCorpoNero } from '../src/physics/spettro.ts';
import { creaProgettoPredefinito } from '../src/store/predefiniti.ts';
import { migra } from '../src/store/fileProgetto.ts';
import { progettoSchema } from '../src/store/schema.ts';
import { triangoliParete } from '../src/steps/risultatiProgetto.ts';

/**
 * Compito 8.5a: «ricrea l'ombra» (src/geometry/ombraInversa.ts). Stanza 4 × 4 × 2,7 m, lampada al
 * centro con la lampadina a 1,2 m, immagine sulla parete posteriore (y = 4 m) a 2 m dalla
 * lampadina. Paralume predefinito: cilindro Ø 160 × 220 mm, parete 1,6 mm (superficie media a
 * 79,2 mm dall'asse), margini del pattern 15 mm.
 */

let wasm: ManifoldToplevel;
beforeAll(async () => {
  wasm = await Module();
  wasm.setup();
});

const MARGINE = 15;
const RAGGIO_MEDIO = 80 - 1.6 / 2;

function paralume(): ParametriParalume {
  const base = creaProgettoPredefinito('Prova').paralume;
  return {
    ...base,
    pattern: {
      ...base.pattern,
      tipo: 'immagine',
      parametri: { passoMm: 6, costolaMm: 0.8, margineMm: MARGINE, ripetizioni: 1 },
      densitaBasso: 1,
      densitaAlto: 1,
    },
  };
}

const scena = (campi: Partial<ScenaOmbra> = {}): ScenaOmbra => ({
  stanza: { larghezzaM: 4, profonditaM: 4, altezzaM: 2.7 },
  centroLampadaM: [2, 2, 1.2],
  rotazioneDeg: 0,
  diametroLampadinaMm: null,
  ...campi,
});

const ombra = (campi: Partial<ParametriOmbra> = {}): ParametriOmbra => ({
  ...ombraPredefinita(scena()),
  ...campi,
});

/** Immagine sintetica lato × lato su un rettangolo di 1 × 1: f(x, y) con x, y ∈ [0, 1], y in basso. */
function immagine(lato: number, f: (x: number, y: number) => number): MappaGrigi {
  const valori = new Float32Array(lato * lato);
  for (let r = 0; r < lato; r++) {
    for (let c = 0; c < lato; c++) valori[r * lato + c] = f((c + 0.5) / lato, 1 - (r + 0.5) / lato);
  }
  return { larghezza: lato, altezza: lato, valori };
}

/** Celle della maschera: u al centro della colonna, z (mm) al centro della riga. */
function celle(r: RisultatoOmbra, H = 220) {
  const { larghezza: L, altezza: A, valori } = r.maschera;
  const fascia = H - 2 * MARGINE;
  const fori: { u: number; z: number; riga: number }[] = [];
  for (let riga = 0; riga < A; riga++) {
    for (let c = 0; c < L; c++) {
      if (valori[riga * L + c]) {
        fori.push({ u: (c + 0.5) / L, z: MARGINE + (1 - (riga + 0.5) / A) * fascia, riga });
      }
    }
  }
  return fori;
}

function metrica(r: RisultatoOmbra, p: ParametriParalume): MetricaMaschera {
  const { larghezza: L, altezza: A } = r.maschera;
  const fascia = p.altezzaMm - 2 * MARGINE;
  const s = superficieMedia(p);
  return {
    larghezza: L,
    altezza: A,
    sx: Float64Array.from(
      { length: A },
      (_, k) => s.perimetroMm((MARGINE + (1 - (k + 0.5) / A) * fascia) / p.altezzaMm) / L,
    ),
    sy: fascia / A,
  };
}

const luce = (r: RisultatoOmbra) => Uint8Array.from(r.maschera.valori, (v) => (v > 0 ? 1 : 0));

describe('proiezione', () => {
  it('punto noto della maschera → punto atteso sulla parete', () => {
    const p = paralume();
    // u = 0,25 guarda +y (verso la parete posteriore), a metà altezza: davanti alla lampadina.
    const centro = proiettaSullaParete(puntoSuperficie(p, 0.25, 0.5), 220, scena(), 'posteriore');
    expect(centro?.u).toBeCloseTo(2, 6);
    expect(centro?.v).toBeCloseTo(1.2, 6);
    expect(centro?.distanzaPareteMm).toBeCloseTo(2000, 3);
    expect(centro?.distanzaParalumeMm).toBeCloseTo(RAGGIO_MEDIO, 3);
    // 10 mm sopra la lampadina: sulla parete 10 · 2000 / 79,2 mm più in alto.
    const sopra = proiettaSullaParete(
      puntoSuperficie(p, 0.25, 120 / 220),
      220,
      scena(),
      'posteriore',
    );
    expect(sopra?.v).toBeCloseTo(1.2 + (10 * 2000) / RAGGIO_MEDIO / 1000, 6);
    // Il lato opposto non vede la parete posteriore, ma la frontale (u da destra vista da fuori).
    expect(
      proiettaSullaParete(puntoSuperficie(p, 0.75, 0.5), 220, scena(), 'posteriore'),
    ).toBeNull();
    expect(
      proiettaSullaParete(puntoSuperficie(p, 0.75, 0.5), 220, scena(), 'frontale')?.u,
    ).toBeCloseTo(2, 6);
    // Raggio verso il pavimento: esce dalla stanza prima della parete.
    expect(
      proiettaSullaParete({ x: 0, y: 10, z: 110 - 80 }, 220, scena(), 'posteriore'),
    ).toBeNull();
  });

  it('la rotazione della lampada sposta la parte del giro che guarda la parete', () => {
    const p = paralume();
    // +90° (antiorario visto dall'alto): la direzione +x del paralume va verso +y della stanza.
    const ruotata = scena({ rotazioneDeg: 90 });
    expect(
      proiettaSullaParete(puntoSuperficie(p, 0, 0.5), 220, ruotata, 'posteriore')?.u,
    ).toBeCloseTo(2, 6);
    expect(
      proiettaSullaParete(puntoSuperficie(p, 0.25, 0.5), 220, ruotata, 'posteriore'),
    ).toBeNull();
  });
});

describe('maschera', () => {
  it('striscia verticale chiara → fori solo nella fascia rivolta alla parete, larghi come previsto', () => {
    // Striscia larga 0,4 m centrata sulla lampadina, a 2 m: semiampiezza angolare atan(0,2 / 2).
    const r = ricreaOmbra(
      paralume(),
      scena(),
      ombra(),
      immagine(200, (x) => (Math.abs(x - 0.5) <= 0.2 ? 1 : 0)),
    );
    const meta = Math.atan(0.1) / (2 * Math.PI);
    const L = r.maschera.larghezza;
    const fori = celle(r);
    expect(fori.length).toBeGreaterThan(0);
    for (const f of fori) {
      expect(Math.abs(f.u - 0.25)).toBeLessThanOrEqual(meta + 1.5 / L);
      // Rettangolo alto 1 m: sulla parete ±0,5 m, sul paralume ±0,5 · 79,2 / 2 mm dalla lampadina.
      expect(Math.abs(f.z - 110)).toBeLessThanOrEqual((0.5 * RAGGIO_MEDIO) / 2 + 0.5);
    }
    // Larghezza alla quota della lampadina: 2 · atan(0,1) del giro (15,8 mm sulla superficie media).
    const riga = Math.round(r.maschera.altezza / 2);
    const nellaRiga = fori.filter((f) => f.riga === riga).length;
    expect(Math.abs(nellaRiga - 2 * meta * L)).toBeLessThanOrEqual(2);
    expect(r.avvisi).toContain('ombra_lampadina_sconosciuta');
    expect(r.avvisi).not.toContain('ombra_nessun_foro');
    expect(r.distanzaPareteMm).toBeGreaterThan(2000);
    // Mediana sui raggi che arrivano nella striscia: un poco più lunghi del raggio fuori dal piano
    // orizzontale della lampadina.
    expect(r.distanzaParalumeMm ?? 0).toBeGreaterThanOrEqual(RAGGIO_MEDIO);
    expect(r.distanzaParalumeMm ?? 0).toBeLessThan(RAGGIO_MEDIO * 1.02);
  });

  it('immagine oltre il bordo alto del paralume → avviso (compito 8.5b)', () => {
    // Parete a 0,3 m: il bordo alto (79,2 mm dall'asse, 110 mm sopra la lampadina) si proietta a
    // 1,2 + 0,3 · 110 / 79,2 = 1,62 m. Immagine 0,6 × 0,6 centrata a 1,8 m: il lato alto è a 2,1 m.
    const vicino = scena({ centroLampadaM: [2, 3.7, 1.2] });
    const bianca = immagine(32, () => 1);
    const oltre = ricreaOmbra(
      paralume(),
      vicino,
      ombra({ centroM: { u: 2, v: 1.8 }, larghezzaM: 0.6 }),
      bianca,
    );
    expect(oltre.avvisi).toContain('ombra_oltre_bordo');
    // 0,4 × 0,4 centrata a 1,2 m: tra 1,0 e 1,4 m, dentro i bordi (0,78–1,62 m).
    const dentro = ricreaOmbra(
      paralume(),
      vicino,
      ombra({ centroM: { u: 2, v: 1.2 }, larghezzaM: 0.4 }),
      bianca,
    );
    expect(dentro.avvisi).not.toContain('ombra_oltre_bordo');
  });

  it('immagine nera → nessun foro', () => {
    const r = ricreaOmbra(
      paralume(),
      scena(),
      ombra(),
      immagine(64, () => 0),
    );
    expect(celle(r)).toHaveLength(0);
    expect(r.avvisi).toContain('ombra_nessun_foro');
  });

  it('senza immagine o con la parete alle spalle: nessun foro e avviso', () => {
    const senza = ricreaOmbra(paralume(), scena(), ombra(), null);
    expect(senza.avvisi).toContain('ombra_immagine_mancante');
    expect(celle(senza)).toHaveLength(0);
    // Rettangolo oltre la fine della parete (lunga 4 m): nessun raggio ci arriva.
    const fuori = ricreaOmbra(
      paralume(),
      scena(),
      ombra({ centroM: { u: 6, v: 1.2 }, larghezzaM: 1 }),
      immagine(64, () => 1),
    );
    expect(fuori.avvisi).toContain('ombra_fuori_parete');
  });

  it('nessun foro sotto il minimo né costole più sottili del minimo', () => {
    // Rumore: sulla parete 2,5 cm per pixel, sul paralume circa 1 mm (vicino ai minimi di stampa).
    let seme = 7;
    const casuale = () => {
      seme = (seme * 1103515245 + 12345) % 2147483648;
      return seme / 2147483648;
    };
    const p = paralume();
    const o = ombra({ costolaMinimaMm: 0.8 });
    const r = ricreaOmbra(
      p,
      scena(),
      o,
      immagine(40, () => (casuale() < 0.5 ? 1 : 0)),
    );
    const met = metrica(r, p);
    const l = luce(r);
    expect(l.some((v) => v)).toBe(true);
    // Fori: l'apertura con il disco del foro minimo non toglie niente.
    const aperta = apri(l, met, FORO_MINIMO_MM / 2, 0);
    expect(l.every((v, k) => v === aperta[k])).toBe(true);
    // Costole: l'apertura della parete con il disco della costola minima toglie al più qualche
    // pixel isolato agli spigoli (tolleranza di discretizzazione).
    const parete = l.map((v) => (v ? 0 : 1));
    const pareteAperta = apri(parete, met, o.costolaMinimaMm / 2 - met.sy / 2, 1);
    const tolti = parete.filter((v, k) => v && !pareteAperta[k]).length;
    expect(tolti / parete.filter((v) => v).length).toBeLessThan(0.002);
  });

  it('isole collegate con i ponti: nessuna isola dopo, né sulla maschera né sul solido', () => {
    // Anello chiaro: il disco scuro in mezzo cadrebbe.
    const anello = immagine(200, (x, y) => {
      const d = Math.hypot(x - 0.5, y - 0.5);
      return d > 0.2 && d < 0.4 ? 1 : 0;
    });
    const p = paralume();
    const senzaPonti = ricreaOmbra(p, scena(), ombra({ ponti: false }), anello);
    expect(senzaPonti.isole).toBe(1);
    expect(senzaPonti.avvisi).toContain('ombra_isole');

    const r = ricreaOmbra(p, scena(), ombra(), anello);
    expect(r.numeroPonti).toBe(1);
    expect(r.avvisi).toContain('ombra_ponti');
    expect(r.ponti.some((v) => v)).toBe(true);
    expect(componentiParete(luce(r), metrica(r, p)).isole).toBe(0);

    // Sul solido: la maschera diventa l'immagine del pattern «immagine».
    const solido = generaParalume(
      wasm,
      p,
      'anteprima',
      REGISTRI,
      { pattern: r.maschera },
      {
        controllaIsole: true,
      },
    );
    expect(solido.numeroFori).toBeGreaterThan(0);
    expect(solido.isoleSospese?.numero).toBe(0);
  });
});

describe('penombra', () => {
  it('larghezza = d · (Lw − Lp) / Lp, immagine sfocata e avviso sui dettagli', () => {
    expect(larghezzaPenombraMm(60, 2000, 80)).toBeCloseTo((60 * 1920) / 80, 9);
    // Strisce da 5 cm con una lampadina da 60 mm: penombra di circa 1,5 m, il disegno sparisce.
    const strisce = immagine(200, (x) => (Math.floor(x * 20) % 2 === 0 ? 1 : 0));
    const grande = ricreaOmbra(paralume(), scena({ diametroLampadinaMm: 60 }), ombra(), strisce);
    const attesa = larghezzaPenombraMm(60, 2000, RAGGIO_MEDIO);
    expect(grande.penombraMm ?? 0).toBeGreaterThan(attesa);
    expect(grande.penombraMm ?? 0).toBeLessThan(attesa * 1.05);
    expect(grande.avvisi).toContain('ombra_penombra');
    expect(grande.dettagliPersi).toBeGreaterThan(0.1);
    // Un cerchio grande con una lampadina piccola resta com'è.
    const cerchio = immagine(200, (x, y) => (Math.hypot(x - 0.5, y - 0.5) < 0.3 ? 1 : 0));
    const piccola = ricreaOmbra(paralume(), scena({ diametroLampadinaMm: 3 }), ombra(), cerchio);
    expect(piccola.avvisi).not.toContain('ombra_penombra');
    expect(piccola.dettagliPersi).toBeLessThan(0.1);
  });
});

describe('contrasto', () => {
  const materiale = (alpha: number): MaterialeParete => ({
    indiceRifrazione: 1.5,
    alphaPerMm: bandeUniformi(alpha),
    riflettanzaInfinita: bandeUniformi(0),
  });
  const quote = new Array<number>(N_BANDE).fill(1 / N_BANDE);

  it('parete chiara → contrasto basso, parete scura → contrasto alto', () => {
    const chiara = trasmissioneParete(materiale(0.05), 1.6, quote);
    // Fresnel a incidenza normale (n = 1,5): 4% per faccia; poi Beer-Lambert sullo spessore.
    expect(chiara).toBeCloseTo(0.96 ** 2 * Math.exp(-0.05 * 1.6), 2);
    expect(contrastoBasso(contrastoAtteso(chiara))).toBe(true);
    const scura = trasmissioneParete(materiale(2), 1.6, quote);
    expect(contrastoBasso(contrastoAtteso(scura))).toBe(false);
    expect(contrastoAtteso(0)).toBe(Number.POSITIVE_INFINITY);
  });
});

describe('andata e ritorno con la cubemap del gobo', () => {
  const sorgente = (posizioneMm: Vec3) => ({
    flussoLm: 1000,
    spettro: spettroCorpoNero(3000),
    posizioneMm,
    distribuzione: distribuzioneIsotropa,
  });

  // Cubemap a 64 texel per faccia come nell'app: con il passo dei fori di 6 mm (predefinito) i fori
  // sono più grandi di un texel; con 3 mm la cubemap li campiona a caso e la somiglianza scende.
  it('cerchio: l’ombra simulata somiglia al bersaglio più di un cerchio spostato', () => {
    const p = paralume();
    const s = scena();
    const o = ombra({ larghezzaM: 1.2 });
    const cerchio = immagine(128, (x, y) => (Math.hypot(x - 0.5, y - 0.5) < 0.3 ? 1 : 0));
    const r = ricreaOmbra(p, s, o, cerchio);
    const solido = generaParalume(wasm, p, 'anteprima', REGISTRI, { pattern: r.maschera });
    if (!solido.pareteFisica) throw new Error('parete fisica mancante');
    const triangoli = triangoliParete(solido.pareteFisica, () => 0);
    const mappa = mappaTrasmissione(
      sorgente([0, 0, p.altezzaMm / 2]),
      triangoli,
      [
        {
          indiceRifrazione: 1.5,
          alphaPerMm: bandeUniformi(5),
          riflettanzaInfinita: bandeUniformi(0),
        },
      ],
      64,
    );
    const simulata = ombraSimulata(mappa, s, o, 64, 64);
    const somiglianza = confrontaOmbra(cerchio, simulata);
    expect(somiglianza).toBeGreaterThan(0.6);
    const spostato = immagine(128, (x, y) => (Math.hypot(x - 0.15, y - 0.8) < 0.15 ? 1 : 0));
    expect(confrontaOmbra(spostato, simulata)).toBeLessThan(somiglianza - 0.3);
    expect(contrastoSimulato(cerchio, simulata, 0.5) ?? 0).toBeGreaterThan(5);
    // Il confronto di un'immagine con sé stessa vale 1, con un'immagine uniforme 0.
    expect(confrontaOmbra(cerchio, cerchio)).toBeCloseTo(1, 9);
    expect(
      confrontaOmbra(
        cerchio,
        immagine(16, () => 0.5),
      ),
    ).toBe(0);
  });
});

describe('schema', () => {
  it('migrazione 5 → 6: pattern.ombra = null, il progetto resta valido', () => {
    const p = creaProgettoPredefinito('Vecchio');
    const pattern: Record<string, unknown> = { ...p.paralume.pattern };
    delete pattern['ombra'];
    const vecchio = {
      ...p,
      versioneSchema: 5,
      paralume: { ...p.paralume, pattern },
    } as unknown as Record<string, unknown>;
    const migrato = progettoSchema.parse(migra(vecchio));
    expect(migrato.paralume.pattern.ombra).toBeNull();
    // Con i parametri dell'ombra salvati.
    const conOmbra = {
      ...p,
      paralume: { ...p.paralume, pattern: { ...p.paralume.pattern, ombra: ombra() } },
    };
    expect(progettoSchema.parse(conOmbra).paralume.pattern.ombra?.parete).toBe('posteriore');
  });
});
