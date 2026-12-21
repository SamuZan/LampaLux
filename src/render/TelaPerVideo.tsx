import { useThree } from '@react-three/fiber';
import { useEffect } from 'react';
import { useRealistica } from '../store/realistica.ts';
import { registraTelaVideo } from '../store/telaVideo.ts';

/**
 * Mette a disposizione la tela della vista veloce per «Registra video» (compito 8.7). Con il
 * render realistico non registra niente: il path tracer è troppo lento per un'animazione.
 * I pixel cambiano con `gl.setSize(…, false)`: la tela resta grande uguale nella pagina e r3f non
 * se ne accorge, quindi `ripristina` rimette i valori che r3f conosce.
 */
export function TelaPerVideo() {
  const gl = useThree((s) => s.gl);
  const leggi = useThree((s) => s.get);
  const larghezza = useThree((s) => s.size.width);
  const altezza = useThree((s) => s.size.height);
  const realistica = useRealistica((s) => s.modalita === 'realistica');
  useEffect(() => {
    if (realistica || !(larghezza > 0 && altezza > 0)) return;
    registraTelaVideo({
      canvas: gl.domElement,
      proporzione: larghezza / altezza,
      impostaPixel: (l, a) => {
        gl.setPixelRatio(1);
        gl.setSize(l, a, false);
      },
      ripristina: () => {
        const { size, viewport } = leggi();
        gl.setPixelRatio(viewport.dpr);
        gl.setSize(size.width, size.height, false);
      },
    });
    return () => registraTelaVideo(null);
  }, [gl, leggi, larghezza, altezza, realistica]);
  return null;
}
