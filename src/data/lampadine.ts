import { z } from 'zod';
import { lampadinaDbSchema, type LampadinaDb } from './schemaLampadina.ts';

/**
 * Database delle lampadine (src/data/bulbs, un file JSON per produttore). Schema in
 * schemaLampadina.ts, documentato in docs/database.md. Ogni valore viene da una scheda tecnica
 * registrata in sources.json; un campo che la scheda non dichiara resta `null`, non si stima qui.
 */

export {
  CONTROLLI,
  TECNOLOGIE,
  lampadinaDbSchema,
  type Controllo,
  type LampadinaDb,
} from './schemaLampadina.ts';

/** Un file di src/data/bulbs. */
export const fileLampadineSchema = z.object({
  descrizione: z.string(),
  lampadine: z.array(lampadinaDbSchema),
});

/**
 * Valida i file del database e controlla che gli id siano unici tra tutti i produttori.
 * Lancia un errore con file e campo se qualcosa non torna.
 */
export function caricaLampadine(file: Record<string, unknown>): LampadinaDb[] {
  const tutte: LampadinaDb[] = [];
  const visti = new Map<string, string>();
  for (const [nome, dati] of Object.entries(file)) {
    const esito = fileLampadineSchema.safeParse(dati);
    if (!esito.success) {
      const dettagli = esito.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`);
      throw new Error(`${nome}: ${dettagli.join('; ')}`);
    }
    for (const lampadina of esito.data.lampadine) {
      const altro = visti.get(lampadina.id);
      if (altro) throw new Error(`${nome}: id "${lampadina.id}" già usato in ${altro}`);
      visti.set(lampadina.id, nome);
      tutte.push(lampadina);
    }
  }
  return tutte;
}

export const LAMPADINE: readonly LampadinaDb[] = caricaLampadine(
  import.meta.glob<unknown>('./bulbs/*.json', { import: 'default', eager: true }),
);
