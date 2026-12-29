import { CATEGORIE_TEXTURE, TEXTURE, urlTexture } from '../data/texture.ts';
import { MOTIVI } from '../geometry/texture/index.ts';
import {
  TEXTURE_BASE_PREDEFINITA,
  type SorgenteTexture,
  type TextureBase,
} from '../store/schema.ts';
import type { TexturePersonale } from '../store/texturePersonali.ts';
import { nomeTexture } from '../ui/nomiTexture.ts';

/** Voci del catalogo delle texture (SceltaTexture.tsx): motivi, immagini CC0 e «Le mie». */

export const FILTRI = ['tutte', 'mie', 'geometriche', ...CATEGORIE_TEXTURE] as const;
export type Filtro = (typeof FILTRI)[number];

type Consigliati = Pick<TextureBase, 'profonditaMm' | 'ripetizioneMm'>;

export interface VoceCatalogo {
  /** Valore del radio, diverso per ogni voce. */
  chiave: string;
  sorgente: SorgenteTexture;
  /** null = scegliendola le misure restano come sono (immagini proprie). */
  consigliati: Consigliati | null;
  nome: string;
  filtro: Filtro;
  /** Indirizzo della miniatura; i motivi si disegnano. */
  url: string | null;
}

/** Misure dei motivi, salvo la ripetizione di quelli che ne dichiarano una. */
const PREDEFINITI: Consigliati = {
  profonditaMm: TEXTURE_BASE_PREDEFINITA.profonditaMm,
  ripetizioneMm: TEXTURE_BASE_PREDEFINITA.ripetizioneMm,
};

export const VOCI: readonly VoceCatalogo[] = [
  ...Object.values(MOTIVI).map(({ id, ripetizioneMm }): VoceCatalogo => {
    const sorgente: SorgenteTexture = { tipo: 'motivo', id, parametri: {} };
    return {
      chiave: `motivo:${id}`,
      consigliati: ripetizioneMm ? { ...PREDEFINITI, ripetizioneMm } : PREDEFINITI,
      sorgente,
      nome: nomeTexture(sorgente),
      filtro: 'geometriche',
      url: null,
    };
  }),
  ...TEXTURE.map((voce): VoceCatalogo => {
    const sorgente: SorgenteTexture = { tipo: 'catalogo', id: voce.id };
    return {
      chiave: `catalogo:${voce.id}`,
      consigliati: { profonditaMm: voce.profonditaMm, ripetizioneMm: voce.ripetizioneMm },
      sorgente,
      nome: nomeTexture(sorgente),
      filtro: voce.categoria,
      url: urlTexture(voce),
    };
  }),
];

/** «mattoni» è sia un motivo sia una texture del catalogo: la chiave comprende il tipo. */
export const chiave = (s: SorgenteTexture) =>
  s.tipo === 'motivo' || s.tipo === 'catalogo' ? `${s.tipo}:${s.id}` : s.tipo;

/** Misure consigliate per la texture scelta: il «predefinito» degli slider. */
export const misureConsigliate = (s: SorgenteTexture): Consigliati =>
  VOCI.find((v) => v.chiave === chiave(s))?.consigliati ?? PREDEFINITI;

export const voceMia = ({ id, nome, immagineDataUrl }: TexturePersonale): VoceCatalogo => ({
  chiave: `mia:${id}`,
  sorgente: { tipo: 'immagine', nome, immagineDataUrl },
  consigliati: null,
  nome,
  filtro: 'mie',
  url: immagineDataUrl,
});
