import {
  convertRgbToLrgb,
  convertRgbToXyz65,
  convertLrgbToRgb,
  convertXyz65ToRgb,
} from 'culori/fn';
import { KCD_LM_W, PRIMARIE_LED } from './constants.ts';
import { xBarra, yBarra, zBarra } from './osservatore.ts';
import {
  BANDA_DEL_CAMPIONE,
  LAMBDA_NM,
  N_BANDE,
  PASSO_NM,
  spettroCorpoNero,
  spettroPrimaria,
  sommaSpettri,
  type Bande,
  type Spettro,
} from './spettro.ts';

/**
 * Dallo spettro al colore e ai lumen: tristimolo XYZ, cromaticità, temperatura di colore
 * correlata, colore da mostrare sullo schermo, spettro delle lampadine a colori.
 * Spiegazione: docs/fisica.md, «Occhio e colore».
 */

export interface Xyz {
  X: number;
  Y: number;
  Z: number;
}

const X_CAMPIONI = LAMBDA_NM.map(xBarra);
const Y_CAMPIONI = LAMBDA_NM.map(yBarra);
const Z_CAMPIONI = LAMBDA_NM.map(zBarra);

const integra = (spettro: Spettro, peso: readonly number[]) =>
  spettro.reduce((s, v, i) => s + v * (peso[i] ?? 0), 0) * PASSO_NM;

/** Tristimolo CIE 1931: X = ∫ S x̄ dλ, Y = ∫ S ȳ dλ, Z = ∫ S z̄ dλ (passo 5 nm). */
export function xyzDaSpettro(spettro: Spettro): Xyz {
  return {
    X: integra(spettro, X_CAMPIONI),
    Y: integra(spettro, Y_CAMPIONI),
    Z: integra(spettro, Z_CAMPIONI),
  };
}

/**
 * Efficacia luminosa della radiazione (lm/W): Kcd ∫ S V dλ / ∫ S dλ, con S in W/nm.
 * 683 lm/W per la luce monocromatica a 555 nm, meno per qualsiasi altra.
 */
export function efficaciaRadiazioneLmW(spettro: Spettro): number {
  const potenza = spettro.reduce((s, v) => s + v, 0) * PASSO_NM;
  return potenza > 0 ? (KCD_LM_W * integra(spettro, Y_CAMPIONI)) / potenza : 0;
}

/** Quota dei lumen che cade in ogni banda del materiale (somma 1). */
export function quotaLumenPerBanda(spettro: Spettro): Bande {
  const quote = new Array<number>(N_BANDE).fill(0);
  spettro.forEach((v, i) => {
    const b = BANDA_DEL_CAMPIONE[i] ?? 0;
    quote[b] = (quote[b] ?? 0) + v * (Y_CAMPIONI[i] ?? 0);
  });
  const totale = quote.reduce((s, q) => s + q, 0);
  return totale > 0 ? quote.map((q) => q / totale) : quote;
}

/** Cromaticità CIE 1931 (x, y). */
export function cromaticita({ X, Y, Z }: Xyz): { x: number; y: number } {
  const s = X + Y + Z;
  return s > 0 ? { x: X / s, y: Y / s } : { x: 0, y: 0 };
}

/** Coordinate CIE 1960 (u, v), usate per la distanza dal luogo del corpo nero. */
function uv1960({ X, Y, Z }: Xyz): { u: number; v: number } {
  const d = X + 15 * Y + 3 * Z;
  return d > 0 ? { u: (4 * X) / d, v: (6 * Y) / d } : { u: 0, v: 0 };
}

export interface TemperaturaColore {
  /** Temperatura di colore correlata (K), tra 1000 e 25 000 K. */
  cctK: number;
  /**
   * Distanza firmata dal luogo del corpo nero nel diagramma CIE 1960 (Δuv): positiva sopra
   * (verso il verde), negativa sotto (verso il magenta). Lontano dal luogo la CCT perde senso.
   */
  duv: number;
}

const T_MIN_K = 1000;
const T_MAX_K = 25000;
const luogoCorpoNero = (temperaturaK: number) =>
  uv1960(xyzDaSpettro(spettroCorpoNero(temperaturaK)));

/**
 * Stima iniziale con la formula di McCamy (sourceId: mccamy-1992-cct):
 * n = (x − 0,3320) / (0,1858 − y), CCT = 449 n³ + 3525 n² + 6823,3 n + 5520,33.
 */
function stimaMcCamy(xyz: Xyz): number {
  const { x, y } = cromaticita(xyz);
  const n = (x - 0.332) / (0.1858 - y);
  return 449 * n ** 3 + 3525 * n ** 2 + 6823.3 * n + 5520.33;
}

/**
 * Temperatura di colore correlata: la temperatura del corpo nero la cui cromaticità è più vicina
 * nel diagramma CIE 1960 (u, v). Si parte dalla stima di McCamy e la si affina cercando il punto
 * più vicino sul luogo del corpo nero calcolato con le stesse funzioni dell'osservatore, così un
 * corpo nero ritrova esattamente la sua temperatura (McCamy da sola sbaglierebbe di circa l'1%,
 * per gli scarti dell'approssimazione di x̄, ȳ, z̄).
 */
export function temperaturaColore(xyz: Xyz): TemperaturaColore {
  const punto = uv1960(xyz);
  const distanza = (logT: number) => {
    const l = luogoCorpoNero(Math.exp(logT));
    return Math.hypot(punto.u - l.u, punto.v - l.v);
  };
  const stima = stimaMcCamy(xyz);
  const valida = Number.isFinite(stima) && stima > 0;
  // Ricerca della sezione aurea su log T, attorno alla stima (o su tutto l'intervallo).
  let a = Math.log(valida ? Math.max(T_MIN_K, stima / 1.5) : T_MIN_K);
  let b = Math.log(valida ? Math.min(T_MAX_K, stima * 1.5) : T_MAX_K);
  if (a >= b) [a, b] = [Math.log(T_MIN_K), Math.log(T_MAX_K)];
  const k = (Math.sqrt(5) - 1) / 2;
  let c = b - k * (b - a);
  let d = a + k * (b - a);
  let fc = distanza(c);
  let fd = distanza(d);
  for (let i = 0; i < 60; i++) {
    if (fc < fd) {
      b = d;
      d = c;
      fd = fc;
      c = b - k * (b - a);
      fc = distanza(c);
    } else {
      a = c;
      c = d;
      fc = fd;
      d = a + k * (b - a);
      fd = distanza(d);
    }
  }
  const cctK = Math.exp((a + b) / 2);
  const luogo = luogoCorpoNero(cctK);
  const scarto = Math.hypot(punto.u - luogo.u, punto.v - luogo.v);
  return { cctK, duv: punto.v >= luogo.v ? scarto : -scarto };
}

export interface ColoreSchermo {
  /** Colore sRGB alla massima luminosità possibile (solo tinta e saturazione), «#rrggbb». */
  hex: string;
  /** true se il colore è più saturo di quanto lo schermo sRGB sappia mostrare. */
  fuoriGamut: boolean;
}

/**
 * Colore da mostrare nel riquadro: la luminosità si toglie (canale più forte = 1), perché il
 * riquadro mostra la tinta della luce, non quanta ne arriva. I canali negativi (fuori gamut)
 * vanno a 0.
 */
export function coloreSchermo(xyz: Xyz): ColoreSchermo {
  if (xyz.Y <= 0) return { hex: '#000000', fuoriGamut: false };
  const lineare = convertRgbToLrgb(convertXyz65ToRgb({ x: xyz.X / xyz.Y, y: 1, z: xyz.Z / xyz.Y }));
  const canali = [lineare.r, lineare.g, lineare.b];
  const fuoriGamut = canali.some((c) => c < -1e-6);
  const massimo = Math.max(...canali);
  const [r, g, b] = canali.map((c) => Math.max(0, c) / massimo) as [number, number, number];
  const codificato = convertLrgbToRgb({ r, g, b });
  const hex = [codificato.r, codificato.g, codificato.b]
    .map((c) =>
      Math.round(Math.min(1, Math.max(0, c)) * 255)
        .toString(16)
        .padStart(2, '0'),
    )
    .join('');
  return { hex: `#${hex}`, fuoriGamut };
}

// ── Spettro delle lampadine ──────────────────────────────────────────────────────────────────

const PRIMARIE = [PRIMARIE_LED.rosso, PRIMARIE_LED.verde, PRIMARIE_LED.blu].map(spettroPrimaria);
const XYZ_PRIMARIE = PRIMARIE.map(xyzDaSpettro);

/** Risolve A·p = t (3×3) con la regola di Cramer; colonne di A = XYZ delle primarie. */
function risolvi3(colonne: readonly Xyz[], t: Xyz): [number, number, number] {
  const [a, b, c] = colonne as [Xyz, Xyz, Xyz];
  const det = (p: Xyz, q: Xyz, r: Xyz) =>
    p.X * (q.Y * r.Z - q.Z * r.Y) - q.X * (p.Y * r.Z - p.Z * r.Y) + r.X * (p.Y * q.Z - p.Z * q.Y);
  const d = det(a, b, c);
  return [det(t, b, c) / d, det(a, t, c) / d, det(a, b, t) / d];
}

export interface SpettroColore {
  spettro: Spettro;
  /** Luminanza relativa del colore rispetto al bianco sRGB (= frazione dei lumen del bianco). */
  frazioneLumen: number;
  /** true se le tre primarie LED non bastano a riprodurre il colore (servirebbero pesi < 0). */
  fuoriGamut: boolean;
}

/**
 * Spettro di un LED RGB che riproduce il colore sRGB dato (canali codificati 0–1). Si cercano i
 * pesi delle tre primarie che danno lo stesso XYZ del colore: la lampadina «mostra» il colore come
 * lo schermo, ma con lo spettro a righe dei LED, che conta quando la luce attraversa un filtro.
 * Il bianco sRGB (1, 1, 1) ha Y = 1: Y del colore è la frazione dei lumen del bianco.
 */
export function spettroColoreLed(rgb: readonly [number, number, number]): SpettroColore {
  const [r, g, b] = rgb;
  const t = convertRgbToXyz65({ r, g, b });
  const pesi = risolvi3(XYZ_PRIMARIE, { X: t.x, Y: t.y, Z: t.z });
  const fuoriGamut = pesi.some((p) => p < -1e-9);
  const spettro = sommaSpettri(
    PRIMARIE.map((spettro, i) => ({ peso: Math.max(0, pesi[i] ?? 0), spettro })),
  );
  return { spettro, frazioneLumen: t.y, fuoriGamut };
}

/** Spettro con Y = 1 (stessa luminosità percepita), per mescolare luci per lumen. */
function aLuminanzaUnitaria(spettro: Spettro): Spettro {
  const y = xyzDaSpettro(spettro).Y;
  return y > 0 ? spettro.map((v) => v / y) : spettro;
}

export interface LuceLampadina {
  /** CCT del bianco (K), null se la lampadina non ha un bianco dichiarato. */
  cctK: number | null;
  /** Colore sRGB codificato 0–1, null per la luce bianca. */
  coloreRgb: readonly [number, number, number] | null;
  /** Quota di bianco mescolata al colore (RGBW, RGBCCT), 0–1. */
  bianco: number;
}

/**
 * Spettro relativo della luce della lampadina, con Y = 1. La luce bianca è un corpo nero alla CCT
 * (le lampadine LED hanno uno spettro diverso, a fosfori: vedi i limiti in docs/fisica.md); senza
 * CCT dichiarata il bianco è (1, 1, 1) dei LED RGB. Il colore si mescola al bianco in proporzione ai
 * lumen, come in src/store/luce.ts (`frazioneDaColore`).
 */
export function spettroLampadina({ cctK, coloreRgb, bianco }: LuceLampadina): Spettro {
  const biancoPuro = aLuminanzaUnitaria(
    cctK !== null ? spettroCorpoNero(cctK) : spettroColoreLed([1, 1, 1]).spettro,
  );
  if (coloreRgb === null) return biancoPuro;
  const colore = spettroColoreLed(coloreRgb);
  const lumenColore = (1 - bianco) * colore.frazioneLumen;
  const totale = bianco + lumenColore;
  if (totale <= 0) return biancoPuro.map(() => 0);
  return sommaSpettri([
    { peso: bianco / totale, spettro: biancoPuro },
    { peso: lumenColore / totale, spettro: aLuminanzaUnitaria(colore.spettro) },
  ]);
}
