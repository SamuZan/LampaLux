import type { CrossSection, Manifold, ManifoldToplevel } from 'manifold-3d';
import type { Corpo } from './corpo.ts';
import { SPESSORE_COPERCHIO_MM, type MisureSupporto } from './parametri.ts';
import type { Tieni } from './tieni.ts';

/**
 * Interno della base (compito 14.2a): canale del cavo, sabbia e vuoto sotto il paralume. Le zone
 * occupate si calcolano in pianta: prima il centro, poi il canale, e la sabbia in ciò che resta.
 * Ogni cavità sta nel contorno più stretto della sua fascia (`Corpo.contornoTra`), meno la parete.
 */

/** Canale del cavo: dal centro verso `uscitaDeg`, aperto sotto, con il cielo a punta (45°). */
export function canaleCavo(
  wasm: ManifoldToplevel,
  diametro: number,
  lunghezza: number,
  uscitaDeg: number,
  tieni: Tieni,
): Manifold {
  const r = diametro / 2;
  // Sezione nel piano (x = quota, y = laterale), estrusa lungo z e girata lungo l'uscita.
  const sezione: [number, number][] = [
    [-1, -r],
    [diametro, -r],
    [diametro + r, 0],
    [diametro, r],
    [-1, r],
  ];
  return tieni(
    tieni(tieni(wasm.Manifold.extrude([sezione], lunghezza)).rotate([0, -90, 0])).rotate([
      0,
      0,
      180 + uscitaDeg,
    ]),
  );
}

/** Sotto quest'area un angolo rimasto isolato non si riempie di sabbia. Scelta di progetto. */
const AREA_MINIMA_SABBIA_MM2 = 100;

export interface VanoSabbia {
  /** Da togliere dalla base: aperto sotto. */
  vuoto: Manifold;
  coperchio: Manifold;
  /** La sabbia, sopra il coperchio fino al soffitto. */
  sabbia: Manifold;
}

/** Vano per la sabbia, lontano dal centro e dal canale (`uscitaDeg` null = senza cavo); null se non resta posto. */
export function vanoSabbia(
  wasm: ManifoldToplevel,
  corpo: Corpo,
  m: MisureSupporto,
  {
    centroMm,
    uscitaDeg,
    diametroMm,
    powerBank,
  }: {
    centroMm: number;
    uscitaDeg: number | null;
    diametroMm: number;
    /** Zona del vano del power bank: tra lei e la sabbia resta una parete. */
    powerBank: CrossSection | null;
  },
  segmenti: number,
  tieni: Tieni,
): VanoSabbia | null {
  const altezzaCavita = corpo.altezzaMm - m.parete;
  const centro = tieni(wasm.CrossSection.circle(centroMm + m.parete, segmenti));
  const interno = tieni(
    corpo.contornoTra(0, altezzaCavita).offset(-m.parete, 'Round', 2, segmenti),
  );
  let pianta = tieni(interno.subtract(centro));
  if (uscitaDeg !== null) {
    const larghezzaCanale = m.passacavo + 2 * m.parete;
    let fascia = tieni(
      tieni(wasm.CrossSection.square([diametroMm, larghezzaCanale])).translate([
        0,
        -larghezzaCanale / 2,
      ]),
    );
    if (uscitaDeg !== 0) fascia = tieni(fascia.rotate(uscitaDeg));
    pianta = tieni(pianta.subtract(fascia));
  }
  if (powerBank) {
    pianta = tieni(pianta.subtract(tieni(powerBank.offset(m.parete, 'Round', 2, segmenti))));
  }
  const zone = pianta.decompose().map(tieni);
  const utili = zone.filter((z) => z.area() >= AREA_MINIMA_SABBIA_MM2);
  if (utili.length === 0) return null;
  if (utili.length < zone.length) pianta = tieni(wasm.CrossSection.compose(utili));
  return {
    vuoto: tieni(tieni(wasm.Manifold.extrude(pianta, altezzaCavita + 1)).translate([0, 0, -1])),
    coperchio: tieni(
      wasm.Manifold.extrude(
        tieni(pianta.offset(-m.gioco, 'Round', 2, segmenti)),
        SPESSORE_COPERCHIO_MM,
      ),
    ),
    sabbia: tieni(
      tieni(wasm.Manifold.extrude(pianta, altezzaCavita - SPESSORE_COPERCHIO_MM)).translate([
        0,
        0,
        SPESSORE_COPERCHIO_MM,
      ]),
    ),
  };
}

/**
 * Vuoto sotto il paralume della lampada da terra, per dado, cavo e luce: il bordo del paralume poggia
 * sull'anello rimasto attorno a `pianta`. Con il power bank comincia sopra di lui (`daMm`): sotto c'è il
 * pieno che regge il coperchio.
 */
export function vuotoSottoParalume(
  wasm: ManifoldToplevel,
  pianta: CrossSection,
  altezza: number,
  tieni: Tieni,
  daMm = -1,
): Manifold {
  return tieni(tieni(wasm.Manifold.extrude(pianta, altezza - (daMm - 1))).translate([0, 0, daMm]));
}
