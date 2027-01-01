import { describe, expect, it } from 'vitest';
import glossarioEn from '../src/data/glossary.en.json';
import glossarioIt from '../src/data/glossary.it.json';
import { FAMIGLIE_SLICER, SISTEMA_MANUALE, sistemaPerId } from '../src/data/multimateriale.ts';
import testiEn from '../src/i18n/en.json';
import testiIt from '../src/i18n/it.json';
import { terminiCitati } from '../src/ui/termini.ts';

/**
 * it.json è il riferimento: ogni altra lingua deve avere le stesse chiavi, gli stessi segnaposto
 * `{nome}` e gli stessi termini del glossario `[[id]]` (le parole mostrate possono cambiare).
 */

type Problema = string;

const segnaposto = (testo: string) => [...testo.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();

function confronta(rif: unknown, altro: unknown, percorso: string, problemi: Problema[]) {
  if (altro === undefined) {
    problemi.push(`manca ${percorso}`);
    return;
  }
  if (typeof rif === 'string') {
    if (typeof altro !== 'string') return void problemi.push(`tipo diverso in ${percorso}`);
    if (segnaposto(rif).join() !== segnaposto(altro).join())
      problemi.push(`segnaposto diversi in ${percorso}`);
    if (terminiCitati(rif).sort().join() !== terminiCitati(altro).sort().join())
      problemi.push(`termini del glossario diversi in ${percorso}`);
    return;
  }
  if (Array.isArray(rif)) {
    if (!Array.isArray(altro) || altro.length !== rif.length)
      return void problemi.push(`elenco diverso in ${percorso}`);
    rif.forEach((v, i) => confronta(v, altro[i], `${percorso}[${i}]`, problemi));
    return;
  }
  if (rif && typeof rif === 'object') {
    if (!altro || typeof altro !== 'object')
      return void problemi.push(`tipo diverso in ${percorso}`);
    const a = rif as Record<string, unknown>;
    const b = altro as Record<string, unknown>;
    for (const k of Object.keys(a)) confronta(a[k], b[k], `${percorso}.${k}`, problemi);
    for (const k of Object.keys(b)) if (!(k in a)) problemi.push(`chiave in più ${percorso}.${k}`);
  }
}

describe('lingue dell’interfaccia', () => {
  it('en.json ha le stesse chiavi, segnaposto e termini di it.json', () => {
    const problemi: Problema[] = [];
    confronta(testiIt, testiEn, 'en', problemi);
    expect(problemi).toEqual([]);
  });

  it('il selettore di lingua ha codice, nome e testo in ogni lingua', () => {
    expect(testiIt.lingua.codice).toBe('IT');
    expect(testiEn.lingua.codice).toBe('EN');
  });

  it('il glossario inglese ha le stesse voci di quello italiano', () => {
    const chiave = (v: { id: string; categoria: string; correlati: string[] }) =>
      `${v.id}|${v.categoria}|${v.correlati.join(',')}`;
    expect(glossarioEn.voci.map(chiave)).toEqual(glossarioIt.voci.map(chiave));
    for (const voce of glossarioEn.voci) {
      expect(voce.termine.length).toBeGreaterThan(0);
      expect(voce.definizione.length).toBeGreaterThan(0);
      expect(voce.esempio.length).toBeGreaterThan(0);
    }
  });
});

describe('nomi dei dati che cambiano con la lingua', () => {
  it('l’italiano usa gli stessi nomi del file dei sistemi multimateriale', () => {
    const famiglie: Record<string, string> = testiIt.esportazione3mf.famiglie;
    for (const f of FAMIGLIE_SLICER) expect(famiglie[f.id]).toBe(f.nome);
    expect(testiIt.esportazione3mf.cambioManuale).toBe(sistemaPerId(SISTEMA_MANUALE)?.nome);
  });
});
