import { z } from 'zod';
import dati from './presets/circadiano.json';

/**
 * Altezze degli occhi e soglie dell'indicatore circadiano (compito 8.4), da
 * src/data/presets/circadiano.json con le fonti. È un'indicazione, non un consiglio medico.
 */

export const POSIZIONI_OCCHI = ['seduti', 'in_piedi'] as const;
export type PosizioneOcchi = (typeof POSIZIONI_OCCHI)[number];

const conFonte = {
  sourceIds: z.array(z.string().min(1)).min(1),
  verified: z.boolean(),
  checkedOn: z.string(),
};

const circadianoSchema = z.object({
  descrizione: z.string(),
  altezzeOcchi: z
    .array(z.object({ id: z.enum(POSIZIONI_OCCHI), altezzaM: z.number().positive(), ...conFonte }))
    .length(POSIZIONI_OCCHI.length)
    .refine((v) => new Set(v.map((a) => a.id)).size === v.length, { message: 'id ripetuto' }),
  soglie: z.object({
    seraMassimoLx: z.number().positive(),
    giornoMinimoLx: z.number().positive(),
    sonnoMassimoLx: z.number().positive(),
    oreSeraPrimaDelSonno: z.number().positive(),
    ...conFonte,
  }),
});

const letti = circadianoSchema.parse(dati);

export type AltezzaOcchi = (typeof letti.altezzeOcchi)[number];
export const ALTEZZE_OCCHI: readonly AltezzaOcchi[] = letti.altezzeOcchi;
export const SOGLIE_MELANOPICHE = letti.soglie;

export type GiudizioSera = 'adatta_sera' | 'stimolante';

/** Giudizio per la sera: entro la soglia massima (estremo compreso) la luce è adatta. */
export const giudizioSera = (ediLx: number): GiudizioSera =>
  ediLx <= SOGLIE_MELANOPICHE.seraMassimoLx ? 'adatta_sera' : 'stimolante';
