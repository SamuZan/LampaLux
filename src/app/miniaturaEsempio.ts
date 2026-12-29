import { FILAMENTI } from '../data/filamenti.ts';
import { risolviParametri } from '../geometry/parametri.ts';
import { PROFILI } from '../geometry/profili/index.ts';
import {
  baseConDiametro,
  contornoPianta,
  piantaEffettiva,
  quoteFianco,
  raggioFianco,
  type Fianco,
} from '../geometry/supporto/regoleBase.ts';
import type { Progetto } from '../store/schema.ts';

/**
 * Miniatura SVG di un esempio della galleria (compito 7.5): la sagoma della lampada vista di
 * lato, calcolata al momento dal profilo del paralume (più le onde verticali, se attive), con i
 * colori dei filamenti e il supporto schematico. Solo poche decine di punti: non è la geometria
 * vera (quella la genera il worker), basta a riconoscere la forma.
 */

export interface Fascia {
  /** Quote in mm dal basso del paralume. */
  daMm: number;
  aMm: number;
  hex: string;
}

export interface Miniatura {
  /** viewBox dell'SVG: x da −larghezza/2, y verso il basso (0 = pavimento o soffitto). */
  viewBox: string;
  /** Contorno del paralume (path SVG). */
  sagoma: string;
  /** Rettangoli colorati da ritagliare con la sagoma, dal basso. */
  fasce: { y: number; altezza: number; hex: string }[];
  /** Il paralume ha fori (pattern). */
  fori: boolean;
  /** Il paralume ha un rilievo (litofania). */
  rilievo: boolean;
  /** Supporto: rettangoli (base, zoccolo, stelo) e linee (cavo). */
  rettangoli: { x: number; y: number; larghezza: number; altezza: number }[];
  linee: { x1: number; y1: number; x2: number; y2: number }[];
  /** Sagoma della base personalizzata (path SVG); null con quella standard, che è un rettangolo. */
  base: string | null;
}

const CAMPIONI = 48;
const GRIGIO = '#d9d9d9';

function colore(id: string | null | undefined): string {
  return FILAMENTI.find((f) => f.id === id)?.hex ?? GRIGIO;
}

/** Raggio esterno in mm all'altezza normalizzata h (profilo + onde verticali). */
export function raggioMiniatura(paralume: Progetto['paralume'], h: number): number {
  const profilo = PROFILI[paralume.profilo.tipo];
  const relativo = profilo
    ? profilo.raggio(
        h,
        risolviParametri(profilo.parametri, paralume.profilo.parametri),
        paralume.profilo.puntiControllo,
      )
    : 1;
  const onde = paralume.modificatori
    .filter((m) => m.attivo && m.tipo === 'onde_verticali')
    .reduce(
      (s, m) =>
        s + (m.parametri['ampiezza'] ?? 0) * Math.sin(2 * Math.PI * (m.parametri['onde'] ?? 0) * h),
      0,
    );
  return Math.max(1, (relativo * paralume.diametroMm) / 2 + onde);
}

/** Fasce colorate del paralume in mm dal basso: le zone colore o il filamento principale. */
export function fasceColore(progetto: Progetto): Fascia[] {
  const altezza = progetto.paralume.altezzaMm;
  const { zone, filamentId } = progetto.materiale;
  if (zone.length === 0) return [{ daMm: 0, aMm: altezza, hex: colore(filamentId) }];
  return zone.map((z) => ({ daMm: z.da * altezza, aMm: z.a * altezza, hex: colore(z.filamentId) }));
}

/** Metà della larghezza della base personalizzata vista di fronte, dove il fianco è più largo (mm). */
function mezzaBase(lampada: Progetto['lampada'], paralume: Progetto['paralume']): number {
  if (!baseConDiametro(lampada)) return raggioMiniatura(paralume, 0);
  const { contorno } = contornoPianta(piantaEffettiva(lampada), CAMPIONI);
  return (lampada.base.diametroMm / 2) * Math.max(...contorno.map(([x]) => Math.abs(x)));
}

/** Contorno chiuso, simmetrico, da coppie (raggio, y) dal basso. */
function sagomaSimmetrica(lato: readonly (readonly [number, number])[]): string {
  const destra = lato.map(([r, y]) => `${n(r)},${n(y)}`);
  const sinistra = lato.map(([r, y]) => `${n(-r)},${n(y)}`).reverse();
  return `M${destra.join(' L')} L${sinistra.join(' L')} Z`;
}

/** Sagoma del fianco vista di lato (path SVG, mm): y = 0 a terra e verso il basso. */
export const sagomaFianco = (fianco: Fianco, mezzaMm: number, altezzaMm: number): string =>
  sagomaSimmetrica(
    quoteFianco(fianco, altezzaMm, mezzaMm, altezzaMm / 8).map((h) => [
      mezzaMm * raggioFianco(fianco, h),
      -h * altezzaMm,
    ]),
  );

const n = (v: number) => Math.round(v * 10) / 10;

export function miniaturaEsempio(progetto: Progetto): Miniatura {
  const { lampada, paralume } = progetto;
  const altezza = paralume.altezzaMm;
  const rettangoli: Miniatura['rettangoli'] = [];
  const linee: Miniatura['linee'] = [];
  let sagomaBase: string | null = null;
  let larghezzaMassima = 0;

  // Quota (dal basso, mm) del fondo del paralume e ingombro verticale totale.
  let fondo = 0;
  let totale = altezza;
  if (lampada.tipo === 'sospensione') {
    // Cavo schematico sopra il paralume: non in scala, solo per far capire che pende.
    const cavo = altezza * 0.6;
    totale = altezza + cavo;
    linee.push({ x1: 0, y1: 0, x2: 0, y2: cavo });
  } else {
    const base = lampada.base;
    const larghezzaBase = lampada.tipo === 'terra' ? paralume.diametroMm * 0.7 : base.diametroMm;
    fondo = base.altezzaMm;
    if (lampada.tipo === 'piantana') {
      const stelo = lampada.piantana;
      fondo += stelo.altezzaSteloMm;
      rettangoli.push({
        x: -stelo.diametroSteloMm / 2,
        y: -fondo,
        larghezza: stelo.diametroSteloMm,
        altezza: stelo.altezzaSteloMm,
      });
    }
    totale = fondo + altezza;
    if (base.modo === 'personalizzata') {
      const mezza = mezzaBase(lampada, paralume);
      sagomaBase = sagomaFianco(base.personalizzata.fianco, mezza, base.altezzaMm);
      larghezzaMassima = 2 * mezza;
    } else {
      rettangoli.push({
        x: -larghezzaBase / 2,
        y: -base.altezzaMm,
        larghezza: larghezzaBase,
        altezza: base.altezzaMm,
      });
    }
  }

  // y dell'SVG: verso il basso. Lampade appoggiate: 0 = pavimento, il paralume sta a y negative.
  // Sospensione: 0 = soffitto, il paralume sta sotto il cavo.
  const yDi =
    lampada.tipo === 'sospensione'
      ? (zMm: number) => totale - zMm
      : (zMm: number) => -(fondo + zMm);

  const lato: [number, number][] = [];
  for (let i = 0; i <= CAMPIONI; i++) {
    const h = i / CAMPIONI;
    const r = raggioMiniatura(paralume, h);
    larghezzaMassima = Math.max(larghezzaMassima, 2 * r);
    lato.push([r, yDi(h * altezza)]);
  }
  const sagoma = sagomaSimmetrica(lato);

  const fasce = fasceColore(progetto).map((f) => ({
    y: n(yDi(f.aMm)),
    altezza: n(f.aMm - f.daMm),
    hex: f.hex,
  }));

  const larghezza = Math.max(larghezzaMassima, ...rettangoli.map((r) => r.larghezza)) * 1.15 + 10;
  const margine = totale * 0.05 + 5;
  const y0 = lampada.tipo === 'sospensione' ? -margine : -totale - margine;
  return {
    viewBox: `${n(-larghezza / 2)} ${n(y0)} ${n(larghezza)} ${n(totale + 2 * margine)}`,
    sagoma,
    fasce,
    fori: paralume.pattern.tipo !== 'nessuno',
    rilievo: paralume.parete.rilievo.attivo,
    rettangoli: rettangoli.map((r) => ({
      x: n(r.x),
      y: n(r.y),
      larghezza: n(r.larghezza),
      altezza: n(r.altezza),
    })),
    linee,
    base: sagomaBase,
  };
}
