import type { MappaGrigi } from '../../tipi.ts';
import { sfoca, type Bordo } from './sfocatura.ts';

/**
 * Quanto è larga la sfocatura che isola le ombre della foto: sigma in frazione del lato corto.
 * Scelta nostra: restano intatti i disegni che si ripetono almeno 5-6 volte nell'immagine, si
 * attenuano quelli grandi metà immagine.
 */
const SIGMA_OMBRE = 1 / 12;

const trasforma = (mappa: MappaGrigi, f: (v: number, k: number) => number): MappaGrigi => ({
  larghezza: mappa.larghezza,
  altezza: mappa.altezza,
  valori: mappa.valori.map(f),
});

/**
 * Toglie le ombre larghe di una foto: immagine meno la sua versione molto sfocata, più il grigio
 * medio. `intensita` 0-1. Il risultato può uscire da 0-1: lo riporta dentro `regolaLivelli`, che così
 * può ancora recuperare i toni estremi.
 */
export function uniformaLuce(mappa: MappaGrigi, intensita: number, bordo: Bordo): MappaGrigi {
  if (!(intensita > 0)) return mappa;
  const sigma = SIGMA_OMBRE * Math.min(mappa.larghezza, mappa.altezza);
  const ombre = sfoca(mappa, sigma, bordo).valori;
  const medio = mappa.valori.reduce((somma, v) => somma + v, 0) / mappa.valori.length;
  return trasforma(mappa, (v, k) => v + intensita * (medio - (ombre[k] ?? medio)));
}

export interface Livelli {
  /** Grigio che diventa 0 (liscio). */
  nero: number;
  /** Grigio che diventa 1 (sporge tutto). */
  bianco: number;
  /** Esponente dei mezzitoni: 1 = invariati, di più = più chiari, di meno = più scuri. */
  mezzitoni: number;
}

/** Livelli come nei programmi di fotoritocco. Il risultato sta sempre in 0-1. */
export function regolaLivelli(mappa: MappaGrigi, { nero, bianco, mezzitoni }: Livelli): MappaGrigi {
  return trasforma(
    mappa,
    (v) => Math.min(Math.max((v - nero) / (bianco - nero), 0), 1) ** (1 / mezzitoni),
  );
}

export const inverti = (mappa: MappaGrigi): MappaGrigi => trasforma(mappa, (v) => 1 - v);

/**
 * Riduce a `altezze` valori equidistanti da 0 a 1, ognuno per una fascia uguale di grigi. Con 2 la
 * soglia è a metà: la spostano i livelli.
 */
export function gradini(mappa: MappaGrigi, altezze: number): MappaGrigi {
  return trasforma(mappa, (v) => Math.min(Math.floor(v * altezze), altezze - 1) / (altezze - 1));
}
