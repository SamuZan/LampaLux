import { describe, expect, it } from 'vitest';
import { FILAMENTI } from '../src/data/filamenti.ts';
import { nomeFilePng } from '../src/export/png.ts';
import { distribuzioneDaFascio, distribuzioneIsotropa } from '../src/physics/distribuzione.ts';
import { bilancioPareteDiffusa } from '../src/physics/parete.ts';
import { bandeUniformi } from '../src/physics/spettro.ts';
import {
  rapportoPixel,
  risoluzioniPermesse,
  valutaCapacita,
  type DatiDispositivo,
} from '../src/render/realistica/capacita.ts';
import {
  coloreFiltro,
  esposizione,
  flussoProfilo,
  luminanzaRgb,
  luminanzaTipica,
  materialeParalume,
  memoriaStimataMb,
  profiloIntensita,
  TEXEL_PROFILO,
  trasmittanzaPathTracer,
} from '../src/render/realistica/scenaRealistica.ts';
import { trovaMateriale } from '../src/steps/risultatiProgetto.ts';
import { creaProgettoPredefinito } from '../src/store/predefiniti.ts';
import {
  avviaRealistica,
  impostaObiettivo,
  immagineSalvabile,
  impostaRisoluzione,
  tornaVeloce,
  useRealistica,
} from '../src/store/realistica.ts';

const DESKTOP: DatiDispositivo = {
  webgl2: true,
  renderFloat: true,
  maxTextureSize: 16384,
  memoriaGb: 8,
  touch: false,
};

describe('capacità del dispositivo', () => {
  it('accetta un desktop con WebGL2, float e memoria', () => {
    expect(valutaCapacita(DESKTOP)).toEqual({ ok: true });
    expect(valutaCapacita({ ...DESKTOP, memoriaGb: null })).toEqual({ ok: true });
  });
  it('rifiuta con il motivo', () => {
    expect(valutaCapacita({ ...DESKTOP, webgl2: false })).toEqual({ ok: false, motivo: 'webgl2' });
    expect(valutaCapacita({ ...DESKTOP, renderFloat: false })).toEqual({
      ok: false,
      motivo: 'float',
    });
    expect(valutaCapacita({ ...DESKTOP, maxTextureSize: 2048 })).toEqual({
      ok: false,
      motivo: 'texture',
    });
    expect(valutaCapacita({ ...DESKTOP, memoriaGb: 2 })).toEqual({ ok: false, motivo: 'memoria' });
  });
  it('4K solo su desktop; rapporto di pixel dal lato lungo', () => {
    expect(risoluzioniPermesse(true)).toEqual(['schermo', 'fhd']);
    expect(risoluzioniPermesse(false)).toContain('uhd');
    expect(Math.floor(960 * rapportoPixel('uhd', 960, 540, 1))).toBe(3840);
    expect(Math.floor(703 * rapportoPixel('fhd', 703, 594, 1))).toBe(1920);
    expect(Math.floor(800 * rapportoPixel('fhd', 600, 800, 1))).toBe(1920);
    expect(rapportoPixel('schermo', 960, 540, 1.5)).toBe(1.5);
  });
});

describe('profilo della lampadina', () => {
  it('isotropa: profilo piatto, flusso = 1 lm per lumen', () => {
    const p = profiloIntensita(distribuzioneIsotropa, [0, 0, 1]);
    expect(p.relativo).toHaveLength(TEXEL_PROFILO);
    expect(Math.min(...p.relativo)).toBeCloseTo(1, 6);
    expect(p.massimoCdPerLm).toBeCloseTo(1 / (4 * Math.PI), 8);
    expect(flussoProfilo(p.relativo, p.massimoCdPerLm)).toBeCloseTo(1, 4);
  });
  it('fascio di 120° verso il basso: metà intensità a 60° dall’asse, flusso conservato', () => {
    const p = profiloIntensita(distribuzioneDaFascio(120, [0, 0, -1]), [0, 0, -1]);
    expect(p.relativo[0]).toBeGreaterThan(0.999);
    // Texel 59 e 60: γ = 59,5° e 60,5°.
    const a60 = ((p.relativo[59] ?? 0) + (p.relativo[60] ?? 0)) / 2;
    expect(a60).toBeCloseTo(0.5, 2);
    expect(flussoProfilo(p.relativo, p.massimoCdPerLm)).toBeCloseTo(1, 3);
  });
  it('asse inclinato: il profilo è lo stesso (dipende solo dall’angolo dall’asse)', () => {
    const asse = [Math.SQRT1_2, 0, Math.SQRT1_2] as const;
    const a = profiloIntensita(distribuzioneDaFascio(90, asse), asse);
    const b = profiloIntensita(distribuzioneDaFascio(90, [0, 0, 1]), [0, 0, 1]);
    for (let i = 0; i < TEXEL_PROFILO; i += 17)
      expect(a.relativo[i]).toBeCloseTo(b.relativo[i] ?? 0, 5);
  });
});

describe('materiale del paralume', () => {
  const n = 1.459;
  it('filtro uguale in tutte le bande: grigio neutro', () => {
    const c = coloreFiltro(bandeUniformi(0.4));
    for (const k of c.rgb) expect(k).toBeCloseTo(0.4, 3);
    expect(c.visivo).toBeCloseTo(0.4, 6);
  });
  it('neutro: colore bianco, trasmittanza fisica, la doppia faccia del path tracer la rispetta', () => {
    const fisica = {
      indiceRifrazione: n,
      alphaPerMm: bandeUniformi(0.8),
      riflettanzaInfinita: bandeUniformi(0.9),
    };
    const m = materialeParalume(fisica, 1.6);
    const attesa = bilancioPareteDiffusa(n, 0.8, 1.6, 0.9).trasmessa;
    expect(m.trasmittanza).toBeCloseTo(attesa, 4);
    for (const k of m.colore) expect(k).toBeCloseTo(1, 3);
    expect(trasmittanzaPathTracer(m.trasmissione, luminanzaRgb(m.colore))).toBeCloseTo(attesa, 4);
    expect(m.trasmittanza + m.riflettanza).toBeLessThanOrEqual(1);
  });
  it('filamento colorato del database: tinta, trasmittanza rispettata, più spesso = meno luce', () => {
    const p = creaProgettoPredefinito('prova');
    const colorato = FILAMENTI.find(
      (f) =>
        f.td !== null &&
        !/^#(f|e)/i.test(f.hex) &&
        trovaMateriale(f.id, p.materiale, FILAMENTI)?.fisica,
    );
    const fisica = colorato ? trovaMateriale(colorato.id, p.materiale, FILAMENTI)?.fisica : null;
    if (!fisica) throw new Error('nessun filamento colorato con TD nel database');
    const sottile = materialeParalume(fisica, 0.8);
    const spesso = materialeParalume(fisica, 2.4);
    expect(Math.max(...sottile.colore)).toBeCloseTo(1, 6);
    expect(spesso.trasmittanza).toBeLessThan(sottile.trasmittanza);
    expect(spesso.trasmissione).toBeLessThan(sottile.trasmissione);
    const y = luminanzaRgb(sottile.colore);
    expect(trasmittanzaPathTracer(sottile.trasmissione, y)).toBeCloseTo(sottile.trasmittanza, 3);
  });
});

describe('esposizione e misure', () => {
  const stanza = {
    larghezzaM: 4,
    profonditaM: 4,
    altezzaM: 2.5,
    riflettanze: { pareti: 0.5, pavimento: 0.5, soffitto: 0.5 },
  };
  it('sfera integratrice: con ρ = 0,5 la luminanza è Φ/(π·A)', () => {
    const area = 2 * 16 + 4 * 4 * 2.5;
    expect(luminanzaTipica(800, stanza)).toBeCloseTo(800 / (Math.PI * area), 6);
    expect(luminanzaTipica(0, stanza)).toBe(0);
  });
  it('più luce, esposizione più bassa; senza luce resta finita', () => {
    expect(esposizione(10)).toBeCloseTo(esposizione(5) / 2, 9);
    expect(Number.isFinite(esposizione(0))).toBe(true);
  });
  it('memoria stimata: accumulo di 1920×1080 in float ≈ 63 MB', () => {
    expect(memoriaStimataMb(1920, 1080, 0)).toBeCloseTo((1920 * 1080 * 32) / 2 ** 20, 6);
    expect(memoriaStimataMb(1920, 1080, 100000)).toBeGreaterThan(memoriaStimataMb(1920, 1080, 0));
  });
  it('nome del file PNG', () => {
    expect(nomeFilePng('lampada-salotto', 'realistica', 3840, 2160)).toBe(
      'lampada-salotto-realistica-3840x2160.png',
    );
  });
});

describe('stato della modalità realistica', () => {
  it('avvio, obiettivo, risoluzione e ritorno alla vista veloce', () => {
    avviaRealistica();
    expect(useRealistica.getState()).toMatchObject({ modalita: 'realistica', campioni: 0 });
    useRealistica.setState({ campioni: 120, fase: 'calcolo' });
    impostaObiettivo(1000);
    expect(useRealistica.getState()).toMatchObject({ obiettivo: 1000, campioni: 120 });
    impostaRisoluzione('fhd');
    expect(useRealistica.getState()).toMatchObject({
      risoluzione: 'fhd',
      campioni: 0,
      fase: 'preparazione',
    });
    tornaVeloce();
    expect(useRealistica.getState().modalita).toBe('veloce');
  });
});

describe('salvataggio dell’immagine', () => {
  it('serve una tela; in modalità realistica solo a calcolo finito', () => {
    const cattura = () => Promise.resolve({ blob: null, larghezzaPx: 1, altezzaPx: 1 });
    const base = useRealistica.getState();
    expect(immagineSalvabile({ ...base, modalita: 'veloce', cattura: null })).toBe(false);
    expect(immagineSalvabile({ ...base, modalita: 'veloce', cattura })).toBe(true);
    expect(immagineSalvabile({ ...base, modalita: 'realistica', fase: 'calcolo', cattura })).toBe(
      false,
    );
    expect(immagineSalvabile({ ...base, modalita: 'realistica', fase: 'pronto', cattura })).toBe(
      true,
    );
  });
});
