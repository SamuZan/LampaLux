import { useMemo } from 'react';
import { distanzaParete, spazioLibero, type SpazioLibero } from '../geometry/spazioLibero.ts';
import { useEsitoGeometria } from '../store/esitoGeometria.ts';
import { useApp } from '../store/progetto.ts';
import { lampadinaScelta } from './luceLampadina.ts';

export interface StatoSpazio {
  spazio: SpazioLibero;
  /** Ciò che sta più vicino alla lampadina e a che distanza (mm); null se non si può misurare. */
  vicino: { cosa: 'parete' | 'diffusore'; distanzaMm: number } | null;
  occupato: boolean;
}

/** Spazio da lasciare libero con la lampadina scelta e quanto ne resta; null senza misure. */
export function useSpazioLibero(): StatoSpazio | null {
  const statoLampadina = useApp((s) => s.progetto.lampadina);
  const paralume = useApp((s) => s.progetto.paralume);
  const dati = useEsitoGeometria((s) => s.datiParalume);
  const spazio = useMemo(() => {
    const lampadina = lampadinaScelta(statoLampadina);
    return lampadina ? spazioLibero(paralume, lampadina) : null;
  }, [statoLampadina, paralume]);
  return useMemo(() => {
    if (!spazio) return null;
    const { pareteFisica, pareteDiffusore } = dati ?? {};
    const parete = pareteFisica ? distanzaParete(spazio, pareteFisica, true) : Infinity;
    const diffusore = pareteDiffusore ? distanzaParete(spazio, pareteDiffusore, false) : Infinity;
    const distanzaMm = Math.min(parete, diffusore);
    return {
      spazio,
      vicino: Number.isFinite(distanzaMm)
        ? { cosa: diffusore < parete ? 'diffusore' : 'parete', distanzaMm }
        : null,
      occupato: distanzaMm < spazio.minimoMm - 0.05,
    };
  }, [spazio, dati]);
}
