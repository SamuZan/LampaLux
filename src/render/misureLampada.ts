import { raggioFianco } from '../geometry/supporto/regoleBase.ts';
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

/** Tronco di cono al posto della base finché il worker non risponde. */
export interface BaseProvvisoria {
  raggioBasso: number;
  raggioAlto: number;
  /** Lati della pianta: 4 per la base quadrata, tanti per le altre. */
  lati: number;
  /** Rotazione antioraria vista dall'alto (radianti). */
  giro: number;
  /** Larghezza nella direzione corta rispetto a quella lunga. */
  proporzione: number;
}

export function baseProvvisoria(base: Progetto['lampada']['base']): BaseProvvisoria {
  const raggio = (base.diametroMm / 2) * MM;
  if (base.modo === 'personalizzata') {
    const { fianco, pianta } = base.personalizzata;
    return {
      raggioBasso: raggio * raggioFianco(fianco, 0),
      raggioAlto: raggio * raggioFianco(fianco, 1),
      lati: 48,
      giro: (pianta.rotazioneDeg * Math.PI) / 180,
      proporzione: pianta.proporzione,
    };
  }
  // Quadrata: `diametroMm` è il lato, il raggio di un prisma a 4 lati arriva allo spigolo.
  return base.forma === 'quadrata'
    ? {
        raggioBasso: raggio * Math.SQRT2,
        raggioAlto: raggio * Math.SQRT2,
        lati: 4,
        giro: Math.PI / 4,
        proporzione: 1,
      }
    : { raggioBasso: raggio, raggioAlto: raggio, lati: 48, giro: 0, proporzione: 1 };
}

/** Misure della lampada per la scena, in metri. */
export function misureLampada(
  lampada: Progetto['lampada'],
  paralume: Pick<Progetto['paralume'], 'diametroMm' | 'altezzaMm'>,
  supporto: StatoSupporto,
  /**
   * Quota della sorgente dal fondo del paralume (mm): `quotaSorgenteMm` di src/geometry/attacco.ts
   * (dove sta la lampadina, o la faccia del kit LED piatto).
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
