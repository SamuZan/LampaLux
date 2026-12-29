import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  controllaFonti,
  raccogliVoci,
  raccogliVociDaCodice,
  registroFontiSchema,
  type Fonte,
  type VoceConFonti,
} from '../src/data/fonti.ts';
import registro from '../src/data/sources.json';

/**
 * Controlli sul registro delle fonti e sul collegamento dati ↔ fonti
 * (docs/SPECIFICA.md, "Fonti dei dati"; CONTRIBUTING.it.md, «Dati tecnici: mai senza fonte»).
 */

const radice = resolve(__dirname, '..');

/** Oggi in ora locale, nel formato AAAA-MM-GG. */
function oggi(): string {
  const adesso = new Date();
  const mese = String(adesso.getMonth() + 1).padStart(2, '0');
  const giorno = String(adesso.getDate()).padStart(2, '0');
  return `${adesso.getFullYear()}-${mese}-${giorno}`;
}

/** Tutte le voci con `sourceIds` nei database e i riferimenti scritti nel codice (src/physics, luce). */
function vociDelProgetto(): VoceConFonti[] {
  const json = import.meta.glob<unknown>(
    [
      '../src/data/bulbs/**/*.json',
      '../src/data/filaments/**/*.json',
      '../src/data/presets/**/*.json',
      '../src/physics/data/**/*.json',
      '../src/data/attacchi.json',
      '../src/data/stampante.json',
      '../src/data/multimateriale.json',
      '../src/data/powerbank.json',
    ],
    { import: 'default', eager: true },
  );
  const codice = import.meta.glob<string>(['../src/physics/**/*.ts', '../src/store/luce.ts'], {
    query: '?raw',
    import: 'default',
    eager: true,
  });
  return [
    ...Object.entries(json).flatMap(([file, dati]) => raccogliVoci(dati, file)),
    ...Object.entries(codice).flatMap(([file, testo]) => raccogliVociDaCodice(testo, file)),
  ];
}

const fonteDiProva = (sovrascrivi: Partial<Fonte> = {}): Fonte => ({
  id: 'scheda-prova',
  categoria: 'lampadine',
  titolo: 'Scheda di prova',
  editore: 'Produttore',
  url: 'https://example.com/scheda.pdf',
  tipo: 'scheda_tecnica_produttore',
  consultatoIl: '2026-01-01',
  licenzaOTermini: 'Citazione',
  datiUsati: 'Lumen',
  affidabilita: 'alta',
  note: '',
  ...sovrascrivi,
});

describe('registro delle fonti (sources.json)', () => {
  it('rispetta lo schema: campi obbligatori, URL valido, data di consultazione', () => {
    const esito = registroFontiSchema.safeParse(registro);
    expect(esito.error?.issues ?? []).toEqual([]);
  });

  it('i dati del progetto citano solo fonti esistenti e le voci verificate hanno una fonte primaria', () => {
    const { fonti } = registroFontiSchema.parse(registro);
    const esito = controllaFonti(fonti, vociDelProgetto(), oggi());
    for (const avviso of esito.avvisi) console.warn(`Avviso fonti: ${avviso}`);
    expect(esito.errori).toEqual([]);
  });

  it('docs/FONTI_DATI.md è aggiornato (npm run sources)', () => {
    const percorso = join(radice, 'docs/FONTI_DATI.md');
    expect(existsSync(percorso), 'Eseguire `npm run sources`').toBe(true);
    const testo = readFileSync(percorso, 'utf-8');
    const mancanti = registro.fonti
      .filter((fonte) => !testo.includes(`id="fonte-${fonte.id}"`) || !testo.includes(fonte.url))
      .map((fonte) => fonte.id);
    expect(mancanti, 'Eseguire `npm run sources`').toEqual([]);
  });
});

describe('regole di controllo delle fonti', () => {
  const fonti = [
    fonteDiProva(),
    fonteDiProva({ id: 'stima-prova', tipo: 'stima_interna', affidabilita: 'bassa' }),
  ];

  it('accetta una voce verificata con scheda tecnica', () => {
    const voce = {
      origine: 'a',
      sourceIds: ['scheda-prova'],
      verified: true,
      checkedOn: '2026-01-01',
    };
    expect(controllaFonti(fonti, [voce], '2026-10-29').errori).toEqual([]);
  });

  it('segnala una fonte inesistente', () => {
    const { errori } = controllaFonti(
      fonti,
      [{ origine: 'a', sourceIds: ['non-esiste'] }],
      '2026-10-29',
    );
    expect(errori.join()).toContain('non-esiste');
  });

  it('segnala una voce verificata con sole fonti non primarie', () => {
    const voce = { origine: 'a', sourceIds: ['stima-prova'], verified: true };
    expect(controllaFonti(fonti, [voce], '2026-10-29').errori).toHaveLength(1);
  });

  it('accetta una voce stimata con sole fonti non primarie', () => {
    const voce = { origine: 'a', sourceIds: ['stima-prova'], verified: false };
    expect(controllaFonti(fonti, [voce], '2026-10-29').errori).toEqual([]);
  });

  it('segnala sourceIds vuoto, fonti duplicate, date future e checkedOn malformato', () => {
    const { errori } = controllaFonti(
      [...fonti, fonteDiProva(), fonteDiProva({ id: 'futura', consultatoIl: '2030-01-01' })],
      [
        { origine: 'a', sourceIds: [] },
        { origine: 'b', sourceIds: ['scheda-prova'], checkedOn: '1/2/2026' },
      ],
      '2026-10-29',
    );
    expect(errori).toHaveLength(4);
  });

  it('le fonti non usate sono avvisi, non errori', () => {
    const esito = controllaFonti(fonti, [], '2026-10-29');
    expect(esito.errori).toEqual([]);
    expect(esito.avvisi).toHaveLength(2);
  });

  it('lo schema rifiuta URL non validi e date mancanti', () => {
    const senzaData: Partial<Fonte> = fonteDiProva();
    delete senzaData.consultatoIl;
    expect(registroFontiSchema.safeParse({ fonti: [senzaData] }).success).toBe(false);
    expect(
      registroFontiSchema.safeParse({ fonti: [fonteDiProva({ url: 'non un url' })] }).success,
    ).toBe(false);
    expect(
      registroFontiSchema.safeParse({ fonti: [fonteDiProva({ url: 'ftp://x.org/a' })] }).success,
    ).toBe(false);
    expect(
      registroFontiSchema.safeParse({ fonti: [fonteDiProva({ consultatoIl: '2026-13-40' })] })
        .success,
    ).toBe(false);
  });

  it('trova le voci annidate nei JSON e i riferimenti nel codice', () => {
    const dati = {
      voci: [
        { id: 'x', sourceIds: ['a'], verified: true },
        { altro: { id: 'y', sourceIds: ['b'] } },
      ],
    };
    expect(raccogliVoci(dati, 'f.json').map((v) => v.origine)).toEqual([
      'f.json → x',
      'f.json → y',
    ]);
    const codice =
      "export const N_PLA = 1.46; // sourceId: indice-pla\nconst k = { sourceId: 'cie-1931' };";
    expect(raccogliVociDaCodice(codice, 'c.ts').flatMap((v) => v.sourceIds)).toEqual([
      'indice-pla',
      'cie-1931',
    ]);
  });
});

describe('collegamenti alle fonti nell interfaccia', () => {
  it('ogni <SourceLink id="…"> scritto in src punta a una fonte del registro', () => {
    const sorgenti = import.meta.glob<string>('../src/**/*.tsx', {
      query: '?raw',
      import: 'default',
      eager: true,
    });
    const id = new Set(registro.fonti.map((fonte) => fonte.id));
    const mancanti: string[] = [];
    for (const [percorso, testo] of Object.entries(sorgenti)) {
      for (const [, idFonte] of testo.matchAll(/<SourceLink\s+id="([^"]+)"/g)) {
        if (idFonte && !id.has(idFonte)) mancanti.push(`${percorso}: ${idFonte}`);
      }
    }
    expect(mancanti).toEqual([]);
  });
});
