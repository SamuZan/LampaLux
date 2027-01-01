import { z } from 'zod';
import dati from './attacchi.json';

/**
 * Misure dei portalampada commerciali (src/data/attacchi.json), con le fonti in sources.json.
 * Le usa il generatore dell'attacco (src/geometry/attacco.ts).
 */

const voce = {
  id: z.string().min(1),
  sourceIds: z.array(z.string().min(1)).min(1),
  verified: z.boolean(),
  checkedOn: z.string(),
};

const filettoSchema = z.object({
  ...voce,
  /** Designazione del filetto, come nella scheda (es. «M10x1», «40x2,5 IEC 60399»). */
  filetto: z.string().min(1),
  /** Diametro nominale del filetto: il foro stampato è questo più il gioco. */
  diametroMm: z.number().positive(),
});

const corpoSchema = z.object({
  ...voce,
  /** Portalampada e cappuccio con foro M10×1, uno sull'altro. */
  altezzeMm: z.array(z.number().positive()).min(1),
  diametroMm: z.number().positive(),
  /** Lunghezza dell'attacco della lampadina, che entra tutta nel portalampada (circa). */
  innestoMm: z.number().positive(),
});

export const attacchiSchema = z.object({
  descrizione: z.string(),
  attacchi: z.array(
    z.object({
      id: z.enum(['E27', 'E14', 'GU10', 'G9']),
      /** Ingombro di un portalampada tipico con cappuccio M10×1; null se non si conosce. */
      corpo: corpoSchema.nullable(),
      /** Tubetto filettato che attraversa la crociera, bloccato da due dadi. */
      raccordo: filettoSchema,
      /** Camicia filettata del portalampada, stretta dalla ghiera; null se non esiste. */
      ghiera: filettoSchema.nullable(),
    }),
  ),
  strisciaLed: z.object({ ...voce, larghezzeMm: z.array(z.number().positive()).min(1) }),
});

export type DatiAttacchi = z.infer<typeof attacchiSchema>;
export type Filetto = z.infer<typeof filettoSchema>;

export const ATTACCHI_PORTALAMPADA: DatiAttacchi = attacchiSchema.parse(dati);

/**
 * Diametro del tubetto filettato M10×1: è lo stesso per tutti i portalampada a bulbo, e lo usano
 * anche base, stelo e inserto del kit LED.
 */
export const DIAMETRO_TUBETTO_MM = ATTACCHI_PORTALAMPADA.attacchi[0]?.raccordo.diametroMm ?? 10;
