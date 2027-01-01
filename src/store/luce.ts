import type { Lampadina } from '../data/schemaLampadina.ts';
import type { Progetto } from './schema.ts';

/**
 * Logica dei controlli della lampadina (step 3, SPECIFICA «Controlli in base al tipo di
 * lampadina»): quali regolazioni mostrare, la CCT che ne risulta, i predefiniti rapidi e la stima
 * dei lumen persi con un colore saturo. Funzioni pure, testate in tests/luce.test.ts.
 */

/** Regolazioni della luce (la sezione lampadina del progetto, senza le lampadine dell'utente). */
export type StatoLuce = Omit<Progetto['lampadina'], 'personalizzate'>;
export type PresetLuce = NonNullable<StatoLuce['preset']>;

export interface Regolazioni {
  /** Slider dell'intensità (luminosità). */
  intensita: boolean;
  /** Slider della temperatura di colore, entro l'intervallo dichiarato. */
  cct: boolean;
  /** Ruota dei colori. */
  colore: boolean;
  /** Passaggio dal colore al bianco (RGBW, RGBCCT). */
  bianco: boolean;
}

const NESSUNA: Regolazioni = { intensita: false, cct: false, colore: false, bianco: false };

/** Regolazioni disponibili per ogni tipo di controllo. «fixed» ha solo acceso/spento. */
export function regolazioni(control: Lampadina['control']): Regolazioni {
  switch (control) {
    case 'fixed':
      return NESSUNA;
    case 'dimmable':
    case 'dim_to_warm':
      return { ...NESSUNA, intensita: true };
    case 'tunable_white':
      return { ...NESSUNA, intensita: true, cct: true };
    case 'rgb':
      return { ...NESSUNA, intensita: true, colore: true };
    case 'rgbw':
      return { ...NESSUNA, intensita: true, colore: true, bianco: true };
    case 'rgbcct':
      return { intensita: true, cct: true, colore: true, bianco: true };
  }
}

const PASSO_CCT = 100;
const limita = (valore: number, min: number, max: number) => Math.min(max, Math.max(min, valore));

/** Punto dell'intervallo CCT a una frazione data (0 = più calda), arrotondato a 100 K. */
function puntoCct([min, max]: readonly [number, number], frazione: number): number {
  return limita(Math.round((min + frazione * (max - min)) / PASSO_CCT) * PASSO_CCT, min, max);
}

/**
 * Temperatura di colore della luce bianca (K), o null se la lampadina non ha un bianco dichiarato
 * (RGB pura).
 * - dim_to_warm: dalla più calda (intensità 0) alla più fredda (intensità 100%). Le schede danno
 *   solo gli estremi, non la curva: l'andamento lineare è una stima.
 * - tunable_white e rgbcct: la CCT scelta, limitata all'intervallo; se non è scelta, il centro.
 */
export function cctEffettiva(l: Lampadina, stato: StatoLuce): number | null {
  const intervallo = l.cctRangeK;
  if (!intervallo) return l.cctK;
  if (l.control === 'dim_to_warm') {
    const [min, max] = intervallo;
    return Math.round(min + stato.intensita * (max - min));
  }
  return stato.cctK === null ? puntoCct(intervallo, 0.5) : limita(stato.cctK, ...intervallo);
}

const BIANCO = { h: 0, s: 0, v: 1 };

/** Stato iniziale quando si sceglie una lampadina: accesa, al massimo, luce bianca. */
export function statoIniziale(l: Lampadina): StatoLuce {
  return {
    bulbId: l.id,
    acceso: true,
    intensita: 1,
    cctK: l.cctRangeK && l.control !== 'dim_to_warm' ? puntoCct(l.cctRangeK, 0.5) : null,
    colore: BIANCO,
    bianco: regolazioni(l.control).bianco ? 1 : 0,
    preset: null,
  };
}

/**
 * Predefiniti rapidi. Sono scelte dell'interfaccia, non dati tecnici: intensità in frazione del
 * massimo e posizione nell'intervallo CCT della lampadina (0 = più calda, 1 = più fredda).
 */
export const PREDEFINITI: Record<PresetLuce, { intensita: number; posizioneCct: number }> = {
  lettura: { intensita: 1, posizioneCct: 0.75 },
  relax: { intensita: 0.4, posizioneCct: 0 },
  cena: { intensita: 0.6, posizioneCct: 0.25 },
  notte: { intensita: 0.1, posizioneCct: 0 },
};

/** Un predefinito ha senso solo se la lampadina si può regolare (non per le «fixed»). */
export const presetDisponibili = (l: Lampadina) => regolazioni(l.control).intensita;

/** Modifiche allo stato per applicare un predefinito: luce bianca, intensità e CCT del preset. */
export function applicaPreset(l: Lampadina, preset: PresetLuce): Partial<StatoLuce> {
  const r = regolazioni(l.control);
  const p = PREDEFINITI[preset];
  return {
    acceso: true,
    intensita: p.intensita,
    ...(r.cct && l.cctRangeK ? { cctK: puntoCct(l.cctRangeK, p.posizioneCct) } : {}),
    // Per leggere o rilassarsi serve luce bianca: sulle lampadine a colori si torna al bianco.
    ...(r.colore ? { colore: BIANCO, bianco: r.bianco ? 1 : 0 } : {}),
    preset,
  };
}

/**
 * Colore e luminosità dalla ruota. Un colore nuovo si vede subito: la quota di bianco torna a zero
 * (si rimette con «Dal colore al bianco»). Cambiare la sola luminosità non la tocca.
 */
export function scegliColore(
  { colore }: StatoLuce,
  h: number,
  s: number,
  intensita: number,
): Partial<StatoLuce> {
  const nuovo = h !== colore.h || s !== colore.s;
  return { colore: { h, s, v: 1 }, intensita, ...(nuovo ? { bianco: 0 } : {}) };
}

/** Temperatura del bianco: se si vedeva solo il colore, torna la luce bianca. */
export const scegliCct = (stato: StatoLuce, r: Regolazioni, cctK: number): Partial<StatoLuce> => ({
  cctK,
  ...(r.bianco && stato.bianco === 0 ? { bianco: 1 } : {}),
});

// ── Lumen con un colore ──────────────────────────────────────────────────────────────────────

/** Colore HSV (tonalità in gradi, saturazione e valore 0–1) → RGB sRGB codificato 0–1. */
export function hsvInRgb({ h, s, v }: StatoLuce['colore']): [number, number, number] {
  const k = (n: number) => (n + h / 60) % 6;
  const canale = (n: number) => v - v * s * Math.max(0, Math.min(k(n), 4 - k(n), 1));
  return [canale(5), canale(3), canale(1)];
}

/** sRGB codificato → lineare (sourceId: w3c-wcag22-luminanza-relativa). */
const lineare = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);

/**
 * Luminanza relativa del colore rispetto al bianco (0–1), con i coefficienti sRGB
 * (sourceId: w3c-wcag22-luminanza-relativa): L = 0,2126 R + 0,7152 G + 0,0722 B.
 *
 * È la stima della frazione di lumen che resta con quel colore: i lumen dichiarati si riferiscono
 * alla luce bianca e l'occhio è poco sensibile al blu e al rosso saturi. Le primarie reali dei LED
 * non sono quelle sRGB: la fase 4 (spettro e V(λ), src/physics) la renderà più precisa.
 */
export function frazioneLumenColore(colore: StatoLuce['colore']): number {
  const [r, g, b] = hsvInRgb(colore).map(lineare) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** Sotto questa frazione dei lumen del bianco compare l'avviso (scelta dell'interfaccia). */
export const SOGLIA_AVVISO_COLORE = 0.3;

/**
 * Frazione dei lumen dichiarati dovuta alla scelta del colore (1 = luce bianca). Con RGBW e RGBCCT
 * il passaggio al bianco mescola colore e bianco.
 */
export function frazioneDaColore(l: Lampadina, stato: StatoLuce): number {
  const r = regolazioni(l.control);
  if (!r.colore) return 1;
  const bianco = r.bianco ? stato.bianco : 0;
  return bianco + (1 - bianco) * frazioneLumenColore(stato.colore);
}

/** Lumen stimati in uscita dalla lampadina con le regolazioni attuali. */
export function lumenStimati(l: Lampadina, stato: StatoLuce): number {
  if (!stato.acceso) return 0;
  const intensita = regolazioni(l.control).intensita ? stato.intensita : 1;
  return l.lumen * intensita * frazioneDaColore(l, stato);
}
