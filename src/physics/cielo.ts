import { CIELO_SERENO_CIE, LUMINANZA_ZENIT_RADIANCE } from './constants.ts';
import type { Vec3 } from './distribuzione.ts';

/**
 * Modelli di cielo CIE sereno e coperto (compito 6.1b): luminanza di ogni direzione del cielo,
 * luminanza allo zenit e illuminamento orizzontale esterno. Spiegazione: docs/fisica.md, «Cielo e
 * fattore di luce diurna». Funzioni pure.
 *
 * Le direzioni sono versori con z in alto (sistema della stanza o qualsiasi sistema con z
 * verticale): l'altezza di una direzione sopra l'orizzonte è asin(z). Il terreno (z ≤ 0) è nero:
 * la luce riflessa dal suolo non è considerata.
 */

export type Cielo = 'sereno' | 'coperto';

const RAD = Math.PI / 180;

/**
 * Luminanza relativa L/Lz del cielo nella direzione `o` (versore verso il cielo). Per il cielo
 * sereno serve il versore verso il sole `s` con il sole sopra l'orizzonte; vale 1 allo zenit.
 * Zero sotto l'orizzonte.
 */
export function luminanzaRelativaCielo(cielo: Cielo, o: Vec3, s: Vec3 | null): number {
  const sinPhi = o[2];
  if (sinPhi <= 0) return 0;
  if (cielo === 'coperto') return (1 + 2 * sinPhi) / 3;
  if (!s || s[2] <= 0) return 0;
  const { a, b, c, d, e, n } = CIELO_SERENO_CIE;
  const cosGamma = Math.min(1, Math.max(-1, o[0] * s[0] + o[1] * s[1] + o[2] * s[2]));
  const gamma = Math.acos(cosGamma);
  const zenitSole = Math.acos(Math.min(1, s[2]));
  const indicatrice = a + b * Math.exp(c * gamma) + d * cosGamma * cosGamma;
  const gradazione = 1 - Math.exp(e / sinPhi);
  const allZenit = n * (a + b * Math.exp(c * zenitSole) + d * s[2] * s[2]);
  return (indicatrice * gradazione) / allZenit;
}

/**
 * Luminanza allo zenit (cd/m²) con il sole all'altezza data (gradi), formule di Radiance gensky.
 * Zero con il sole sotto l'orizzonte: il crepuscolo non è modellato.
 */
export function luminanzaZenitCdM2(cielo: Cielo, altezzaSoleDeg: number): number {
  if (!(altezzaSoleDeg > 0)) return 0;
  const h = Math.min(altezzaSoleDeg, 90) * RAD;
  let kcd: number;
  if (cielo === 'coperto') {
    const { pendenzaKcd, costanteKcd } = LUMINANZA_ZENIT_RADIANCE.coperto;
    kcd = pendenzaKcd * Math.sin(h) + costanteKcd;
  } else {
    const { torbidita, a, b, costanteKcd } = LUMINANZA_ZENIT_RADIANCE.sereno;
    // tan(90°) = ∞: il sole esattamente allo zenit si limita a 89,9°.
    kcd = (a * torbidita - b) * Math.tan(Math.min(h, 89.9 * RAD)) + costanteKcd;
  }
  return Math.max(0, kcd) * 1000;
}

/** Passi in altezza e azimut dell'integrazione numerica sul cielo (punto medio). */
const PASSI_ALTEZZA = 90;
const PASSI_AZIMUT = 180;

/**
 * Illuminamento orizzontale del cielo diviso per la luminanza allo zenit, E_h/Lz (sr):
 * ∫ (L/Lz)·sin φ·cos φ dφ dθ sull'emisfero. Per il cielo coperto vale esattamente 7π/9; per il
 * sereno si integra numericamente (dipende solo dall'altezza del sole).
 */
export function illuminamentoOrizzontaleRelativo(cielo: Cielo, s: Vec3 | null): number {
  if (cielo === 'coperto') return (7 * Math.PI) / 9;
  if (!s || s[2] <= 0) return 0;
  const dPhi = Math.PI / 2 / PASSI_ALTEZZA;
  const dTheta = (2 * Math.PI) / PASSI_AZIMUT;
  let somma = 0;
  for (let i = 0; i < PASSI_ALTEZZA; i++) {
    const phi = (i + 0.5) * dPhi;
    const sinPhi = Math.sin(phi);
    const cosPhi = Math.cos(phi);
    for (let j = 0; j < PASSI_AZIMUT; j++) {
      const theta = (j + 0.5) * dTheta;
      const o: Vec3 = [cosPhi * Math.cos(theta), cosPhi * Math.sin(theta), sinPhi];
      somma += luminanzaRelativaCielo(cielo, o, s) * sinPhi * cosPhi;
    }
  }
  return somma * dPhi * dTheta;
}

/**
 * Fattore di luce diurna (%) dato l'illuminamento interno (lx) calcolato con il cielo coperto CIE
 * di luminanza allo zenit unitaria: 100·E / (7π/9), cioè il rapporto con l'illuminamento
 * orizzontale di un piano esterno libero sotto lo stesso cielo.
 */
export function fattoreLuceDiurna(illuminamentoConZenitUnitario: number): number {
  return (100 * illuminamentoConZenitUnitario) / illuminamentoOrizzontaleRelativo('coperto', null);
}
