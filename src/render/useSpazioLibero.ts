import { useMemo } from 'react';
import {
  misuraSpazio,
  occupatoDallaBase,
  type MisuraSpazio,
  type Occupato,
} from '../geometry/spazioLibero.ts';
import { useEsitoGeometria } from '../store/esitoGeometria.ts';
import { useApp } from '../store/progetto.ts';
import { lampadinaScelta } from './luceLampadina.ts';

export interface StatoSpazio extends MisuraSpazio {
  /** Cavo e power bank, nelle coordinate della lampada. */
  nellaBase: Occupato[];
}

/** Spazio da lasciare libero con la lampadina scelta e quanto ne resta; null senza misure. */
export function useSpazioLibero(): StatoSpazio | null {
  // La stessa lampadina finché non se ne sceglie un'altra: regolare la luce non rifà la misura.
  const lampadina = useApp((s) => lampadinaScelta(s.progetto.lampadina));
  const paralume = useApp((s) => s.progetto.paralume);
  const lampada = useApp((s) => s.progetto.lampada);
  const dati = useEsitoGeometria((s) => s.datiParalume);
  const supporto = useEsitoGeometria((s) => s.datiSupporto);
  const misura = useMemo(
    () => (lampadina ? misuraSpazio(paralume, dati, lampadina) : null),
    [lampadina, paralume, dati],
  );
  return useMemo(
    () => misura && { ...misura, nellaBase: supporto ? occupatoDallaBase(lampada, supporto) : [] },
    [misura, lampada, supporto],
  );
}
