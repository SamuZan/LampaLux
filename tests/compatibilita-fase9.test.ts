import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { datiTermici } from '../src/steps/termicoProgetto.ts';
import { progettoDaDatiFile } from '../src/store/fileProgetto.ts';
import { DIFFUSORE_PREDEFINITO } from '../src/store/schema.ts';

/**
 * Revisione R9: progetti scritti dal codice di prima della fase 9 (commit 539d7d6^, schema 6:
 * progetto predefinito ed esempi esportati con `progettoInJson`) si aprono ancora, senza kit LED né
 * diffusore, con i predefiniti dei campi nuovi.
 */
const file = new URL('./fixtures/progetti/prima-della-fase-9.json', import.meta.url);
const vecchi = JSON.parse(readFileSync(file, 'utf8')) as unknown[];

describe('progetti salvati prima della fase 9', () => {
  it('il file di prova contiene progetti dello schema 6 senza i campi nuovi', () => {
    expect(vecchi.length).toBeGreaterThanOrEqual(2);
    for (const f of vecchi) {
      const p = (f as { progetto: { versioneSchema: number; paralume: Record<string, unknown> } })
        .progetto;
      expect(p.versioneSchema).toBe(6);
      expect(p.paralume).not.toHaveProperty('diffusore');
      expect(p.paralume['attacco']).not.toHaveProperty('luce');
    }
  });

  it.each(vecchi.map((f, i) => [i, f] as const))(
    'progetto %i: si apre con i predefiniti',
    (_, f) => {
      const esito = progettoDaDatiFile(f);
      if (!esito.ok) throw new Error(`${esito.errore}: ${esito.dettagli.join('; ')}`);
      const p = esito.progetto;
      expect(p.paralume.diffusore).toEqual(DIFFUSORE_PREDEFINITO);
      expect(p.paralume.attacco.luce).toBeNull();
      expect(p.paralume.attacco.tipo).not.toBe('MODULO_LED');
      // Il controllo termico gira come prima: niente dati del kit né del diffusore.
      const t = datiTermici(p);
      if (t.ok) {
        expect(t.modulo).toBeNull();
        expect(t.diffusore).toBeNull();
      }
    },
  );
});
