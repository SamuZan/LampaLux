import type { Lampadina } from '../data/schemaLampadina.ts';
import {
  misuraSpazio,
  type MisuraSpazio,
  type SuperficiParalume,
} from '../geometry/spazioLibero.ts';
import { alimentazioneInUso, alimentazioniLampadina } from '../store/alimentazione.ts';
import type { Progetto } from '../store/schema.ts';

/** Lampadine dello step 3 che vanno bene per la forma già disegnata. Funzioni pure. */
export interface LampadinaMisurata {
  lampadina: Lampadina;
  /** null se la lampadina non dichiara le misure. */
  misura: MisuraSpazio | null;
}

/** L'attacco stampato ne accetta uno solo; senza, il portalampada lo sceglie chi monta. */
function attaccoGiusto({ base }: Lampadina, attacco: Progetto['paralume']['attacco']): boolean {
  return attacco.integrato ? base === attacco.tipo : base !== 'MODULO_LED' && base !== 'LED_STRIP';
}

/**
 * Lampadine con l'attacco e l'alimentazione della lampada, divise fra quelle che lasciano libera la
 * distanza minima (dalla più luminosa) e le altre (da quella che lascia più spazio).
 */
export function lampadineAdatte(
  elenco: readonly Lampadina[],
  { lampada, paralume }: Pick<Progetto, 'lampada' | 'paralume'>,
  superfici: SuperficiParalume,
): { adatte: LampadinaMisurata[]; strette: LampadinaMisurata[] } {
  const inUso = alimentazioneInUso(lampada);
  // Molte lampadine hanno le stesse misure: la distanza si calcola una volta sola.
  const misure = new Map<string, MisuraSpazio | null>();
  const misura = (l: Lampadina) => {
    const chiave = JSON.stringify([l.base, l.sizeMm, l.modulo]);
    let m = misure.get(chiave);
    if (m === undefined) misure.set(chiave, (m = misuraSpazio(paralume, superfici, l)));
    return m;
  };
  const misurate = elenco
    .filter((l) => attaccoGiusto(l, paralume.attacco) && alimentazioniLampadina(l).includes(inUso))
    .map((lampadina) => ({ lampadina, misura: misura(lampadina) }));
  const resto = ({ misura: m }: LampadinaMisurata) =>
    !m || m.senzaPosto ? -1 : (m.vicino?.distanzaMm ?? Infinity);
  return {
    adatte: misurate
      .filter((l) => l.misura && !l.misura.occupato)
      .sort((a, b) => b.lampadina.lumen - a.lampadina.lumen),
    strette: misurate.filter((l) => l.misura?.occupato).sort((a, b) => resto(b) - resto(a)),
  };
}
