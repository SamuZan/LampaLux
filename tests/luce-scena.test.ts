import { describe, expect, it } from 'vitest';
import { LAMPADINE } from '../src/data/lampadine.ts';
import {
  aloneLampadina,
  coloreBagliore,
  COLORE_PREDEFINITO,
  FATTORE_MASSIMO,
  LUMEN_RIFERIMENTO,
  lampadinaScelta,
  luceScena,
} from '../src/render/luceLampadina.ts';
import { ambienteScena } from '../src/render/ambienteScena.ts';
import { profiloLampadina } from '../src/render/profiloLampadina.ts';
import { statoIniziale } from '../src/store/luce.ts';
import { creaProgettoPredefinito } from '../src/store/predefiniti.ts';

/** Luce della lampadina nella scena 3D e modello indicativo (src/render/luceLampadina.ts). */

const trova = (filtro: (l: (typeof LAMPADINE)[number]) => boolean) => {
  const l = LAMPADINE.find(filtro);
  if (!l) throw new Error('lampadina di prova mancante');
  return l;
};

/** Canali «#rrggbb» → [r, g, b] 0–255. */
const canali = (hex: string): [number, number, number] => [
  parseInt(hex.slice(1, 3), 16),
  parseInt(hex.slice(3, 5), 16),
  parseInt(hex.slice(5, 7), 16),
];

describe('luce nella scena', () => {
  const rgbcct = trova((l) => l.control === 'rgbcct' && l.cctRangeK !== null);

  it('trova la lampadina scelta nel progetto', () => {
    const p = creaProgettoPredefinito('Prova');
    p.lampadina.bulbId = null;
    expect(lampadinaScelta(p.lampadina)).toBeNull();
    expect(lampadinaScelta({ ...p.lampadina, ...statoIniziale(rgbcct) })?.id).toBe(rgbcct.id);
  });

  it('senza lampadina usa la tinta predefinita', () => {
    const p = creaProgettoPredefinito('Prova');
    expect(luceScena(null, p.lampadina)).toEqual({ colore: COLORE_PREDEFINITO, fattore: 1 });
  });

  it('la temperatura di colore cambia la tinta: calda più rossa, fredda più blu', () => {
    const [min, max] = rgbcct.cctRangeK ?? [0, 0];
    const calda = canali(luceScena(rgbcct, { ...statoIniziale(rgbcct), cctK: min }).colore);
    const fredda = canali(luceScena(rgbcct, { ...statoIniziale(rgbcct), cctK: max }).colore);
    expect(calda[2]).toBeLessThan(fredda[2]);
    expect(calda[0]).toBeGreaterThanOrEqual(fredda[0]);
  });

  it('un colore saturo dà la sua tinta', () => {
    const stato = { ...statoIniziale(rgbcct), colore: { h: 240, s: 1, v: 1 }, bianco: 0 };
    const [r, g, b] = canali(luceScena(rgbcct, stato).colore);
    expect(b).toBeGreaterThan(200);
    expect(r).toBeLessThan(80);
    expect(g).toBeLessThan(80);
  });

  it("l'intensità segue i lumen stimati, entro il limite", () => {
    const pieno = luceScena(rgbcct, statoIniziale(rgbcct)).fattore;
    expect(pieno).toBeCloseTo(Math.min(FATTORE_MASSIMO, rgbcct.lumen / LUMEN_RIFERIMENTO));
    const meta = luceScena(rgbcct, { ...statoIniziale(rgbcct), intensita: 0.5 }).fattore;
    expect(meta).toBeCloseTo(pieno / 2);
    expect(luceScena(rgbcct, { ...statoIniziale(rgbcct), acceso: false }).fattore).toBe(0);
  });
});

describe('modello indicativo della lampadina', () => {
  it('ha una forma per ogni lampadina del database tranne le strisce', () => {
    for (const l of LAMPADINE) {
      const profilo = profiloLampadina(l);
      if (l.base === 'LED_STRIP') {
        expect(profilo).toBeNull();
        continue;
      }
      expect(profilo, l.id).not.toBeNull();
      if (!profilo || !l.sizeMm || l.sizeMm.h === null) continue;
      const punti = [...profilo.attacco, ...profilo.vetro];
      // Dentro l'ingombro dichiarato e alto quanto la lampadina.
      expect(Math.max(...punti.map(([r]) => r))).toBeLessThanOrEqual(l.sizeMm.d / 2 + 1e-9);
      expect(Math.min(...punti.map(([, y]) => y))).toBeGreaterThanOrEqual(0);
      expect(Math.max(...punti.map(([, y]) => y))).toBeCloseTo(l.sizeMm.h);
      // Il vetro si chiude sull'asse in cima.
      const ultimo = profilo.vetro[profilo.vetro.length - 1];
      expect(ultimo?.[0]).toBeCloseTo(0);
      expect(ultimo?.[1]).toBeCloseTo(l.sizeMm.h);
    }
  });

  it('forme per attacco e nessuna misura inventata', () => {
    const forma = (base: (typeof LAMPADINE)[number]['base']) =>
      profiloLampadina(trova((l) => l.base === base))?.forma;
    expect(forma('E27')).toBe('goccia');
    expect(forma('E14')).toBe('candela');
    expect(forma('GU10')).toBe('faretto');
    expect(forma('G9')).toBe('capsula');
    expect(forma('MODULO_LED')).toBe('disco');
    expect(profiloLampadina({ base: 'E27', sizeMm: null })).toBeNull();
  });
});

describe('ambiente della scena secondo il tema', () => {
  it('col tema chiaro la scena è più luminosa che di notte, anche a lampada accesa', () => {
    for (const vista of ['lampada', 'stanza'] as const) {
      const giorno = ambienteScena('light', vista, true);
      const notte = ambienteScena('dark', vista, true);
      expect(giorno.ambiente.intensita).toBeGreaterThan(notte.ambiente.intensita);
      expect(giorno.griglia).not.toEqual(notte.griglia);
    }
  });

  it('di notte, a lampada spenta, la luna illumina di più (come prima)', () => {
    expect(ambienteScena('dark', 'stanza', false).ambiente.intensita).toBeGreaterThan(
      ambienteScena('dark', 'stanza', true).ambiente.intensita,
    );
  });
});

describe('tinta della plastica accesa e dell’alone', () => {
  it('schiarisce le luci bianche e lascia saturi i colori', () => {
    expect(coloreBagliore('#ff0000')).toBe('#ff0000');
    expect(coloreBagliore('#ffffff')).toBe('#ffffff');
    expect(coloreBagliore('#ffb46b')).toBe('#ffd2a6');
  });

  it('l’alone è il colore della lampadina scelta', () => {
    const { lampadina } = creaProgettoPredefinito('Prova');
    const calda = Number(aloneLampadina({ ...lampadina, bulbId: null }).split(' ')[2]);
    expect(calda).toBe(66);
    expect(aloneLampadina(lampadina)).not.toBe(aloneLampadina({ ...lampadina, bulbId: null }));
  });
});
