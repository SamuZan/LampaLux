import { Vector2, type WebGLRenderer } from 'three';

/** Lato lungo minimo dell'immagine salvata: dal telefono la tela è di poche centinaia di pixel. */
export const LATO_IMMAGINE_PX = 1920;

type Gl = Pick<WebGLRenderer, 'getPixelRatio' | 'setPixelRatio' | 'getSize' | 'domElement'>;

/** Copia della tela: quella WebGL cambia misura, e si svuota, appena torna com'era. */
export function copiaTela(tela: HTMLCanvasElement): HTMLCanvasElement {
  const copia = document.createElement('canvas');
  copia.width = tela.width;
  copia.height = tela.height;
  const c = copia.getContext('2d');
  if (!c) return tela;
  c.drawImage(tela, 0, 0);
  return copia;
}

/**
 * Disegna la scena con abbastanza pixel per un'immagine da salvare, poi riporta la tela alla
 * densità dello schermo e la ridisegna. Tutto nello stesso compito JavaScript: non si vede nulla.
 */
export function immagineGrande(
  gl: Gl,
  disegna: () => void,
  copia: (tela: HTMLCanvasElement) => HTMLCanvasElement = copiaTela,
): HTMLCanvasElement {
  const prima = gl.getPixelRatio();
  const { x, y } = gl.getSize(new Vector2());
  const densita = Math.max(prima, LATO_IMMAGINE_PX / Math.max(x, y, 1));
  try {
    if (densita !== prima) gl.setPixelRatio(densita);
    disegna();
    return copia(gl.domElement);
  } finally {
    if (densita !== prima) {
      gl.setPixelRatio(prima);
      disegna();
    }
  }
}
