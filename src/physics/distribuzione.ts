import { flussoLm, intensita, type Fotometria } from '../import/fotometria.ts';

/**
 * Come la lampadina distribuisce la luce nelle direzioni. Spiegazione: docs/fisica.md,
 * «Sorgente».
 *
 * Una `Distribuzione` dà l'intensità per lumen emesso (cd/lm, cioè 1/sr) nella direzione `dir`
 * (vettore unitario, coordinate della lampada: millimetri, asse z verso l'alto). Il suo
 * integrale su tutta la sfera vale 1.
 */

export type Vec3 = readonly [number, number, number];
export type Distribuzione = (dir: Vec3) => number;

/** Stessa intensità in tutte le direzioni: Φ / 4π. */
export const distribuzioneIsotropa: Distribuzione = () => 1 / (4 * Math.PI);

const RAD = Math.PI / 180;

/**
 * Lampadina con l'angolo del fascio dichiarato (ampiezza a metà intensità), da 0 a 360°: lobo
 * I(θ) ∝ ((1 + cos θ) / 2)ᵖ attorno all'asse, con p tale che l'intensità a metà dell'angolo del
 * fascio sia metà di quella sull'asse. Vale su tutta la sfera, quindi copre con la stessa formula
 * faretti stretti, lampadine a 150–300° (un po' di luce anche all'indietro) e 360° (isotropa, p = 0),
 * senza salti. Normalizzazione: ∫ ((1 + cos θ) / 2)ᵖ dΩ = 4π / (p + 1).
 */
export function distribuzioneDaFascio(
  angoloFascioDeg: number,
  asse: Vec3 = [0, 0, -1],
): Distribuzione {
  if (!(angoloFascioDeg > 0)) throw new RangeError('Angolo del fascio non positivo');
  if (angoloFascioDeg >= 360) return distribuzioneIsotropa;
  const p = Math.log(0.5) / Math.log((1 + Math.cos((angoloFascioDeg / 2) * RAD)) / 2);
  const k = (p + 1) / (4 * Math.PI);
  const lunghezza = Math.hypot(...asse);
  const [ax, ay, az] = asse.map((v) => v / lunghezza) as [number, number, number];
  return ([x, y, z]) => k * ((1 + x * ax + y * ay + z * az) / 2) ** p;
}

/**
 * Sorgente piatta che emette da una faccia sola (kit LED piatto, compito 9.1c): legge del coseno
 * (lambertiana) attorno alla normale `asse` della faccia, I(θ) ∝ cos θ, tagliata a metà
 * dell'angolo del fascio dichiarato (se è sotto i 180°) e nulla dietro la faccia, dove stanno
 * circuito e driver. Normalizzazione: ∫ cos θ dΩ sul cono di semiampiezza θc = π sin² θc.
 * Senza fascio dichiarato (null) o con 180° e più: tutto l'emisfero anteriore.
 */
export function distribuzioneLambertiana(
  angoloFascioDeg: number | null,
  asse: Vec3 = [0, 0, -1],
): Distribuzione {
  if (angoloFascioDeg !== null && !(angoloFascioDeg > 0))
    throw new RangeError('Angolo del fascio non positivo');
  const semiampiezza = Math.min(90, (angoloFascioDeg ?? 180) / 2) * RAD;
  const cosTaglio = Math.cos(semiampiezza);
  const k = 1 / (Math.PI * Math.sin(semiampiezza) ** 2);
  const lunghezza = Math.hypot(...asse);
  const [ax, ay, az] = asse.map((v) => v / lunghezza) as [number, number, number];
  return ([x, y, z]) => {
    const c = x * ax + y * ay + z * az;
    return c > 0 && c >= cosTaglio ? k * c : 0;
  };
}

/** La stessa distribuzione con l'asse verticale capovolto (z → −z). */
export function capovolgiDistribuzione(d: Distribuzione): Distribuzione {
  return ([x, y, z]) => d([x, y, -z]);
}

/**
 * Distribuzione da un file IES o LDT importato (src/import/fotometria.ts): γ = 0° verso il basso
 * (−z), piano C0 verso +x, C90 verso +y. Le intensità si dividono per il flusso del file.
 */
export function distribuzioneDaFotometria(f: Fotometria): Distribuzione {
  const flusso = flussoLm(f);
  if (!(flusso > 0)) throw new RangeError('Il file fotometrico non emette luce');
  return ([x, y, z]) => {
    const gamma = Math.acos(Math.max(-1, Math.min(1, -z))) / RAD;
    const c = (Math.atan2(y, x) / RAD + 360) % 360;
    return intensita(f, c, gamma) / flusso;
  };
}

/**
 * Illuminamento (lux) prodotto da una sorgente puntiforme: E = I · cos θ / d², con I in candele,
 * d in metri e θ l'angolo tra la luce e la normale della superficie (legge dell'inverso del
 * quadrato).
 */
export function illuminamentoPuntiformeLux(
  intensitaCd: number,
  distanzaM: number,
  cosIncidenza = 1,
): number {
  if (!(distanzaM > 0)) throw new RangeError('Distanza non positiva');
  return (intensitaCd * Math.max(0, cosIncidenza)) / (distanzaM * distanzaM);
}
