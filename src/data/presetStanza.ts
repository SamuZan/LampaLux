import { z } from 'zod';
import { ARREDI, PARETI, PRESET_STANZA } from '../store/schema.ts';
import datiRiflettanze from './presets/riflettanze.json';
import datiStanze from './presets/stanze.json';

/**
 * Preset dello step 5 (src/data/presets): riflettanze delle superfici, con fonte, e stanze
 * predefinite (stima interna). I nomi da mostrare stanno in it.json → passoStanza.
 */

export const SUPERFICI = ['pareti', 'soffitto', 'pavimento'] as const;
export type Superficie = (typeof SUPERFICI)[number];

const conFonte = {
  sourceIds: z.array(z.string().min(1)).min(1),
  verified: z.boolean(),
  checkedOn: z.string(),
};

const presetRiflettanzaSchema = z.object({
  id: z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/),
  superfici: z.array(z.enum(SUPERFICI)).min(1),
  riflettanza: z.number().min(0).max(1),
  /** Tinta dell'anteprima (scelta di Lampalux, non misurata). */
  colore: z.string().regex(/^#[0-9a-f]{6}$/),
  /** Riga della tabella della fonte, com'è scritta. */
  materialeFonte: z.string().min(1),
  tabellaFonte: z.array(z.number().int().positive()).min(1),
  ...conFonte,
});

const presetStanzaSchema = z.object({
  id: z.enum(PRESET_STANZA),
  larghezzaM: z.number().positive(),
  profonditaM: z.number().positive(),
  altezzaM: z.number().positive(),
  superfici: z.record(z.enum(SUPERFICI), z.string().min(1)),
  aperture: z.array(
    z.object({
      tipo: z.enum(['finestra', 'porta']),
      parete: z.enum(PARETI),
      posizioneM: z.number().nonnegative().optional(),
      larghezzaM: z.number().positive().optional(),
      altezzaM: z.number().positive().optional(),
      altezzaDalPavimentoM: z.number().nonnegative().optional(),
    }),
  ),
  arredi: z.array(
    z.object({
      tipo: z.enum(ARREDI),
      xM: z.number().nonnegative(),
      yM: z.number().nonnegative(),
      rotazioneDeg: z.number().min(-360).max(360),
    }),
  ),
  lampada: z.object({ xM: z.number().nonnegative(), yM: z.number().nonnegative() }),
  ...conFonte,
});

export type PresetRiflettanza = z.infer<typeof presetRiflettanzaSchema>;
export type PresetStanza = z.infer<typeof presetStanzaSchema>;

export const PRESET_RIFLETTANZA: readonly PresetRiflettanza[] = z
  .object({ descrizione: z.string(), voci: z.array(presetRiflettanzaSchema).min(1) })
  .parse(datiRiflettanze).voci;

const riflettanzePerId = new Map(PRESET_RIFLETTANZA.map((p) => [p.id, p]));

export function presetRiflettanzaPerId(id: string): PresetRiflettanza | undefined {
  return riflettanzePerId.get(id);
}

/** Preset adatti a una superficie (es. per il menu del pavimento), nell'ordine del file. */
export function presetRiflettanzaPer(superficie: Superficie): PresetRiflettanza[] {
  return PRESET_RIFLETTANZA.filter((p) => p.superfici.includes(superficie));
}

export const PRESET_STANZE: readonly PresetStanza[] = z
  .object({ descrizione: z.string(), voci: z.array(presetStanzaSchema) })
  .parse(datiStanze)
  .voci.map((stanza) => {
    for (const superficie of SUPERFICI) {
      const id = stanza.superfici[superficie];
      if (!id || !presetRiflettanzaPer(superficie).some((p) => p.id === id))
        throw new Error(
          `Preset stanza ${stanza.id}: riflettanza «${id}» non valida per ${superficie}`,
        );
    }
    return stanza;
  });

export function presetStanzaPerId(id: PresetStanza['id']): PresetStanza | undefined {
  return PRESET_STANZE.find((p) => p.id === id);
}
