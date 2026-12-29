import { useMemo } from 'react';
import { profiloStampa } from '../../data/stampante.ts';
import { fondoParalume } from '../../geometry/supporto/index.ts';
import type { ContestoBase } from '../../geometry/supporto/regoleBase.ts';
import type { TipoParte } from '../../geometry/tipi.ts';
import { useApp } from '../../store/progetto.ts';
import type { Progetto } from '../../store/schema.ts';

/** Parti di cui parlano i «Controlli di progetto» (ControlliProgetto.tsx). */
export const PARTI_BASE: readonly TipoParte[] = ['base', 'zoccolo', 'coperchio_zavorra'];

/** Dove sta il pannello della stabilità nello step 1. */
export const ID_STABILITA = 'pannello-stabilita';

/** Ciò che le linee guida della base devono sapere del resto del progetto, stabilità esclusa. */
export function contestoBase({
  lampada,
  paralume,
  export: { stampante },
}: Pick<Progetto, 'lampada' | 'paralume' | 'export'>): ContestoBase {
  return {
    stampa: profiloStampa(stampante),
    fondoParalume: lampada.tipo === 'terra' ? fondoParalume(paralume) : null,
    stabilita: null,
    batteria: null,
    luce: null,
  };
}

/** Contesto del progetto aperto: cambia solo con il paralume, la stampante e il tipo di lampada. */
export function useContestoBase(): ContestoBase {
  const terra = useApp((s) => s.progetto.lampada.tipo === 'terra');
  const paralume = useApp((s) => s.progetto.paralume);
  const stampante = useApp((s) => s.progetto.export.stampante);
  const fondo = useMemo(() => (terra ? fondoParalume(paralume) : null), [terra, paralume]);
  return useMemo(
    () => ({
      stampa: profiloStampa(stampante),
      fondoParalume: fondo,
      stabilita: null,
      batteria: null,
      luce: null,
    }),
    [stampante, fondo],
  );
}
