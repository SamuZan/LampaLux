import type { WebGLProgramParametersWithUniforms } from 'three';

/**
 * Luce che la parete accesa del paralume manda sui pezzi sotto e sopra (base, zoccolo, stelo) nelle
 * viste veloci. La luce diretta della lampadina la ferma l'ombra del paralume: fuori resta quella
 * della plastica che brilla, forte al piede della parete e più debole allontanandosi.
 *
 * La parete è una superficie diffondente uniforme alta `altezza`: vista da un piano orizzontale a
 * distanza d e a dislivello h, il fattore di vista è ½·(d/√(d²+h²) − d/√(d²+(h+altezza)²)). La
 * parete è curva e non infinita: allontanandosi si riduce con raggio/distanza dall'asse.
 */
export function vistaParete(
  distanzaAsse: number,
  dislivello: number,
  raggio: number,
  altezza: number,
): number {
  const d = distanzaAsse - raggio;
  if (d <= 0 || dislivello < 0) return 0;
  const lontano = d / Math.hypot(d, dislivello + altezza);
  return 0.5 * (d / Math.hypot(d, dislivello) - lontano) * (raggio / distanzaAsse);
}

export interface UniformiBase {
  /** Raggio e altezza del paralume (m). */
  raggioParalume: { value: number };
  altezzaParalume: { value: number };
  /** Quota del fondo del paralume nel sistema del pezzo (m). */
  fondoParalume: { value: number };
}

/**
 * Intensità della lampadina nelle viste della sola lampada: cresce con il raggio² del paralume (m),
 * così la parete e la base ricevono la stessa luce qualunque sia la grandezza.
 */
export const INTENSITA_PER_RAGGIO2 = 12;

/** Tolleranza dell'ombra della lampadina (m): quanto dietro un ostacolo resta ancora in luce. */
const TOLLERANZA_OMBRA_M = 0.0005;

/**
 * `shadow-bias` di una luce che arriva a `portata` metri. Three lo misura in frazioni della portata:
 * un valore fisso varrebbe diversi millimetri, e intorno alla base resterebbe un filo di luce.
 */
export const biasOmbra = (portata: number) => -TOLLERANZA_OMBRA_M / portata;

/**
 * Inietta `vistaParete` in un MeshStandardMaterial: `emissive` è la luce della parete, che qui
 * diventa luce ricevuta e rimandata dal colore del pezzo.
 */
export function applicaLuceBase(
  shader: WebGLProgramParametersWithUniforms,
  uniformi: UniformiBase,
): void {
  Object.assign(shader.uniforms, uniformi);
  shader.vertexShader = shader.vertexShader
    .replace(
      '#include <common>',
      `#include <common>
      varying vec3 vPezzo;
      varying float vVersoAlto;`,
    )
    .replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
      vPezzo = position;
      vVersoAlto = normal.y;`,
    );
  shader.fragmentShader = shader.fragmentShader
    .replace(
      '#include <common>',
      `#include <common>
      uniform float raggioParalume;
      uniform float altezzaParalume;
      uniform float fondoParalume;
      varying vec3 vPezzo;
      varying float vVersoAlto;
      float vistaParete() {
        float asse = length(vPezzo.xz);
        float d = asse - raggioParalume;
        float h = fondoParalume - vPezzo.y;
        if (d <= 0.0 || h < -1e-4) return 0.0;
        h = max(h, 0.0);
        float lontano = d / length(vec2(d, h + altezzaParalume));
        return 0.5 * (d / length(vec2(d, h)) - lontano) * raggioParalume / asse;
      }`,
    )
    .replace(
      '#include <emissivemap_fragment>',
      `#include <emissivemap_fragment>
      totalEmissiveRadiance *= diffuseColor.rgb * vistaParete() * max(vVersoAlto, 0.0);`,
    );
}
