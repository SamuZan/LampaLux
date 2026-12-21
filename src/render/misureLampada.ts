import type { Progetto } from '../store/schema.ts';
import type { StatoSupporto } from './useSupportoLampada.ts';

const MM = 0.001;

export interface MisureLampada {
  raggio: number;
  altezza: number;
  /**
   * Quota del fondo del paralume rispetto all'origine della lampada (m). Per le lampade appoggiate
   * l'origine è il fondo della base; per le sospensioni è il rosone, quindi la quota è negativa:
   * il paralume pende sotto il cavo.
   */
  quota: number;
  /** Lunghezza del cavo (m), solo per le sospensioni. */
  cavo: number;
  /**
   * Quota della sorgente di luce rispetto all'origine della lampada (m): centro della lampadina a
   * metà altezza del paralume, oppure la faccia che emette del kit LED piatto (compito 9.1c).
   */
  centroLuce: number;
}

/** Misure della lampada per la scena, in metri. */
export function misureLampada(
  lampada: Progetto['lampada'],
  paralume: Pick<Progetto['paralume'], 'diametroMm' | 'altezzaMm'>,
  supporto: StatoSupporto,
  /**
   * Quota della sorgente dal fondo del paralume (mm): `quotaSorgenteMm` di src/geometry/attacco.ts
   * (metà altezza, o la faccia del kit LED piatto).
   */
  sorgenteMm: number,
): MisureLampada {
  const raggio = (paralume.diametroMm / 2) * MM;
  const altezza = paralume.altezzaMm * MM;
  const sorgente = sorgenteMm * MM;
  if (lampada.tipo === 'sospensione') {
    const cavo = lampada.sospensione.lunghezzaCavoMm * MM;
    const quota = -(cavo + altezza);
    return { raggio, altezza, quota, cavo, centroLuce: quota + sorgente };
  }
  const conBase = lampada.tipo === 'piantana' || lampada.tipo === 'tavolo';
  const altezzaBase = conBase ? lampada.base.altezzaMm * MM : 0;
  const altezzaStelo = lampada.tipo === 'piantana' ? lampada.piantana.altezzaSteloMm * MM : 0;
  const quota =
    supporto.quotaParalumeMm !== null ? supporto.quotaParalumeMm * MM : altezzaBase + altezzaStelo;
  return { raggio, altezza, quota, cavo: 0, centroLuce: quota + sorgente };
}
