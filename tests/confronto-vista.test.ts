// IndexedDB finto in memoria per Node: va importato prima dei moduli che usano idb-keyval.
import 'fake-indexeddb/auto';
import { createStore, set } from 'idb-keyval';
import { beforeEach, describe, expect, it } from 'vitest';
import { leggiRotta } from '../src/app/rotte.ts';
import {
  candidatiB,
  decimaliPer,
  etichettaRisultato,
  testoCambiamento,
  testoDifferenza,
  testoParametro,
  testoValoreRisultato,
} from '../src/app/valoriConfronto.ts';
import type { DifferenzaParametro, DifferenzaRisultato } from '../src/confronto/differenze.ts';
import { differenzeParametri } from '../src/confronto/differenze.ts';
import { FILAMENTI } from '../src/data/filamenti.ts';
import { LAMPADINE } from '../src/data/lampadine.ts';
import testi from '../src/i18n/it.json';
import { elencaProgetti, eliminaProgetto, salvaProgetto } from '../src/store/archivio.ts';
import { creaVarianteB } from '../src/store/confronto.ts';
import { creaProgettoPredefinito } from '../src/store/predefiniti.ts';
import type { RiepilogoProgetto } from '../src/store/archivio.ts';

/** Compito 8.3b: testi della vista del confronto, scelta di B, rotta e archivio. */

const v = testi.confronto.vista;

function riga(campi: Partial<DifferenzaRisultato>): DifferenzaRisultato {
  return {
    id: 'notte.pavimento',
    filamentId: null,
    gruppo: 'notte',
    etichetta: 'x',
    unita: 'lx',
    a: 100,
    b: 120,
    differenza: 20,
    percentuale: 20,
    verso: 'meglio',
    identici: false,
    ...campi,
  };
}

describe('rotta del confronto', () => {
  it('#confronto apre la vista', () => {
    expect(leggiRotta('#confronto')).toEqual({ pagina: 'confronto' });
  });
});

describe('valori dei risultati', () => {
  it('decimali secondo la grandezza', () => {
    expect([decimaliPer(1234.5), decimaliPer(12.34), decimaliPer(0.873), decimaliPer(806)]).toEqual(
      [0, 1, 2, 0],
    );
  });

  it('numeri con unità, categorie a parole, colori in maiuscolo', () => {
    expect(testoValoreRisultato(riga({}), 23.7)).toBe('23,7 lx');
    expect(testoValoreRisultato(riga({ unita: '%' }), 35.1)).toBe('35,1%');
    expect(testoValoreRisultato(riga({ unita: null }), 'stabile')).toBe(
      testi.confronto.valoriCategorie.stabile,
    );
    expect(testoValoreRisultato(riga({ unita: null }), '#ffd078')).toBe('#FFD078');
    expect(testoValoreRisultato(riga({}), null)).toBeNull();
  });

  it('differenza con segno e percentuale; niente per valori identici o categorie', () => {
    expect(testoDifferenza(riga({}))).toBe('+20 lx (+20%)');
    expect(testoDifferenza(riga({ a: 661, b: 523, differenza: -138, percentuale: -20.9 }))).toBe(
      '−138 lx (−21%)',
    );
    // Le percentuali (luce persa) non ripetono una percentuale della percentuale.
    expect(testoDifferenza(riga({ unita: '%', differenza: 17.1, percentuale: 95 }))).toBe('+17,1%');
    expect(
      testoDifferenza(riga({ a: 0, b: 0, differenza: 0, percentuale: 0, identici: true })),
    ).toBe(null);
    expect(testoDifferenza(riga({ differenza: null, percentuale: null }))).toBeNull();
  });

  it('le righe per filamento prendono il nome del filamento', () => {
    const p = creaProgettoPredefinito('A');
    const f = FILAMENTI[0];
    if (!f) throw new Error('database dei filamenti vuoto');
    const r = riga({
      id: 'costi.grammiFilamento',
      filamentId: f.id,
      etichetta: testi.confronto.grandezze['costi.grammiFilamento'],
    });
    expect(etichettaRisultato(r, p.materiale, p.materiale)).toContain(f.colorName);
  });
});

describe('valori dei parametri («Cosa cambia»)', () => {
  const d = (percorso: string, unita: string | null = null): DifferenzaParametro => ({
    percorso,
    sezione: percorso.split('.')[0] ?? percorso,
    etichetta: percorso,
    unita,
    a: null,
    b: null,
  });
  const p = creaProgettoPredefinito('A');

  it('booleani, ore, unità, scelte con le etichette degli step', () => {
    expect(testoParametro(d('lampadina.acceso'), true, p)).toBe(v.valori.si);
    expect(testoParametro(d('simulazione.minutiDelGiorno'), 9 * 60 + 5, p)).toBe('9:05');
    expect(testoParametro(d('paralume.altezzaMm', 'mm'), 220, p)).toBe('220 mm');
    expect(testoParametro(d('lampada.tipo'), 'sospensione', p)).toBe(
      testi.anteprima.tipi.sospensione,
    );
    expect(testoParametro(d('lampada.tipo'), 'sconosciuto', p)).toBe('sconosciuto');
    expect(testoParametro(d('lampadina.bulbId'), null, p)).toBe(v.valori.nessuno);
  });

  it('lampadina e filamento per nome, elenchi per numero, immagini senza contenuto', () => {
    const l = LAMPADINE[0];
    const f = FILAMENTI[0];
    if (!l || !f) throw new Error('database vuoto');
    expect(testoParametro(d('lampadina.bulbId'), l.id, p)).toBe(`${l.brand} ${l.model}`);
    expect(testoParametro(d('materiale.filamentId'), f.id, p)).toContain(f.colorName);
    expect(
      testoParametro(d('stanza.aperture'), { tipo: 'elenco', elementi: 3, valore: [] }, p),
    ).toBe('3 elementi');
    expect(
      testoParametro(d('stanza.aperture'), { tipo: 'elenco', elementi: 1, valore: [] }, p),
    ).toBe(v.valori.elemento);
    const immagini: DifferenzaParametro = {
      ...d('paralume.pattern.immagineDataUrl'),
      a: { tipo: 'immagine', impronta: 'a' },
      b: { tipo: 'immagine', impronta: 'b' },
    };
    expect(testoCambiamento(immagini, p, p)).toBe(v.valori.immagineDiversa);
  });

  it('una riga reale: cambia solo il filamento', () => {
    const [f1, f2] = FILAMENTI;
    if (!f1 || !f2) throw new Error('database dei filamenti troppo piccolo');
    const a = creaProgettoPredefinito('A');
    a.materiale.filamentId = f1.id;
    const b = creaVarianteB(a);
    b.materiale.filamentId = f2.id;
    const differenze = differenzeParametri(a, b);
    expect(differenze.map((x) => x.percorso)).toEqual(['materiale.filamentId']);
    const [solo] = differenze;
    if (!solo) throw new Error('differenza mancante');
    expect(testoCambiamento(solo, a, b)).toBe(
      `${testoParametro(solo, f1.id, a)} → ${testoParametro(solo, f2.id, b)}`,
    );
  });
});

describe('scelta di B', () => {
  const voce = (id: string, varianteDi: string | null): RiepilogoProgetto => ({
    id,
    nome: id,
    modificatoIl: '2026-12-13T00:00:00Z',
    apribile: true,
    varianteDi,
  });

  it('senza A e senza i non apribili, prima le varianti di A', () => {
    const elenco: RiepilogoProgetto[] = [
      voce('x', null),
      voce('a', null),
      voce('b1', 'a'),
      voce('y', 'z'),
      {
        id: 'rotto',
        nome: 'rotto',
        modificatoIl: null,
        apribile: false,
        motivo: 'dati_non_validi',
      },
      voce('b2', 'a'),
    ];
    const { varianti, altri } = candidatiB(elenco, 'a');
    expect(varianti.map((p) => p.id)).toEqual(['b1', 'b2']);
    expect(altri.map((p) => p.id)).toEqual(['x', 'y']);
  });

  describe('archivio', () => {
    beforeEach(async () => {
      for (const p of await elencaProgetti()) await eliminaProgetto(p.id);
    });

    it("l'elenco dice di chi è variante un progetto (salvato ora o letto dall'archivio)", async () => {
      const a = creaProgettoPredefinito('A');
      const b = creaVarianteB(a);
      await salvaProgetto(a);
      await salvaProgetto(b);
      // Una variante scritta da un'altra scheda: si legge validandola, senza la cache.
      const c = creaVarianteB(a);
      await set(c.meta.id, c, createStore('lampalux-progetti', 'progetti'));
      const elenco = await elencaProgetti();
      const di = (id: string) => elenco.find((x) => x.id === id);
      expect(di(a.meta.id)).toMatchObject({ varianteDi: null });
      expect(di(b.meta.id)).toMatchObject({ varianteDi: a.meta.id });
      expect(di(c.meta.id)).toMatchObject({ varianteDi: a.meta.id });
    });
  });
});
