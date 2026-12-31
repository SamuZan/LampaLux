import type { Lampadina } from '../data/schemaLampadina.ts';
import { parametriAttacco, sorgenteModulo } from './attacco.ts';
import { risolviParametri } from './parametri.ts';
import type { ParametriParalume, PareteFisica } from './tipi.ts';

/**
 * Spazio da lasciare libero intorno alla luce: l'ingombro della lampadina scelta (o della colonna
 * con la striscia LED) più la distanza minima dello step 2 (`attacco.distanzaMinimaMm`). Stessa
 * regola del diffusore (`distanzaLampadinaDiffusore`): cilindro sull'asse, a metà altezza. Il kit
 * LED piatto è già dentro l'inserto: conta solo lo spazio davanti alla faccia che emette.
 * Millimetri, coordinate del paralume (z dal fondo).
 */
export interface SpazioLibero {
  /** Cilindro della sorgente. */
  raggio: number;
  da: number;
  a: number;
  minimoMm: number;
  /** null: tutto intorno; altrimenti solo sopra (1) o sotto (−1), davanti al kit LED. */
  verso: 1 | -1 | null;
}

/** null se la lampadina non dichiara le misure: non si inventano. */
export function spazioLibero(
  paralume: Pick<ParametriParalume, 'attacco' | 'altezzaMm'>,
  lampadina: Pick<Lampadina, 'base' | 'sizeMm' | 'modulo'>,
): SpazioLibero | null {
  const { attacco, altezzaMm } = paralume;
  const minimoMm = attacco.distanzaMinimaMm;
  if (lampadina.modulo) {
    const { quotaMm, verso, diametroMm } = sorgenteModulo(paralume, lampadina.modulo);
    const raggio = diametroMm / 2;
    return { raggio, da: quotaMm, a: quotaMm, minimoMm, verso: verso === 'alto' ? 1 : -1 };
  }
  if (attacco.tipo === 'LED_STRIP') {
    const v = risolviParametri(parametriAttacco(attacco.tipo), attacco.parametri);
    const spessore = Math.min(v['spessoreCrocieraMm'] ?? 4, altezzaMm);
    const cima = spessore + Math.min(v['altezzaColonnaMm'] ?? 120, altezzaMm - spessore);
    const [da, a] =
      attacco.posizione === 'basso' ? [spessore, cima] : [altezzaMm - cima, altezzaMm - spessore];
    return { raggio: (v['diametroColonnaMm'] ?? 30) / 2, da, a, minimoMm, verso: null };
  }
  const misure = lampadina.sizeMm;
  if (lampadina.base === 'LED_STRIP' || !misure || misure.h === null) return null;
  const centro = altezzaMm / 2;
  return {
    raggio: misure.d / 2,
    da: centro - misure.h / 2,
    a: centro + misure.h / 2,
    minimoMm,
    verso: null,
  };
}

/** Passi per ogni quarto di giro degli spigoli arrotondati. */
const PASSI_SPIGOLO = 8;

/** Mezza sezione [raggio, quota] del volume da lasciare libero, dal basso, da girare sull'asse. */
export function profiloSpazio(s: SpazioLibero): [number, number][] {
  if (s.verso !== null) {
    const [da, a] = s.verso === 1 ? [s.a, s.a + s.minimoMm] : [s.da - s.minimoMm, s.da];
    return [
      [0, da],
      [s.raggio, da],
      [s.raggio, a],
      [0, a],
    ];
  }
  const spigolo = (centro: number, inizio: number): [number, number][] =>
    Array.from({ length: PASSI_SPIGOLO + 1 }, (_, i) => {
      const angolo = inizio + (i / PASSI_SPIGOLO) * (Math.PI / 2);
      return [s.raggio + s.minimoMm * Math.cos(angolo), centro + s.minimoMm * Math.sin(angolo)] as [
        number,
        number,
      ];
    });
  return [
    [0, s.da - s.minimoMm],
    ...spigolo(s.da, -Math.PI / 2),
    ...spigolo(s.a, 0),
    [0, s.a + s.minimoMm],
  ];
}

/** Distanza tra i punti provati lungo i lati dei triangoli (mm). */
const PASSO_MM = 2;

/** Distanza (mm) tra la sorgente e un punto [raggio, quota]; 0 se è dentro, Infinity se non conta. */
function distanzaPunto(s: SpazioLibero, r: number, z: number): number {
  if (s.verso !== null) {
    const davanti = (z - s.a) * s.verso;
    return r > s.raggio || davanti < 0 ? Infinity : davanti;
  }
  return Math.hypot(Math.max(0, r - s.raggio), Math.max(0, s.da - z, z - s.a));
}

/**
 * Distanza minima tra la sorgente e una parete (mm). I fori non contano. `senzaPiani`: salta i
 * triangoli orizzontali, cioè la crociera dell'attacco, che deve toccare il portalampada.
 */
export function distanzaParete(s: SpazioLibero, parete: PareteFisica, senzaPiani: boolean): number {
  const { posizioni: p, aperti } = parete;
  let minima = Infinity;
  for (let t = 0; t < aperti.length; t++) {
    if (aperti[t]) continue;
    const v = [0, 3, 6].map(
      (k) => [p[t * 9 + k] ?? 0, p[t * 9 + k + 1] ?? 0, p[t * 9 + k + 2] ?? 0] as const,
    );
    if (senzaPiani && v.every((punto) => Math.abs(punto[2] - (v[0]?.[2] ?? 0)) < 1e-6)) continue;
    for (let k = 0; k < 3; k++) {
      const a = v[k];
      const b = v[(k + 1) % 3];
      if (!a || !b) continue;
      const lungo = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
      const passi = Math.max(1, Math.ceil(lungo / PASSO_MM));
      for (let i = 0; i < passi; i++) {
        const f = i / passi;
        const r = Math.hypot(a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f);
        minima = Math.min(minima, distanzaPunto(s, r, a[2] + (b[2] - a[2]) * f));
      }
    }
  }
  return minima;
}
