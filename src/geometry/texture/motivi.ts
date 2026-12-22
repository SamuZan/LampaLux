/*
 * Motivi geometrici per le texture a rilievo (compito 13.1b).
 *
 * Adattati da Texgrove, `crates/texgrove-core/src/pattern.rs`:
 *   https://github.com/DonDavis-vibe/Texgrove
 *   commit 6c4c05a7a1f0ae945ed424ed73d15a380777c299, licenza MIT (scelta tra «MIT OR Apache-2.0»),
 *   © 2026 Davis (German Redneck Engineering).
 * Testo della licenza: scripts/licenze-codice-adattato/texgrove.txt → THIRD_PARTY_LICENSES.txt.
 * Differenze rispetto all'originale:
 *   - TypeScript, numeri a 64 bit invece di 32 (l'hash delle cellule resta a 32 bit interi);
 *   - larghezza della fuga (esagoni, cellule, mattoni) e del rilievo (strisce) regolabili: con i
 *     valori predefiniti la formula è quella originale; il dettaglio segue questi parametri;
 *   - manca `Noise`, che stampato sembra un difetto.
 * I motivi scritti in casa stanno in motiviPropri.ts.
 */
import { valore } from '../parametri.ts';
import type { DefinizioneMotivo, DefinizioneParametro } from '../tipi.ts';

const TAU = 2 * Math.PI;
const RADICE_3 = Math.sqrt(3);

/** Parte frazionaria, sempre in 0-1 anche per i negativi. */
export const frazione = (x: number) => x - Math.floor(x);

/** 0 sotto 0, 1 sopra 1, salita morbida in mezzo. */
export function rampa(x: number): number {
  const t = Math.min(Math.max(x, 0), 1);
  return t * t * (3 - 2 * t);
}

/** Tenda: 0 sui numeri interi, 1 a metà tra due interi. */
const tenda = (x: number) => 1 - Math.abs(2 * frazione(x) - 1);

/** Mezzo cerchio di raggio 1: 1 al centro, 0 da ±1 in poi. */
const arco = (x2: number) => Math.sqrt(Math.max(1 - x2, 0));

/** Numero «mescolato» per una cella: uguale su ogni dispositivo. Moltiplicazioni a 32 bit. */
function hash(x: number, y: number, sale: number): number {
  let h = Math.imul(x, 0x9e3779b1) ^ Math.imul(y, 0x85ebca77) ^ Math.imul(sale, 0xc2b2ae3d);
  h ^= h >>> 15;
  h = Math.imul(h, 0x2c1b3c6d);
  h ^= h >>> 12;
  h = Math.imul(h, 0x297a2d39);
  return (h ^ (h >>> 15)) >>> 0;
}

/** Da hash a numero 0-1 (24 bit). */
const unita = (h: number) => (h >>> 8) / 2 ** 24;

/** Larghezza della fuga, in frazione della larghezza della ripetizione. */
const fuga = (predefinito: number, min: number, max: number): DefinizioneParametro => ({
  chiave: 'larghezzaFuga',
  predefinito,
  min,
  max,
  passo: 0.01,
  unita: 'rapporto',
});

/** Piccole piramidi tra solchi incrociati. */
export const godronatura: DefinizioneMotivo = {
  id: 'godronatura',
  aspetto: 1,
  parametri: [],
  dettaglio: () => 0.25,
  altezza: (u, v) => Math.min(tenda(u + v), tenda(u - v)),
};

/** Solchi a V affiancati, verticali. */
export const righe: DefinizioneMotivo = {
  id: 'righe',
  aspetto: 1,
  parametri: [],
  dettaglio: () => 0.5,
  altezza: (u) => tenda(u),
};

/** Coste tonde affiancate, verticali. */
export const millerighe: DefinizioneMotivo = {
  id: 'millerighe',
  aspetto: 1,
  parametri: [],
  dettaglio: () => 0.25,
  altezza: (u) => arco((2 * frazione(u) - 1) ** 2),
};

const larghezzaRilievo: DefinizioneParametro = {
  chiave: 'larghezzaRilievo',
  predefinito: 0.5,
  min: 0.2,
  max: 0.8,
  passo: 0.05,
  unita: 'rapporto',
};

/** Strisce piatte verticali: una parte in rilievo, l'altra no. */
export const strisce: DefinizioneMotivo = {
  id: 'strisce',
  aspetto: 1,
  parametri: [larghezzaRilievo],
  dettaglio: () => 0.08,
  altezza: (u, _v, valori) =>
    rampa((valore(valori, larghezzaRilievo) / 2 - Math.abs(frazione(u) - 0.5)) / 0.04 + 0.5),
};

/** Mezze sfere su una griglia quadrata. */
export const bolle: DefinizioneMotivo = {
  id: 'bolle',
  aspetto: 1,
  parametri: [],
  dettaglio: () => 0.2,
  altezza: (u, v) => arco(((frazione(u) - 0.5) ** 2 + (frazione(v) - 0.5) ** 2) / 0.36 ** 2),
};

const fugaEsagoni = fuga(0.16, 0.04, 0.4);

/** Nido d'ape: esagoni in rilievo con un canale in mezzo. */
export const esagoni: DefinizioneMotivo = {
  id: 'esagoni',
  aspetto: RADICE_3,
  parametri: [fugaEsagoni],
  dettaglio: (valori) => Math.min(0.06, valore(valori, fugaEsagoni)),
  altezza(u, v, valori) {
    // Centri a distanza 1 nella riga, righe distanti √3/2 e sfalsate di mezzo passo.
    const x = frazione(u);
    const y = frazione(v) * RADICE_3;
    const distanza = (cx: number, cy: number) => {
      const dx = Math.abs(x - cx);
      return Math.max(dx, 0.5 * dx + (RADICE_3 / 2) * Math.abs(y - cy));
    };
    const d = Math.min(
      distanza(0, 0),
      distanza(1, 0),
      distanza(0.5, RADICE_3 / 2),
      distanza(0, RADICE_3),
      distanza(1, RADICE_3),
    );
    // 0,5 è il confine tra due esagoni: metà del canale sta da una parte e metà dall'altra.
    return rampa((0.5 - valore(valori, fugaEsagoni) / 2 - d) / 0.06);
  },
};

const CELLE = 5;
const fugaCellule = fuga(0.05, 0.03, 0.1);

/** Cellule irregolari, come argilla screpolata o il manto di una giraffa. */
export const cellule: DefinizioneMotivo = {
  id: 'cellule',
  aspetto: 1,
  parametri: [fugaCellule],
  dettaglio: (valori) => 0.8 * valore(valori, fugaCellule),
  altezza(u, v, valori) {
    const x = frazione(u) * CELLE;
    const y = frazione(v) * CELLE;
    const cx = Math.floor(x);
    const cy = Math.floor(y);
    let primo = Infinity;
    let secondo = Infinity;
    for (let j = cy - 1; j <= cy + 1; j++) {
      for (let i = cx - 1; i <= cx + 1; i++) {
        const ci = (i + CELLE) % CELLE;
        const cj = (j + CELLE) % CELLE;
        const px = i + 0.15 + 0.7 * unita(hash(ci, cj, 1));
        const py = j + 0.15 + 0.7 * unita(hash(ci, cj, 2));
        const d = Math.sqrt((x - px) ** 2 + (y - py) ** 2);
        if (d < primo) {
          secondo = primo;
          primo = d;
        } else if (d < secondo) secondo = d;
      }
    }
    // Vicino a un confine i due semi più vicini sono alla stessa distanza: lì c'è il solco.
    return rampa((secondo - primo) / (CELLE * valore(valori, fugaCellule)));
  },
};

const fugaMattoni = fuga(0.06, 0.02, 0.2);

/** Mattoni sfalsati di mezzo, con le fughe; due corsi per ripetizione. */
export const mattoni: DefinizioneMotivo = {
  id: 'mattoni',
  aspetto: 1,
  parametri: [fugaMattoni],
  dettaglio: (valori) => Math.min(0.06, valore(valori, fugaMattoni)),
  altezza(u, v, valori) {
    const corso = frazione(v) < 0.5 ? 0 : 0.5;
    const lungo = frazione(u + corso);
    const traverso = frazione(v * 2);
    const bordo = Math.min(lungo, 1 - lungo, 0.5 * traverso, 0.5 * (1 - traverso));
    return rampa((bordo - valore(valori, fugaMattoni) / 2) / 0.03);
  },
};

/** Fili che passano uno sopra e uno sotto l'altro, due per verso. */
export const intreccio: DefinizioneMotivo = {
  id: 'intreccio',
  aspetto: 1,
  parametri: [],
  dettaglio: () => 0.15,
  altezza(u, v) {
    let h = 0;
    for (const k of [0, 1]) {
      const profilo = (traverso: number) =>
        arco(((frazione(traverso) - (0.25 + 0.5 * k)) / 0.23) ** 2);
      const alzata = (lungo: number) => 0.5 + 0.5 * Math.cos(TAU * (lungo - 0.25 + 0.5 * k));
      h = Math.max(
        h,
        profilo(v) * (0.35 + 0.65 * alzata(u)),
        profilo(u) * (0.35 + 0.65 * (1 - alzata(v))),
      );
    }
    return h;
  },
};
