import { Matrix4, Plane, Vector3 } from 'three';
import type { PareteStanza } from '../physics/illuminamento.ts';
import {
  inScena,
  limitaApertura,
  rettangoloApertura,
  sistemaParete,
  type Apertura,
  type MisureStanza,
  type Punto3,
} from './stanza.ts';

/**
 * Geometria della scena di notte (compito 5.3c): rettangoli della heatmap, specchio dei vetri e
 * piani di ritaglio del riflesso, inquadratura della vista da fuori. Funzioni pure.
 */

/** Distanza della heatmap dalla sua superficie (m): evita lo «z-fighting» con pareti e pavimento. */
export const SCOSTAMENTO_HEATMAP_M = 0.004;

/** Superficie di una griglia dei lux (coordinate assolute di src/physics/illuminamento.ts). */
export type SuperficieHeatmap = 'pavimento' | 'pianoLavoro' | PareteStanza;

/**
 * Angoli (coordinate della stanza) del rettangolo di una griglia: nell'ordine (u, v) = (0, 0),
 * (L_u, 0), (L_u, L_v), (0, L_v), già antiorari visti dall'interno della stanza (la faccia si vede
 * da dentro). `quotaM` serve solo per il piano di lavoro.
 */
export function angoliGriglia(
  superficie: SuperficieHeatmap,
  m: MisureStanza,
  quotaM = 0,
): { angoli: [Punto3, Punto3, Punto3, Punto3]; uv: [number, number][] } {
  const { larghezzaM: l, profonditaM: p, altezzaM: h } = m;
  const e = SCOSTAMENTO_HEATMAP_M;
  const punto = (u: number, v: number): Punto3 => {
    switch (superficie) {
      case 'pavimento':
        return [u, v, e];
      case 'pianoLavoro':
        return [u, v, quotaM];
      case 'frontale':
        return [u, e, v];
      case 'posteriore':
        return [u, p - e, v];
      case 'sinistra':
        return [e, u, v];
      case 'destra':
        return [l - e, u, v];
    }
  };
  const orizzontale = superficie === 'pavimento' || superficie === 'pianoLavoro';
  const lu = superficie === 'sinistra' || superficie === 'destra' ? p : l;
  const lv = orizzontale ? p : h;
  const angoli: [Punto3, Punto3, Punto3, Punto3] = [
    punto(0, 0),
    punto(lu, 0),
    punto(lu, lv),
    punto(0, lv),
  ];
  const uv: [number, number][] = [
    [0, 0],
    [1, 0],
    [1, 1],
    [0, 1],
  ];
  // Verso l'interno: +z per i piani orizzontali, +y/−y/+x/−x per le pareti. Se (u × v) guarda
  // fuori, si inverte l'ordine (la heatmap si disegna solo dal lato della stanza).
  const normale: Record<SuperficieHeatmap, Punto3> = {
    pavimento: [0, 0, 1],
    pianoLavoro: [0, 0, 1],
    frontale: [0, 1, 0],
    posteriore: [0, -1, 0],
    sinistra: [1, 0, 0],
    destra: [-1, 0, 0],
  };
  const [a, b, , d] = angoli;
  const du = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  const dv = [d[0] - a[0], d[1] - a[1], d[2] - a[2]];
  const n = normale[superficie];
  const croce = [
    (du[1] ?? 0) * (dv[2] ?? 0) - (du[2] ?? 0) * (dv[1] ?? 0),
    (du[2] ?? 0) * (dv[0] ?? 0) - (du[0] ?? 0) * (dv[2] ?? 0),
    (du[0] ?? 0) * (dv[1] ?? 0) - (du[1] ?? 0) * (dv[0] ?? 0),
  ];
  const verso = (croce[0] ?? 0) * n[0] + (croce[1] ?? 0) * n[1] + (croce[2] ?? 0) * n[2];
  if (verso < 0) {
    return {
      angoli: [angoli[0], angoli[3], angoli[2], angoli[1]],
      uv: [
        [0, 0],
        [0, 1],
        [1, 1],
        [1, 0],
      ],
    };
  }
  return { angoli, uv };
}

/** Vetro di un'apertura nella scena (coordinate della scena, stanza non traslata). */
export interface VetroScena {
  id: string;
  /** Angoli del vetro, antiorari visti dall'interno. */
  angoli: [Vector3, Vector3, Vector3, Vector3];
  /** Normale verso l'interno della stanza. */
  normale: Vector3;
}

/**
 * Vetri che di notte riflettono la stanza: finestre con vetro e porte chiuse con vetro (nel piano
 * della parete). Coordinate della scena senza la traslazione della stanza.
 */
export function vetriRiflettenti(aperture: readonly Apertura[], m: MisureStanza): VetroScena[] {
  return aperture
    .filter((a) => a.vetro !== 'nessuno' && (a.tipo === 'finestra' || !a.aperta))
    .map((grezza) => {
      const a = limitaApertura(grezza, m);
      const s = sistemaParete(a.parete, m.larghezzaM, m.profonditaM);
      const r = rettangoloApertura(a);
      const su = (u: number, v: number) =>
        new Vector3(
          ...inScena([s.origine[0] + s.direzione[0] * u, s.origine[1] + s.direzione[1] * u, v]),
        );
      return {
        id: a.id,
        angoli: [su(r.u0, r.v0), su(r.u1, r.v0), su(r.u1, r.v1), su(r.u0, r.v1)],
        normale: new Vector3(...inScena([s.normale[0], s.normale[1], 0])),
      };
    });
}

/** Matrice di riflessione nel piano passante per `punto` con normale `normale` (unitaria). */
export function matriceSpecchio(punto: Vector3, normale: Vector3): Matrix4 {
  const n = normale.clone().normalize();
  const c = n.dot(punto);
  const { x, y, z } = n;
  // x' = x − 2 (n·x − c) n
  return new Matrix4().set(
    1 - 2 * x * x,
    -2 * x * y,
    -2 * x * z,
    2 * c * x,
    -2 * x * y,
    1 - 2 * y * y,
    -2 * y * z,
    2 * c * y,
    -2 * x * z,
    -2 * y * z,
    1 - 2 * z * z,
    2 * c * z,
    0,
    0,
    0,
    1,
  );
}

/**
 * Piani di ritaglio del riflesso: la piramide che parte dall'occhio e passa per i bordi del vetro.
 * Il riflesso si vede solo attraverso il vetro. Restituisce null se l'occhio non è dal lato della
 * stanza (da fuori il riflesso non si vede). three.js scarta i punti dal lato negativo dei piani.
 */
export function pianiRitaglio(
  occhio: Vector3,
  angoli: readonly [Vector3, Vector3, Vector3, Vector3],
  normale: Vector3,
  piani: [Plane, Plane, Plane, Plane] = [new Plane(), new Plane(), new Plane(), new Plane()],
): [Plane, Plane, Plane, Plane] | null {
  const a0 = angoli[0];
  if (occhio.clone().sub(a0).dot(normale) <= 1e-6) return null;
  // Un punto dietro il centro del vetro, sicuramente dentro la piramide.
  const centro = new Vector3();
  for (const p of angoli) centro.add(p);
  centro.multiplyScalar(0.25);
  const dentro = centro.clone().add(centro.clone().sub(occhio));
  piani.forEach((piano, i) => {
    piano.setFromCoplanarPoints(occhio, angoli[i] ?? a0, angoli[(i + 1) % 4] ?? a0);
    if (piano.distanceToPoint(dentro) < 0) piano.negate();
  });
  return piani;
}

/** Inquadratura della vista da fuori: camera davanti all'apertura, fuori, alla quota del suo centro. */
export function inquadraturaDaFuori(
  apertura: Apertura,
  m: MisureStanza,
): { camera: Punto3; bersaglio: Punto3 } {
  const a = limitaApertura(apertura, m);
  const s = sistemaParete(a.parete, m.larghezzaM, m.profonditaM);
  const r = rettangoloApertura(a);
  const u = (r.u0 + r.u1) / 2;
  const v = (r.v0 + r.v1) / 2;
  const centro: Punto3 = [s.origine[0] + s.direzione[0] * u, s.origine[1] + s.direzione[1] * u, v];
  // Abbastanza lontano da vedere tutta la parete, ma con la finestra al centro.
  const distanza = Math.max(3, s.lunghezza * 1.2, m.altezzaM * 2);
  return {
    bersaglio: inScena(centro),
    camera: inScena([centro[0] - s.normale[0] * distanza, centro[1] - s.normale[1] * distanza, v]),
  };
}
