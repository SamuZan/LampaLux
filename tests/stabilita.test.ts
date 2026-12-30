import Module, { type ManifoldToplevel } from 'manifold-3d';
import { beforeAll, describe, expect, it } from 'vitest';
import { masseComponentiSchema, voceMassa } from '../src/data/masseComponenti.ts';
import dati from '../src/data/masseComponenti.json';
import { PROFILO_PREDEFINITO } from '../src/data/stampante.ts';
import { FONTI } from '../src/data/registroFonti.ts';
import { generaParalume } from '../src/geometry/pipeline.ts';
import {
  angoloCriticoGradi,
  diametroBaseMinimo,
  improntaAppoggio,
  inviluppoConvesso,
  livelloStabilita,
  proprietaSolido,
  sabbiaNecessaria,
  SOGLIA_ATTENZIONE_GRADI,
  sommaMasse,
} from '../src/geometry/stabilita.ts';
import { generaSupporto } from '../src/geometry/supporto/index.ts';
import type { TextureRisolta } from '../src/geometry/texture/sorgente.ts';
import type { DatiParalume, DatiSupporto } from '../src/store/esitoGeometria.ts';
import { creaProgettoPredefinito } from '../src/store/predefiniti.ts';
import type { Progetto } from '../src/store/schema.ts';
import { calcolaStabilita } from '../src/steps/stabilitaProgetto.ts';

/** Controllo di stabilità (compito 7.0c). */

/** Cilindro pieno chiuso, facce verso l'esterno, base sul piano z = 0. */
function cilindro(r: number, h: number, n = 256) {
  const posizioni: number[] = [0, 0, 0, 0, 0, h];
  for (let i = 0; i < n; i++) {
    const a = (2 * Math.PI * i) / n;
    posizioni.push(r * Math.cos(a), r * Math.sin(a), 0, r * Math.cos(a), r * Math.sin(a), h);
  }
  const indici: number[] = [];
  for (let i = 0; i < n; i++) {
    const b0 = 2 + 2 * i;
    const b1 = 2 + 2 * ((i + 1) % n);
    indici.push(0, b1, b0); // fondo, verso -z
    indici.push(1, b0 + 1, b1 + 1); // cima, verso +z
    indici.push(b0, b1, b1 + 1, b0, b1 + 1, b0 + 1); // fianco
  }
  return { posizioni: Float32Array.from(posizioni), indici: Uint32Array.from(indici) };
}

describe('funzioni pure', () => {
  it('cilindro pieno omogeneo: baricentro a metà, angolo critico = atan(r / h_G)', () => {
    const r = 50;
    const h = 300;
    const c = cilindro(r, h);
    const { volumeMm3, baricentroMm } = proprietaSolido(c.posizioni, c.indici);
    expect(volumeMm3).toBeCloseTo(Math.PI * r * r * h, -3);
    expect(baricentroMm[0]).toBeCloseTo(0, 6);
    expect(baricentroMm[1]).toBeCloseTo(0, 6);
    expect(baricentroMm[2]).toBeCloseTo(h / 2, 3);
    const impronta = improntaAppoggio([{ posizioni: c.posizioni, quoteMontaggioMm: [0] }]);
    expect(impronta).toHaveLength(256);
    const atteso = (Math.atan(r / (h / 2)) * 180) / Math.PI;
    expect(angoloCriticoGradi(baricentroMm, impronta)).toBeCloseTo(atteso, 2);
  });

  it('baricentro fuori dall’impronta: angolo negativo; quadrato: lato più vicino', () => {
    const quadrato = inviluppoConvesso([
      [-10, -10],
      [10, -10],
      [10, 10],
      [-10, 10],
      [0, 0],
    ]);
    expect(quadrato).toHaveLength(4);
    expect(angoloCriticoGradi([0, 0, 10], quadrato)).toBeCloseTo(45, 6);
    expect(angoloCriticoGradi([5, 0, 5], quadrato)).toBeCloseTo(45, 6);
    expect(angoloCriticoGradi([15, 0, 10], quadrato)).toBeLessThan(0);
  });

  it('somma delle masse e soglie', () => {
    const g = sommaMasse([
      { grammi: 1, baricentroMm: [0, 0, 0] },
      { grammi: 3, baricentroMm: [4, 0, 8] },
    ]);
    expect(g.grammi).toBe(4);
    expect(g.baricentroMm).toEqual([3, 0, 6]);
    expect(livelloStabilita(20)).toBe('stabile');
    expect(livelloStabilita(10)).toBe('attenzione');
    expect(livelloStabilita(5)).toBe('problema');
  });

  it('suggerimenti: sabbia e diametro portano l’angolo alla soglia', () => {
    const impronta = inviluppoConvesso(
      Array.from({ length: 64 }, (_, i) => {
        const a = (2 * Math.PI * i) / 64;
        return [90 * Math.cos(a), 90 * Math.sin(a)] as const;
      }),
    );
    const alto = { grammi: 1000, baricentroMm: [0, 0, 1200] as const };
    const base = { grammi: 200, baricentroMm: [0, 0, 10] as const };
    expect(angoloCriticoGradi(sommaMasse([alto, base]).baricentroMm, impronta)).toBeLessThan(
      SOGLIA_ATTENZIONE_GRADI,
    );
    const sabbia = sabbiaNecessaria([alto, base], [0, 0, 10], impronta, 10000);
    expect(sabbia).not.toBeNull();
    const conSabbia = sommaMasse([alto, base, { grammi: sabbia ?? 0, baricentroMm: [0, 0, 10] }]);
    expect(angoloCriticoGradi(conSabbia.baricentroMm, impronta)).toBeGreaterThanOrEqual(
      SOGLIA_ATTENZIONE_GRADI,
    );
    expect(sabbiaNecessaria([alto, base], [0, 0, 10], impronta, 100)).toBeNull();
    const d = diametroBaseMinimo([alto], base, impronta, 180, 2000);
    expect(d).not.toBeNull();
    expect(d).toBeGreaterThan(180);
    expect(diametroBaseMinimo([alto], base, impronta, 180, 200)).toBeNull();
  });
});

describe('dati con fonte', () => {
  it('masse dei componenti valide e collegate a sources.json', () => {
    expect(masseComponentiSchema.safeParse(dati).success).toBe(true);
    const ids = new Set(FONTI.map((f) => f.id));
    for (const voce of dati.voci)
      for (const id of voce.sourceIds) expect(ids.has(id), id).toBe(true);
    expect(voceMassa('lampadina').valore).toBe(40);
    expect(voceMassa('portalampada').valore).toBe(52);
  });
});

describe('lampada montata', () => {
  let wasm: ManifoldToplevel;
  beforeAll(async () => {
    wasm = await Module();
    wasm.setup();
  });

  const qualita = { segmenti: 48, passoVerticaleMm: 10 };

  function prova(modifica: (p: Progetto) => void, texture: TextureRisolta | null = null) {
    const p = creaProgettoPredefinito('Prova');
    p.materiale.filamentId = 'bambu-pla-basic-jade-white';
    modifica(p);
    const paralume = generaParalume(wasm, p.paralume, qualita);
    const supporto = generaSupporto(
      wasm,
      p.lampada,
      p.paralume,
      qualita,
      PROFILO_PREDEFINITO,
      null,
      texture,
    );
    const datiParalume: DatiParalume = {
      volumeMm3: paralume.volumeMm3,
      pareteFisica: paralume.pareteFisica,
    };
    const datiSupporto: DatiSupporto = {
      parti: supporto.parti.map((x) => ({ ...x, entraNelPiatto: x.stampa.entraNelPiatto })),
      improntaMm: supporto.improntaMm,
      zavorra: supporto.zavorra,
      powerBank: supporto.powerBank,
      quotaParalumeMm: supporto.quotaParalumeMm,
      diametroBaseMm: supporto.diametroBaseMm,
      texture: supporto.texture,
    };
    return { p, r: calcolaStabilita(p, datiParalume, datiSupporto), supporto };
  }

  const piantanaAlta = (p: Progetto) => {
    p.lampada.tipo = 'piantana';
    p.lampada.piantana.altezzaSteloMm = 1400;
    p.lampada.base.diametroMm = 220;
    p.lampada.base.altezzaMm = 50;
    p.lampada.stabilita.riempimentoBasePercento = 15;
  };

  it('piantana alta con base leggera → avviso e diametro suggerito', () => {
    const { r } = prova(piantanaAlta);
    expect(r.stato).toBe('calcolato');
    if (r.stato !== 'calcolato') return;
    expect(r.livello).not.toBe('stabile');
    expect(r.sabbia).toBeNull();
    expect(r.diametroMinimoMm).toBeGreaterThan(220);
  });

  it('base ovale disegnata: il diametro suggerito la rende davvero stabile', () => {
    const ovale = (p: Progetto) => {
      piantanaAlta(p);
      p.lampada.piantana.altezzaSteloMm = 900;
      p.lampada.base.modo = 'personalizzata';
      p.lampada.base.personalizzata.pianta.proporzione = 0.7;
    };
    const { r } = prova(ovale);
    if (r.stato !== 'calcolato') throw new Error('stabilità non calcolata');
    expect(r.livello).not.toBe('stabile');
    const suggerito = r.diametroMinimoMm ?? 0;
    expect(suggerito).toBeGreaterThan(220);
    const larga = prova((p) => {
      ovale(p);
      p.lampada.base.diametroMm = suggerito;
    });
    expect(larga.r.stato === 'calcolato' && larga.r.livello).toBe('stabile');
  });

  it('la zavorra di sabbia toglie l’avviso', () => {
    const { r, supporto } = prova((p) => {
      piantanaAlta(p);
      p.lampada.base.zavorra = 'cavita_sabbia';
    });
    expect(supporto.zavorra?.volumeMm3).toBeGreaterThan(0);
    expect(r.stato).toBe('calcolato');
    if (r.stato !== 'calcolato') return;
    expect(r.livello).toBe('stabile');
    expect(r.sabbia?.necessariaG).toBeGreaterThan(0);
    expect(r.sabbia?.necessariaG).toBeLessThanOrEqual(r.sabbia?.capacitaG ?? 0);
  });

  it('lampada da tavolo predefinita stabile; sospensione senza controllo', () => {
    const tavolo = prova((p) => {
      p.lampada.tipo = 'tavolo';
    });
    expect(tavolo.r.stato === 'calcolato' && tavolo.r.livello).toBe('stabile');
    const appesa = prova((p) => {
      p.lampada.tipo = 'sospensione';
    });
    expect(appesa.r.stato).toBe('non_serve');
  });

  it('il rilievo della texture entra nel peso; l’impronta a terra resta quella', () => {
    const tavolo = (p: Progetto) => {
      p.lampada.tipo = 'tavolo';
      p.lampada.base.texture.profonditaMm = 2;
    };
    const piena: TextureRisolta = { campiona: () => 1, aspetto: 1, dettaglio: 1 };
    const liscia = prova(tavolo);
    const lavorata = prova(tavolo, piena);
    const base = ({ supporto }: typeof liscia) => supporto.parti.find((p) => p.tipo === 'base');
    const inPiuMm3 = (base(lavorata)?.volumeMm3 ?? 0) - (base(liscia)?.volumeMm3 ?? 0);
    expect(inPiuMm3).toBeGreaterThan(1000);
    if (liscia.r.stato !== 'calcolato' || lavorata.r.stato !== 'calcolato')
      throw new Error('stabilità non calcolata');
    expect(lavorata.r.massaTotaleG).toBeGreaterThan(liscia.r.massaTotaleG);
    expect(lavorata.r.angoloGradi).toBeGreaterThanOrEqual(liscia.r.angoloGradi);
  });

  it('senza materiale non si calcola', () => {
    const p = creaProgettoPredefinito('Prova');
    p.materiale.filamentId = null;
    expect(calcolaStabilita(p, null, null)).toEqual({ stato: 'mancano_dati', motivo: 'materiale' });
  });
});
