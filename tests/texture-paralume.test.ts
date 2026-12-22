import Module, { type ManifoldToplevel } from 'manifold-3d';
import { beforeAll, describe, expect, it } from 'vitest';
import { differenzeParametri } from '../src/confronto/differenze.ts';
import { grigio } from '../src/geometry/immagine.ts';
import {
  dimensioniComposizione,
  mappaRilievo,
  QUOTA_TEXTURE_CON_ALTRI,
  rasterizzaTexture,
  sviluppoParalume,
  type DipendenzeLivelli,
} from '../src/geometry/livelli.ts';
import { generaParalume, REGISTRI } from '../src/geometry/pipeline.ts';
import { campionaMappa } from '../src/geometry/texture/campiona.ts';
import { MOTIVI } from '../src/geometry/texture/index.ts';
import { risolviTexture, type TextureRisolta } from '../src/geometry/texture/sorgente.ts';
import type { MappaGrigi, ParametriParalume } from '../src/geometry/tipi.ts';
import { INDICE_RIFRAZIONE_PLA } from '../src/physics/constants.ts';
import { distribuzioneIsotropa, type Vec3 } from '../src/physics/distribuzione.ts';
import { mappaTrasmissione, texelDaDirezione } from '../src/physics/gobo.ts';
import { simulaParalume, type SorgenteParalume } from '../src/physics/paralume.ts';
import { bandeUniformi, N_BANDE, spettroCorpoNero } from '../src/physics/spettro.ts';
import {
  conLivelloAggiunto,
  conLivelloDuplicato,
  conLivelloModificato,
} from '../src/store/azioniLivelli.ts';
import { leggiProgetto } from '../src/store/fileProgetto.ts';
import {
  creaProgettoPredefinito,
  livelloImmagineIntero,
  nuovoLivelloTexture,
} from '../src/store/predefiniti.ts';
import { livelliRilievoSchema, type LivelloTexture } from '../src/store/schema.ts';
import { triangoliParete } from '../src/steps/risultatiProgetto.ts';

/** Texture sul paralume (compito 13.6): livello `texture` della litofania. */

const PNG = 'data:image/png;base64,iVBORw0KGgo=';
const sviluppo = sviluppoParalume({ diametroMm: 160, altezzaMm: 220 });
const dim = dimensioniComposizione(sviluppo);
const G = sviluppo.giroMm;

const livello = (modifiche: Partial<LivelloTexture> = {}): LivelloTexture => ({
  ...nuovoLivelloTexture(),
  ...modifiche,
});
const motivo = (id: string): LivelloTexture['sorgente'] => ({ tipo: 'motivo', id, parametri: {} });

const dipendenze: DipendenzeLivelli = {
  // Il «testo» è un riquadro nero: conta solo che sia del tutto scuro.
  decodifica: () => Promise.resolve({ larghezza: 1, altezza: 1, valori: Float32Array.of(0) }),
  creaContesto: () => {
    throw new Error('nessun testo in questi test');
  },
  famigliaFont: (font) => Promise.resolve(font),
  texture: risolviTexture,
};
async function componi(...livelli: Parameters<typeof mappaRilievo>[0]) {
  const { mappa, avvisi } = await mappaRilievo(livelli, sviluppo, dipendenze);
  expect(avvisi).toEqual([]);
  return mappa as MappaGrigi;
}
const estremi = (m: MappaGrigi) =>
  m.valori.reduce(([a, b], v) => [Math.min(a, v), Math.max(b, v)] as [number, number], [1, 0] as [
    number,
    number,
  ]);

describe('mappa della texture', () => {
  it.each(Object.keys(MOTIVI))('%s: usa la profondità e il giro si chiude', async (id) => {
    for (const ruotata of [false, true]) {
      const {
        larghezza: W,
        altezza: H,
        valori,
      } = await componi(livello({ sorgente: motivo(id), ripetizioneMm: 37, ruotata }));
      const m = { larghezza: W, altezza: H, valori };
      const [min, max] = estremi(m);
      expect(min).toBeLessThan(0.2);
      expect(max).toBeGreaterThan(0.8);
      // Salto medio tra due colonne vicine: sulla cucitura è uno di quelli che ci sono già altrove.
      const salto = (c: number) => {
        let s = 0;
        for (let r = 0; r < H; r++)
          s += Math.abs((valori[r * W + c] ?? 0) - (valori[r * W + ((c + 1) % W)] ?? 0));
        return s / H;
      };
      const altri = Array.from({ length: W - 1 }, (_, c) => salto(c));
      expect(salto(W - 1)).toBeLessThanOrEqual(Math.max(...altri) + 0.02);
      // Numero intero di ripetizioni: a una ripetizione di distanza c'è lo stesso valore.
      const n = Math.round(G / 37);
      for (let k = 0; k < 200; k++) {
        const [u, v] = [(k * 0.137) % 1, (k * 0.071) % 1];
        expect(Math.abs(grigio(m, u, v) - grigio(m, u + 1 / n, v))).toBeLessThan(0.35);
      }
    }
  });

  /** Sporge solo nel quarto in alto a sinistra: mostra verso, rotazione e inversione. */
  const quarto: TextureRisolta = {
    campiona: campionaMappa({
      larghezza: 64,
      altezza: 64,
      valori: Float32Array.from({ length: 4096 }, (_, k) => (k % 64 < 32 && k < 2048 ? 1 : 0)),
    }),
    aspetto: 1,
    dettaglio: 1 / 60,
  };
  const larga = G / 5;
  /** Valore nella prima ripetizione: `a` da sinistra, `b` dall'alto. */
  const leggi = (m: MappaGrigi, a: number, b: number) =>
    grigio(m, (a * larga) / G, (b * larga) / sviluppo.altezzaMm);

  it('ciò che sporge è scuro, dall’alto e da sinistra come sulla base', () => {
    const m = rasterizzaTexture(livello({ ripetizioneMm: larga }), quarto, sviluppo, dim);
    expect(leggi(m, 0.25, 0.25)).toBeCloseTo(0, 2);
    expect(leggi(m, 0.75, 0.25)).toBeCloseTo(1, 2);
    expect(leggi(m, 0.25, 0.75)).toBeCloseTo(1, 2);
    const inverso = rasterizzaTexture(
      livello({ ripetizioneMm: larga, invertita: true }),
      quarto,
      sviluppo,
      dim,
    );
    expect(leggi(inverso, 0.25, 0.25)).toBeCloseTo(1, 2);
    expect(leggi(inverso, 0.75, 0.25)).toBeCloseTo(0, 2);
  });

  it('ruotata: un quarto di giro in senso orario', () => {
    const m = rasterizzaTexture(
      livello({ ripetizioneMm: larga, ruotata: true }),
      quarto,
      sviluppo,
      dim,
    );
    expect(leggi(m, 0.75, 0.25)).toBeCloseTo(0, 2);
    expect(leggi(m, 0.25, 0.25)).toBeCloseTo(1, 2);
  });

  it('nascosta o «nessuna»: niente; id sconosciuto: avviso e il resto si compone', async () => {
    const vuoti = [livello({ visibile: false }), livello({ sorgente: { tipo: 'nessuna' } })];
    expect(await mappaRilievo(vuoti, sviluppo, dipendenze)).toEqual({ mappa: null, avvisi: [] });
    const rotta = livello({ sorgente: { tipo: 'catalogo', id: 'non-esiste' } });
    const esito = await mappaRilievo([rotta, livelloImmagineIntero(PNG)], sviluppo, dipendenze);
    expect(esito.avvisi).toEqual(['texture_non_disponibile']);
    expect(esito.mappa).not.toBeNull();
  });

  it('un disegno sopra la texture resta leggibile, in qualunque ordine', async () => {
    const scritta = { ...livelloImmagineIntero(PNG), larghezza: 0.2, altezza: 0.2 };
    // Mattoni: quasi tutta la superficie sporge, il caso peggiore.
    const mattoni = livello({ sorgente: motivo('mattoni') });
    for (const ordine of [
      [scritta, mattoni],
      [mattoni, scritta],
    ]) {
      const m = await componi(...ordine);
      let fuori = 1;
      for (let i = 0; i < m.larghezza * m.altezza; i++) {
        const u = ((i % m.larghezza) + 0.5) / m.larghezza;
        const v = (Math.floor(i / m.larghezza) + 0.5) / m.altezza;
        const dentro = Math.abs(u - 0.5) < 0.095 && Math.abs(v - 0.5) < 0.095;
        const oltre = Math.abs(u - 0.5) > 0.105 || Math.abs(v - 0.5) > 0.105;
        if (dentro) expect(m.valori[i]).toBeCloseTo(0, 5);
        else if (oltre) fuori = Math.min(fuori, m.valori[i] ?? 1);
      }
      expect(fuori).toBeGreaterThanOrEqual(1 - QUOTA_TEXTURE_CON_ALTRI - 1e-6);
      expect(fuori).toBeLessThan(0.6);
    }
    // Un'altra scritta nascosta non toglie profondità alla texture.
    expect(estremi(await componi(mattoni, { ...scritta, visibile: false }))[0]).toBeLessThan(0.05);
  });
});

describe('forma e luce', () => {
  let wasm: ManifoldToplevel;
  beforeAll(async () => {
    wasm = await Module();
    wasm.setup();
  });
  const paralume = (
    profonditaMm: number,
    modalita: 'spessore' | 'vase_mode' = 'spessore',
  ): ParametriParalume => {
    const p = creaProgettoPredefinito('Prova').paralume;
    return {
      ...p,
      attacco: { ...p.attacco, integrato: false },
      parete: { modalita, spessoreMm: 0.8, rilievo: { attivo: true, profonditaMm, livelli: [] } },
    };
  };
  const genera = (p: ParametriParalume, rilievo: MappaGrigi) =>
    generaParalume(wasm, p, 'anteprima', REGISTRI, { rilievo });

  const sorgente: SorgenteParalume = {
    flussoLm: 1000,
    spettro: spettroCorpoNero(2700),
    posizioneMm: [0, 0, 110],
    distribuzione: distribuzioneIsotropa,
  };
  const pla = [
    {
      indiceRifrazione: INDICE_RIFRAZIONE_PLA,
      alphaPerMm: bandeUniformi(0.6),
      riflettanzaInfinita: bandeUniformi(0.85),
    },
  ];

  it('più profondità: meno lumen e ombre più marcate, senza toccare la fisica', async () => {
    const righe = await componi(livello({ sorgente: motivo('righe'), ripetizioneMm: 80 }));
    const LATO = 32;
    const risultati = [0, 0.5, 1.5, 3].map((profonditaMm) => {
      // Righe larghe 80 mm: bastano punti ogni 6 mm, e il calcolo della luce resta veloce.
      const { pareteFisica } = generaParalume(
        wasm,
        paralume(profonditaMm),
        { segmenti: 64, passoVerticaleMm: 6, passoRilievoMm: 6 },
        REGISTRI,
        { rilievo: righe },
      );
      if (!pareteFisica) throw new Error('manca la parete fisica');
      const triangoli = triangoliParete(pareteFisica, () => 0);
      const { bande } = mappaTrasmissione(sorgente, triangoli, pla, LATO);
      const equatore = Array.from({ length: 180 }, (_, g) => {
        const a = (g * Math.PI) / 90;
        const d: Vec3 = [Math.cos(a), Math.sin(a), 0];
        const { faccia, colonna, riga } = texelDaDirezione(d, LATO);
        return bande[((faccia * LATO + riga) * LATO + colonna) * N_BANDE + 3] ?? 0;
      });
      return {
        lumen: simulaParalume(sorgente, triangoli, pla).flussoUscitaLm,
        contrasto: Math.max(...equatore) / Math.min(...equatore),
      };
    });
    for (let k = 1; k < risultati.length; k++) {
      expect(risultati[k]?.lumen).toBeLessThan(risultati[k - 1]?.lumen ?? 0);
      expect(risultati[k]?.contrasto).toBeGreaterThan(risultati[k - 1]?.contrasto ?? 0);
    }
  });

  it('da fuori resta liscio: cambia solo la faccia interna', async () => {
    const m = await componi(livello({ sorgente: motivo('bolle') }));
    const { posizioni } = genera(paralume(1.5), m);
    let [esterno, interno] = [0, Infinity];
    for (let k = 0; k < posizioni.length; k += 3) {
      const r = Math.hypot(posizioni[k] ?? 0, posizioni[k + 1] ?? 0);
      esterno = Math.max(esterno, r);
      interno = Math.min(interno, r);
      // Nessun punto tra la superficie esterna e lo spessore minimo.
      expect(r > 79.99 || r < 79.25).toBe(true);
    }
    expect(esterno).toBeCloseTo(80, 3);
    expect(interno).toBeLessThan(78.5);
  });

  it('vase mode: avviso già esistente, rilievo non applicato', async () => {
    const m = await componi(livello());
    const { avvisi } = genera(paralume(1.5, 'vase_mode'), m);
    expect(avvisi).toContain('rilievo_ignorato_vase_mode');
  });
});

describe('progetto', () => {
  it('migrazione 6 → 7: il progetto vecchio resta uguale', () => {
    const p = creaProgettoPredefinito('Vecchio');
    p.paralume.parete.rilievo.livelli = [livelloImmagineIntero(PNG)];
    const esito = leggiProgetto({ ...p, versioneSchema: 6 });
    expect(esito).toEqual({ ok: true, progetto: p });
    expect(p.versioneSchema).toBe(7);
  });

  it('un livello texture si salva e si riapre; il confronto A/B lo vede', () => {
    const a = creaProgettoPredefinito('A');
    const b = structuredClone(a);
    b.paralume.parete.rilievo.livelli = [
      livello({ sorgente: { tipo: 'immagine', nome: 'tela', immagineDataUrl: PNG } }),
    ];
    expect(leggiProgetto(structuredClone(b))).toEqual({ ok: true, progetto: b });
    const differenze = differenzeParametri(a, b);
    expect(differenze.map((d) => d.percorso)).toEqual(['paralume.parete.rilievo.livelli']);
    expect(JSON.stringify(differenze)).not.toContain(PNG);
  });

  it('le texture proprie contano nel peso massimo dei livelli', () => {
    const grande = `data:image/png;base64,${'A'.repeat(2_500_000)}`;
    const mia = () =>
      livello({ sorgente: { tipo: 'immagine', nome: 'x', immagineDataUrl: grande } });
    const due = [mia(), livelloImmagineIntero(grande)];
    expect(livelliRilievoSchema.safeParse(due).success).toBe(true);
    expect(livelliRilievoSchema.safeParse([...due, mia()]).success).toBe(false);
    expect(conLivelloAggiunto(due, mia())).toEqual({
      ok: false,
      motivo: 'immagini_troppo_pesanti',
    });
  });

  it('modifica e duplica: valgono solo i campi della texture', () => {
    const uno = livello();
    const esito = conLivelloModificato([uno], uno.id, {
      ripetizioneMm: 5000,
      ruotata: true,
      larghezza: 0.5,
      contenuto: 'no',
    });
    expect(esito).toEqual({ ok: true, livelli: [{ ...uno, ripetizioneMm: 100, ruotata: true }] });
    const doppio = conLivelloDuplicato([uno], uno.id);
    if (!doppio.ok) throw new Error(doppio.motivo);
    const copia = doppio.livelli[1];
    expect(copia).toEqual({ ...uno, id: copia?.id });
    expect(copia?.id).not.toBe(uno.id);
  });
});
