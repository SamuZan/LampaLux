import { quotaLumenPerBanda } from '../physics/colore.ts';
import type { Vec3 } from '../physics/distribuzione.ts';
import {
  angoloSolidoTexel,
  direzioneTexel,
  N_FACCE,
  texelDaDirezione,
  type MappaTrasmissione,
} from '../physics/gobo.ts';
import { N_BANDE, type Spettro } from '../physics/spettro.ts';
import { flussoLm, type Fotometria } from '../import/fotometria.ts';

/**
 * Dalla luce calcolata della lampada (lampadina + paralume + materiale) a una griglia fotometrica
 * di tipo C, comune all'export IES (ies.ts) e EULUMDAT (ldt.ts). Spiegazione: docs/fisica.md,
 * «Export IES ed EULUMDAT».
 *
 * Assi come nell'import (src/physics/distribuzione.ts, `distribuzioneDaFotometria`): γ = 0° verso
 * il basso (−z), piano C0 verso +x, C90 verso +y, nel sistema del paralume.
 */

/** La luce della lampada come la calcola il worker del gobo (`MappaParalume` con ok = true). */
export interface LuceLampada {
  /** Cubemap di trasmissione (src/physics/gobo.ts): contiene il fascio della lampadina. */
  mappa: MappaTrasmissione;
  /** Spettro della lampadina, per pesare le bande con i lumen. */
  spettro: Spettro;
  /** Lumen emessi dalla lampadina con le regolazioni attuali (prima del paralume). */
  flussoLm: number;
}

/** Griglia di intensità (cd assolute) nel modello comune ai lettori (src/import/fotometria.ts). */
export type GrigliaFotometrica = Pick<
  Fotometria,
  'simmetria' | 'pianiCDeg' | 'gammaDeg' | 'candela'
>;

export const PASSO_GAMMA_DEG = 1;
export const PASSO_C_DEG = 5;
/**
 * Due piani si considerano uguali (simmetria) se ogni intensità differisce al massimo dell'1% più
 * un millesimo del massimo: dopo la media fra piani ogni direzione resta entro l'1% dal calcolo.
 */
const TOLLERANZA_RELATIVA = 0.01;
const TOLLERANZA_ASSOLUTA = 0.001;

const RAD = Math.PI / 180;

/** Direzione (unitaria) dell'angolo verticale γ nel piano C. */
export function direzioneCGamma(cDeg: number, gammaDeg: number): Vec3 {
  const s = Math.sin(gammaDeg * RAD);
  return [s * Math.cos(cDeg * RAD), s * Math.sin(cDeg * RAD), -Math.cos(gammaDeg * RAD)];
}

/** Valore relativo (Σ quota · G) di ogni texel. */
function valoriTexel(mappa: MappaTrasmissione, spettro: Spettro): Float64Array {
  const quote = quotaLumenPerBanda(spettro);
  const n = N_FACCE * mappa.lato * mappa.lato;
  const g = new Float64Array(n);
  for (let k = 0; k < n; k++) {
    let somma = 0;
    for (let b = 0; b < N_BANDE; b++)
      somma += (quote[b] ?? 0) * (mappa.bande[k * N_BANDE + b] ?? 0);
    g[k] = somma;
  }
  return g;
}

/** Faccia e coordinate s, t ∈ [−1, 1] della direzione: stessa convenzione di `texelDaDirezione`. */
function coordinateFaccia([x, y, z]: Vec3): { faccia: number; s: number; t: number } {
  const ax = Math.abs(x);
  const ay = Math.abs(y);
  const az = Math.abs(z);
  if (ax >= ay && ax >= az)
    return { faccia: x >= 0 ? 0 : 1, s: (x >= 0 ? -z : z) / ax, t: -y / ax };
  if (ay >= az) return { faccia: y >= 0 ? 2 : 3, s: x / ay, t: (y >= 0 ? z : -z) / ay };
  return { faccia: z >= 0 ? 4 : 5, s: (z >= 0 ? x : -x) / az, t: -y / az };
}

/**
 * Intensità (cd) della lampada nella direzione d: Φ / 4π · Σ quota · G(d), come la vede la stanza
 * (src/physics/illuminamento.ts, `SorgenteStanza`). La cubemap si legge con interpolazione
 * bilineare, come la GPU con il filtro lineare: oltre il bordo di una faccia il texel vicino si
 * prende dalla faccia accanto, così non ci sono salti agli spigoli.
 */
export function intensitaLampada(luce: LuceLampada): (d: Vec3) => number {
  const { lato } = luce.mappa;
  const g = valoriTexel(luce.mappa, luce.spettro);
  const scala = Math.max(0, luce.flussoLm) / (4 * Math.PI);
  const texel = (faccia: number, colonna: number, riga: number): number => {
    if (colonna < 0 || colonna >= lato || riga < 0 || riga >= lato) {
      // Il centro del texel fuori dalla faccia cade su quella accanto.
      const t = texelDaDirezione(direzioneTexel(faccia, colonna, riga, lato), lato);
      ({ faccia, colonna, riga } = t);
    }
    return g[(faccia * lato + riga) * lato + colonna] ?? 0;
  };
  return (d) => {
    const { faccia, s, t } = coordinateFaccia(d);
    const u = ((s + 1) / 2) * lato - 0.5;
    const v = ((t + 1) / 2) * lato - 0.5;
    const c0 = Math.floor(u);
    const r0 = Math.floor(v);
    const fu = u - c0;
    const fv = v - r0;
    const sopra = (1 - fu) * texel(faccia, c0, r0) + fu * texel(faccia, c0 + 1, r0);
    const sotto = (1 - fu) * texel(faccia, c0, r0 + 1) + fu * texel(faccia, c0 + 1, r0 + 1);
    return scala * ((1 - fv) * sopra + fv * sotto);
  };
}

/** Flusso che esce dalla lampada (lm): somma dei texel pesati con il loro angolo solido. */
export function flussoLampadaLm(luce: LuceLampada): number {
  const { lato } = luce.mappa;
  const g = valoriTexel(luce.mappa, luce.spettro);
  let somma = 0;
  for (let f = 0; f < N_FACCE; f++) {
    for (let r = 0; r < lato; r++) {
      for (let c = 0; c < lato; c++) {
        somma += (g[(f * lato + r) * lato + c] ?? 0) * angoloSolidoTexel(c, r, lato);
      }
    }
  }
  return (Math.max(0, luce.flussoLm) / (4 * Math.PI)) * somma;
}

const media = (righe: readonly (readonly number[])[]): number[] =>
  (righe[0] ?? []).map((_, j) => righe.reduce((s, r) => s + (r[j] ?? 0), 0) / righe.length);

/**
 * Campiona l'intensità su piani C ogni `PASSO_C_DEG` e angoli γ ogni `PASSO_GAMMA_DEG` (0–180°) e
 * riconosce la simmetria della lampada confrontando i piani:
 * - **rotazionale**: tutti i piani uguali → un piano (la media);
 * - **quadranti**: speculare rispetto ai piani C0–C180 e C90–C270 → piani 0–90°;
 * - **c0_c180**: speculare rispetto al piano C0–C180 → piani 0–180°;
 * - altrimenti **nessuna**: piani 0–355° (gli scrittori aggiungono 360° se il formato lo vuole).
 * La simmetria solo rispetto a C90–C270 non si usa: IESLoader di three.js non la legge bene
 * (estrapola i piani sotto 90°), quindi quella lampada si scrive completa.
 */
export function campionaGriglia(intensitaCd: (d: Vec3) => number): GrigliaFotometrica {
  const gammaDeg = Array.from({ length: 180 / PASSO_GAMMA_DEG + 1 }, (_, j) => j * PASSO_GAMMA_DEG);
  const nC = 360 / PASSO_C_DEG;
  const pianiCDeg = Array.from({ length: nC }, (_, i) => i * PASSO_C_DEG);
  const tutti = pianiCDeg.map((c) =>
    gammaDeg.map((g) => Math.max(0, intensitaCd(direzioneCGamma(c, g)))),
  );
  const massimo = tutti.reduce((m, r) => r.reduce((mm, v) => Math.max(mm, v), m), 0);
  const uguali = (a: readonly number[], b: readonly number[]) =>
    a.every((v, j) => {
      const w = b[j] ?? 0;
      return (
        Math.abs(v - w) <= TOLLERANZA_RELATIVA * Math.max(v, w) + TOLLERANZA_ASSOLUTA * massimo
      );
    });
  const piano = (i: number) => tutti[((i % nC) + nC) % nC] ?? [];
  const speculare = (rifletti: (i: number) => number) =>
    pianiCDeg.every((_, i) => uguali(piano(i), piano(rifletti(i))));

  const mediaTutti = media(tutti);
  if (tutti.every((r) => uguali(r, mediaTutti))) {
    return { simmetria: 'rotazionale', pianiCDeg: [0], gammaDeg, candela: [mediaTutti] };
  }
  const suC0 = speculare((i) => -i); // C → 360° − C
  const suC90 = speculare((i) => nC / 2 - i); // C → 180° − C
  if (suC0 && suC90) {
    const k = Array.from({ length: nC / 4 + 1 }, (_, i) => i);
    return {
      simmetria: 'quadranti',
      pianiCDeg: k.map((i) => i * PASSO_C_DEG),
      gammaDeg,
      candela: k.map((i) => media([piano(i), piano(-i), piano(nC / 2 - i), piano(nC / 2 + i)])),
    };
  }
  if (suC0) {
    const k = Array.from({ length: nC / 2 + 1 }, (_, i) => i);
    return {
      simmetria: 'c0_c180',
      pianiCDeg: k.map((i) => i * PASSO_C_DEG),
      gammaDeg,
      candela: k.map((i) => media([piano(i), piano(-i)])),
    };
  }
  return { simmetria: 'nessuna', pianiCDeg, gammaDeg, candela: tutti };
}

/** La griglia nel tipo dei lettori, per usare `flussoLm` e `intensita` di src/import/fotometria.ts. */
export function comeFotometria(griglia: GrigliaFotometrica): Fotometria {
  return {
    ...griglia,
    formato: 'ies',
    produttore: null,
    apparecchio: null,
    lampada: null,
    flussoLampadeLm: null,
    potenzaW: null,
  };
}

/** Frazione del flusso diretta verso il basso (γ < 90°), 0–1. */
export function frazioneVersoIlBasso(griglia: GrigliaFotometrica): number {
  const totale = flussoLm(comeFotometria(griglia));
  if (!(totale > 0)) return 0;
  const fino90 = griglia.gammaDeg.filter((g) => g <= 90).length;
  const basso = comeFotometria({
    ...griglia,
    gammaDeg: griglia.gammaDeg.slice(0, fino90),
    candela: griglia.candela.map((r) => r.slice(0, fino90)),
  });
  return Math.min(1, flussoLm(basso) / totale);
}

/** Dati descrittivi comuni ai due formati. */
export interface DatiFileFotometrico {
  nomeProgetto: string;
  /** Lampadina (marca e modello) come la mostra l'interfaccia. */
  lampadina: string;
  /** Lumen della lampadina (prima del paralume): le intensità sono riferite a questo flusso. */
  flussoLampadinaLm: number;
  /** Potenza della lampadina (W); null se non è nota. */
  potenzaW: number | null;
  /** Ingombro del paralume (mm): larghezza lungo x (C0), profondità lungo y (C90), altezza. */
  ingombroMm: { x: number; y: number; z: number };
  data: Date;
}

/**
 * Testo in ASCII stampabile (le lettere accentate perdono l'accento, il resto diventa «?»), su una
 * riga e al massimo `lunghezza` caratteri: IES e LDT sono formati ASCII a righe.
 */
export function testoAscii(testo: string, lunghezza: number): string {
  return testo
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/\s+/g, ' ')
    .replace(/[^\x20-\x7e]/g, '?')
    .trim()
    .slice(0, lunghezza);
}

/** Numero senza esponente e senza zeri inutili, al decimillesimo. */
export function numeroFile(valore: number): string {
  const arrotondato = Math.round(valore * 1e4) / 1e4;
  return Object.is(arrotondato, -0) ? '0' : String(arrotondato);
}

/** Data AAAA-MM-GG (ora locale). */
export function dataIso(data: Date): string {
  const due = (n: number) => String(n).padStart(2, '0');
  return `${data.getFullYear()}-${due(data.getMonth() + 1)}-${due(data.getDate())}`;
}
