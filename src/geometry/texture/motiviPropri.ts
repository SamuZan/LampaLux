import { valore } from '../parametri.ts';
import type { DefinizioneMotivo, DefinizioneParametro } from '../tipi.ts';
import { frazione, rampa } from './motivi.ts';

/** Motivi scritti per Lampalux (compiti 13.1b e 13.7), non ripresi da altri progetti. */

const PASSO_FILE = 0.5;
const PUNTA = 0.4;
const GRADINO = 0.04;

/** Bordo inferiore arrotondato di una squama: 0 ai lati (x = 0 e 1), PUNTA al centro. */
const bordoSquama = (x: number) => PUNTA * 4 * x * (1 - x);

/**
 * Squame di pesce: file sfalsate di mezza squama, ognuna coperta in alto da quella sopra. Ogni
 * squama sale da 0, dove esce da sotto, a 1 sul bordo inferiore, poi scende con un gradino.
 */
export const squame: DefinizioneMotivo = {
  id: 'squame',
  aspetto: 1,
  parametri: [],
  dettaglio: () => 0.06,
  altezza(u, v) {
    // La fila k ha il bordo a k · PASSO_FILE + bordoSquama; pari e dispari sono sfalsate.
    const y = frazione(v);
    const bordo = (k: number) => k * PASSO_FILE + bordoSquama(frazione(u + (k % 2 ? 0.5 : 0)));
    // Prima fila (dall'alto) il cui bordo sta sotto il punto: è quella che si vede.
    let k = 0;
    while (bordo(k) <= y) k++;
    const sotto = bordo(k);
    const sopra = k > 0 ? bordo(k - 1) : bordo(1) - 2 * PASSO_FILE;
    return ((y - sopra) / (sotto - sopra)) * rampa((sotto - y) / GRADINO);
  },
};

const ONDE_PER_RIPETIZIONE = 2;

/** Quanto serpeggiano le creste, in frazione della ripetizione; 0 = righe orizzontali dritte. */
const ampiezzaOnda: DefinizioneParametro = {
  chiave: 'ampiezzaOnda',
  predefinito: 0.1,
  min: 0,
  max: 0.25,
  passo: 0.01,
  unita: 'rapporto',
};

/** Creste morbide orizzontali che serpeggiano. */
export const onde: DefinizioneMotivo = {
  id: 'onde',
  aspetto: 1,
  parametri: [ampiezzaOnda],
  // Mezza onda, misurata di traverso alla cresta dove è più inclinata.
  dettaglio: (valori) =>
    0.5 / ONDE_PER_RIPETIZIONE / Math.hypot(1, 2 * Math.PI * valore(valori, ampiezzaOnda)),
  altezza(u, v, valori) {
    const cresta = valore(valori, ampiezzaOnda) * Math.sin(2 * Math.PI * u);
    return 0.5 + 0.5 * Math.cos(2 * Math.PI * ONDE_PER_RIPETIZIONE * (v + cresta));
  },
};

const LUNGHEZZA_FOGLIA = 0.96;
const MEZZA_LARGHEZZA_FOGLIA = 0.29;
const PASSO_NERVATURE = 0.16;
const PENDENZA_NERVATURE = 0.9;

/** Distanza dal centro sul giro, tra -0,5 e 0,5. */
const scarto = (x: number, centro: number) => frazione(x - centro + 0.5) - 0.5;

/** 0 sull'asse di una nervatura, 1 fuori. */
const fuoriNervatura = (distanza: number) => rampa((distanza - 0.006) / 0.024);

/** Foglia centrata nell'origine; `y` cresce verso la punta. */
function foglia(x: number, y: number): number {
  const lungo = y / LUNGHEZZA_FOGLIA + 0.5;
  if (lungo <= 0 || lungo >= 1) return 0;
  // L'esponente sposta la parte più larga verso il gambo.
  const mezzaLarghezza = MEZZA_LARGHEZZA_FOGLIA * Math.sin(Math.PI * lungo ** 0.8);
  const traverso = Math.abs(x);
  if (traverso >= mezzaLarghezza) return 0;
  const p = frazione((y - PENDENZA_NERVATURE * traverso) / PASSO_NERVATURE);
  const laterale = (Math.min(p, 1 - p) * PASSO_NERVATURE) / Math.hypot(1, PENDENZA_NERVATURE);
  const nervatura = Math.min(fuoriNervatura(traverso), fuoriNervatura(laterale));
  const bombatura = 1 - 0.25 * (traverso / mezzaLarghezza) ** 2;
  return rampa((mezzaLarghezza - traverso) / 0.05) * bombatura * (0.45 + 0.55 * nervatura);
}

/** Foglie con le nervature incise, in colonne sfalsate: una con la punta in su, una in giù. */
export const foglie: DefinizioneMotivo = {
  id: 'foglie',
  aspetto: 1,
  parametri: [],
  dettaglio: () => 0.03,
  // Con i 20 mm predefiniti le nervature si perdono.
  ripetizioneMm: 40,
  altezza: (u, v) =>
    Math.max(foglia(scarto(u, 0.25), -scarto(v, 0.5)), foglia(scarto(u, 0.75), scarto(v, 0))),
};

const NASTRI = 4;

/** Tratto visibile di un nastro: piatto, coi bordi smussati, più basso dove passa sotto. */
const nastro = (traverso: number, lungo: number) =>
  rampa(Math.min(traverso, 1 - traverso) / 0.3) *
  rampa(Math.min(lungo, 1 - lungo) / 0.15) *
  (0.7 + 0.3 * Math.sin(Math.PI * lungo));

/**
 * Fibra di carbonio, armatura «twill 2/2»: ogni nastro passa sopra due e sotto due, un posto più in
 * là a ogni fila. Ne nascono le diagonali.
 */
export const carbonio: DefinizioneMotivo = {
  id: 'carbonio',
  aspetto: 1,
  parametri: [],
  dettaglio: () => 0.075,
  altezza(u, v) {
    const x = frazione(u) * NASTRI;
    const y = frazione(v) * NASTRI;
    const [fx, fy] = [frazione(x), frazione(y)];
    const posto = (Math.floor(x) + Math.floor(y)) % 4;
    return posto < 2 ? nastro(fx, (posto + fy) / 2) : nastro(fy, (posto - 2 + fx) / 2);
  },
};
