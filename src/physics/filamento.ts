import { convertRgbToLrgb } from 'culori/fn';
import { SOGLIA_TRASMISSIONE_TD } from './constants.ts';
import { quotaLumenPerBanda } from './colore.ts';
import { RIFLETTANZA_INFINITA_MASSIMA, riflettanzaFresnel } from './parete.ts';
import { N_CAMPIONI, type Bande } from './spettro.ts';

/**
 * Dal TD di HueForge (e dal colore HEX del filamento) all'attenuazione α per banda usata da
 * parete.ts e paralume.ts, e dal colore HEX alla riflettanza R∞ dei materiali che diffondono.
 * Spiegazione e limiti: docs/fisica.md, «Dal TD al coefficiente di assorbimento».
 *
 * - Il TD fissa il livello: allo spessore TD la trasmissione luminosa totale della lastra, con le
 *   due riflessioni di Fresnel, vale SOGLIA_TRASMISSIONE_TD (10%, stima interna).
 * - Il colore HEX fissa i rapporti tra le bande: un filamento rosso lascia passare il rosso più
 *   del blu, nella stessa proporzione dei canali lineari del suo colore.
 */

/** Il più piccolo canale esprimibile con un HEX (mezzo gradino su 255), in luce lineare. */
const CANALE_MINIMO = convertRgbToLrgb({ r: 0.5 / 255, g: 0, b: 0 }).r;

/** Peso dei lumen di ogni banda per uno spettro piatto (energia uguale): somma 1. */
const QUOTE_SPETTRO_PIATTO: Bande = quotaLumenPerBanda(new Array<number>(N_CAMPIONI).fill(1));

/** Legge "#RRGGBB" (con o senza #) nei tre canali codificati 0–1. */
export function leggiHex(hex: string): [number, number, number] {
  const m = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex.trim());
  if (!m) throw new RangeError(`Colore HEX non valido: ${hex}`);
  return [m[1], m[2], m[3]].map((c) => parseInt(c ?? '0', 16) / 255) as [number, number, number];
}

/**
 * Forma spettrale relativa del colore sulle 8 bande da 50 nm: blu nelle bande 380–480 nm, verde in
 * 530–580, rosso da 630 nm in su; le bande di passaggio 480–530 e 580–630 prendono la media dei due
 * canali vicini. Canali lineari (sRGB → luce), mai sotto CANALE_MINIMO, così nessuna banda risulta
 * opaca del tutto per un HEX con un canale a zero.
 */
export function formaBandeDaHex(hex: string): Bande {
  const [r, g, b] = leggiHex(hex);
  const l = convertRgbToLrgb({ r, g, b });
  const [R, G, B] = [l.r, l.g, l.b].map((c) => Math.max(CANALE_MINIMO, c)) as [
    number,
    number,
    number,
  ];
  return [B, B, (B + G) / 2, G, (G + R) / 2, R, R, R];
}

/**
 * Riflettanza R∞ per banda di un filamento coprente, dal suo colore HEX: il colore visto in
 * riflessione di un pezzo spesso è proprio la luce che il materiale rimanda indietro diffondendola.
 * Stessa forma per bande di `formaBandeDaHex` (canali lineari), al massimo
 * RIFLETTANZA_INFINITA_MASSIMA. Stima interna, sourceId: lampalux-stima-diffusione-hex.
 */
export function riflettanzaDaHex(hex: string): Bande {
  return formaBandeDaHex(hex).map((c) => Math.min(RIFLETTANZA_INFINITA_MASSIMA, c));
}

/**
 * Attenuazione del corpo della lastra che lascia passare la frazione `t` sullo spessore unitario
 * (x = α·d), inversa di `corpoKubelkaMunk` (parete.ts): da b / (a·sinh x + b·cosh x) = t si ha
 * e^x = (b/t + √((b/t)² + 1)) / (a + b), usando a² − b² = 1. Con R∞ = 0: x = −ln t.
 */
function attenuazioneDaTrasmissione(t: number, riflettanzaInfinita: number): number {
  if (t >= 1) return 0;
  const rInf = Math.min(RIFLETTANZA_INFINITA_MASSIMA, Math.max(0, riflettanzaInfinita));
  if (rInf === 0) return -Math.log(t);
  const a = (1 + rInf * rInf) / (2 * rInf);
  const b = (1 - rInf * rInf) / (2 * rInf);
  const q = b / t;
  return Math.log((q + Math.sqrt(q * q + 1)) / (a + b));
}

/**
 * Attenuazione per banda (1/mm) da TD (mm), colore HEX e riflettanza R∞ per banda (tutta zero per
 * i materiali che non diffondono, `riflettanzaDaHex` per quelli coprenti).
 * Per ogni banda: T_b = soglia · s_b / s̄, dove s è la forma del colore e s̄ la sua media pesata con
 * V(λ); così la trasmissione luminosa al TD vale esattamente la soglia. Poi α_b è l'attenuazione
 * per cui la lastra spessa TD, a incidenza normale, trasmette T_b: (1 − R)² · T_KM(α_b·TD) = T_b
 * (parete.ts). Le bande che dovrebbero passare più di (1 − R)² hanno α = 0: in quel caso (colori
 * molto saturi) la trasmissione luminosa al TD resta un po' sotto la soglia.
 */
export function alphaDaTd(
  tdMm: number,
  hex: string,
  indiceRifrazione: number,
  riflettanzaInfinita: Bande,
): Bande {
  if (!(tdMm > 0)) throw new RangeError('TD non positivo');
  const forma = formaBandeDaHex(hex);
  const media = forma.reduce((s, v, i) => s + v * (QUOTE_SPETTRO_PIATTO[i] ?? 0), 0);
  const passaggio = (1 - riflettanzaFresnel(indiceRifrazione, 0)) ** 2;
  return forma.map((s, i) => {
    const trasmessa = (SOGLIA_TRASMISSIONE_TD * s) / media;
    return attenuazioneDaTrasmissione(trasmessa / passaggio, riflettanzaInfinita[i] ?? 0) / tdMm;
  });
}
