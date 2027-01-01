import { FILAMENTI } from '../data/filamenti.ts';
import { MODIFICATORI } from '../geometry/modificatori/index.ts';
import { PROFILI } from '../geometry/profili/index.ts';
import { SEZIONI } from '../geometry/sezioni/index.ts';
import { punto, superficieEsterna, type Griglia } from '../geometry/superficie.ts';
import {
  baseConDiametro,
  contornoPianta,
  piantaEffettiva,
  quoteFianco,
  raggioFianco,
  type Fianco,
} from '../geometry/supporto/regoleBase.ts';
import type { Punto3 } from '../geometry/tipi.ts';
import type { Progetto } from '../store/schema.ts';

/**
 * Miniatura SVG di un esempio della galleria (compito 7.5): la sagoma della lampada vista di
 * lato con le sue pieghe (punte, spigoli, petali), calcolata al momento dalla superficie del
 * paralume, con i colori dei filamenti e il supporto schematico. Pochi punti e niente fori o
 * spessore: non è la geometria vera (quella la genera il worker), basta a riconoscere la forma.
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
  /** Bordo alto e linee di punte, spigoli e petali (path SVG); vuoto se il paralume è tondo. */
  pieghe: string;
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

/** Superficie esterna del paralume, con pochi punti: la stessa della geometria vera. */
function superficie(paralume: Progetto['paralume']): Griglia {
  return superficieEsterna(
    paralume,
    { profili: PROFILI, sezioni: SEZIONI, modificatori: MODIFICATORI, pattern: {} },
    {
      segmenti: 96,
      passoVerticaleMm: paralume.altezzaMm / CAMPIONI,
      campionaSempre: true,
    },
    new Set(),
  );
}

const anello = (g: Griglia, i: number): Punto3[] =>
  g.punti.slice(i * g.segmenti, (i + 1) * g.segmenti);

/** Metà della larghezza di un anello visto di fronte (mm). */
const mezzaLarghezza = (punti: readonly Punto3[]): number =>
  Math.max(1, ...punti.map((p) => Math.abs(p.x)));

/** Sotto questa differenza, relativa al raggio, una piega non si disegna (e un cerchio è liscio). */
const PIEGA_MINIMA = 0.01;
/** Quanto si abbassano i punti davanti nei paralumi con le pieghe, visti un po' dall'alto. */
const INCLINAZIONE = 0.2;

/** Dove nascono le pieghe: gli indici del primo anello con raggio massimo o minimo. */
function indiciPieghe(g: Griglia): number[] {
  const raggi = anello(g, 0).map((p) => Math.hypot(p.x, p.y));
  if (Math.max(...raggi) - Math.min(...raggi) < PIEGA_MINIMA * Math.max(...raggi)) return [];
  return raggi.flatMap((r, j) => {
    const prima = raggi[(j + raggi.length - 1) % raggi.length] ?? r;
    const dopo = raggi[(j + 1) % raggi.length] ?? r;
    return (r > prima && r >= dopo) || (r < prima && r <= dopo) ? [j] : [];
  });
}

/**
 * Paralume con pieghe (punte, spigoli, petali) visto un po' dall'alto: così i bordi mostrano la
 * forma della sezione. Le pieghe sono linee che salgono lungo la parete: con le torsioni girano, e
 * la parte che passa dietro non si disegna.
 */
function paralumePiegato(
  g: Griglia,
  indici: readonly number[],
  yDi: (zMm: number) => number,
): { sagoma: string; pieghe: string } {
  const scrivi = (p: Punto3) => `${n(p.x)},${n(yDi(p.z) - p.y * INCLINAZIONE)}`;
  // Per ogni anello il punto più a sinistra e quello più a destra: gli indici crescono in senso
  // antiorario, quindi da sinistra a destra si passa davanti (y negative), e al ritorno dietro.
  const estremi = Array.from({ length: g.anelli }, (_, i) => {
    const xs = anello(g, i).map((p) => p.x);
    return { sinistra: xs.indexOf(Math.min(...xs)), destra: xs.indexOf(Math.max(...xs)) };
  });
  const arco = (i: number, da: number, a: number) =>
    Array.from({ length: ((a - da + g.segmenti) % g.segmenti) + 1 }, (_, k) =>
      scrivi(punto(g, i, da + k)),
    );
  const basso = estremi[0] ?? { sinistra: 0, destra: 0 };
  const cima = g.anelli - 1;
  const alto = estremi[cima] ?? basso;
  const contorno = [
    ...arco(0, basso.sinistra, basso.destra),
    ...estremi.map((e, i) => scrivi(punto(g, i, e.destra))),
    ...arco(cima, alto.destra, alto.sinistra),
    ...estremi.map((e, i) => scrivi(punto(g, i, e.sinistra))).reverse(),
  ];
  let pieghe = `M${arco(cima, alto.sinistra, alto.destra).join(' L')}`;
  for (const j of indici) {
    let davanti = false;
    for (let i = 0; i < g.anelli; i++) {
      const p = punto(g, i, j);
      if (p.y < 0) pieghe += ` ${davanti ? 'L' : 'M'}${scrivi(p)}`;
      davanti = p.y < 0;
    }
  }
  return { sagoma: `M${contorno.join(' L')} Z`, pieghe };
}

/** Fasce colorate del paralume in mm dal basso: le zone colore o il filamento principale. */
export function fasceColore(progetto: Progetto): Fascia[] {
  const altezza = progetto.paralume.altezzaMm;
  const { zone, filamentId } = progetto.materiale;
  if (zone.length === 0) return [{ daMm: 0, aMm: altezza, hex: colore(filamentId) }];
  return zone.map((z) => ({ daMm: z.da * altezza, aMm: z.a * altezza, hex: colore(z.filamentId) }));
}

/** Metà della larghezza della base personalizzata vista di fronte, dove il fianco è più largo (mm). */
function mezzaBase(lampada: Progetto['lampada'], g: Griglia): number {
  if (!baseConDiametro(lampada)) return mezzaLarghezza(anello(g, 0));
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
  const griglia = superficie(paralume);
  const rettangoli: Miniatura['rettangoli'] = [];
  const linee: Miniatura['linee'] = [];
  let sagomaBase: string | null = null;
  let larghezzaMassima = 0;

  // Quota (dal basso, mm) del fondo del paralume e ingombro verticale totale.
  let fondo = 0;
  let totale = altezza;
  const indici = indiciPieghe(griglia);
  // Visto dall'alto il bordo davanti scende e quello dietro sale di tanto così.
  const sporgenza = indici.length > 0 ? (paralume.diametroMm / 2) * INCLINAZIONE : 0;
  if (lampada.tipo === 'sospensione') {
    // Cavo schematico sopra il paralume: non in scala, solo per far capire che pende.
    const cavo = altezza * 0.6;
    totale = altezza + cavo + sporgenza;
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
    // Il bordo davanti resta sopra la base, senza coprirla.
    fondo += sporgenza;
    totale = fondo + altezza + sporgenza;
    if (base.modo === 'personalizzata') {
      const mezza = mezzaBase(lampada, griglia);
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
      ? (zMm: number) => totale - sporgenza - zMm
      : (zMm: number) => -(fondo + zMm);

  const lato: [number, number][] = [];
  for (let i = 0; i < griglia.anelli; i++) {
    const r = mezzaLarghezza(anello(griglia, i));
    larghezzaMassima = Math.max(larghezzaMassima, 2 * r);
    lato.push([r, yDi((i / (griglia.anelli - 1)) * altezza)]);
  }
  const { sagoma, pieghe } =
    indici.length > 0
      ? paralumePiegato(griglia, indici, yDi)
      : { sagoma: sagomaSimmetrica(lato), pieghe: '' };

  const fasce = fasceColore(progetto).map((f, i, tutte) => ({
    y: n(yDi(f.aMm) - (i === tutte.length - 1 ? sporgenza : 0)),
    altezza: n(
      f.aMm - f.daMm + (i === 0 ? sporgenza : 0) + (i === tutte.length - 1 ? sporgenza : 0),
    ),
    hex: f.hex,
  }));

  const larghezza = Math.max(larghezzaMassima, ...rettangoli.map((r) => r.larghezza)) * 1.15 + 10;
  const margine = totale * 0.05 + 5;
  const y0 = lampada.tipo === 'sospensione' ? -margine : -totale - margine;
  return {
    viewBox: `${n(-larghezza / 2)} ${n(y0)} ${n(larghezza)} ${n(totale + 2 * margine)}`,
    sagoma,
    pieghe,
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
