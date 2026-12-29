import { LIMITI_TEXTURE } from '../geometry/texture/rilievo.ts';
import type { CodiceAvviso, DefinizioneParametro } from '../geometry/tipi.ts';
import { creaProgettoPredefinito } from '../store/predefiniti.ts';
import { PROPORZIONE_MINIMA_BASE } from '../store/schema.ts';
import { arrotondaAlPasso } from '../ui/numeri.ts';

/**
 * Misure del progetto che non appartengono a un profilo, una sezione o un modificatore, descritte
 * come gli altri parametri (etichetta e aiuto in it.json → geometria.parametri.<chiave>).
 * Minimi e massimi sono scelte di progetto: la stampabilità vera la controlla il generatore.
 * I predefiniti sono quelli di un progetto nuovo (src/store/predefiniti.ts).
 */

const nuovo = creaProgettoPredefinito('');
const mm = (
  chiave: string,
  predefinito: number,
  min: number,
  max: number,
  passo: number,
): DefinizioneParametro => ({
  chiave,
  predefinito,
  min,
  max,
  passo,
  unita: 'mm',
});

export const MISURE_PARALUME = {
  altezza: mm('altezzaParalumeMm', nuovo.paralume.altezzaMm, 60, 600, 5),
  diametro: mm('diametroParalumeMm', nuovo.paralume.diametroMm, 60, 600, 5),
  /** Due linee dell'ugello da 0,4 mm sono il minimo sensato per una parete. */
  spessore: mm('spessoreParetiMm', nuovo.paralume.parete.spessoreMm, 0.8, 5, 0.1),
  profonditaRilievo: mm('profonditaRilievoMm', 1.5, 0.2, 4, 0.1),
  distanzaMinima: mm('distanzaMinimaMm', nuovo.paralume.attacco.distanzaMinimaMm, 10, 80, 1),
  densitaBasso: {
    chiave: 'densitaBasso',
    predefinito: nuovo.paralume.pattern.densitaBasso,
    min: 0,
    max: 1,
    passo: 0.05,
    unita: 'rapporto',
  } satisfies DefinizioneParametro,
  densitaAlto: {
    chiave: 'densitaAlto',
    predefinito: nuovo.paralume.pattern.densitaAlto,
    min: 0,
    max: 1,
    passo: 0.05,
    unita: 'rapporto',
  } satisfies DefinizioneParametro,
} as const;

export const MISURE_LAMPADA = {
  /**
   * La base si stampa intera: il limite è quello della stampante più grande dell'elenco; se non
   * entra nel piatto della stampante scelta compare l'avviso «non entra nel piatto».
   */
  diametroBase: mm('diametroBaseMm', nuovo.lampada.base.diametroMm, 80, 360, 5),
  altezzaBase: mm('altezzaBaseMm', nuovo.lampada.base.altezzaMm, 10, 80, 1),
  proporzioneBase: {
    chiave: 'proporzioneBase',
    predefinito: 1,
    min: PROPORZIONE_MINIMA_BASE,
    max: 1,
    passo: 0.01,
    unita: 'rapporto',
  } satisfies DefinizioneParametro,
  rotazioneBase: {
    chiave: 'rotazioneBaseDeg',
    predefinito: 0,
    min: -180,
    max: 180,
    passo: 5,
    unita: 'gradi',
  } satisfies DefinizioneParametro,
  altezzaStelo: mm('altezzaSteloMm', nuovo.lampada.piantana.altezzaSteloMm, 200, 1800, 10),
  diametroStelo: mm('diametroSteloMm', nuovo.lampada.piantana.diametroSteloMm, 12, 40, 1),
  lunghezzaCavo: mm('lunghezzaCavoMm', nuovo.lampada.sospensione.lunghezzaCavoMm, 100, 3000, 50),
  profonditaTexture: mm(
    'profonditaTextureMm',
    nuovo.lampada.base.texture.profonditaMm,
    LIMITI_TEXTURE.profonditaMm.min,
    LIMITI_TEXTURE.profonditaMm.max,
    0.1,
  ),
  ripetizioneTexture: mm(
    'ripetizioneTextureMm',
    nuovo.lampada.base.texture.ripetizioneMm,
    LIMITI_TEXTURE.ripetizioneMm.min,
    LIMITI_TEXTURE.ripetizioneMm.max,
    1,
  ),
} as const;

/** Il multiplo dell'ugello più grande entro il massimo dello slider generico. */
const spessoreMassimo = (ugelloMm: number) =>
  Number((Math.floor(MISURE_PARALUME.spessore.max / ugelloMm + 1e-9) * ugelloMm).toFixed(2));

/**
 * Slider dello spessore a multipli dell'ugello scelto: da due linee (la parete minima della
 * geometria, `pareteMinimaMm`) fino al massimo che resta un multiplo.
 */
export function misuraSpessore(ugelloMm: number): DefinizioneParametro {
  return {
    ...MISURE_PARALUME.spessore,
    min: 2 * ugelloMm,
    max: spessoreMassimo(ugelloMm),
    passo: ugelloMm,
    predefinito: spessoreSuUgello(MISURE_PARALUME.spessore.predefinito, ugelloMm),
  };
}

/** Spessore portato al multiplo dell'ugello più vicino, tra due linee e il massimo. */
export function spessoreSuUgello(spessoreMm: number, ugelloMm: number): number {
  return arrotondaAlPasso(spessoreMm, 2 * ugelloMm, spessoreMassimo(ugelloMm), ugelloMm);
}

/**
 * Parametri dell'inserto del kit LED che lo step 2 mostra nella sezione del kit (gioco, piastrina,
 * coperchio del driver); gli altri restano nelle misure avanzate dell'attacco.
 */
export const CHIAVI_INSERTO: readonly string[] = [
  'giocoMm',
  'diametroPiastrinaMm',
  'spessorePiastrinaMm',
  'pareteVanoMm',
];

/**
 * Avvisi della geometria sul diffusore: dal paralume (guida, spazio, montaggio) e dalla parte
 * stampata a parte (spessore, cupola). Lo step 2 li mostra nella sezione del diffusore e non in cima.
 */
export const AVVISI_DIFFUSORE: readonly CodiceAvviso[] = [
  'diffusore_senza_guida',
  'diffusore_vicino_paralume',
  'diffusore_non_passa',
  'diffusore_sporge',
  'diffusore_troppo_sottile',
  'cupola_troppo_bassa',
];
