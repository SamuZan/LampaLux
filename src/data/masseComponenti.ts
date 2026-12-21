import { z } from 'zod';
import dati from './masseComponenti.json';

/**
 * Masse dei componenti non stampati (src/data/masseComponenti.json), con fonte: lampadina e
 * portalampada (predefiniti modificabili), cavo al metro e densità della sabbia della zavorra.
 */

export const COMPONENTI_MASSA = ['lampadina', 'portalampada', 'cavo', 'sabbia'] as const;
export type ComponenteMassa = (typeof COMPONENTI_MASSA)[number];

const UNITA: Record<ComponenteMassa, string> = {
  lampadina: 'g',
  portalampada: 'g',
  cavo: 'g/m',
  sabbia: 'g/cm³',
};

const voceSchema = z.object({
  id: z.enum(COMPONENTI_MASSA),
  valore: z.number().positive(),
  unita: z.string(),
  sourceIds: z.array(z.string().min(1)).min(1),
  verified: z.boolean(),
  checkedOn: z.string(),
});

export type VoceMassa = z.infer<typeof voceSchema>;

export const masseComponentiSchema = z
  .object({ descrizione: z.string(), voci: z.array(voceSchema) })
  .refine((d) => COMPONENTI_MASSA.every((id) => d.voci.filter((v) => v.id === id).length === 1), {
    message: 'ogni componente una volta sola',
  })
  .refine((d) => d.voci.every((v) => v.unita === UNITA[v.id]), { message: 'unità sbagliata' });

const voci = masseComponentiSchema.parse(dati).voci;

export function voceMassa(id: ComponenteMassa): VoceMassa {
  const voce = voci.find((v) => v.id === id);
  if (!voce) throw new Error(`Massa mancante in masseComponenti.json: ${id}`);
  return voce;
}
