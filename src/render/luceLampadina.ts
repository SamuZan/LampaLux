import { LAMPADINE } from '../data/lampadine.ts';
import type { Lampadina, ModuloLed } from '../data/schemaLampadina.ts';
import { coloreSchermo, spettroLampadina, xyzDaSpettro } from '../physics/colore.ts';
import {
  cctEffettiva,
  hsvInRgb,
  lumenStimati,
  regolazioni,
  type StatoLuce,
} from '../store/luce.ts';
import type { Progetto } from '../store/schema.ts';

/**
 * Colore e intensità della luce della lampadina nella scena 3D, dalle regolazioni dello step 3.
 * La tinta viene dallo stesso spettro usato dai risultati (src/physics/colore.ts), quindi
 * l'anteprima e i numeri raccontano la stessa luce. Funzioni pure, testate in tests/luce-scena.test.ts.
 */

/** Lampadina scelta nel progetto (database o inserita dall'utente), o null. */
export function lampadinaScelta(
  stato: Progetto['lampadina'],
  database: readonly Lampadina[] = LAMPADINE,
): Lampadina | null {
  const id = stato.bulbId;
  if (id === null) return null;
  return stato.personalizzate.find((l) => l.id === id) ?? database.find((l) => l.id === id) ?? null;
}

/** Kit LED piatto della lampadina scelta (misure dell'inserto `MODULO_LED`), o null. */
export function moduloScelto(stato: Progetto['lampadina']): ModuloLed | null {
  return lampadinaScelta(stato)?.modulo ?? null;
}

/** Tinta usata quando non c'è ancora una lampadina scelta (luce calda dell'identità visiva). */
export const COLORE_PREDEFINITO = '#ffc542';

/**
 * Flusso che corrisponde all'intensità «di base» delle luci della scena. È una scala di
 * visualizzazione, non un dato tecnico: una lampadina con il doppio dei lumen illumina il doppio.
 */
export const LUMEN_RIFERIMENTO = 800;
/** Oltre questo fattore la scena si brucia (troppo bianco): si limita. */
export const FATTORE_MASSIMO = 2.5;

export interface LuceScena {
  /** Tinta della luce, «#rrggbb» alla massima luminosità. */
  colore: string;
  /** Moltiplicatore dell'intensità di base delle luci della scena (0 = nessuna luce). */
  fattore: number;
}

/**
 * Tinta con cui si vede la plastica accesa: chi guarda si abitua alla luce calda, che così appare
 * crema e non arancione. Verso il bianco solo per le luci bianche; i colori saturi restano tali.
 */
export function coloreBagliore(hex: string): string {
  const n = Number.parseInt(hex.slice(1), 16);
  const canali = [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  const quota = Math.min(0.4, Math.min(...canali) / 255);
  return `#${canali
    .map((c) =>
      Math.round(c + (255 - c) * quota)
        .toString(16)
        .padStart(2, '0'),
    )
    .join('')}`;
}

/** Tinta dell'alone dietro la lampada, per la variabile CSS `--alone` («r g b»). */
export function aloneLampadina(stato: Progetto['lampadina']): string {
  const n = Number.parseInt(luceScena(lampadinaScelta(stato), stato).colore.slice(1), 16);
  return `${(n >> 16) & 255} ${(n >> 8) & 255} ${n & 255}`;
}

export function luceScena(lampadina: Lampadina | null, stato: StatoLuce): LuceScena {
  if (!lampadina) return { colore: COLORE_PREDEFINITO, fattore: stato.acceso ? 1 : 0 };
  const r = regolazioni(lampadina.control);
  const spettro = spettroLampadina({
    cctK: cctEffettiva(lampadina, stato),
    coloreRgb: r.colore ? hsvInRgb({ ...stato.colore, v: 1 }) : null,
    bianco: r.bianco ? stato.bianco : 0,
  });
  const fattore = Math.min(FATTORE_MASSIMO, lumenStimati(lampadina, stato) / LUMEN_RIFERIMENTO);
  return { colore: coloreSchermo(xyzDaSpettro(spettro)).hex, fattore };
}
