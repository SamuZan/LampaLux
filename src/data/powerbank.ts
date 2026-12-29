import { z } from 'zod';
import dati from './powerbank.json';
import { dataIso } from './schemaLampadina.ts';

/**
 * Power bank per la base a batteria (compito 14.4b, src/data/powerbank.json) e stima dell'autonomia.
 * L'utente può sempre usare le misure del suo: `lampada.alimentazione` in store/schema.ts.
 */

const positivo = z.number().positive();
const sourceIds = z.array(z.string().min(1)).min(1);

/**
 * Cosa dichiara il produttore per i piccoli consumi: `si_spegne` da solo, oppure ha una
 * `modalita_dedicata` da attivare a mano, che di solito serve proprio perché altrimenti si spegne.
 */
export const MODI_BASSO_CONSUMO = ['si_spegne', 'modalita_dedicata'] as const;

const powerBankSchema = z.object({
  id: z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, 'Id in kebab-case'),
  brand: z.string().trim().min(1),
  model: z.string().trim().min(1),
  code: z.string().min(1).nullable(),
  /** Appoggiato di piatto: lunghezza, larghezza, spessore. */
  misureMm: z
    .object({ l: positivo, w: positivo, h: positivo })
    .refine(({ l, w, h }) => l >= w && w >= h, 'Misure in ordine: lunghezza, larghezza, spessore'),
  massaG: positivo,
  /** Capacità in uscita a 5 V (mAh), non quella delle celle a 3,7 V; null = non dichiarata. */
  capacitaNominaleMah: positivo.nullable(),
  /** Corrente massima a 5 V da una sola presa (mA). */
  correnteMaxMa: positivo.nullable(),
  /** null = non dichiarato: va provato con la propria luce. */
  bassoConsumo: z.object({ modo: z.enum(MODI_BASSO_CONSUMO), sourceIds }).nullable(),
  note: z.string().optional(),
  sourceIds,
  verified: z.boolean(),
  checkedOn: dataIso,
});

export type PowerBank = z.infer<typeof powerBankSchema>;

export const filePowerBankSchema = z
  .object({ descrizione: z.string(), powerbank: z.array(powerBankSchema) })
  .refine((d) => new Set(d.powerbank.map((p) => p.id)).size === d.powerbank.length, {
    message: 'id ripetuto',
  });

export const POWER_BANK: readonly PowerBank[] = filePowerBankSchema.parse(dati).powerbank;

/**
 * Ore di luce stimate: capacità nominale in uscita × 5 V ÷ watt della luce. Null senza capacità
 * nominale: quella delle celle, più grande, darebbe un'autonomia troppo ottimistica.
 */
export const autonomiaPowerBankH = (
  capacitaNominaleMah: number | null,
  watt: number,
): number | null => (capacitaNominaleMah === null ? null : (capacitaNominaleMah * 5) / 1000 / watt);
