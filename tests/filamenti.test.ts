import { describe, expect, it } from 'vitest';
import {
  caricaFilamenti,
  FILAMENTI,
  filamentoSchema,
  LIMPIDEZZE,
  riflettanzaPerCalcolo,
  tdPerCalcolo,
  type Filamento,
} from '../src/data/filamenti.ts';
import type { MaterialePersonale } from '../src/data/materialePersonale.ts';
import registro from '../src/data/sources.json';
import { COLORE_PARALUME_PREDEFINITO, coloreParalume } from '../src/render/coloreParalume.ts';
import {
  DEFINIZIONE_FILAMENTI,
  elencoFilamentiVisibile,
  ORDINE_FILTRI_FILAMENTI,
} from '../src/steps/filtriFilamenti.ts';
import {
  filtraScelte,
  opzioniScelta,
  QUALSIASI,
  scegli,
  scelteVuote,
} from '../src/steps/filtriProgressivi.ts';
import { creaProgettoPredefinito } from '../src/store/predefiniti.ts';
import { quotaLumenPerBanda } from '../src/physics/colore.ts';
import { INDICE_RIFRAZIONE_PLA, SOGLIA_TRASMISSIONE_TD } from '../src/physics/constants.ts';
import {
  alphaDaTd,
  formaBandeDaHex,
  leggiHex,
  riflettanzaDaHex,
} from '../src/physics/filamento.ts';
import { bilancioParete } from '../src/physics/parete.ts';
import { bandeUniformi, N_CAMPIONI, type Bande } from '../src/physics/spettro.ts';

/** Database dei filamenti (src/data/filaments) e conversione TD → α (docs/fisica.md). */

const valido: Filamento = {
  id: 'prova-pla-rosso',
  brand: 'Prova',
  line: 'PLA',
  type: 'PLA',
  clarity: 'opaque',
  colorName: 'Rosso',
  hex: '#C12E1F',
  td: 3,
  alphaPerMm: null,
  tgC: 60,
  vicatC: 57,
  densityGcm3: 1.24,
  sourceIds: ['scheda-prova'],
  verified: true,
  checkedOn: '2026-11-03',
};

const errori = (voce: Partial<Filamento>) =>
  filamentoSchema.safeParse({ ...valido, ...voce }).error?.issues.map((i) => i.path.join('.')) ??
  [];

const n = INDICE_RIFRAZIONE_PLA;
const QUOTE = quotaLumenPerBanda(new Array<number>(N_CAMPIONI).fill(1));
/** Materiale che non diffonde (Beer-Lambert). */
const NESSUNA = bandeUniformi(0);
/** Trasmissione luminosa (spettro piatto) di una lastra spessa d, a incidenza normale. */
const trasmissioneLuminosa = (alpha: Bande, d: number, rInf: Bande = NESSUNA) =>
  alpha.reduce(
    (s, a, i) => s + (QUOTE[i] ?? 0) * bilancioParete(n, a, d, 0, rInf[i] ?? 0).trasmessa,
    0,
  );
/** Le due varianti di ogni colore: senza diffusione e coprente (R∞ dal colore). */
const varianti = (hex: string): Bande[] => [NESSUNA, riflettanzaDaHex(hex)];

describe('schema dei filamenti', () => {
  it('accetta una voce completa', () => {
    expect(errori({})).toEqual([]);
  });

  it('rifiuta HEX, TD, α e tipo non validi', () => {
    expect(errori({ hex: '#c12e1f' })).toEqual(['hex']);
    expect(errori({ hex: 'C12E1F' })).toEqual(['hex']);
    expect(errori({ td: 0 })).toEqual(['td']);
    expect(errori({ td: 120 })).toEqual(['td']);
    expect(errori({ alphaPerMm: [1, 2, 3] })).toEqual(['alphaPerMm']);
    expect(errori({ type: 'ABS' as Filamento['type'] })).toEqual(['type']);
    expect(errori({ sourceIds: [] })).toEqual(['sourceIds']);
  });

  it('segnala gli id ripetuti tra file diversi', () => {
    const file = (id: string) => ({ descrizione: '', filamenti: [{ ...valido, id }] });
    expect(() => caricaFilamenti({ 'a.json': file('x'), 'b.json': file('x') })).toThrow(
      /già usato/,
    );
  });
});

describe('contenuto del database', () => {
  it('ha le marche raccolte e ogni voce valida', () => {
    const marche = new Set(FILAMENTI.map((f) => f.brand));
    expect([...marche].sort()).toEqual(['Bambu Lab', 'Elegoo', 'Polymaker', 'Prusament', 'eSun']);
    expect(FILAMENTI.length).toBeGreaterThan(150);
  });

  it('ogni fonte citata è una fonte della categoria filamenti', () => {
    const categoria = new Map(registro.fonti.map((f) => [f.id, f.categoria]));
    for (const f of FILAMENTI)
      for (const id of f.sourceIds) expect(categoria.get(id), `${f.id} → ${id}`).toBe('filamenti');
  });

  it('valori fisici plausibili: Vicat e Tg nell’intervallo dei termoplastici da stampa', () => {
    for (const f of FILAMENTI) {
      if (f.tgC !== null) expect(f.tgC).toBeGreaterThanOrEqual(50);
      if (f.vicatC !== null) expect(f.vicatC).toBeGreaterThanOrEqual(50);
    }
  });

  it('la limpidezza segue il nome dichiarato dal produttore', () => {
    for (const f of FILAMENTI) {
      const testo = `${f.line} ${f.colorName}`;
      const attesa = /Translucent/.test(testo)
        ? 'translucent'
        : /Transparent|Clear/.test(testo)
          ? 'transparent'
          : 'opaque';
      expect(f.clarity, f.id).toBe(attesa);
    }
  });
});

describe('TD da usare nel calcolo', () => {
  const db: Filamento[] = [
    { ...valido, id: 'a', td: 1 },
    { ...valido, id: 'b', td: 3 },
    { ...valido, id: 'c', td: 8 },
    { ...valido, id: 'd', td: 50, clarity: 'transparent' },
    { ...valido, id: 'e', td: 0.5, type: 'PETG' },
  ];

  it('usa il TD dichiarato quando c’è', () => {
    expect(tdPerCalcolo(db[1] as Filamento, db)).toEqual({ tdMm: 3, stimato: false, campioni: 1 });
  });

  it('senza TD prende la mediana di stesso tipo e limpidezza', () => {
    expect(tdPerCalcolo({ ...valido, td: null }, db)).toEqual({
      tdMm: 3,
      stimato: true,
      campioni: 3,
    });
    const senza = { ...valido, td: null, clarity: 'translucent' as const };
    expect(tdPerCalcolo(senza, db)).toBeNull();
  });

  it('nel database reale il PLA traslucido non ha TD dichiarati: serve la calibrazione', () => {
    const pla = FILAMENTI.find((f) => f.id === 'bambu-pla-translucent-teal');
    expect(pla).toBeDefined();
    expect(tdPerCalcolo(pla as Filamento)).toBeNull();
    const basic = FILAMENTI.find((f) => f.id === 'bambu-pla-basic-red') as Filamento;
    expect(tdPerCalcolo(basic)?.stimato).toBe(true);
  });
});

describe('conversione TD → α', () => {
  it('legge i colori HEX', () => {
    expect(leggiHex('#FF8000')).toEqual([1, 128 / 255, 0]);
    expect(() => leggiHex('#FF80')).toThrow(RangeError);
  });

  it('un grigio dà lo stesso α in tutte le bande (filtro neutro)', () => {
    for (const hex of ['#FFFFFF', '#808080', '#000000']) {
      for (const rInf of varianti(hex)) {
        const alpha = alphaDaTd(2, hex, n, rInf);
        for (const a of alpha) expect(a).toBeCloseTo(alpha[0] ?? NaN, 12);
      }
    }
  });

  it('allo spessore TD un materiale neutro trasmette esattamente la soglia', () => {
    for (const td of [0.1, 0.4, 3, 7.6, 100]) {
      const alpha = alphaDaTd(td, '#808080', n, NESSUNA);
      expect(trasmissioneLuminosa(alpha, td)).toBeCloseTo(SOGLIA_TRASMISSIONE_TD, 10);
      expect(alpha[0]).toBeCloseTo(Math.log((1 - ((n - 1) / (n + 1)) ** 2) ** 2 / 0.1) / td, 10);
      // Anche per un materiale che diffonde (Kubelka-Munk) la soglia si ritrova esatta.
      for (const hex of ['#808080', '#E6EAED', '#FFFFFF']) {
        const rInf = riflettanzaDaHex(hex);
        const diffonde = alphaDaTd(td, hex, n, rInf);
        expect(trasmissioneLuminosa(diffonde, td, rInf)).toBeCloseTo(SOGLIA_TRASMISSIONE_TD, 10);
      }
    }
  });

  it('per i colori la trasmissione al TD non supera mai la soglia', () => {
    for (const hex of ['#C12E1F', '#0056B8', '#F4EE2A', '#00AE42', '#EC008C', '#E4E7E3']) {
      for (const rInf of varianti(hex)) {
        const t = trasmissioneLuminosa(alphaDaTd(3, hex, n, rInf), 3, rInf);
        expect(t).toBeLessThanOrEqual(SOGLIA_TRASMISSIONE_TD + 1e-12);
        expect(t).toBeGreaterThan(SOGLIA_TRASMISSIONE_TD / 2);
      }
    }
  });

  it('un filamento rosso lascia passare il rosso più del blu, uno blu il contrario', () => {
    for (const [hex, rInf] of [
      ['#C12E1F', NESSUNA],
      ['#0056B8', NESSUNA],
      ['#C12E1F', riflettanzaDaHex('#C12E1F')],
      ['#0056B8', riflettanzaDaHex('#0056B8')],
    ] as const) {
      const alpha = alphaDaTd(3, hex, n, rInf);
      const t = (b: number) => bilancioParete(n, alpha[b] ?? 0, 3, 0, rInf[b] ?? 0).trasmessa;
      if (hex === '#C12E1F') expect(t(6)).toBeGreaterThan(t(1));
      else expect(t(1)).toBeGreaterThan(t(6));
    }
  });

  it('più TD significa meno assorbimento; α mai negativo né infinito', () => {
    const hex = '#FF0000';
    for (const rInf of varianti(hex)) {
      const piccolo = alphaDaTd(0.5, hex, n, rInf);
      const grande = alphaDaTd(5, hex, n, rInf);
      piccolo.forEach((a, i) => {
        expect(a).toBeGreaterThanOrEqual(grande[i] ?? Infinity);
        expect(Number.isFinite(a) && a >= 0).toBe(true);
      });
    }
    expect(formaBandeDaHex(hex).every((s) => s > 0)).toBe(true);
    expect(() => alphaDaTd(0, hex, n, NESSUNA)).toThrow(RangeError);
  });

  it('si applica a tutto il database senza errori', () => {
    for (const f of FILAMENTI) {
      const td = tdPerCalcolo(f);
      const rInf = riflettanzaPerCalcolo(f);
      expect(rInf.every((r) => r >= 0 && r < 1)).toBe(true);
      if (td) expect(alphaDaTd(td.tdMm, f.hex, n, rInf).every(Number.isFinite)).toBe(true);
    }
  });

  it('i filamenti coprenti diffondono (R∞ dal colore), traslucidi e trasparenti no', () => {
    const bianco = { clarity: 'opaque', hex: '#E6EAED' } as const;
    const r = riflettanzaPerCalcolo(bianco);
    expect(r).toEqual(riflettanzaDaHex(bianco.hex));
    expect(Math.min(...r)).toBeGreaterThan(0.75);
    expect(riflettanzaPerCalcolo({ ...bianco, clarity: 'translucent' })).toEqual(NESSUNA);
    expect(riflettanzaPerCalcolo({ ...bianco, clarity: 'transparent' })).toEqual(NESSUNA);
    // Un bianco puro resta sotto 1: un materiale senza nessun assorbimento non esiste.
    expect(Math.max(...riflettanzaDaHex('#FFFFFF'))).toBeLessThan(1);
  });
});

describe('filtri progressivi dei filamenti (step 4)', () => {
  it('le opzioni dipendono dalle scelte precedenti e la limpidezza ha un ordine fisso', () => {
    const vuote = scelteVuote(ORDINE_FILTRI_FILAMENTI);
    expect(elencoFilamentiVisibile(vuote)).toBe(false);
    const marca = FILAMENTI[0]?.brand ?? '';
    const conMarca = scegli(ORDINE_FILTRI_FILAMENTI, vuote, 'brand', marca);
    expect(elencoFilamentiVisibile(conMarca)).toBe(true);
    const tipi = opzioniScelta(DEFINIZIONE_FILAMENTI, FILAMENTI, conMarca, 'type');
    expect(tipi).toEqual(
      [...new Set(FILAMENTI.filter((f) => f.brand === marca).map((f) => f.type))].sort(),
    );
    const limpidezze = opzioniScelta(DEFINIZIONE_FILAMENTI, FILAMENTI, vuote, 'clarity');
    expect(limpidezze).toEqual(LIMPIDEZZE.filter((l) => limpidezze.includes(l)));
    const tutti = scegli(ORDINE_FILTRI_FILAMENTI, conMarca, 'type', QUALSIASI);
    expect(filtraScelte(DEFINIZIONE_FILAMENTI, FILAMENTI, tutti)).toHaveLength(
      FILAMENTI.filter((f) => f.brand === marca).length,
    );
    // Cambiare la marca azzera le scelte successive.
    expect(scegli(ORDINE_FILTRI_FILAMENTI, tutti, 'brand', QUALSIASI).type).toBe('');
  });
});

describe('colore del paralume nella scena 3D', () => {
  const materiale = creaProgettoPredefinito('Prova').materiale;

  it('senza filamento è il colore predefinito, poi quello del filamento scelto', () => {
    expect(coloreParalume({ ...materiale, filamentId: null })).toBe(COLORE_PARALUME_PREDEFINITO);
    const f = FILAMENTI[0];
    if (!f) throw new Error('database vuoto');
    expect(coloreParalume({ ...materiale, filamentId: f.id })).toBe(f.hex);
  });

  it('con un materiale personale calibrato usa il suo colore', () => {
    const personale = { id: 'personale-prova', hex: '#123456' } as MaterialePersonale;
    expect(
      coloreParalume({ ...materiale, personalizzati: [personale], filamentId: personale.id }),
    ).toBe('#123456');
  });
});
