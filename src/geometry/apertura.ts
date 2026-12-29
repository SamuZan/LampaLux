import { raggioMinimo } from './attacco.ts';
import { QUALITA, REGISTRI } from './pipeline.ts';
import { superficieEsterna } from './superficie.ts';
import type { ParametriParalume } from './tipi.ts';

/**
 * Apertura del paralume da cui passa la mano per svitare la lampadina ricaricabile (compito 14.4a).
 *
 * L'attacco occupa un'estremità, quindi la mano entra dall'altra; il paralume montato è fissato al
 * portalampada e non si sfila senza svitare la lampadina. Se l'attacco non è integrato il paralume si
 * toglie, e vale l'estremità più larga.
 */

/**
 * Larghezza minima per una mano. **Scelta di progetto**, non una norma: la mano entra di taglio con
 * il pollice raccolto (circa 10 cm); da provare su una lampada vera.
 */
export const APERTURA_MANO_MM = 100;
/** Posto per un dito tra la lampadina e il paralume, da ogni lato. Scelta di progetto. */
export const SPAZIO_DITO_MM = 18;

/** Apertura che serve per una lampadina di questo diametro (null = non dichiarato). */
export const aperturaNecessariaMm = (diametroLampadinaMm: number | null): number =>
  Math.max(APERTURA_MANO_MM, (diametroLampadinaMm ?? 0) + 2 * SPAZIO_DITO_MM);

/**
 * Punto più stretto, in mm, tra l'estremità aperta e metà altezza (dove sta la lampadina); null con un
 * modello importato, di cui non si conosce l'interno.
 */
export function aperturaManoMm(paralume: ParametriParalume): number | null {
  if (paralume.modello) return null;
  const { altezzaMm, attacco, parete } = paralume;
  const esterna = superficieEsterna(paralume, REGISTRI, QUALITA.anteprima, new Set());
  const larga = (da: number, a: number) =>
    Math.max(0, 2 * (raggioMinimo(esterna, da, a) - parete.spessoreMm));
  const daSotto = () => larga(0, altezzaMm / 2);
  const daSopra = () => larga(altezzaMm / 2, altezzaMm);
  if (!attacco.integrato || parete.modalita === 'vase_mode') return Math.max(daSotto(), daSopra());
  return attacco.posizione === 'basso' ? daSopra() : daSotto();
}
