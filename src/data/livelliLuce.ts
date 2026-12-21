import { z } from 'zod';
import datiLivelli from './presets/livelliLuce.json';

/**
 * Livelli indicativi di illuminamento in casa (src/data/presets/livelliLuce.json), con fonte:
 * valori arrotondati, non sostituiscono la norma. I nomi da mostrare stanno in it.json →
 * passoSimulazione.luceStanza.livelli.
 */

export const ATTIVITA_LUCE = ['lettura', 'scrivania', 'soggiorno', 'cucina', 'corridoio'] as const;
export type AttivitaLuce = (typeof ATTIVITA_LUCE)[number];

const livelloLuceSchema = z.object({
  id: z.enum(ATTIVITA_LUCE),
  intervalloLux: z
    .object({ min: z.number().positive(), max: z.number().positive() })
    .refine((i) => i.min <= i.max, { message: 'min deve essere ≤ max' }),
  superficie: z.enum(['piano_lavoro', 'pavimento']),
  sourceIds: z.array(z.string().min(1)).min(1),
  verified: z.boolean(),
  checkedOn: z.string(),
});

export type LivelloLuce = z.infer<typeof livelloLuceSchema>;

export const livelliLuceSchema = z
  .object({ descrizione: z.string(), voci: z.array(livelloLuceSchema).min(1) })
  .refine((d) => new Set(d.voci.map((v) => v.id)).size === d.voci.length, {
    message: 'id ripetuto',
  });

export const LIVELLI_LUCE: readonly LivelloLuce[] = livelliLuceSchema.parse(datiLivelli).voci;

/** Livello mostrato all'inizio. */
export const LIVELLO_LUCE_PREDEFINITO: AttivitaLuce = 'soggiorno';

export function livelloLucePerId(id: AttivitaLuce): LivelloLuce {
  const livello = LIVELLI_LUCE.find((l) => l.id === id);
  if (!livello) throw new Error(`Livello di luce mancante in livelliLuce.json: ${id}`);
  return livello;
}

export type EsitoLivello = 'sotto' | 'dentro' | 'sopra';

/** Dove cadono i lux medi rispetto all'intervallo indicativo (estremi compresi = dentro). */
export function confrontaLivello(medioLux: number, livello: LivelloLuce): EsitoLivello {
  if (medioLux < livello.intervalloLux.min) return 'sotto';
  if (medioLux > livello.intervalloLux.max) return 'sopra';
  return 'dentro';
}
