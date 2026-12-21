/**
 * Il dispositivo regge il rendering realistico (compito 7.3)? three-gpu-pathtracer lavora con
 * WebGL2 e render target in virgola mobile a 32 bit; la scena (BVH, attributi, materiali) va in
 * texture grandi. Le soglie sono scelte di progetto, non dati tecnici: spiegate in
 * docs/architettura.md («Rendering realistico»).
 */

export interface DatiDispositivo {
  webgl2: boolean;
  /** EXT_color_buffer_float: si può disegnare in texture float (accumulo dei campioni). */
  renderFloat: boolean;
  maxTextureSize: number;
  /** navigator.deviceMemory (GB, arrotondato dal browser), null se il browser non lo dice. */
  memoriaGb: number | null;
  /** Schermo touch (pointer: coarse): telefono o tablet. */
  touch: boolean;
}

export type MotivoNonDisponibile = 'webgl2' | 'float' | 'texture' | 'memoria';

export type Capacita = { ok: true } | { ok: false; motivo: MotivoNonDisponibile };

/** Sotto questa memoria dichiarata il path tracer rischia di far chiudere la scheda. */
export const MEMORIA_MINIMA_GB = 4;
/** Lato minimo delle texture: le texture dei dati della scena arrivano a 4096 px. */
export const TEXTURE_MINIMA_PX = 4096;

export function valutaCapacita(d: DatiDispositivo): Capacita {
  if (!d.webgl2) return { ok: false, motivo: 'webgl2' };
  if (!d.renderFloat) return { ok: false, motivo: 'float' };
  if (d.maxTextureSize < TEXTURE_MINIMA_PX) return { ok: false, motivo: 'texture' };
  if (d.memoriaGb !== null && d.memoriaGb < MEMORIA_MINIMA_GB)
    return { ok: false, motivo: 'memoria' };
  return { ok: true };
}

/** Legge le caratteristiche del dispositivo con una tela WebGL2 di prova, poi liberata. */
export function rilevaDispositivo(): DatiDispositivo {
  const touch = typeof window !== 'undefined' && window.matchMedia('(pointer: coarse)').matches;
  const memoria = (navigator as Navigator & { deviceMemory?: number }).deviceMemory;
  const memoriaGb = typeof memoria === 'number' ? memoria : null;
  const tela = document.createElement('canvas');
  const gl = tela.getContext('webgl2');
  if (!gl) return { webgl2: false, renderFloat: false, maxTextureSize: 0, memoriaGb, touch };
  const dati: DatiDispositivo = {
    webgl2: true,
    renderFloat: gl.getExtension('EXT_color_buffer_float') !== null,
    maxTextureSize: gl.getParameter(gl.MAX_TEXTURE_SIZE) as number,
    memoriaGb,
    touch,
  };
  gl.getExtension('WEBGL_lose_context')?.loseContext();
  return dati;
}

/** Risoluzioni dell'immagine realistica: lato lungo in pixel; «schermo» = quella della tela. */
export const RISOLUZIONI = ['schermo', 'fhd', 'qhd', 'uhd'] as const;
export type Risoluzione = (typeof RISOLUZIONI)[number];
export const LATO_RISOLUZIONE_PX: Readonly<Record<Exclude<Risoluzione, 'schermo'>, number>> = {
  fhd: 1920,
  qhd: 2560,
  uhd: 3840,
};

/** Su telefoni e tablet (touch) l'immagine si ferma a 1920 px: 4K solo su desktop. */
export function risoluzioniPermesse(touch: boolean): Risoluzione[] {
  return touch ? ['schermo', 'fhd'] : [...RISOLUZIONI];
}

/**
 * Rapporto tra pixel disegnati e pixel CSS della tela per avere il lato lungo della risoluzione
 * scelta, con le proporzioni della tela; `dprSchermo` per «schermo».
 */
export function rapportoPixel(
  risoluzione: Risoluzione,
  larghezzaCss: number,
  altezzaCss: number,
  dprSchermo: number,
): number {
  if (risoluzione === 'schermo') return dprSchermo;
  const lato = Math.max(larghezzaCss, altezzaCss, 1);
  // + ½ px: la tela arrotonda per difetto (1920/703 · 703 darebbe 1919,99 → 1919).
  return (LATO_RISOLUZIONE_PX[risoluzione] + 0.5) / lato;
}

/** Obiettivi di campioni proposti: più campioni, meno granulosità, più tempo. */
export const OBIETTIVI_CAMPIONI = [100, 250, 500, 1000, 2000] as const;
export const OBIETTIVO_PREDEFINITO = 500;
