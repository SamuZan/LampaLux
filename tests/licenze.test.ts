import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import eccezioni from '../scripts/licenze-eccezioni.json';
import creditiManuali from '../src/data/credits.manual.json';
import {
  creditiManualiSchema,
  licenzeGenerateSchema,
  USO_SOLO_RIFERIMENTO,
  type LicenzeGenerate,
} from '../src/data/crediti.ts';

/**
 * Controlli sulle licenze delle dipendenze di produzione (docs/SPECIFICA.md, "Crediti e licenze";
 * CONTRIBUTING.it.md, «Dipendenze e licenze»). I dati vengono da src/data/generated/licenses.json: se il test segnala
 * pacchetti mancanti, eseguire `npm run licenses`.
 */

const radice = resolve(__dirname, '..');
const percorsoLicenze = join(radice, 'src/data/generated/licenses.json');

const AMMESSE = new Set([
  'MIT',
  'BSD-2-Clause',
  'BSD-3-Clause',
  '0BSD',
  'ISC',
  'Apache-2.0',
  'MPL-2.0',
  'CC0-1.0',
  'Unlicense',
  'BlueOak-1.0.0',
]);
const VIETATE = /GPL|CC-BY-NC|CC-BY-SA/i;
const NON_RICONOSCIUTE = /^(UNKNOWN|UNLICENSED|Custom:.*)?$/i;

/**
 * Valuta un'espressione SPDX semplice: "A OR B" è ammessa se lo è almeno un'alternativa,
 * "A AND B" solo se lo sono tutte le parti.
 */
function valutaLicenza(espressione: string): 'ammessa' | 'vietata' | 'non_riconosciuta' {
  const pulita = espressione.replace(/[()]/g, ' ').replace(/\s+/g, ' ').trim();
  if (NON_RICONOSCIUTE.test(pulita) || pulita.includes('*')) return 'non_riconosciuta';
  const alternative = pulita.split(/ OR /i).map((alt) => alt.split(/ AND /i).map((p) => p.trim()));
  if (alternative.some((parti) => parti.every((p) => AMMESSE.has(p)))) return 'ammessa';
  if (alternative.every((parti) => parti.some((p) => VIETATE.test(p)))) return 'vietata';
  return 'non_riconosciuta';
}

/**
 * SIL OFL 1.1: ammessa solo per i font (docs/SPECIFICA.md, "Crediti e licenze"; approvata
 * dall'utente il 2026-10-30). Un pacchetto non di font con licenza OFL resta "non riconosciuto".
 */
function fontConLicenzaOfl(p: { nome: string; licenza: string }): boolean {
  return p.licenza === 'OFL-1.1' && /^@fontsource(-variable)?\//.test(p.nome);
}

function eccezionePer(nome: string) {
  return eccezioni.nonDistribuiti.find(
    (e) => e.nomi.includes(nome) || e.prefissi.some((prefisso) => nome.startsWith(prefisso)),
  );
}

/**
 * Dipendenze di produzione installate, ricavate da package-lock.json in modo indipendente dallo
 * script: voci non `dev`, presenti su disco (i pacchetti opzionali di altri sistemi operativi,
 * come le varianti di sharp per Linux e macOS, non sono installati e non contano).
 */
function dipendenzeProduzione(): string[] {
  const lock = JSON.parse(readFileSync(join(radice, 'package-lock.json'), 'utf-8')) as {
    packages: Record<string, { version?: string; dev?: boolean; devOptional?: boolean }>;
  };
  return Object.entries(lock.packages)
    .filter(([chiave, voce]) => chiave !== '' && !voce.dev && !voce.devOptional && voce.version)
    .filter(([chiave]) => existsSync(join(radice, chiave, 'package.json')))
    .map(
      ([chiave, voce]) =>
        `${chiave.slice(chiave.lastIndexOf('node_modules/') + 13)}@${voce.version}`,
    );
}

/** Legge licenses.json validandolo con lo stesso schema usato dalla pagina Crediti. */
function leggiLicenze(): LicenzeGenerate {
  if (!existsSync(percorsoLicenze)) {
    throw new Error('Manca src/data/generated/licenses.json: eseguire `npm run licenses`.');
  }
  return licenzeGenerateSchema.parse(JSON.parse(readFileSync(percorsoLicenze, 'utf-8')));
}

describe('valutazione delle espressioni di licenza', () => {
  it('riconosce i casi tipici', () => {
    expect(valutaLicenza('MIT')).toBe('ammessa');
    expect(valutaLicenza('(MIT OR GPL-3.0)')).toBe('ammessa');
    expect(valutaLicenza('Apache-2.0 AND MIT')).toBe('ammessa');
    expect(valutaLicenza('Apache-2.0 AND LGPL-3.0-or-later')).toBe('vietata');
    expect(valutaLicenza('GPL-3.0-only')).toBe('vietata');
    expect(valutaLicenza('CC-BY-NC-4.0')).toBe('vietata');
    expect(valutaLicenza('UNKNOWN')).toBe('non_riconosciuta');
    expect(valutaLicenza('UNLICENSED')).toBe('non_riconosciuta');
    expect(valutaLicenza('')).toBe('non_riconosciuta');
    expect(valutaLicenza('BSD*')).toBe('non_riconosciuta');
    expect(valutaLicenza('BlueOak-1.0.0')).toBe('ammessa');
    // OFL non è ammessa in generale: solo per i pacchetti di font.
    expect(valutaLicenza('OFL-1.1')).toBe('non_riconosciuta');
    expect(fontConLicenzaOfl({ nome: '@fontsource-variable/inter', licenza: 'OFL-1.1' })).toBe(
      true,
    );
    expect(fontConLicenzaOfl({ nome: 'una-libreria', licenza: 'OFL-1.1' })).toBe(false);
  });
});

describe('licenze delle dipendenze di produzione', () => {
  const dati = leggiLicenze();
  const perId = new Map(dati.pacchetti.map((p) => [p.id, p]));

  it('ogni dipendenza di produzione installata compare in licenses.json', () => {
    const produzione = dipendenzeProduzione();
    expect(produzione.length).toBeGreaterThan(0);
    const mancanti = produzione.filter((id) => !perId.has(id));
    expect(mancanti, 'Eseguire `npm run licenses`').toEqual([]);
  });

  it('le dipendenze dirette sono esattamente quelle di package.json, al primo livello', () => {
    const pkg = JSON.parse(readFileSync(join(radice, 'package.json'), 'utf-8')) as {
      dependencies: Record<string, string>;
    };
    const dirette = dati.pacchetti.filter((p) => p.diretta);
    expect(dirette.map((p) => p.nome).sort()).toEqual(Object.keys(pkg.dependencies).sort());
    for (const p of dirette) {
      const installato = JSON.parse(
        readFileSync(join(radice, 'node_modules', p.nome, 'package.json'), 'utf-8'),
      ) as { version: string };
      expect(p.versione, p.nome).toBe(installato.version);
    }
  });

  it('licenses.json è allineato alla versione dell app', () => {
    const pkg = JSON.parse(readFileSync(join(radice, 'package.json'), 'utf-8')) as {
      version: string;
    };
    expect(dati.app.versione, 'Eseguire `npm run licenses`').toBe(pkg.version);
  });

  it('nessuna licenza mancante, sconosciuta o indovinata', () => {
    const problemi = dati.pacchetti
      .filter((p) => !eccezionePer(p.nome) && !fontConLicenzaOfl(p))
      .filter((p) => valutaLicenza(p.licenza) === 'non_riconosciuta')
      .map((p) => `${p.id}: "${p.licenza}"`);
    expect(problemi, 'Aggiungere un chiarimento in scripts/licenze-chiarimenti.json').toEqual([]);
  });

  it('nessuna licenza vietata, salvo le eccezioni approvate e non distribuite', () => {
    const problemi: string[] = [];
    for (const p of dati.pacchetti) {
      const eccezione = eccezionePer(p.nome);
      if (eccezione) {
        if (!eccezione.licenzeAccettate.includes(p.licenza)) {
          problemi.push(
            `${p.id}: licenza "${p.licenza}" non coperta dall'eccezione ${eccezione.id}`,
          );
        }
        if (p.distribuito) problemi.push(`${p.id}: in eccezione ma segnato come distribuito`);
      } else if (valutaLicenza(p.licenza) === 'vietata') {
        problemi.push(`${p.id}: licenza vietata "${p.licenza}"`);
      }
    }
    expect(problemi).toEqual([]);
  });

  it('le eccezioni sono approvate e non coprono dipendenze dirette', () => {
    const pkg = JSON.parse(readFileSync(join(radice, 'package.json'), 'utf-8')) as {
      dependencies: Record<string, string>;
    };
    for (const eccezione of eccezioni.nonDistribuiti) {
      expect(eccezione.approvatoDa).toBe('utente');
      expect(eccezione.approvatoIl).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(eccezione.motivo.length).toBeGreaterThan(20);
    }
    const dirette = Object.keys(pkg.dependencies).filter((nome) => eccezionePer(nome));
    expect(dirette).toEqual([]);
  });

  it('segnala (senza fallire) i pacchetti distribuiti senza testo di licenza', () => {
    const senzaTesto = dati.pacchetti.filter((p) => p.distribuito && !p.testoLicenza);
    if (senzaTesto.length > 0) {
      console.warn(
        `Pacchetti senza file di licenza (vale la licenza dichiarata): ${senzaTesto.map((p) => p.id).join(', ')}`,
      );
    }
    expect(Array.isArray(senzaTesto)).toBe(true);
  });

  it('THIRD_PARTY_LICENSES.txt esiste e cita ogni pacchetto distribuito', () => {
    const percorso = join(radice, 'public/THIRD_PARTY_LICENSES.txt');
    expect(existsSync(percorso), 'Eseguire `npm run licenses`').toBe(true);
    const testo = readFileSync(percorso, 'utf-8');
    const assenti = dati.pacchetti
      .filter((p) => p.distribuito && !testo.includes(`${p.nome} ${p.versione}`))
      .map((p) => p.id);
    expect(assenti).toEqual([]);
  });
});

describe('crediti manuali', () => {
  it('credits.manual.json rispetta lo schema', () => {
    const esito = creditiManualiSchema.safeParse(creditiManuali);
    expect(esito.error?.issues ?? []).toEqual([]);
  });

  it('i progetti di riferimento previsti dalla specifica sono presenti', () => {
    const id = creditiManuali.riferimenti.map((r) => r.id);
    expect(id).toEqual(
      expect.arrayContaining(['vasemaker', 'lumaforge', 'printables-td-step-test']),
    );
  });

  it('il codice adattato esiste e cita la fonte nel commento in testa (CONTRIBUTING.it.md, «Dipendenze e licenze»)', () => {
    for (const riferimento of creditiManuali.riferimenti) {
      if (riferimento.uso === USO_SOLO_RIFERIMENTO) continue;
      const percorso = /`([^`]+)`/.exec(riferimento.uso)?.[1] ?? '';
      expect(existsSync(join(radice, percorso)), percorso).toBe(true);
      const testa = readFileSync(join(radice, percorso), 'utf-8').slice(0, 1500);
      expect(testa, percorso).toContain(riferimento.url ?? 'URL mancante');
      expect(testa, percorso).toContain(riferimento.licenza ?? 'licenza mancante');
    }
  });

  it('THIRD_PARTY_LICENSES.txt dice commit e copyright del codice adattato fuori da npm', () => {
    const txt = readFileSync(join(radice, 'public/THIRD_PARTY_LICENSES.txt'), 'utf-8');
    for (const id of ['texgrove', 'img2texture']) {
      const voce = creditiManuali.riferimenti.find((r) => r.id === id);
      const inizio = txt.indexOf(`\n${voce?.nome}\n`);
      expect(inizio, `${id}: eseguire \`npm run licenses\``).toBeGreaterThan(0);
      const blocco = txt.slice(inizio, txt.indexOf('Permission is hereby granted', inizio));
      const commit = /commit ([0-9a-f]{40})/.exec(voce?.note ?? '')?.[1];
      expect(commit, id).toBeDefined();
      expect(blocco, id).toContain(commit);
      expect(blocco, id).toMatch(/^Copyright \(c\) \d{4} /m);
    }
  });

  it('i progetti con licenza non ammessa sono solo un riferimento', () => {
    const riferimenti = new Map(creditiManuali.riferimenti.map((r) => [r.id, r]));
    for (const id of ['bumpmesh', 'meshtexture', 'textureanystl'])
      expect(riferimenti.get(id)?.uso, id).toBe(USO_SOLO_RIFERIMENTO);
    for (const r of creditiManuali.riferimenti)
      if (r.uso !== USO_SOLO_RIFERIMENTO)
        expect(valutaLicenza(r.licenza ?? ''), r.id).toBe('ammessa');
  });

  it('una voce verificata ha URL e autore', () => {
    for (const riferimento of creditiManuali.riferimenti.filter((r) => r.verificato)) {
      expect(riferimento.url, riferimento.id).not.toBeNull();
      expect(riferimento.autore, riferimento.id).not.toBeNull();
    }
  });
});
