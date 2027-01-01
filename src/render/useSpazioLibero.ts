import { useMemo } from 'react';
import {
  distanzaModello,
  distanzaParete,
  occupatoDallaBase,
  postoPortalampada,
  spazioLibero,
  type Occupato,
  type SpazioLibero,
} from '../geometry/spazioLibero.ts';
import { useEsitoGeometria } from '../store/esitoGeometria.ts';
import { useApp } from '../store/progetto.ts';
import { lampadinaScelta } from './luceLampadina.ts';

export interface StatoSpazio {
  spazio: SpazioLibero;
  /** Ciò che sta più vicino alla lampadina e a che distanza (mm); null se non si può misurare. */
  vicino: { cosa: 'parete' | 'diffusore'; distanzaMm: number } | null;
  /** Con il portalampada la lampadina non entra nel paralume. */
  senzaPosto: boolean;
  /** Di quanto alzare il paralume perché ci stia (mm); null se non si sa. */
  alzaMm: number | null;
  /** Il portalampada sposta la lampadina dal centro (mm) verso l'alto (1) o il basso (−1). */
  sposta: { mm: number; verso: 1 | -1 } | null;
  occupato: boolean;
  /** Portalampada, nelle coordinate del paralume. */
  nelParalume: Occupato[];
  /** Cavo e power bank, nelle coordinate della lampada. */
  nellaBase: Occupato[];
}

/** Spazio da lasciare libero con la lampadina scelta e quanto ne resta; null senza misure. */
export function useSpazioLibero(): StatoSpazio | null {
  const statoLampadina = useApp((s) => s.progetto.lampadina);
  const paralume = useApp((s) => s.progetto.paralume);
  const lampada = useApp((s) => s.progetto.lampada);
  const dati = useEsitoGeometria((s) => s.datiParalume);
  const supporto = useEsitoGeometria((s) => s.datiSupporto);
  const spazio = useMemo(() => {
    const lampadina = lampadinaScelta(statoLampadina);
    return lampadina ? spazioLibero(paralume, lampadina) : null;
  }, [statoLampadina, paralume]);
  const lato = paralume.attacco.posizione;
  const distanze = useMemo(() => {
    if (!spazio) return null;
    const { pareteFisica, pareteDiffusore, modello } = dati ?? {};
    return {
      parete: pareteFisica
        ? distanzaParete(spazio, pareteFisica, true)
        : modello
          ? distanzaModello(spazio, modello, lato)
          : Infinity,
      diffusore: pareteDiffusore ? distanzaParete(spazio, pareteDiffusore, false) : Infinity,
    };
  }, [spazio, dati, lato]);
  return useMemo(() => {
    if (!spazio || !distanze) return null;
    const { parete, diffusore } = distanze;
    const distanzaMm = Math.min(parete, diffusore);
    const posto = postoPortalampada(paralume, spazio);
    const senzaPosto = posto?.senzaPosto ?? false;
    return {
      spazio,
      vicino: Number.isFinite(distanzaMm)
        ? { cosa: diffusore < parete ? 'diffusore' : 'parete', distanzaMm }
        : null,
      senzaPosto,
      alzaMm: posto?.alzaMm ?? null,
      sposta:
        posto && !senzaPosto && posto.spostaMm >= 1
          ? { mm: posto.spostaMm, verso: paralume.attacco.posizione === 'basso' ? 1 : -1 }
          : null,
      occupato: senzaPosto || distanzaMm < spazio.minimoMm - 0.05,
      nelParalume: posto?.parti ?? [],
      nellaBase: supporto ? occupatoDallaBase(lampada, supporto) : [],
    };
  }, [spazio, distanze, paralume, lampada, supporto]);
}
