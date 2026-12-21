import {
  PARETI_STANZA,
  type GrigliaLux,
  type RisultatoIlluminamento,
} from '../physics/illuminamento.ts';
import { statisticheLux } from '../physics/riepilogoLux.ts';

/** Lux medi di una superficie divisi tra lampada e luce del giorno (compito 7.0a). */
export interface LuxMediSeparati {
  lampada: number;
  giorno: number;
  totale: number;
}

/** La stessa griglia con i soli lux della luce del giorno, o con quelli della sola lampada. */
function parte(g: GrigliaLux, quale: 'lampada' | 'giorno'): GrigliaLux {
  const giorno = g.luxGiorno ?? new Float32Array(g.lux.length);
  const lux = quale === 'giorno' ? giorno : g.lux.map((v, i) => Math.max(0, v - (giorno[i] ?? 0)));
  return { ...g, lux };
}

function medi(griglie: readonly GrigliaLux[]): LuxMediSeparati | null {
  const totale = statisticheLux(griglie);
  const lampada = statisticheLux(griglie.map((g) => parte(g, 'lampada')));
  const giorno = statisticheLux(griglie.map((g) => parte(g, 'giorno')));
  if (!totale || !lampada || !giorno) return null;
  return { lampada: lampada.medioLux, giorno: giorno.medioLux, totale: totale.medioLux };
}

/**
 * Lux medi di pavimento, piano di lavoro e pareti, separati tra lampada e giorno: i lux del
 * calcolo sono la somma delle due luci (`lux` = lampada + `luxGiorno`). Stessi punti e stessi pesi
 * di `riepilogoIlluminamento` (i punti esclusi non contano).
 */
export function luxMediSeparati(r: RisultatoIlluminamento): {
  pavimento: LuxMediSeparati | null;
  pianoLavoro: LuxMediSeparati | null;
  pareti: LuxMediSeparati | null;
} {
  return {
    pavimento: medi([r.pavimento]),
    pianoLavoro: medi([r.pianoLavoro]),
    pareti: medi(PARETI_STANZA.map((p) => r.pareti[p])),
  };
}
