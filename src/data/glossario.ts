import { z } from 'zod';
import { normalizzaPerRicerca as normalizza } from '../i18n/formatta.ts';
import { LINGUA, LOCALE } from '../i18n/lingua.ts';
import glossarioEn from './glossary.en.json';
import glossarioIt from './glossary.it.json';

/**
 * Glossario dell'interfaccia (src/data/glossary.it.json), validato al caricamento.
 *
 * Ogni voce: `id` (kebab-case, usato da <GlossaryTerm id="…">), `termine` (come appare nel
 * pannello), `categoria` (tema, per l'elenco del pannello), `definizione` (massimo 3 frasi
 * semplici), `esempio` pratico, `correlati` (id di altre voci).
 */

/** Temi del glossario, nell'ordine in cui compaiono nel pannello (etichette in it.json). */
export const CATEGORIE_GLOSSARIO = [
  'luce',
  'colore',
  'lampadine',
  'materiali',
  'stampa',
  'stanza',
  'simulazione',
  'app',
] as const;

export type CategoriaGlossario = (typeof CATEGORIE_GLOSSARIO)[number];

export const voceGlossarioSchema = z.object({
  id: z
    .string()
    .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, 'Id in kebab-case: lettere minuscole, cifre e trattini'),
  termine: z.string().min(1),
  categoria: z.enum(CATEGORIE_GLOSSARIO),
  definizione: z.string().min(1),
  esempio: z.string().min(1),
  correlati: z.array(z.string()).default([]),
});

export const glossarioSchema = z.object({ voci: z.array(voceGlossarioSchema) });

export type VoceGlossario = z.infer<typeof voceGlossarioSchema>;

/** Glossario nella lingua dell'interfaccia: glossary.en.json ha gli stessi id di quello italiano. */
export const GLOSSARIO: readonly VoceGlossario[] = glossarioSchema.parse(
  LINGUA === 'en' ? glossarioEn : glossarioIt,
).voci;

const perId = new Map(GLOSSARIO.map((voce) => [voce.id, voce]));

export function voceGlossario(id: string): VoceGlossario | undefined {
  return perId.get(id);
}

/** Voci il cui termine o la cui definizione contengono il testo cercato (senza accenti e maiuscole). */
export function cercaNelGlossario(testo: string): VoceGlossario[] {
  const cercato = normalizza(testo.trim());
  const ordinate = [...GLOSSARIO].sort((a, b) => a.termine.localeCompare(b.termine, LOCALE));
  if (!cercato) return ordinate;
  return ordinate.filter(
    (voce) =>
      normalizza(voce.termine).includes(cercato) || normalizza(voce.definizione).includes(cercato),
  );
}

export interface GruppoGlossario {
  categoria: CategoriaGlossario;
  voci: VoceGlossario[];
}

/**
 * Raggruppa le voci per tema, nell'ordine di CATEGORIE_GLOSSARIO; dentro ogni tema restano in
 * ordine alfabetico. I temi senza voci vengono omessi.
 */
export function raggruppaPerCategoria(voci: readonly VoceGlossario[]): GruppoGlossario[] {
  return CATEGORIE_GLOSSARIO.map((categoria) => ({
    categoria,
    voci: voci
      .filter((voce) => voce.categoria === categoria)
      .sort((a, b) => a.termine.localeCompare(b.termine, LOCALE)),
  })).filter((gruppo) => gruppo.voci.length > 0);
}
