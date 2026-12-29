import type { CrossSection, Manifold, ManifoldToplevel } from 'manifold-3d';
import { manifoldDaMesh } from '../solido.ts';
import {
  contornoEsterno,
  meshAnelli,
  senzaDoppioni,
  type RichiestaRilievo,
} from '../texture/rilievo.ts';
import type { ImpostazioniQualita, ParametriLampada, Punto2 } from '../tipi.ts';
import type { MisureSupporto } from './parametri.ts';
import {
  altezzaEffettivaMm,
  contornoPianta,
  piantaEffettiva,
  quoteFianco,
  raggioFianco,
  raggioMinimoTra,
  versiPossibili,
  versoDiStampa,
  type VersoStampa,
} from './regoleBase.ts';
import type { Tieni } from './tieni.ts';

/**
 * Corpo della base (compito 14.2a): il solido pieno, prima di togliere innesto e interno.
 *
 * - **Standard**: contorno (cerchio, quadrato, fondo del paralume) estruso in verticale.
 * - **Personalizzata**: pianta × fianco. A ogni quota il contorno è lo stesso, più grande o più
 *   piccolo: due anelli vicini non si incrociano mai, nemmeno con le piante a stella.
 *
 * Non si passa da `superficieEsterna` (la griglia del paralume): il fondo del paralume da seguire è
 * già un contorno in mm, non una sezione polare, e gli spigoli del fianco vogliono un anello a quote
 * precise. Le sezioni e la curva sono comunque le stesse.
 */

export interface Corpo {
  /**
   * Il solido pieno, creato a richiesta: manifold-3d ordina i triangoli secondo l'ordine in cui nascono
   * i solidi, e la mesh della base standard deve restare identica anche in quello.
   */
  solido(): Manifold;
  altezzaMm: number;
  verso: VersoStampa;
  /** Contorno più stretto che il fianco ha tra due quote: le cavità di quella fascia stanno lì. */
  contornoTra(daMm: number, aMm: number): CrossSection;
}

/** Il solido pieno di un contorno lungo un fianco, con la texture; null se non c'è una texture. */
export type SolidoConTexture = (
  contorno: CrossSection,
  fianco: RichiestaRilievo['fianco'],
  verso: VersoStampa,
) => Manifold | null;

/**
 * Passo con cui la curva del fianco si divide in tratti dritti per la texture (mm), più fine dei
 * giri della mesh.
 */
const PASSO_CURVA_TEXTURE_MM = 0.5;

/** Corpo dal fianco verticale: il contorno è lo stesso a ogni quota. */
export const corpoDritto = (
  contorno: CrossSection,
  solido: () => Manifold,
  altezzaMm: number,
  verso: VersoStampa,
): Corpo => ({ solido, altezzaMm, verso, contornoTra: () => contorno });

/** Contorno di cerchio o quadrato della base standard. */
export function contornoStandard(
  wasm: ManifoldToplevel,
  { forma, diametroMm }: ParametriLampada['base'],
  segmenti: number,
  tieni: Tieni,
): CrossSection {
  return tieni(
    forma === 'quadrata'
      ? wasm.CrossSection.square([diametroMm, diametroMm], true)
      : wasm.CrossSection.circle(diametroMm / 2, segmenti),
  );
}

/**
 * Contorno senza i vertici quasi doppi che `offset` e le intersezioni lasciano negli angoli
 * rientranti: nelle sottrazioni diventano schegge sotto il micron (genus sbagliato). La base standard
 * non lo usa, perché la sua mesh deve restare quella di sempre.
 */
export const contornoPulito = (
  wasm: ManifoldToplevel,
  contorno: CrossSection,
  tieni: Tieni,
): CrossSection =>
  tieni(
    new wasm.CrossSection(
      contorno
        .toPolygons()
        .map((p) =>
          senzaDoppioni(p.map(([x, y]) => ({ x, y }))).map(({ x, y }): [number, number] => [x, y]),
        ),
    ),
  );

/**
 * Corpo personalizzato da una lampada già corretta (`correggiBase`). `fondoParalume` è il contorno
 * del fondo del paralume, in mm: serve solo se la pianta lo segue.
 */
export function corpoPersonalizzato(
  wasm: ManifoldToplevel,
  lampada: ParametriLampada,
  fondoParalume: CrossSection | null,
  m: MisureSupporto,
  { segmenti, passoVerticaleMm }: ImpostazioniQualita,
  conTexture: SolidoConTexture,
  tieni: Tieni,
): Corpo {
  const { fianco } = lampada.base.personalizzata;
  const pianta = piantaEffettiva(lampada);
  const altezzaMm = altezzaEffettivaMm(lampada, m);
  let contorno: Punto2[];
  if (pianta.tipo === 'segue_paralume') {
    if (!fondoParalume) throw new Error('Manca il fondo del paralume');
    const allargato = tieni(fondoParalume.offset(m.gioco + m.parete, 'Round', 2, segmenti));
    contorno = contornoEsterno(contornoPulito(wasm, allargato, tieni));
  } else {
    const r = lampada.base.diametroMm / 2;
    contorno = contornoPianta(pianta, segmenti).contorno.map(([x, y]) => ({ x: x * r, y: y * r }));
  }
  const raggioMm = Math.max(...contorno.map((p) => Math.hypot(p.x, p.y)));

  const versi = versiPossibili(lampada);
  const verso = versoDiStampa(fianco, altezzaMm, raggioMm, versi) ?? (versi[0] as VersoStampa);
  const scalato = (k: number) =>
    tieni(new wasm.CrossSection([contorno.map(({ x, y }): [number, number] => [x * k, y * k])]));
  const liscio = () => {
    const quote = quoteFianco(fianco, altezzaMm, raggioMm, passoVerticaleMm);
    const posizioni = new Float32Array(contorno.length * quote.length * 3);
    quote.forEach((h, i) => {
      const k = raggioFianco(fianco, h);
      contorno.forEach((p, j) =>
        posizioni.set([p.x * k, p.y * k, h * altezzaMm], (i * contorno.length + j) * 3),
      );
    });
    return tieni(manifoldDaMesh(wasm, meshAnelli(wasm, [contorno], quote.length, posizioni)));
  };
  const lavorato = () => {
    const punti = quoteFianco(fianco, altezzaMm, raggioMm, PASSO_CURVA_TEXTURE_MM).map((h) => ({
      z: h * altezzaMm,
      k: raggioFianco(fianco, h),
    }));
    return conTexture(scalato(1), { punti, spigoli: fianco.raccordo === 'spigolo' }, verso);
  };
  return {
    solido: () => lavorato() ?? liscio(),
    altezzaMm,
    verso,
    contornoTra: (daMm, aMm) => {
      const k = raggioMinimoTra(fianco, daMm / altezzaMm, aMm / altezzaMm);
      return scalato(k);
    },
  };
}
