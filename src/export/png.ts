/**
 * Immagine PNG dell'anteprima 3D (compito 7.3): vista veloce in qualsiasi momento, oppure il
 * render realistico quando ha raggiunto i campioni scelti, alla risoluzione scelta.
 */

export type TipoImmagine = 'veloce' | 'realistica';

/** Nome del file, es. «lampada-salotto-realistica-3840x2160.png». */
export function nomeFilePng(
  base: string,
  tipo: TipoImmagine,
  larghezzaPx: number,
  altezzaPx: number,
): string {
  return `${base}-${tipo}-${Math.round(larghezzaPx)}x${Math.round(altezzaPx)}.png`;
}

/**
 * PNG della tela WebGL. Va chiamata subito dopo aver disegnato, nello stesso compito JavaScript:
 * senza `preserveDrawingBuffer` il browser svuota la tela quando la mostra.
 */
export function telaInPng(
  tela: HTMLCanvasElement,
): Promise<{ blob: Blob | null; larghezzaPx: number; altezzaPx: number }> {
  const [larghezzaPx, altezzaPx] = [tela.width, tela.height];
  return new Promise((risolvi) =>
    tela.toBlob((blob) => risolvi({ blob, larghezzaPx, altezzaPx }), 'image/png'),
  );
}
