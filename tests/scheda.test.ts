import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeAll, describe, expect, it } from 'vitest';
import {
  calcolaRisultatiProgetto,
  type RisultatiProgetto,
} from '../src/confronto/calcolaRisultati.ts';
import { FoglioScheda } from '../src/app/SchedaLampada.tsx';
import { LAMPADINE } from '../src/data/lampadine.ts';
import { fontePerId } from '../src/data/registroFonti.ts';
import { voceGlossario } from '../src/data/glossario.ts';
import { creaScheda, nomeLampadina, type Scheda } from '../src/export/scheda.ts';
import testi from '../src/i18n/it.json';
import { ESEMPI } from '../src/store/esempi.ts';
import { statoIniziale } from '../src/store/luce.ts';
import { creaProgettoPredefinito } from '../src/store/predefiniti.ts';
import type { Progetto } from '../src/store/schema.ts';
import { calcolatoriLocali, type CalcolatoriLocali } from './aiuti/calcolatoriLocali.ts';
import { limiteTempoMs } from './limiteTempo.ts';

/** Scheda riepilogativa (compito 7.4b): contenuto per i dieci esempi e per i casi particolari. */

let calcolatori: CalcolatoriLocali;
const pronti = new Map<string, RisultatiProgetto>();
const calcola = (p: Progetto) =>
  calcolaRisultatiProgetto(p, calcolatori, new AbortController().signal);

beforeAll(async () => {
  calcolatori = await calcolatoriLocali();
  for (const { id, progetto } of ESEMPI) pronti.set(id, await calcola(progetto));
}, limiteTempoMs(120_000));

function esempio(id: string): { p: Progetto; r: RisultatiProgetto; s: Scheda } {
  const p = ESEMPI.find((e) => e.id === id)?.progetto;
  const r = pronti.get(id);
  if (!p || !r) throw new Error(id);
  return { p, r, s: creaScheda(p, r) };
}

/** Tutti i testi della scheda. */
const testiDi = (s: Scheda): string[] =>
  JSON.stringify(s, (_, v: unknown) => v)
    .split('"')
    .filter(Boolean);

const comprare = (s: Scheda) => s.comprare.map((r) => r.testo).join('\n');

describe('impaginazione dei filamenti', () => {
  const html = (quanti: number) => {
    const { s } = esempio('cilindro-voronoi');
    const [f] = s.filamenti;
    if (!f) throw new Error('nessun filamento');
    const filamenti = Array.from({ length: quanti }, (_, i) => ({ ...f, nome: `Filo ${i}` }));
    return renderToStaticMarkup(
      createElement(FoglioScheda, { scheda: { ...s, filamenti }, immagine: null }),
    );
  };
  it('con molti colori l’elenco va a tutta larghezza, una volta sola', () => {
    expect(html(3)).not.toContain('scheda-filamenti--larga');
    expect(html(9)).toContain('scheda-filamenti--larga');
    for (const n of [3, 9]) expect(html(n).match(/class="scheda-filamenti/g)).toHaveLength(1);
  });
});

describe('scheda dei dieci esempi', () => {
  it.each(ESEMPI.map((e) => e.id))('%s: completa, senza segnaposto né numeri rotti', (id) => {
    const { p, r, s } = esempio(id);
    expect(s.nome).toBe(p.meta.nome);
    expect(s.motivoSenzaLuce).toBeNull();
    expect(s.inEvidenza).toHaveLength(4);
    for (const testo of testiDi(s)) expect(testo).not.toMatch(/NaN|undefined|Infinity|\{\w+\}/);
    // Un pezzo della scheda per ogni pezzo da stampare.
    const parti = r.anteprima.supporto?.parti ?? [];
    expect(s.pezzi.reduce((n, x) => n + x.quantita, 0)).toBe(
      (r.stampa.pezzi ?? 0) + parti.reduce((n, x) => n + x.quoteMontaggioMm.length, 0),
    );
    for (const f of s.filamenti) expect(f.quantita).toMatch(/\d g$/);
    // Fonti e termini del glossario esistono.
    const fonti = [...s.risultati, ...s.lampadina, ...s.comprare, ...s.filamenti].flatMap(
      (x) => x.sourceIds ?? [],
    );
    for (const fonte of fonti) expect(fontePerId(fonte), fonte).toBeTruthy();
    for (const [, termine] of JSON.stringify(s).matchAll(/\[\[([^|\]]+)/g))
      expect(voceGlossario(termine ?? ''), termine).toBeTruthy();
  });

  it('a filo: cavo con spina; sospensione: cavo e rosone; ricaricabile: nessun cavo', () => {
    const c = testi.scheda.comprare;
    expect(comprare(esempio('cilindro-voronoi').s)).toContain(c.cavo);
    expect(comprare(esempio('fiore-sospeso').s)).toContain('0,80 m e rosone');
    const batteria = comprare(esempio('stella-senza-fili').s);
    expect(batteria).not.toMatch(/Cavo|serracavo/);
    expect(batteria).toContain('regge soltanto la lampadina');
    expect(comprare(esempio('lumino-griglia').s)).toContain('Portalampada E14');
  });

  it('piantana: pezzi divisi, colla, sabbia e segmenti dello stelo', () => {
    const { s, r } = esempio('piantana-segmenti');
    expect(s.pezzi[0]).toEqual({
      nome: testi.scheda.pezzi.paralumeDiviso,
      quantita: r.stampa.pezzi,
    });
    expect(comprare(s)).toMatch(/Sabbia asciutta per la base, circa \d/);
    expect(comprare(s)).toContain(testi.scheda.comprare.colla);
    expect(s.misure.map((m) => m.etichetta)).toContain(testi.scheda.misure.stelo);
  });

  it('due colori: grammi e costo per filamento, come nel pannello dei risultati', () => {
    const { p, r } = esempio('clessidra-onde');
    const costi = { ...p.simulazione.costi, prezzoFilamentoEuroKg: 25, prezzoEnergiaEuroKwh: 0.3 };
    const s = creaScheda({ ...p, simulazione: { ...p.simulazione, costi } }, r);
    const perFilamento = r.paralume.filamento?.perFilamento ?? [];
    expect(perFilamento).toHaveLength(2);
    perFilamento.forEach((f, i) => {
      const euro = (((f.grammi ?? 0) / 1000) * 25).toFixed(2).replace('.', ',');
      expect(s.filamenti[i]?.quantita).toBe(`${Math.round(f.grammi ?? 0)} g · ${euro} €`);
    });
    expect(s.filamenti[2]?.quantita).toMatch(/^fino a /);
    expect(s.noteFilamenti[0]).toContain('AMS');
    expect(s.risultati.at(-1)?.valore).toContain('€');
  });

  it('cambio manuale: le quote dei cambi al posto del sistema', () => {
    const { p, r } = esempio('clessidra-onde');
    const s = creaScheda(
      { ...p, export: { ...p.export, sistemaMultimateriale: 'manuale-a-quota' } },
      r,
    );
    expect(s.noteFilamenti[0]).toMatch(/dal piatto: a \d+(,\d+)? mm /);
  });
});

describe('casi particolari', () => {
  it('senza lampadina né filamento: la scheda c’è e dice cosa manca', async () => {
    const nuovo = creaProgettoPredefinito('Nuova');
    const p: Progetto = {
      ...nuovo,
      lampadina: { ...nuovo.lampadina, bulbId: null },
      materiale: { ...nuovo.materiale, filamentId: null },
    };
    const s = creaScheda(p, await calcola(p));
    expect(s.inEvidenza).toEqual([]);
    expect(s.motivoSenzaLuce).toBe(testi.passoSimulazione.risultati.luce.motivi.lampadina);
    expect(s.lampadina[0]?.valore).toBe(testi.scheda.lampadina.daScegliere);
    expect(s.filamenti[0]).toMatchObject({
      nome: testi.scheda.filamenti.daScegliere,
      quantita: '',
    });
  });

  it('power bank e tubo commerciale: l’elenco della guida e la misura del taglio', async () => {
    const nuovo = creaProgettoPredefinito('Batteria');
    const luce = LAMPADINE.find((l) => l.alimentazione?.tipo === 'usb_5V');
    if (!luce) throw new Error('nessuna luce USB');
    const p: Progetto = {
      ...nuovo,
      lampada: {
        ...nuovo.lampada,
        tipo: 'piantana',
        piantana: { ...nuovo.lampada.piantana, stelo: 'tubo_commerciale' },
        alimentazione: {
          tipo: 'power_bank',
          misureMm: { l: 90, w: 60, h: 20 },
          massaG: 180,
          energia: 5000,
        },
      },
      lampadina: { ...nuovo.lampadina, ...statoIniziale(luce) },
      paralume: {
        ...nuovo.paralume,
        attacco: { ...nuovo.paralume.attacco, tipo: 'LED_STRIP' },
      },
    };
    const testo = comprare(creaScheda(p, await calcola(p)));
    expect(testo).toContain(luce.model);
    expect(testo).toMatch(/90 × 60 × 20/);
    expect(testo).toMatch(/Tubo da ⌀ \d+ mm, tagliato a \d+ mm/);
    expect(testo).not.toContain(testi.scheda.comprare.cavo);
  });

  it('di giorno: i lux compaiono solo con una finestra, il luogo e il sole alto', async () => {
    const p = creaProgettoPredefinito('Giorno'); // stanza senza finestre, ore 21
    const geo = { citta: 'Roma', latitudine: 41.9, longitudine: 12.5, orientamentoNordDeg: 0 };
    const alle = (ore: number): Progetto => ({
      ...p,
      stanza: {
        ...p.stanza,
        geo,
        aperture: [
          {
            id: 'f1',
            tipo: 'finestra',
            parete: 'frontale',
            posizioneM: 1,
            larghezzaM: 1.2,
            altezzaM: 1.4,
            altezzaDalPavimentoM: 0.9,
            vetro: 'doppio',
            oscurante: { tipo: 'nessuno', apertura: 1 },
            aperta: false,
          },
        ],
      },
      simulazione: { ...p.simulazione, minutiDelGiorno: ore * 60 },
    });
    const diGiorno = (s: Scheda) => s.risultati.find((x) => x.etichetta.startsWith('Di giorno'));
    expect(diGiorno(creaScheda(p, await calcola(p)))).toBeUndefined();
    expect(diGiorno(creaScheda(alle(23), await calcola(alle(23))))).toBeUndefined();
    expect(diGiorno(creaScheda(alle(12), await calcola(alle(12))))?.valore).toMatch(/\d lx/);
  });

  it('la marca non si ripete nel nome della lampadina', () => {
    expect(nomeLampadina({ brand: 'Philips Hue', model: 'Hue White' })).toBe('Philips Hue White');
    expect(nomeLampadina({ brand: 'IKEA', model: 'Solhetta' })).toBe('IKEA Solhetta');
    expect(nomeLampadina({ brand: 'IKEA', model: 'IKEA Solhetta' })).toBe('IKEA Solhetta');
  });
});
