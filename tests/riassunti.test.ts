import { describe, expect, it } from 'vitest';
import { LAMPADINE } from '../src/data/lampadine.ts';
import {
  nomeStampante,
  riassuntoAperture,
  riassuntoAttacco,
  riassuntoBase,
  riassuntoDecorazioni,
  riassuntoDiffusore,
  riassuntoLuce,
  riassuntoLuogo,
  riassuntoMisure,
  riassuntoParete,
  riassuntoStampante,
  riassuntoStanza,
} from '../src/steps/riassunti.ts';
import { creaProgettoPredefinito } from '../src/store/predefiniti.ts';

const nuovo = () => creaProgettoPredefinito('Prova');

describe('valori accanto ai titoli delle sezioni', () => {
  it('stampante: la marca non si ripete', () => {
    expect(nomeStampante({ marca: 'Bambu Lab', modello: 'A1' })).toBe('Bambu Lab A1');
    expect(nomeStampante({ marca: 'Prusa Research', modello: 'Original Prusa MK4S' })).toBe(
      'Original Prusa MK4S',
    );
    expect(riassuntoStampante('personalizzata')).not.toBe('');
  });

  it('base: diametro se è tonda, altrimenti larga e alta; da terra solo l’altezza', () => {
    const { lampada } = nuovo();
    lampada.tipo = 'tavolo';
    lampada.base.modo = 'standard';
    lampada.base.forma = 'rotonda';
    lampada.base.diametroMm = 180;
    expect(riassuntoBase(lampada)).toMatch(/^⌀ 180 × \d+ mm$/);
    lampada.base.forma = 'quadrata';
    expect(riassuntoBase(lampada)).toMatch(/^larga 180, alta \d+ mm$/);
    lampada.tipo = 'terra';
    expect(riassuntoBase(lampada)).toMatch(/^alta \d+ mm$/);
  });

  it('forma: misure, decorazioni attive, parete, attacco e diffusore', () => {
    const { paralume: p } = nuovo();
    Object.assign(p, { diametroMm: 150, altezzaMm: 200, modificatori: [] });
    expect(riassuntoMisure(p)).toBe('⌀ 150 × 200 mm');
    expect(riassuntoDecorazioni(p)).toBe('Nessuna');
    p.parete.spessoreMm = 1.6;
    p.parete.rilievo.attivo = false;
    expect(riassuntoParete(p)).toBe('1,6 mm');
    p.parete.rilievo.attivo = true;
    expect(riassuntoParete(p)).toBe('1,6 mm, con rilievo');
    p.attacco.integrato = true;
    p.attacco.tipo = 'E27';
    expect(riassuntoAttacco(p)).toBe('E27');
    p.attacco.integrato = false;
    expect(riassuntoAttacco(p)).toBe('Nessuno');
    p.diffusore.attivo = true;
    expect(riassuntoDiffusore(p)).toBe('Sì');
  });

  it('luce: niente senza lampadina, lumen e kelvin con una lampadina bianca', () => {
    const { lampadina } = nuovo();
    expect(riassuntoLuce({ ...lampadina, bulbId: null })).toBeUndefined();
    const fissa = LAMPADINE.find((l) => l.control === 'fixed' && l.cctK && l.lumen);
    expect(riassuntoLuce({ ...lampadina, bulbId: fissa?.id ?? '' })).toMatch(/ lm, [\d.]+ K$/);
  });

  it('stanza: solo i decimali che servono; aperture al singolare e al plurale; luogo', () => {
    const { stanza } = nuovo();
    Object.assign(stanza, { larghezzaM: 4, profonditaM: 3.55, altezzaM: 2.7, aperture: [] });
    expect(riassuntoStanza(stanza)).toBe('4 × 3,55 × 2,7 m');
    expect(riassuntoAperture(stanza)).toBe('Nessuna');
    const conTipi = (...tipi: ('finestra' | 'porta')[]) =>
      riassuntoAperture({
        ...stanza,
        aperture: tipi.map((tipo) => ({ tipo })) as typeof stanza.aperture,
      });
    expect(conTipi('finestra')).toBe('1 finestra');
    expect(conTipi('finestra', 'finestra', 'porta')).toBe('2 finestre, 1 porta');
    const geo = { ...stanza.geo, citta: '', latitudine: null, longitudine: null };
    expect(riassuntoLuogo({ geo })).toBe('Da indicare');
    expect(riassuntoLuogo({ geo: { ...geo, latitudine: 45, longitudine: 9 } })).toBe('Indicato');
    expect(riassuntoLuogo({ geo: { ...geo, citta: 'Torino' } })).toBe('Torino');
  });
});
