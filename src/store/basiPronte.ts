import { z } from 'zod';
import file from '../data/presets/basi.json';
import { basePersonalizzataPredefinita, basePersonalizzataSchema } from './schema.ts';
import type { BasePersonalizzata } from './schema.ts';

/**
 * Basi pronte e partenze del fianco dello step 1 (src/data/presets/basi.json, compito 14.3). Un file
 * non valido ferma l'app all'avvio, come gli esempi: lo scoprono i test.
 */

const misureSchema = z.object({
  diametroMm: z.number().positive(),
  altezzaMm: z.number().positive(),
});

export const basiSchema = z.object({
  descrizione: z.string(),
  modelli: z.array(
    z.object({
      id: z.enum(['disco', 'cupola', 'gradini', 'prisma', 'ovale']),
      personalizzata: basePersonalizzataSchema,
      /** Misure per ogni tipo di lampada con una base. */
      misure: z.object({ terra: misureSchema, tavolo: misureSchema, piantana: misureSchema }),
    }),
  ),
  fianchi: z.array(
    z.object({
      id: z.enum(['dritto', 'smussato', 'svasato', 'gradini', 'cupola']),
      fianco: basePersonalizzataSchema.shape.fianco,
    }),
  ),
});

const basi = basiSchema.parse(file);

export type ModelloBase = (typeof basi.modelli)[number];
export type FiancoPronto = (typeof basi.fianchi)[number];

export const MODELLI_BASE: readonly ModelloBase[] = basi.modelli;
export const FIANCHI_PRONTI: readonly FiancoPronto[] = basi.fianchi;

/** Confronto senza badare all'ordine delle chiavi: un progetto riaperto può averle in un altro ordine. */
function uguali(a: unknown, b: unknown): boolean {
  if (typeof a !== 'object' || typeof b !== 'object' || !a || !b) return a === b;
  const [ka, kb] = [Object.keys(a), Object.keys(b)];
  return (
    ka.length === kb.length &&
    ka.every((k) => uguali((a as Record<string, unknown>)[k], (b as Record<string, unknown>)[k]))
  );
}

/**
 * Modello a cui corrisponde un disegno; undefined se l'utente l'ha cambiato. L'uscita del cavo e le
 * misure non contano: girare il cavo o allargare la base non ne fa un disegno diverso.
 */
export const modelloDi = ({ pianta, fianco }: BasePersonalizzata): ModelloBase | undefined =>
  MODELLI_BASE.find(
    ({ personalizzata: p }) => uguali(p.pianta, pianta) && uguali(p.fianco, fianco),
  );

/** true se c'è un lavoro dell'utente da non perdere: né la partenza né un modello pronto. */
export function disegnoPersonale(p: BasePersonalizzata): boolean {
  const { pianta, fianco } = basePersonalizzataPredefinita();
  const iniziale = uguali(p.pianta, pianta) && uguali(p.fianco, fianco);
  return !iniziale && !modelloDi(p);
}
