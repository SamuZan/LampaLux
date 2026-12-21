/*
 * Colori della scala adattati da «viridis» (mpl-colormaps), di Nathaniel J. Smith, Stefan van der
 * Walt ed Eric Firing: https://github.com/BIDS/colormap, file colormaps.py (`_viridis_data`, ramo
 * master, consultato il 2026-11-05), licenza CC0-1.0. Si usano 9 dei 256 colori (indici 0, 32, 64,
 * 96, 128, 159, 191, 223, 255). Voce in src/data/credits.manual.json.
 */
import type { GrigliaLux } from '../physics/illuminamento.ts';

/**
 * Scale a falsi colori della heatmap (compito 5.3c; giorno e fattore di luce diurna dal 7.0a).
 * Ogni scala è **fissa**, uguale per ogni progetto (si possono confrontare due immagini), a fasce:
 * ogni colore è un intervallo scritto nella legenda. Le soglie seguono la serie 1–2–5, quasi a
 * passi uguali in scala logaritmica, perché l'occhio percepisce i rapporti più delle differenze. I
 * colori sono quelli di viridis, pensata per chi distingue male i colori: la luminosità cresce
 * sempre, quindi la scala si legge anche in bianco e nero. Soglie e colori sono scelte di
 * visualizzazione, non dati.
 *
 * - `notte`: lux della lampada, fasce da 2 a 500 lx.
 * - `giorno`: lux con la luce del giorno, fasce da 100 a 20 000 lx (la macchia di sole diretto,
 *   fino a circa 50 000 lx, cade nell'ultima): con la scala della notte tutta la stanza sarebbe
 *   «500 lx e oltre».
 * - `fld`: fattore di luce diurna (%), fasce da 0,5 a 15%.
 */

/** Limiti tra le fasce della notte (lux). Fasce: < 2, 2–5, …, 200–500, ≥ 500. */
export const SOGLIE_LUX = [2, 5, 10, 20, 50, 100, 200, 500] as const;
/** Limiti tra le fasce del giorno (lux). Fasce: < 100, 100–200, …, 10 000–20 000, ≥ 20 000. */
export const SOGLIE_LUX_GIORNO = [100, 200, 500, 1000, 2000, 5000, 10000, 20000] as const;
/** Limiti tra le fasce del fattore di luce diurna (%). Fasce: < 0,5, 0,5–1, …, ≥ 15. */
export const SOGLIE_FLD = [0.5, 1, 2, 3, 5, 7, 10, 15] as const;

/** viridis agli indici 0, 32, 64, 96, 128, 159, 191, 223, 255 (sRGB 0–1). */
const VIRIDIS_9: readonly (readonly [number, number, number])[] = [
  [0.267004, 0.004874, 0.329415],
  [0.278826, 0.17549, 0.483397],
  [0.229739, 0.322361, 0.545706],
  [0.172719, 0.448791, 0.557885],
  [0.127568, 0.566949, 0.550556],
  [0.153894, 0.680203, 0.504172],
  [0.360741, 0.785964, 0.387814],
  [0.668054, 0.861999, 0.196293],
  [0.993248, 0.906157, 0.143936],
];

const a8 = (x: number) => Math.round(x * 255);
const esa = (x: number) => a8(x).toString(16).padStart(2, '0');

export interface FasciaLux {
  /** Limite inferiore (nell'unità della scala: lux o %), compreso. */
  da: number;
  /** Limite superiore, escluso; null per l'ultima fascia. */
  a: number | null;
  /** Colore sRGB `#rrggbb`. */
  colore: string;
  rgb: readonly [number, number, number];
}

/** Le 9 fasce di una scala con 8 soglie, dalla più buia alla più luminosa. */
function fasce(soglie: readonly number[]): readonly FasciaLux[] {
  return VIRIDIS_9.map(([r, g, b], i) => ({
    da: i === 0 ? 0 : (soglie[i - 1] ?? 0),
    a: soglie[i] ?? null,
    colore: `#${esa(r)}${esa(g)}${esa(b)}`,
    rgb: [a8(r), a8(g), a8(b)],
  }));
}

export type IdScala = 'notte' | 'giorno' | 'fld';

export interface ScalaHeatmap {
  id: IdScala;
  soglie: readonly number[];
  fasce: readonly FasciaLux[];
  /** Cosa colora: i lux della griglia o il suo fattore di luce diurna. */
  grandezza: 'lux' | 'fld';
  /** Decimali con cui scrivere i limiti nella legenda. */
  decimali: number;
}

export const SCALE: Readonly<Record<IdScala, ScalaHeatmap>> = {
  notte: {
    id: 'notte',
    soglie: SOGLIE_LUX,
    fasce: fasce(SOGLIE_LUX),
    grandezza: 'lux',
    decimali: 0,
  },
  giorno: {
    id: 'giorno',
    soglie: SOGLIE_LUX_GIORNO,
    fasce: fasce(SOGLIE_LUX_GIORNO),
    grandezza: 'lux',
    decimali: 0,
  },
  fld: { id: 'fld', soglie: SOGLIE_FLD, fasce: fasce(SOGLIE_FLD), grandezza: 'fld', decimali: 1 },
};

/** Le fasce della notte (la scala di sempre). */
export const SCALA_LUX = SCALE.notte.fasce;

/**
 * Scala da usare: di notte sempre quella della notte; di giorno quella dei lux del giorno o del
 * fattore di luce diurna, come scelto nel pannello.
 */
export function scalaHeatmap(
  modalita: 'notte' | 'giorno',
  grandezzaGiorno: 'lux' | 'fattore_luce_diurna',
): IdScala {
  if (modalita === 'notte') return 'notte';
  return grandezzaGiorno === 'lux' ? 'giorno' : 'fld';
}

/** Indice della fascia di un valore (valori negativi o non numerici: la prima). */
export function fasciaLux(valore: number, soglie: readonly number[] = SOGLIE_LUX): number {
  let i = 0;
  while (i < soglie.length && valore >= (soglie[i] ?? Infinity)) i++;
  return i;
}

export interface ImmagineHeatmap {
  larghezza: number;
  altezza: number;
  /** RGBA 8 bit, riga per riga dal lato v = 0 (come una DataTexture senza flipY). */
  dati: Uint8Array;
}

/**
 * Immagine a falsi colori di una griglia con la scala `idScala`: `k` pixel per cella in ogni
 * direzione, valori interpolati in modo bilineare tra i centri delle celle (i confini tra le fasce
 * non sono a gradini). I punti `escluso` (aperture, sotto la lampada) restano trasparenti, e
 * tutta l'immagine se la scala è il fattore di luce diurna e la griglia non lo ha (notte).
 */
export function immagineHeatmap(g: GrigliaLux, k = 4, idScala: IdScala = 'notte'): ImmagineHeatmap {
  if (!Number.isInteger(k) || k < 1) throw new RangeError(`Sovracampionamento non valido: ${k}`);
  const larghezza = g.nU * k;
  const altezza = g.nV * k;
  const dati = new Uint8Array(larghezza * altezza * 4);
  const scala = SCALE[idScala];
  const valori = scala.grandezza === 'lux' ? g.lux : g.fattoreLuceDiurna;
  if (!valori) return { larghezza, altezza, dati };
  // Indice della cella vicina (ai bordi si ripete l'ultima); −1 se è esclusa: i valori dei punti
  // esclusi (es. sotto la lampada) non devono colorare i pixel accanto.
  const cellaVicina = (iu: number, iv: number) => {
    const u = Math.min(Math.max(iu, 0), g.nU - 1);
    const v = Math.min(Math.max(iv, 0), g.nV - 1);
    const indice = v * g.nU + u;
    return g.escluso?.[indice] ? -1 : indice;
  };
  for (let py = 0; py < altezza; py++) {
    const gv = (py + 0.5) / k - 0.5;
    const v0 = Math.floor(gv);
    const tv = gv - v0;
    for (let px = 0; px < larghezza; px++) {
      const o = (py * larghezza + px) * 4;
      const cella = Math.floor(py / k) * g.nU + Math.floor(px / k);
      if (g.escluso?.[cella]) continue;
      const gu = (px + 0.5) / k - 0.5;
      const u0 = Math.floor(gu);
      const tu = gu - u0;
      // Bilineare sulle quattro celle vicine, pesi rinormalizzati senza quelle escluse.
      let somma = 0;
      let pesi = 0;
      for (const [du, dv, w] of [
        [0, 0, (1 - tu) * (1 - tv)],
        [1, 0, tu * (1 - tv)],
        [0, 1, (1 - tu) * tv],
        [1, 1, tu * tv],
      ] as const) {
        const kv = cellaVicina(u0 + du, v0 + dv);
        if (kv < 0 || w === 0) continue;
        somma += w * (valori[kv] ?? 0);
        pesi += w;
      }
      const valore = pesi > 0 ? somma / pesi : (valori[cella] ?? 0);
      const [r, gr, b] = scala.fasce[fasciaLux(valore, scala.soglie)]?.rgb ?? [0, 0, 0];
      dati[o] = r;
      dati[o + 1] = gr;
      dati[o + 2] = b;
      dati[o + 3] = 255;
    }
  }
  return { larghezza, altezza, dati };
}
