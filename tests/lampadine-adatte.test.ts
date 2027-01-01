import { describe, expect, it } from 'vitest';
import { LAMPADINE } from '../src/data/lampadine.ts';
import { filamentiProgetto } from '../src/export/3mf/index.ts';
import { guidaStampa } from '../src/export/3mf/guida.ts';
import type { PareteFisica } from '../src/geometry/tipi.ts';
import { lampadineAdatte } from '../src/steps/lampadineAdatte.ts';
import { regolazioni, scegliCct, scegliColore, statoIniziale } from '../src/store/luce.ts';
import { creaProgettoPredefinito } from '../src/store/predefiniti.ts';

/** Parete quadrata a distanza `r` dall'asse, alta 200 mm. */
function parete(r: number): PareteFisica {
  const angoli = [
    [r, -r],
    [r, r],
    [-r, r],
    [-r, -r],
  ] as const;
  const posizioni = angoli.flatMap(([x, y], i) => {
    const [u, v] = angoli[(i + 1) % 4] ?? [0, 0];
    return [x, y, 0, u, v, 0, u, v, 200, x, y, 0, u, v, 200, x, y, 200];
  });
  return {
    posizioni: Float64Array.from(posizioni),
    aperti: new Uint8Array(8),
    spessoriMm: new Float64Array(8).fill(1),
  };
}

const progetto = () => {
  const p = creaProgettoPredefinito('Prova');
  p.lampada.tipo = 'tavolo';
  p.paralume.altezzaMm = 200;
  return p;
};
const cerca = (r: number, p = progetto()) =>
  lampadineAdatte(LAMPADINE, p, { pareteFisica: parete(r) });

describe('lampadine adatte alla forma', () => {
  it('in un paralume largo: attacco giusto, spazio libero, dalla più luminosa', () => {
    const { adatte } = cerca(80);
    expect(adatte.length).toBeGreaterThan(1);
    for (const { lampadina, misura } of adatte) {
      expect(lampadina.base).toBe('E27');
      expect(misura?.vicino?.distanzaMm).toBeGreaterThanOrEqual(29.9);
    }
    const lumen = adatte.map((a) => a.lampadina.lumen);
    expect(lumen).toEqual([...lumen].sort((a, b) => b - a));
  });

  it('in un paralume stretto nessuna ci sta: prima quelle che lasciano più spazio', () => {
    const { adatte, strette } = cerca(40);
    expect(adatte).toEqual([]);
    const distanze = strette
      .filter((s) => !s.misura?.senzaPosto)
      .map((s) => s.misura?.vicino?.distanzaMm ?? 0);
    expect(distanze.length).toBeGreaterThan(1);
    expect(distanze).toEqual([...distanze].sort((a, b) => b - a));
  });

  it('a batteria restano solo le luci che ci funzionano', () => {
    const p = progetto();
    p.lampada.alimentazione = { tipo: 'lampadina_ricaricabile' };
    const { adatte, strette } = cerca(80, p);
    for (const { lampadina } of [...adatte, ...strette])
      expect(lampadina.ricaricabile).not.toBeNull();
  });
});

describe('colore della luce', () => {
  const lampadina = LAMPADINE.find((l) => l.control === 'rgbcct');
  if (!lampadina) throw new Error('manca una RGBCCT');
  const bianca = statoIniziale(lampadina);

  it('un colore scelto sulla ruota si vede subito, la luminosità non lo tocca', () => {
    expect(bianca.bianco).toBe(1);
    expect(scegliColore(bianca, 120, 1, 1)).toMatchObject({ bianco: 0, colore: { h: 120, s: 1 } });
    expect(scegliColore(bianca, 0, 0, 0.5)).not.toHaveProperty('bianco');
  });

  it('cambiare la temperatura fa tornare il bianco solo se non c’era', () => {
    const r = regolazioni(lampadina.control);
    expect(scegliCct({ ...bianca, bianco: 0 }, r, 3000)).toEqual({ cctK: 3000, bianco: 1 });
    expect(scegliCct({ ...bianca, bianco: 0.3 }, r, 3000)).toEqual({ cctK: 3000 });
  });
});

it('le istruzioni dello step 7 non hanno sezioni vuote', () => {
  const p = progetto();
  const filamenti = filamentiProgetto(p, [{ tipo: 'base' }]);
  const guida = guidaStampa({
    progetto: p,
    modo: 'uno',
    filamenti,
    piatti: [],
    lunghezzaTuboMm: null,
    capovolta: false,
    diviso: false,
    diffusoreStampato: false,
    vani: { powerBank: false, sabbia: false },
  });
  expect(filamenti).toHaveLength(1);
  for (const s of guida.sezioni) expect(s.righe.length, s.titolo ?? '').toBeGreaterThan(0);
});
