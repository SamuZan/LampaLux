import { riduci } from '../geometry/texture/campiona.ts';
import type { MappaGrigi } from '../geometry/tipi.ts';
import { disegnaMappa } from './anteprimaLitofania.ts';

/** Anteprima di una texture ripetuta 3×3 con luce radente, per l'editor (compito 13.5b). */

const RIPETIZIONI = 3;
const LATO_PIASTRELLA_PX = 220;

/** La luce arriva da sinistra in alto, a 30° dalla superficie: mostra le giunte nei due versi. */
const SENO = 0.5;
const COSENO_DIAGONALE = Math.sqrt(3) / 2 / Math.SQRT2;
const AMBIENTE = 0.15;
/** Le parti lisce sono un po' più scure: in un disegno a due altezze si capisce che cosa sporge. */
const SCURO_IN_BASSO = 0.3;

/**
 * Chiaro e scuro (0-1) del rilievo sotto la luce radente. `altezzaPx`: altezza del rilievo misurata
 * in pixel della mappa. Ai bordi si guarda l'altro lato, come nella texture ripetuta.
 */
export function luceRadente(mappa: MappaGrigi, altezzaPx: number): MappaGrigi {
  const { larghezza: l, altezza: a, valori } = mappa;
  const luce = new Float32Array(valori.length);
  for (let r = 0; r < a; r++) {
    const sopra = ((r + a - 1) % a) * l;
    const sotto = ((r + 1) % a) * l;
    for (let c = 0; c < l; c++) {
      const at = (k: number) => valori[k] ?? 0;
      const dx = ((at(r * l + ((c + 1) % l)) - at(r * l + ((c + l - 1) % l))) / 2) * altezzaPx;
      const dy = ((at(sotto + c) - at(sopra + c)) / 2) * altezzaPx;
      const coseno = ((dx + dy) * COSENO_DIAGONALE + SENO) / Math.hypot(dx, dy, 1);
      const tono = 1 - SCURO_IN_BASSO * (1 - at(r * l + c));
      luce[r * l + c] = tono * (AMBIENTE + (1 - AMBIENTE) * Math.max(0, coseno));
    }
  }
  return { larghezza: l, altezza: a, valori: luce };
}

/** `profondita`: quanto sporge il rilievo, in frazione della larghezza di una ripetizione. */
export function disegnaRipetuta(
  tela: HTMLCanvasElement,
  mappa: MappaGrigi,
  profondita: number,
): void {
  const ctx = tela.getContext('2d');
  if (!ctx) return;
  const ridotta = riduci(mappa, LATO_PIASTRELLA_PX);
  const { larghezza, altezza } = ridotta;
  const piastrella = document.createElement('canvas');
  disegnaMappa(piastrella, luceRadente(ridotta, profondita * larghezza));
  tela.width = RIPETIZIONI * larghezza;
  tela.height = RIPETIZIONI * altezza;
  for (let r = 0; r < RIPETIZIONI; r++)
    for (let c = 0; c < RIPETIZIONI; c++) ctx.drawImage(piastrella, c * larghezza, r * altezza);
}
