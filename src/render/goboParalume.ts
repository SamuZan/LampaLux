import { createContext } from 'react';
import {
  CubeTexture,
  DataTexture,
  DataUtils,
  HalfFloatType,
  LinearFilter,
  Matrix3,
  RGBAFormat,
  ShaderChunk,
  type WebGLProgramParametersWithUniforms,
} from 'three';
import { N_FACCE } from '../physics/gobo.ts';
import goboGlsl from './shaders/gobo.glsl?raw';

/**
 * Gobo del paralume nella stanza (compito 5.3a): cubemap di trasmissione (src/physics/gobo.ts)
 * caricata sulla GPU e iniettata nei MeshStandardMaterial della stanza con `onBeforeCompile`.
 * Lo shader è in src/render/shaders/gobo.glsl.
 */

/** Valore più grande di un numero a 16 bit (half float). */
const HALF_MASSIMO = 65504;

export interface UniformiGobo {
  goboMappa: { value: CubeTexture | null };
  goboDaMondo: { value: Matrix3 };
  goboAttivo: { value: boolean };
}

export function creaUniformiGobo(): UniformiGobo {
  return {
    goboMappa: { value: null },
    goboDaMondo: { value: matriceGobo(0) },
    goboAttivo: { value: false },
  };
}

export function impostaMappaGobo(u: UniformiGobo, mappa: CubeTexture | null): void {
  u.goboMappa.value = mappa;
  u.goboAttivo.value = mappa !== null;
}

export function impostaRotazioneGobo(u: UniformiGobo, rotazioneDeg: number): void {
  u.goboDaMondo.value.copy(matriceGobo(rotazioneDeg));
}

/** Uniformi del gobo condivise dai materiali della stanza; null fuori dalla stanza (nessun gobo). */
export const GoboContesto = createContext<UniformiGobo | null>(null);

/**
 * Dalla direzione nel mondo (scena, y in alto) a quella nel sistema del paralume (z in alto),
 * togliendo la rotazione della lampada attorno alla verticale. La scena porta il paralume con
 * (x, y, z) → (x, z, −y) (geometriaScena.ts), quindi all'indietro (X, Y, Z) → (X, −Z, Y).
 */
export function matriceGobo(rotazioneDeg: number): Matrix3 {
  const a = (rotazioneDeg * Math.PI) / 180;
  const c = Math.cos(a);
  const s = Math.sin(a);
  const daScena = new Matrix3().set(1, 0, 0, 0, 0, -1, 0, 1, 0);
  // Rotazione di −a attorno a y: dal mondo al sistema della lampada.
  const inversa = new Matrix3().set(c, 0, -s, 0, 1, 0, s, 0, c);
  return daScena.multiply(inversa);
}

/** Cubemap (half float, RGBA) dai texel di `filtroRgbMappa`, nell'ordine delle facce di WebGL. */
export function texturaGobo(rgba: Float32Array, lato: number): CubeTexture {
  const perFaccia = lato * lato * 4;
  if (rgba.length !== perFaccia * N_FACCE) throw new RangeError('Dimensioni della mappa errate');
  const facce = Array.from({ length: N_FACCE }, (_, f) => {
    const dati = new Uint16Array(perFaccia);
    for (let i = 0; i < perFaccia; i++) {
      dati[i] = DataUtils.toHalfFloat(Math.min(HALF_MASSIMO, rgba[f * perFaccia + i] ?? 0));
    }
    return new DataTexture(dati, lato, lato, RGBAFormat, HalfFloatType);
  });
  const cubo = new CubeTexture(facce);
  cubo.format = RGBAFormat;
  cubo.type = HalfFloatType;
  cubo.minFilter = LinearFilter;
  cubo.magFilter = LinearFilter;
  cubo.generateMipmaps = false;
  cubo.needsUpdate = true;
  return cubo;
}

const CHIAMATA_LUCE = 'getPointLightInfo( pointLight, geometryPosition, directLight );';

/**
 * Inietta il gobo in uno shader di MeshStandardMaterial: dichiarazioni prima di `main` e, nel ciclo
 * delle luci puntiformi, il colore della luce moltiplicato per la cubemap prima dell'ombra. Nella
 * stanza c'è una sola luce puntiforme, quella della lampada. Le uniformi sono gli stessi oggetti
 * condivisi: cambiare mappa o rotazione non ricompila lo shader.
 */
export function applicaGobo(shader: WebGLProgramParametersWithUniforms, u: UniformiGobo): void {
  const luci = ShaderChunk.lights_fragment_begin;
  if (
    !luci.includes(CHIAMATA_LUCE) ||
    !shader.fragmentShader.includes('#include <lights_pars_begin>')
  ) {
    throw new Error('Gobo: lo shader di three.js è cambiato, aggiornare goboParalume.ts');
  }
  Object.assign(shader.uniforms, u);
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <lights_pars_begin>', `#include <lights_pars_begin>\n${goboGlsl}`)
    .replace(
      '#include <lights_fragment_begin>',
      luci.replace(
        CHIAMATA_LUCE,
        `${CHIAMATA_LUCE}\n\t\tdirectLight.color *= goboParalume( pointLight.position, geometryPosition );`,
      ),
    );
}
