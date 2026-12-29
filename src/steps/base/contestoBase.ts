import { useMemo } from 'react';
import { profiloStampa } from '../../data/stampante.ts';
import type { Lampadina } from '../../data/schemaLampadina.ts';
import { aperturaManoMm, aperturaNecessariaMm } from '../../geometry/apertura.ts';
import { fondoParalume } from '../../geometry/supporto/index.ts';
import type { ContestoBase } from '../../geometry/supporto/regoleBase.ts';
import type { TipoParte } from '../../geometry/tipi.ts';
import { lampadinaScelta } from '../../render/luceLampadina.ts';
import { alimentazioniLampadina } from '../../store/alimentazione.ts';
import { useApp } from '../../store/progetto.ts';
import type { Progetto } from '../../store/schema.ts';

/** Parti di cui parlano i «Controlli di progetto» (ControlliProgetto.tsx). */
export const PARTI_BASE: readonly TipoParte[] = [
  'base',
  'zoccolo',
  'coperchio_zavorra',
  'coperchio_batteria',
];

/** Dove sta il pannello della stabilità nello step 1. */
export const ID_STABILITA = 'pannello-stabilita';

/** Posto per la mano che svita la lampadina ricaricabile; null se non serve o non si può misurare. */
function postoRicarica(
  conBatteria: boolean,
  paralume: Progetto['paralume'],
  lampadina: Lampadina | null,
): ContestoBase['batteria'] {
  // Una lampadina che non si ricarica la segnala già la regola `luce`.
  if (!conBatteria || (lampadina && !lampadina.ricaricabile)) return null;
  const valoreMm = aperturaManoMm(paralume);
  return valoreMm === null
    ? null
    : { valoreMm, limiteMm: aperturaNecessariaMm(lampadina?.sizeMm?.d ?? null) };
}

const lucePer = (lampadina: Lampadina | null): ContestoBase['luce'] =>
  lampadina && { alimentazioni: alimentazioniLampadina(lampadina) };

/** Ciò che le linee guida della base devono sapere del resto del progetto, stabilità esclusa. */
export function contestoBase({
  lampada,
  lampadina: stato,
  paralume,
  export: { stampante },
}: Pick<Progetto, 'lampada' | 'lampadina' | 'paralume' | 'export'>): ContestoBase {
  const lampadina = lampadinaScelta(stato);
  return {
    stampa: profiloStampa(stampante),
    fondoParalume: lampada.tipo === 'terra' ? fondoParalume(paralume) : null,
    stabilita: null,
    batteria: postoRicarica(
      lampada.alimentazione.tipo === 'lampadina_ricaricabile',
      paralume,
      lampadina,
    ),
    luce: lucePer(lampadina),
  };
}

/** Contesto del progetto aperto: cambia solo con il paralume, la stampante, la lampadina e il tipo di lampada e di
 * alimentazione. */
export function useContestoBase(): ContestoBase {
  const terra = useApp((s) => s.progetto.lampada.tipo === 'terra');
  const paralume = useApp((s) => s.progetto.paralume);
  const stampante = useApp((s) => s.progetto.export.stampante);
  const lampadina = useApp((s) => lampadinaScelta(s.progetto.lampadina));
  const conBatteria = useApp(
    (s) => s.progetto.lampada.alimentazione.tipo === 'lampadina_ricaricabile',
  );
  const batteria = useMemo(
    () => postoRicarica(conBatteria, paralume, lampadina),
    [conBatteria, paralume, lampadina],
  );
  const fondo = useMemo(() => (terra ? fondoParalume(paralume) : null), [terra, paralume]);
  return useMemo(
    () => ({
      stampa: profiloStampa(stampante),
      fondoParalume: fondo,
      stabilita: null,
      batteria,
      luce: lucePer(lampadina),
    }),
    [stampante, fondo, batteria, lampadina],
  );
}
