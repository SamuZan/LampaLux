import type { CrossSection, Manifold, ManifoldToplevel } from 'manifold-3d';
import { femmina } from './giunti.ts';
import { BORDO_ZOCCOLO_MM, type MisureSupporto } from './parametri.ts';
import { cimaIncassoMm, raggioCentro, type Innesto, type VersoStampa } from './regoleBase.ts';
import type { Tieni } from './tieni.ts';

/**
 * Innesto in cima alla base (compito 14.2a): i volumi da togliere per ciò che la base regge. Uguale
 * per la base standard e per quella personalizzata.
 */

/** Cono a 45° che stringe dal raggio `da` al raggio `a` scendendo, con la cima a quota `z`. */
function fondoACono(
  wasm: ManifoldToplevel,
  da: number,
  a: number,
  z: number,
  segmenti: number,
  tieni: Tieni,
): Manifold {
  const altezza = Math.max(da - a, 0.01);
  return tieni(
    tieni(wasm.Manifold.cylinder(altezza, a, da, segmenti)).translate([0, 0, z - altezza]),
  );
}

/** Incastro dello stelo, sede del tubo commerciale, oppure (null) foro del tubetto M10×1 e dado. */
export function vuotiInnesto(
  wasm: ManifoldToplevel,
  innesto: Innesto,
  m: MisureSupporto,
  altezza: number,
  verso: VersoStampa,
  segmenti: number,
  tieni: Tieni,
  /** Quota da cui parte l'incasso del dado, se sotto c'è il vano del power bank. */
  fondoIncassoMm = 0,
): Manifold[] {
  const raggioForo = m.passacavo / 2 + m.gioco / 2;
  const centroMm = raggioCentro(innesto, m);
  if (innesto && 'giunto' in innesto) {
    const cima = tieni(
      femmina(wasm, innesto.giunto, m, segmenti, tieni).translate([0, 0, altezza]),
    );
    const fondo = altezza - m.incastro - 0.5;
    // Diritta, un cono più largo del foro che ha sopra (scanalature della baionetta, creste del filetto)
    // lascerebbe un gradino a sbalzo: basta il nucleo.
    const cimaCono = verso === 'diritta' ? innesto.giunto.raggioNucleo + m.gioco : centroMm;
    return [
      cima,
      fondoACono(wasm, cimaCono, raggioForo, fondo, segmenti, tieni),
      tieni(
        tieni(wasm.Manifold.cylinder(fondo + 1, raggioForo, raggioForo, segmenti)).translate([
          0, 0, -1,
        ]),
      ),
    ];
  }
  if (innesto) {
    const fondo = altezza - m.incastro;
    return [
      tieni(
        tieni(wasm.Manifold.cylinder(m.incastro + 1, centroMm, centroMm, segmenti)).translate([
          0,
          0,
          fondo,
        ]),
      ),
      fondoACono(wasm, centroMm, raggioForo, fondo, segmenti, tieni),
      tieni(
        tieni(wasm.Manifold.cylinder(fondo + 1, raggioForo, raggioForo, segmenti)).translate([
          0, 0, -1,
        ]),
      ),
    ];
  }
  const r = m.raggioRaccordo;
  const profondita = fondoIncassoMm + m.incasso.profondita;
  const vuoti = [
    tieni(tieni(wasm.Manifold.cylinder(altezza + 2, r, r, segmenti)).translate([0, 0, -1])),
    tieni(
      tieni(wasm.Manifold.cylinder(profondita + 1, centroMm, centroMm, segmenti)).translate([
        0, 0, -1,
      ]),
    ),
  ];
  const cono = cimaIncassoMm(m, verso) - m.incasso.profondita;
  if (cono > 0) {
    // Base stampata diritta: il soffitto dell'incasso stringe a 45° fino al foro.
    vuoti.push(
      tieni(
        tieni(wasm.Manifold.cylinder(cono, centroMm, r, segmenti)).translate([0, 0, profondita]),
      ),
    );
  }
  return vuoti;
}

/** Sede in cima alla lampada da terra (`contorno` = paralume più gioco): ci si entra dall'alto. */
export function sedeParalume(
  wasm: ManifoldToplevel,
  contorno: CrossSection,
  altezza: number,
  tieni: Tieni,
): Manifold {
  return tieni(
    tieni(wasm.Manifold.extrude(contorno, BORDO_ZOCCOLO_MM + 1)).translate([
      0,
      0,
      altezza - BORDO_ZOCCOLO_MM,
    ]),
  );
}
