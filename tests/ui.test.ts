import { describe, expect, it } from 'vitest';
import datiGlossario from '../src/data/glossary.it.json';
import {
  CATEGORIE_GLOSSARIO,
  GLOSSARIO,
  raggruppaPerCategoria,
  cercaNelGlossario,
  glossarioSchema,
  voceGlossario,
} from '../src/data/glossario.ts';
import {
  arrotondaAlPasso,
  decimaliDelPasso,
  formattaNumero,
  leggiNumero,
  limita,
} from '../src/ui/numeri.ts';
import { MARGINE_SCHERMO, posizionaRiquadro } from '../src/ui/posizione.ts';
import { analizzaTesto, terminiCitati } from '../src/ui/termini.ts';
import testi from '../src/i18n/it.json';
import { ID_STEP } from '../src/store/progetto.ts';

describe('numeri dello Slider', () => {
  it('limita all intervallo', () => {
    expect(limita(5, 0, 10)).toBe(5);
    expect(limita(-1, 0, 10)).toBe(0);
    expect(limita(11, 0, 10)).toBe(10);
  });

  it('conta i decimali del passo', () => {
    expect(decimaliDelPasso(1)).toBe(0);
    expect(decimaliDelPasso(0.1)).toBe(1);
    expect(decimaliDelPasso(0.25)).toBe(2);
    expect(decimaliDelPasso(1e-7)).toBe(7);
  });

  it('porta il valore sul passo, partendo dal minimo, senza errori di virgola mobile', () => {
    expect(arrotondaAlPasso(0.1 + 0.2, 0, 1, 0.1)).toBe(0.3);
    expect(arrotondaAlPasso(1.64, 0.4, 4, 0.1)).toBe(1.6);
    expect(arrotondaAlPasso(7, 1, 20, 5)).toBe(6);
    expect(arrotondaAlPasso(300, 50, 256, 1)).toBe(256);
    expect(arrotondaAlPasso(-3, 50, 256, 1)).toBe(50);
  });

  it('legge numeri con la virgola o con il punto', () => {
    expect(leggiNumero('1,6')).toBe(1.6);
    expect(leggiNumero(' 1.6 ')).toBe(1.6);
    expect(leggiNumero('220')).toBe(220);
    expect(leggiNumero(',5')).toBe(0.5);
    expect(leggiNumero('-2')).toBe(-2);
    expect(leggiNumero('')).toBeNull();
    expect(leggiNumero('abc')).toBeNull();
    expect(leggiNumero('1,2,3')).toBeNull();
  });

  it('formatta in italiano senza separatore delle migliaia, rileggibile', () => {
    expect(formattaNumero(1.6, 1)).toBe('1,6');
    expect(formattaNumero(1200, 0)).toBe('1200');
    expect(leggiNumero(formattaNumero(1234.5, 1))).toBe(1234.5);
  });
});

describe('posizione del tooltip', () => {
  const schermo = { width: 400, height: 800 };

  it('sta sotto l ancora, centrato', () => {
    const ancora = { top: 100, left: 190, width: 20, height: 20 };
    expect(posizionaRiquadro(ancora, 100, 50, schermo)).toEqual({
      top: 128,
      left: 150,
      sopra: false,
    });
  });

  it('non esce dai bordi laterali', () => {
    const aSinistra = posizionaRiquadro(
      { top: 100, left: 0, width: 20, height: 20 },
      200,
      50,
      schermo,
    );
    expect(aSinistra.left).toBe(MARGINE_SCHERMO);
    const aDestra = posizionaRiquadro(
      { top: 100, left: 390, width: 10, height: 20 },
      200,
      50,
      schermo,
    );
    expect(aDestra.left).toBe(400 - 200 - MARGINE_SCHERMO);
  });

  it('va sopra se sotto non c è spazio', () => {
    const posizione = posizionaRiquadro(
      { top: 760, left: 190, width: 20, height: 20 },
      100,
      60,
      schermo,
    );
    expect(posizione.sopra).toBe(true);
    expect(posizione.top).toBe(760 - 8 - 60);
  });
});

describe('glossario', () => {
  it('rispetta lo schema e ha id unici', () => {
    expect(glossarioSchema.safeParse(datiGlossario).success).toBe(true);
    const id = GLOSSARIO.map((voce) => voce.id);
    expect(new Set(id).size).toBe(id.length);
  });

  it('i termini correlati esistono e non puntano a se stessi', () => {
    for (const voce of GLOSSARIO) {
      for (const correlato of voce.correlati) {
        expect(voceGlossario(correlato), `${voce.id} → ${correlato}`).toBeDefined();
        expect(correlato).not.toBe(voce.id);
      }
    }
  });

  it('la definizione ha al massimo 3 frasi', () => {
    for (const voce of GLOSSARIO) {
      const frasi = voce.definizione.split(/[.!?](?:\s|$)/).filter((frase) => frase.trim());
      expect(frasi.length, voce.id).toBeLessThanOrEqual(3);
    }
  });

  it('cerca ignorando maiuscole e accenti', () => {
    expect(cercaNelGlossario('LUMEN').map((voce) => voce.id)).toContain('lumen');
    expect(cercaNelGlossario('').length).toBe(GLOSSARIO.length);
    expect(cercaNelGlossario('parola-che-non-esiste')).toEqual([]);
  });

  it('ogni <GlossaryTerm id="…"> usato in src esiste nel glossario', () => {
    // Usato apposta nella pagina degli esempi per mostrare il caso di termine mancante.
    const esempiVoluti = new Set(['non-esiste']);
    const sorgenti = import.meta.glob<string>('../src/**/*.tsx', {
      query: '?raw',
      import: 'default',
      eager: true,
    });
    expect(Object.keys(sorgenti).length).toBeGreaterThan(0);
    const mancanti: string[] = [];
    for (const [percorso, testo] of Object.entries(sorgenti)) {
      for (const [, id] of testo.matchAll(/<GlossaryTerm\s+id="([^"]+)"/g)) {
        if (id && !voceGlossario(id) && !esempiVoluti.has(id)) mancanti.push(`${percorso}: ${id}`);
      }
    }
    expect(mancanti).toEqual([]);
  });
});

/** Tutte le stringhe di un oggetto JSON, con il loro percorso. */
function stringhe(valore: unknown, percorso = ''): [string, string][] {
  if (typeof valore === 'string') return [[percorso, valore]];
  if (typeof valore !== 'object' || valore === null) return [];
  return Object.entries(valore).flatMap(([chiave, figlio]) =>
    stringhe(figlio, percorso ? `${percorso}.${chiave}` : chiave),
  );
}

/** Numero di frasi: si conta ogni . ! ? seguito da spazio o fine testo. */
const frasi = (testo: string) => testo.split(/[.!?](?:\s|$)/).filter((f) => f.trim()).length;

describe('termini del glossario nei testi', () => {
  it('riconosce i marcatori [[id]] e [[id|parola]]', () => {
    expect(analizzaTesto('I [[lumen]] e la [[cct|temperatura di colore]].')).toEqual([
      { tipo: 'testo', valore: 'I ' },
      { tipo: 'termine', id: 'lumen', testo: null },
      { tipo: 'testo', valore: ' e la ' },
      { tipo: 'termine', id: 'cct', testo: 'temperatura di colore' },
      { tipo: 'testo', valore: '.' },
    ]);
    expect(analizzaTesto('Nessun termine')).toEqual([{ tipo: 'testo', valore: 'Nessun termine' }]);
    expect(analizzaTesto('[[Lumen]] non è un id valido')).toHaveLength(1);
  });

  it('ogni [[id]] scritto in it.json esiste nel glossario', () => {
    const mancanti = stringhe(testi).flatMap(([percorso, testo]) =>
      terminiCitati(testo)
        .filter((id) => !voceGlossario(id))
        .map((id) => `${percorso}: ${id}`),
    );
    expect(mancanti).toEqual([]);
  });

  it('nessun marcatore malformato in it.json', () => {
    const malformati = stringhe(testi)
      .filter(([, testo]) => /\[\[|\]\]/.test(testo.replace(/\[\[[a-z0-9-]+(\|[^\]]+)?\]\]/g, '')))
      .map(([percorso]) => percorso);
    expect(malformati).toEqual([]);
  });
});

describe('testi degli step (SPECIFICA: titolo e spiegazione di 2-3 frasi)', () => {
  it.each(ID_STEP)('lo step %s ha nome, titolo e introduzione di 2-3 frasi', (id) => {
    const step = testi.step[id];
    expect(step.nome.length).toBeGreaterThan(0);
    expect(step.titolo.length).toBeGreaterThan(0);
    const testoPulito = analizzaTesto(step.introduzione)
      .map((pezzo) => (pezzo.tipo === 'testo' ? pezzo.valore : (pezzo.testo ?? pezzo.id)))
      .join('');
    expect(frasi(testoPulito)).toBeGreaterThanOrEqual(2);
    expect(frasi(testoPulito)).toBeLessThanOrEqual(3);
  });
});

describe('glossario diviso per tema', () => {
  it('ogni tema ha almeno una voce e ogni voce ha un tema', () => {
    const gruppi = raggruppaPerCategoria(GLOSSARIO);
    expect(gruppi.map((g) => g.categoria)).toEqual([...CATEGORIE_GLOSSARIO]);
    expect(gruppi.reduce((totale, g) => totale + g.voci.length, 0)).toBe(GLOSSARIO.length);
  });

  it('dentro ogni tema le voci sono in ordine alfabetico', () => {
    for (const gruppo of raggruppaPerCategoria(GLOSSARIO)) {
      const termini = gruppo.voci.map((v) => v.termine);
      expect(termini).toEqual([...termini].sort((a, b) => a.localeCompare(b, 'it')));
    }
  });

  it('la ricerca resta divisa per tema e omette i temi vuoti', () => {
    const gruppi = raggruppaPerCategoria(cercaNelGlossario('lumen'));
    expect(gruppi.length).toBeGreaterThan(0);
    expect(gruppi.every((g) => g.voci.length > 0)).toBe(true);
  });

  it('ogni tema ha la sua etichetta in it.json', () => {
    for (const categoria of CATEGORIE_GLOSSARIO) {
      expect(testi.glossario.categorie[categoria].length, categoria).toBeGreaterThan(0);
    }
  });
});
