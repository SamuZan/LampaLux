import type { WebGLProgramParametersWithUniforms } from 'three';
import type { MaterialeParete } from '../physics/paralume.ts';
import { bilancioPareteDiffusa } from '../physics/parete.ts';
import { N_BANDE } from '../physics/spettro.ts';

/**
 * Luce del paralume acceso nelle viste veloci: di più vicino alla lampadina e dove la parete è
 * sottile, così si riconosce il disegno di una litofania. Lo spessore si legge dalla mesh e la luce
 * che passa viene da `bilancioPareteDiffusa`, la stessa fisica dei risultati; è però relativa al
 * punto più sottile, e la luminosità complessiva resta una scala di visualizzazione, non lux.
 */

/** Bagliore della plastica di fronte alla lampadina, alla massima luce (scala di visualizzazione). */
export const BAGLIORE_PARALUME = 1.1;

/** Attributo dei vertici: quanta luce manca rispetto al punto più sottile (0 = nessuna, 1 = tutta). */
export const ATTENUAZIONE = 'attenuazione';

/** Passo con cui si confrontano gli angoli dei vertici (rad) e le quote (m). */
const PASSO_ANGOLO = 5e-4;
const PASSO_QUOTA = 1e-5;
const PASSI_GIRO = Math.round((2 * Math.PI) / PASSO_ANGOLO);
/** Spessori arrotondati a 0,05 mm: la trasmissione si calcola una volta per valore. */
const PASSO_SPESSORE_MM = 0.05;

/**
 * Spessore della parete (mm) in ogni vertice della mesh in scena (metri, y in alto). Il generatore
 * sposta i punti interni lungo il raggio, alla stessa quota (src/geometry/spessore.ts): i due punti
 * di una parete hanno quindi lo stesso angolo. Dove manca il gemello (bordi dei fori, crociera), o
 * la distanza supera `massimoMm`, vale `minimoMm`.
 */
export function spessoriVertici(
  posizioni: ArrayLike<number>,
  minimoMm: number,
  massimoMm: number,
): Float32Array {
  const n = Math.floor(posizioni.length / 3);
  const raggi = new Map<string, [number, number]>();
  const angoli = new Int32Array(n);
  const quote = new Int32Array(n);
  const distanze = new Float64Array(n);
  for (let k = 0; k < n; k++) {
    const x = posizioni[k * 3] ?? 0;
    const z = posizioni[k * 3 + 2] ?? 0;
    const r = Math.hypot(x, z) * 1000;
    const angolo = Math.round(Math.atan2(z, x) / PASSO_ANGOLO);
    angoli[k] = (angolo + PASSI_GIRO) % PASSI_GIRO;
    quote[k] = Math.round((posizioni[k * 3 + 1] ?? 0) / PASSO_QUOTA);
    distanze[k] = r;
    const chiave = `${angoli[k]}|${quote[k]}`;
    const noti = raggi.get(chiave);
    if (noti) {
      noti[0] = Math.min(noti[0], r);
      noti[1] = Math.max(noti[1], r);
    } else raggi.set(chiave, [r, r]);
  }
  return Float32Array.from({ length: n }, (_, k) => {
    let minimo = distanze[k] ?? 0;
    let massimo = minimo;
    for (const passo of [-1, 0, 1]) {
      const vicino = ((angoli[k] ?? 0) + passo + PASSI_GIRO) % PASSI_GIRO;
      const noti = raggi.get(`${vicino}|${quote[k]}`);
      if (!noti) continue;
      minimo = Math.min(minimo, noti[0]);
      massimo = Math.max(massimo, noti[1]);
    }
    const spessore = massimo - minimo;
    return spessore < minimoMm || spessore > massimoMm ? minimoMm : spessore;
  });
}

/** Quota della luce diffusa che attraversa la parete, media delle bande. */
function trasmessa(m: MaterialeParete, spessoreMm: number): number {
  let somma = 0;
  for (let b = 0; b < N_BANDE; b++)
    somma += bilancioPareteDiffusa(
      m.indiceRifrazione,
      m.alphaPerMm[b] ?? 0,
      spessoreMm,
      m.riflettanzaInfinita[b] ?? 0,
    ).trasmessa;
  return somma / N_BANDE;
}

/** Attenuazione di ogni vertice rispetto a una parete spessa `minimoMm` dello stesso materiale. */
export function attenuazioni(
  spessoriMm: Float32Array,
  minimoMm: number,
  materialeDi: (vertice: number) => MaterialeParete,
): Float32Array {
  const note = new Map<MaterialeParete, Map<number, number>>();
  return spessoriMm.map((spessore, k) => {
    const passo = Math.round((spessore - minimoMm) / PASSO_SPESSORE_MM);
    if (passo <= 0) return 0;
    const materiale = materialeDi(k);
    let perSpessore = note.get(materiale);
    if (!perSpessore) note.set(materiale, (perSpessore = new Map<number, number>()));
    let valore = perSpessore.get(passo);
    if (valore === undefined) {
      const base = trasmessa(materiale, minimoMm);
      const qui = trasmessa(materiale, minimoMm + passo * PASSO_SPESSORE_MM);
      valore = base > 0 ? 1 - qui / base : 0;
      perSpessore.set(passo, valore);
    }
    return valore;
  });
}

export interface UniformiParete {
  /** Quota della lampadina nel sistema del paralume (m). */
  quotaLuce: { value: number };
  /** Raggio del paralume (m): lì, di fronte alla lampadina, la luce diretta vale 1. */
  raggioParete: { value: number };
}

/**
 * Inietta la luce della parete in un MeshStandardMaterial. Luce diretta di una sorgente puntiforme
 * sull'asse (inverso del quadrato e coseno) più una parte uniforme, la luce che rimbalza dentro.
 */
export function applicaLuceParete(
  shader: WebGLProgramParametersWithUniforms,
  uniformi: UniformiParete,
): void {
  Object.assign(shader.uniforms, uniformi);
  shader.vertexShader = shader.vertexShader
    .replace(
      '#include <common>',
      `#include <common>
      attribute float ${ATTENUAZIONE};
      varying float vAttenuazione;
      varying vec3 vParete;`,
    )
    .replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
      vAttenuazione = ${ATTENUAZIONE};
      vParete = position;`,
    );
  shader.fragmentShader = shader.fragmentShader
    .replace(
      '#include <common>',
      `#include <common>
      uniform float quotaLuce;
      uniform float raggioParete;
      varying float vAttenuazione;
      varying vec3 vParete;`,
    )
    .replace(
      '#include <emissivemap_fragment>',
      `#include <emissivemap_fragment>
      float distanzaLuce = max(length(vParete - vec3(0.0, quotaLuce, 0.0)), 1e-4);
      float diretta = length(vParete.xz) / distanzaLuce * pow(raggioParete / distanzaLuce, 2.0);
      totalEmissiveRadiance *= (0.4 + 0.8 * min(diretta, 1.6)) * (1.0 - vAttenuazione);`,
    );
}
