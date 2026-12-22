import { z } from 'zod';
import catalogo from './texture/catalogo.json';

/**
 * Catalogo delle texture a rilievo (compito 13.1a): src/data/texture/catalogo.json con le immagini
 * accanto, generate da scripts/genera-texture.mjs. È l'unico posto con autore e licenza delle
 * texture: lo leggono la pagina Crediti e scripts/genera-licenze.mjs.
 *
 * Immagini: grigio a 8 bit, 512 × 512, ripetibili nei due versi; 1 (bianco) = sporge, 0 = liscio.
 * Nomi e categorie da mostrare: `texture` in src/i18n/*.json.
 */

export const CATEGORIE_TEXTURE = ['legno', 'pietra', 'muratura', 'metallo', 'intreccio'] as const;

export const textureSchema = z.object({
  /** Si salva nei progetti: non va mai cambiato né riusato per un'altra texture. */
  id: z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, 'Id in kebab-case'),
  categoria: z.enum(CATEGORIE_TEXTURE),
  file: z.string().regex(/^[a-z0-9-]+\.webp$/),
  /**
   * Larghezza consigliata di una ripetizione. Scelta di progetto di Lampalux (disegno leggibile
   * con ugello da 0,4 mm), NON un dato della fonte né la misura reale del materiale fotografato.
   */
  ripetizioneMm: z.number().min(20).max(60),
  /** Sporgenza consigliata. Anche questa è una scelta di progetto, NON un dato della fonte. */
  profonditaMm: z.number().min(0.4).max(3),
  origine: z.object({
    /** Nome della texture sul sito di origine. */
    nome: z.string().min(1),
    /** Come lo indica il sito; ambientCG non nomina l'autore della singola texture. */
    autore: z.string().min(1),
    url: z.string().regex(/^https:\/\/(polyhaven|ambientcg)\.com\/a\/\w+$/),
    licenza: z.literal('CC0-1.0'),
    consultatoIl: z.iso.date(),
  }),
});

export const catalogoTextureSchema = z.object({ texture: z.array(textureSchema) });

export type TextureCatalogo = z.infer<typeof textureSchema>;

export const TEXTURE: readonly TextureCatalogo[] = catalogoTextureSchema.parse(catalogo).texture;

// Solo gli indirizzi: le immagini restano file a parte, scaricati quando servono. Senza `no-inline`
// Vite metterebbe quelle sotto i 4 KiB dentro il codice.
const indirizzi = import.meta.glob<string>('./texture/*.webp', {
  eager: true,
  query: '?url&no-inline',
  import: 'default',
});

/** Indirizzo dell'immagine nell'app, o null se il file non c'è. */
export function urlTexture(texture: TextureCatalogo): string | null {
  return indirizzi[`./texture/${texture.file}`] ?? null;
}
