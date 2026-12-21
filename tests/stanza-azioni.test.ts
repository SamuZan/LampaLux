import { beforeEach, describe, expect, it } from 'vitest';
import {
  PRESET_RIFLETTANZA,
  PRESET_STANZE,
  presetRiflettanzaPer,
  SUPERFICI,
} from '../src/data/presetStanza.ts';
import {
  ALTEZZA_SEDUTA_M,
  apertureSovrapposte,
  creaApertura,
  creaArredo,
  limitaApertura,
  limitaArredo,
  partiArredo,
  quotaBaseArredo,
  type Arredo,
} from '../src/render/stanza.ts';
import {
  aggiornaApertura,
  aggiungiApertura,
  aggiungiArredo,
  applicaPreset,
  conApertura,
  conArredo,
  conGeo,
  conLampada,
  conMisure,
  conSuperficie,
  hexDaHsv,
  hsvDaHex,
  impostaGeo,
  impostaMisure,
  impostaSuperficie,
  LIMITI_STANZA,
  limitiApertura,
  rimuoviApertura,
  rimuoviArredo,
  rotazioneDopoScatti,
  spostaLampada,
  stanzaDaPreset,
  type ContestoLampada,
} from '../src/store/azioniStanza.ts';
import { creaProgettoPredefinito } from '../src/store/predefiniti.ts';
import { useApp } from '../src/store/progetto.ts';
import { ARREDI, PRESET_STANZA, stanzaSchema } from '../src/store/schema.ts';

/** Azioni dello step 5 (src/store/azioniStanza.ts) e preset di src/data/presets. */

const terra: ContestoLampada = { tipo: 'terra', raggio: 0.1 };
const tavolo: ContestoLampada = { tipo: 'tavolo', raggio: 0.1 };
const base = () => creaProgettoPredefinito('Prova').stanza;

describe('preset di riflettanza', () => {
  it('hanno id unici, riflettanza 0–1 e almeno un preset per ogni superficie', () => {
    const id = PRESET_RIFLETTANZA.map((p) => p.id);
    expect(new Set(id).size).toBe(id.length);
    for (const p of PRESET_RIFLETTANZA) expect(p.riflettanza).toBeGreaterThanOrEqual(0);
    for (const s of SUPERFICI) expect(presetRiflettanzaPer(s).length).toBeGreaterThan(0);
  });

  it('il progetto nuovo usa i preset con fonte', () => {
    const { superfici } = base();
    expect(superfici.pareti.presetId).toBe('pittura-bianca');
    expect(superfici.soffitto.presetId).toBe('pittura-bianca');
    expect(superfici.pavimento.presetId).toBe('legno-chiaro');
    expect(superfici.pareti.riflettanza).toBe(0.8);
  });
});

describe('preset di stanza', () => {
  it('esiste un preset per ogni valore di PRESET_STANZA', () => {
    expect(PRESET_STANZE.map((p) => p.id).sort()).toEqual([...PRESET_STANZA].sort());
  });

  it.each(PRESET_STANZA)('%s: stanza valida, con tutto dentro le pareti', (id) => {
    const attuale = conGeo(base(), { citta: 'Torino', orientamentoNordDeg: 90 });
    const s = stanzaDaPreset(id, attuale, terra);
    expect(stanzaSchema.safeParse(s).success).toBe(true);
    expect(s.preset).toBe(id);
    expect(s.geo).toEqual(attuale.geo);
    for (const a of s.aperture) expect(limitaApertura(a, s)).toEqual(a);
    for (const a of s.arredi) expect(limitaArredo(a, s)).toEqual(a);
    expect(apertureSovrapposte(s)).toEqual([]);
    for (const sup of SUPERFICI) expect(s.superfici[sup].presetId).not.toBeNull();
    expect(s.lampada.xM).toBeGreaterThanOrEqual(terra.raggio);
    expect(s.lampada.xM).toBeLessThanOrEqual(s.larghezzaM - terra.raggio);
  });

  it('le aperture del preset hanno id diversi', () => {
    const s = stanzaDaPreset('corridoio', base(), terra);
    expect(new Set(s.aperture.map((a) => a.id)).size).toBe(4);
  });
});

describe('misure', () => {
  it('rimpicciolendo la stanza aperture, arredi e lampada restano dentro', () => {
    let s = stanzaDaPreset('soggiorno', base(), terra);
    s = conLampada(s, { xM: 4.8, yM: 3.8 }, terra);
    const piccola = conMisure(s, { larghezzaM: 2, profonditaM: 2, altezzaM: 2.2 }, terra);
    for (const a of piccola.aperture) expect(limitaApertura(a, piccola)).toEqual(a);
    for (const a of piccola.arredi) expect(limitaArredo(a, piccola)).toEqual(a);
    expect(piccola.lampada.xM).toBeLessThanOrEqual(2 - terra.raggio);
    expect(piccola.lampada.yM).toBeLessThanOrEqual(2 - terra.raggio);
  });

  it('i valori fuori dai limiti vengono portati ai limiti', () => {
    const s = conMisure(base(), { larghezzaM: 0.2, altezzaM: 99 }, terra);
    expect(s.larghezzaM).toBe(LIMITI_STANZA.larghezzaM.min);
    expect(s.altezzaM).toBe(LIMITI_STANZA.altezzaM.max);
    expect(s.profonditaM).toBe(base().profonditaM);
  });
});

describe('superfici', () => {
  it('un preset imposta colore e riflettanza', () => {
    const s = conSuperficie(base(), 'pavimento', { presetId: 'cotto' });
    expect(s.superfici.pavimento).toMatchObject({ riflettanza: 0.1, presetId: 'cotto' });
  });

  it('un preset di un’altra superficie o inesistente non cambia nulla', () => {
    const b = base();
    expect(conSuperficie(b, 'pavimento', { presetId: 'piastrelle-bianche' })).toBe(b);
    expect(conSuperficie(b, 'pareti', { presetId: 'nessuno' })).toBe(b);
  });

  it('riflettanza e colore a mano tolgono il preset', () => {
    const r = conSuperficie(base(), 'pareti', { riflettanza: 1.5 });
    expect(r.superfici.pareti).toMatchObject({ riflettanza: 1, presetId: null });
    const c = conSuperficie(base(), 'soffitto', { colore: '#AABBCC' });
    expect(c.superfici.soffitto).toMatchObject({ colore: '#aabbcc', presetId: null });
    expect(conSuperficie(base(), 'soffitto', { colore: 'rosso' }).superfici.soffitto.presetId).toBe(
      'pittura-bianca',
    );
  });

  it('hsvDaHex e hexDaHsv vanno e tornano', () => {
    for (const hex of ['#c9a77c', '#000000', '#ffffff', '#3366cc'])
      expect(hexDaHsv(hsvDaHex(hex))).toBe(hex);
  });
});

describe('aperture', () => {
  it('cambiando parete la posizione viene riportata dentro la nuova parete', () => {
    let s = conMisure(base(), { larghezzaM: 6, profonditaM: 2 }, terra);
    const a = { ...creaApertura('finestra', 'frontale', s), posizioneM: 4.5 };
    s = { ...s, aperture: [a] };
    const spostata = conApertura(s, a.id, { parete: 'sinistra' }).aperture[0];
    expect(spostata?.parete).toBe('sinistra');
    expect((spostata?.posizioneM ?? 0) + (spostata?.larghezzaM ?? 0)).toBeLessThanOrEqual(2);
  });

  it('l’oscurante si modifica a metà e «aperta» vale solo per le porte', () => {
    const f = creaApertura('finestra', 'posteriore', base());
    const p = creaApertura('porta', 'frontale', base());
    let s = { ...base(), aperture: [f, p] };
    s = conApertura(s, f.id, { oscurante: { tipo: 'tenda' }, aperta: true });
    s = conApertura(s, f.id, { oscurante: { apertura: -1 } });
    s = conApertura(s, p.id, { aperta: true, altezzaDalPavimentoM: 1 });
    expect(s.aperture[0]).toMatchObject({
      oscurante: { tipo: 'tenda', apertura: 0 },
      aperta: false,
    });
    expect(s.aperture[1]).toMatchObject({ aperta: true, altezzaDalPavimentoM: 0 });
  });

  it('limitiApertura segue la parete e l’altezza della stanza', () => {
    const s = base();
    const a = creaApertura('finestra', 'destra', s);
    const l = limitiApertura(a, s);
    expect(l.posizioneM.max).toBeCloseTo(s.profonditaM - a.larghezzaM, 10);
    expect(l.altezzaDalPavimentoM.max).toBeCloseTo(s.altezzaM - 0.05 - a.altezzaM, 10);
  });
});

describe('arredi e lampada', () => {
  it('spostare un tavolo sotto la lampada da tavolo ne alza la quota', () => {
    let s = conLampada(base(), { xM: 1, yM: 1 }, tavolo);
    const t = { ...creaArredo('tavolo', s), xM: 3, yM: 3 };
    s = { ...s, arredi: [t] };
    expect(s.lampada.zM).toBe(0);
    s = conArredo(s, t.id, { xM: 1, yM: 1 }, tavolo);
    expect(s.lampada.zM).toBeCloseTo(0.75, 10);
  });

  it('misure e rotazione dell’arredo restano nei limiti', () => {
    const t = creaArredo('blocco', base());
    const s = conArredo(
      { ...base(), arredi: [t] },
      t.id,
      { altezzaM: 0, rotazioneDeg: 400 },
      terra,
    );
    expect(s.arredi[0]).toMatchObject({
      altezzaM: LIMITI_STANZA.misuraArredoM.min,
      rotazioneDeg: LIMITI_STANZA.rotazioneDeg.max,
    });
  });

  it('la televisione sale sul mobile basso; la lampada si appoggia sul mobile, non sulla TV', () => {
    let s = conLampada(base(), { xM: 1, yM: 1 }, tavolo);
    const mobile = { ...creaArredo('mobile_basso', s), xM: 1, yM: 1 };
    const tv = { ...creaArredo('televisione', s), xM: 1, yM: 1 };
    s = conArredo({ ...s, arredi: [mobile, tv] }, tv.id, {}, tavolo);
    expect(quotaBaseArredo(tv, s)).toBeCloseTo(mobile.altezzaM, 10);
    expect(quotaBaseArredo(mobile, s)).toBe(0);
    expect(s.lampada.zM).toBeCloseTo(mobile.altezzaM, 10);
    // Spostata fuori dal mobile, la televisione torna sul pavimento.
    s = conArredo(s, tv.id, { xM: 3, yM: 3 }, tavolo);
    expect(quotaBaseArredo(s.arredi[1] as Arredo, s)).toBe(0);
  });

  it('sedie e poltrone: la lampada si appoggia sulla seduta', () => {
    for (const tipo of ['sedia', 'poltrona'] as const) {
      let s = conLampada(base(), { xM: 1, yM: 1 }, tavolo);
      const a = { ...creaArredo(tipo, s), xM: 1, yM: 1 };
      s = conArredo({ ...s, arredi: [a] }, a.id, {}, tavolo);
      expect(s.lampada.zM).toBeCloseTo(ALTEZZA_SEDUTA_M[tipo] ?? NaN, 10);
    }
  });

  it('le parti di ogni mobile restano dentro il suo ingombro', () => {
    for (const tipo of ARREDI) {
      const a = creaArredo(tipo, base());
      const parti = partiArredo(a);
      expect(parti.length).toBeGreaterThan(0);
      for (const { centro, misure } of parti) {
        const [x, y, z] = centro;
        const [l, h, p] = misure;
        expect(Math.abs(x) + l / 2).toBeLessThanOrEqual(a.larghezzaM / 2 + 1e-9);
        expect(y - h / 2).toBeGreaterThanOrEqual(-1e-9);
        expect(y + h / 2).toBeLessThanOrEqual(a.altezzaM + 1e-9);
        expect(Math.abs(z) + p / 2).toBeLessThanOrEqual(a.profonditaM / 2 + 1e-9);
      }
    }
    expect(partiArredo(creaArredo('poltrona', base())).length).toBeGreaterThan(1);
    expect(partiArredo(creaArredo('sedia', base())).length).toBeGreaterThan(1);
  });

  it('rotellina: 5° a scatto, e oltre 180° si prosegue da −180°', () => {
    expect(rotazioneDopoScatti(0, 1)).toBe(LIMITI_STANZA.rotazioneDeg.passo);
    expect(rotazioneDopoScatti(0, -3)).toBe(-3 * LIMITI_STANZA.rotazioneDeg.passo);
    expect(rotazioneDopoScatti(175, 1)).toBe(-180);
    expect(rotazioneDopoScatti(-180, -1)).toBe(175);
  });

  it('la lampada resta dentro le pareti e la sospensione sta al soffitto', () => {
    const s = conLampada(base(), { xM: -3, yM: 99, rotazioneDeg: 30 }, terra);
    expect(s.lampada).toEqual({ xM: 0.1, yM: 3.9, zM: 0, rotazioneDeg: 30 });
    const sosp = conLampada(base(), {}, { tipo: 'sospensione', raggio: 0.1 });
    expect(sosp.lampada.zM).toBe(base().altezzaM);
  });
});

describe('posizione geografica', () => {
  it('orientamento in [0, 360) e coordinate nei limiti', () => {
    expect(conGeo(base(), { orientamentoNordDeg: 360 }).geo.orientamentoNordDeg).toBe(0);
    expect(conGeo(base(), { orientamentoNordDeg: -90 }).geo.orientamentoNordDeg).toBe(270);
    const g = conGeo(base(), { latitudine: 100, longitudine: Number.NaN, citta: 'Bari' }).geo;
    expect(g).toMatchObject({ latitudine: 90, longitudine: null, citta: 'Bari' });
  });
});

describe('azioni sullo store', () => {
  beforeEach(() => useApp.getState().nuovoProgetto());

  const stanza = () => useApp.getState().progetto.stanza;

  it('applicaPreset e impostaMisure modificano il progetto', () => {
    applicaPreset('studio');
    expect(stanza()).toMatchObject({ preset: 'studio', larghezzaM: 3, profonditaM: 3 });
    expect(useApp.getState().statoSalvataggio).toBe('modificato');
    impostaMisure({ altezzaM: 3 });
    expect(stanza().altezzaM).toBe(3);
  });

  it('aggiungi, aggiorna e rimuovi aperture e arredi; superficie, lampada e geo', () => {
    aggiungiApertura('porta', 'sinistra');
    const id = stanza().aperture[0]?.id ?? '';
    aggiornaApertura(id, { larghezzaM: 0.9 });
    expect(stanza().aperture[0]?.larghezzaM).toBe(0.9);
    rimuoviApertura(id);
    expect(stanza().aperture).toEqual([]);

    aggiungiArredo('divano');
    expect(stanza().arredi[0]?.tipo).toBe('divano');
    rimuoviArredo(stanza().arredi[0]?.id ?? '');
    expect(stanza().arredi).toEqual([]);

    impostaSuperficie('pavimento', { presetId: 'legno-scuro' });
    expect(stanza().superfici.pavimento.riflettanza).toBe(0.1);
    spostaLampada({ xM: 1.5 });
    expect(stanza().lampada.xM).toBe(1.5);
    impostaGeo({ orientamentoNordDeg: 450 });
    expect(stanza().geo.orientamentoNordDeg).toBe(90);
  });
});
