import { z } from 'zod';
import { N_BANDE } from '../physics/spettro.ts';
import { TIPI_FILAMENTO } from './filamenti.ts';

/**
 * Materiale personale calibrato (step 4): coefficienti ricavati dalle misure dell'utente con il
 * campione a gradini. Si salva dentro il progetto (`materiale.personalizzati`), come le lampadine
 * personalizzate, quindi resta solo nel browser dell'utente (fonte di tipo `misura_utente`).
 * Documentato in docs/database.md, «Materiali personali calibrati».
 */

const dataIso = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Data attesa nel formato AAAA-MM-GG');

export const materialePersonaleSchema = z.object({
  /** Sempre con il prefisso «personale-», così non coincide con gli id del database. */
  id: z.string().regex(/^personale-[a-z0-9-]+$/),
  nome: z.string().trim().min(1).max(80),
  /** Filamento del database con cui è stato stampato il campione (colore, Tg); null se nessuno. */
  filamentoBaseId: z.string().min(1).nullable(),
  type: z.enum(TIPI_FILAMENTO),
  hex: z.string().regex(/^#[0-9A-F]{6}$/),
  /** Tg copiata dal filamento base (°C), per il controllo termico; null se non nota. */
  tgC: z.number().min(0).max(400).nullable(),
  alphaPerMm: z.array(z.number().nonnegative()).length(N_BANDE),
  /**
   * Riflettanza R∞ per banda con cui è stato fatto il calcolo (Kubelka-Munk). I materiali salvati
   * prima della revisione R4 non l'hanno: sono stati calcolati senza diffusione, cioè con R∞ = 0.
   */
  riflettanzaInfinita: z
    .array(z.number().min(0).max(1))
    .length(N_BANDE)
    .default(() => Array.from({ length: N_BANDE }, () => 0)),
  alphaLuminosoPerMm: z.number().positive(),
  tdEquivalenteMm: z.number().positive().nullable(),
  trasmissioneSpessoreZero: z.number().nonnegative(),
  r2: z.number().min(0).max(1),
  /** Le misure da cui viene il materiale, per poterle ricontrollare. */
  misure: z.object({
    riferimentoLux: z.number().positive(),
    gradini: z.array(
      z.object({ spessoreMm: z.number().positive(), lux: z.number().nonnegative() }),
    ),
  }),
  altezzaStratoMm: z.number().positive(),
  calibratoIl: dataIso,
  origine: z.literal('misura_utente'),
});

export type MaterialePersonale = z.infer<typeof materialePersonaleSchema>;

export const PREFISSO_MATERIALE_PERSONALE = 'personale-';

export const nuovoIdMateriale = () =>
  `${PREFISSO_MATERIALE_PERSONALE}${crypto.randomUUID().slice(0, 8)}`;
