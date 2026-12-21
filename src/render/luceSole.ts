import { createContext } from 'react';
import {
  DataTexture,
  LinearFilter,
  RGBAFormat,
  ShaderChunk,
  UnsignedByteType,
  Vector3,
  Vector4,
  type WebGLProgramParametersWithUniforms,
} from 'three';
import type { Vec3 } from '../physics/distribuzione.ts';
import type { PassaggioSole } from '../physics/sole.ts';
import { PARETI } from '../store/schema.ts';
import soleGlsl from './shaders/sole.glsl?raw';

/**
 * Luce del sole nei materiali della stanza (compito 6.1a): uniformi condivise e iniezione nei
 * MeshStandardMaterial con `onBeforeCompile`, come il gobo del paralume (goboParalume.ts). Lo
 * shader è in src/render/shaders/sole.glsl.
 */

/** Aperture al massimo considerate dallo shader (le altre non lasciano passare il sole). */
export const SOLE_MAX_APERTURE = 16;

export interface UniformiSole {
  soleAttivo: { value: boolean };
  soleDirezione: { value: Vector3 };
  soleStanza: { value: Vector3 };
  soleOrigine: { value: Vector3 };
  soleAperture: { value: Vector4[] };
  soleParete: { value: number[] };
  soleTrasmissione: { value: number[] };
  soleNumeroAperture: { value: number };
  soleOmbraAttiva: { value: boolean };
  soleOmbraMappa: { value: DataTexture | null };
  soleOmbraCentro: { value: Vector3 };
  soleOmbraS: { value: Vector3 };
  soleOmbraT: { value: Vector3 };
}

export function creaUniformiSole(): UniformiSole {
  return {
    soleAttivo: { value: false },
    soleDirezione: { value: new Vector3(0, 0, 1) },
    soleStanza: { value: new Vector3(1, 1, 1) },
    soleOrigine: { value: new Vector3() },
    soleAperture: { value: Array.from({ length: SOLE_MAX_APERTURE }, () => new Vector4()) },
    soleParete: { value: new Array<number>(SOLE_MAX_APERTURE).fill(0) },
    soleTrasmissione: { value: new Array<number>(SOLE_MAX_APERTURE).fill(0) },
    soleNumeroAperture: { value: 0 },
    soleOmbraAttiva: { value: false },
    soleOmbraMappa: { value: null },
    soleOmbraCentro: { value: new Vector3() },
    soleOmbraS: { value: new Vector3() },
    soleOmbraT: { value: new Vector3() },
  };
}

export interface StatoSoleScena {
  /** Versore verso il sole (stanza). */
  direzione: Vec3;
  misure: { larghezzaM: number; profonditaM: number; altezzaM: number };
  /** Posizione nella scena dell'origine della stanza. */
  origine: Vec3;
  passaggi: readonly PassaggioSole[];
}

/** Aggiorna le uniformi; null spegne il sole nei materiali (fattore 1). */
export function impostaSole(u: UniformiSole, stato: StatoSoleScena | null): void {
  u.soleAttivo.value = stato !== null;
  if (!stato) return;
  u.soleDirezione.value.set(...stato.direzione);
  u.soleStanza.value.set(stato.misure.larghezzaM, stato.misure.profonditaM, stato.misure.altezzaM);
  u.soleOrigine.value.set(...stato.origine);
  const passaggi = stato.passaggi.filter((p) => p.trasmissione > 0).slice(0, SOLE_MAX_APERTURE);
  passaggi.forEach((p, i) => {
    u.soleAperture.value[i]?.set(p.u0M, p.u1M, p.z0M, p.z1M);
    u.soleParete.value[i] = PARETI.indexOf(p.parete);
    u.soleTrasmissione.value[i] = p.trasmissione;
  });
  u.soleNumeroAperture.value = passaggi.length;
}

export interface OmbraScena {
  mappa: DataTexture;
  /** Centro della lampadina nella stanza (m). */
  centro: Vec3;
  /** Assi della mappa nella stanza, già divisi per il semilato (1/m). */
  asseS: Vec3;
  asseT: Vec3;
}

export function impostaOmbraSole(u: UniformiSole, ombra: OmbraScena | null): void {
  u.soleOmbraAttiva.value = ombra !== null;
  u.soleOmbraMappa.value = ombra?.mappa ?? null;
  if (!ombra) return;
  u.soleOmbraCentro.value.set(...ombra.centro);
  u.soleOmbraS.value.set(...ombra.asseS);
  u.soleOmbraT.value.set(...ombra.asseT);
}

/** Texture dell'ombra (RGBA 8 bit, filtro lineare). */
export function texturaOmbraSole(rgba: Uint8Array, lato: number): DataTexture {
  const t = new DataTexture(rgba, lato, lato, RGBAFormat, UnsignedByteType);
  t.minFilter = LinearFilter;
  t.magFilter = LinearFilter;
  t.generateMipmaps = false;
  t.needsUpdate = true;
  return t;
}

/**
 * Assi della mappa dell'ombra nella stanza: gli assi del paralume ruotati come la lampada (+a
 * attorno alla verticale), divisi per il semilato in metri, così che (punto − centro) · asse dia
 * la coordinata in [−1, 1].
 */
export function assiOmbraStanza(asse: Vec3, rotazioneDeg: number, raggioMm: number): Vec3 {
  const a = (rotazioneDeg * Math.PI) / 180;
  const k = 1000 / raggioMm;
  const [x, y, z] = asse;
  return [(Math.cos(a) * x - Math.sin(a) * y) * k, (Math.sin(a) * x + Math.cos(a) * y) * k, z * k];
}

/** Dalla stanza al paralume: rotazione di −a attorno alla verticale. */
export function versoSoleParalume(direzione: Vec3, rotazioneDeg: number): Vec3 {
  const a = (rotazioneDeg * Math.PI) / 180;
  const [x, y, z] = direzione;
  return [Math.cos(a) * x + Math.sin(a) * y, -Math.sin(a) * x + Math.cos(a) * y, z];
}

/** Uniformi del sole condivise dai materiali della stanza; null fuori dalla stanza. */
export const SoleContesto = createContext<UniformiSole | null>(null);

const CHIAMATA_LUCE = 'getDirectionalLightInfo( directionalLight, directLight );';

/**
 * Inietta il sole in uno shader di MeshStandardMaterial: nel ciclo delle luci direzionali il
 * colore della luce si moltiplica per `luceSole` prima dell'ombra. Di giorno la sola luce
 * direzionale della stanza è il sole; con `soleAttivo` falso il fattore è 1. Va chiamata dopo
 * `applicaGobo`, se c'è: il gobo ha già sostituito il chunk delle luci con il suo testo.
 */
export function applicaSole(shader: WebGLProgramParametersWithUniforms, u: UniformiSole): void {
  const conChunk = shader.fragmentShader.includes('#include <lights_fragment_begin>');
  const testoLuci = conChunk ? ShaderChunk.lights_fragment_begin : shader.fragmentShader;
  if (
    !testoLuci.includes(CHIAMATA_LUCE) ||
    !shader.fragmentShader.includes('#include <lights_pars_begin>')
  ) {
    throw new Error('Sole: lo shader di three.js è cambiato, aggiornare luceSole.ts');
  }
  Object.assign(shader.uniforms, u);
  const conSole = `${CHIAMATA_LUCE}\n\t\tdirectLight.color *= luceSole( geometryPosition );`;
  shader.fragmentShader = shader.fragmentShader.replace(
    '#include <lights_pars_begin>',
    `#include <lights_pars_begin>\n${soleGlsl}`,
  );
  shader.fragmentShader = conChunk
    ? shader.fragmentShader.replace(
        '#include <lights_fragment_begin>',
        ShaderChunk.lights_fragment_begin.replace(CHIAMATA_LUCE, conSole),
      )
    : shader.fragmentShader.replace(CHIAMATA_LUCE, conSole);
}
