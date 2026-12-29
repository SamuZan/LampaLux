import { sagomaFianco } from '../../app/miniaturaEsempio.ts';
import type { Fianco, InternoBase } from '../../geometry/supporto/regoleBase.ts';
import type { BasePersonalizzata } from '../../store/schema.ts';
import { tracciatoPianta } from './baseProgetto.ts';

/**
 * Disegni dell'editor della base (compito 14.3), calcolati dai dati veri: niente immagini.
 * Decorativi: il nome sta sempre accanto.
 */

type Pianta = BasePersonalizzata['pianta'];

export function MiniaturaPianta({ pianta }: { pianta: Pianta }) {
  return (
    <svg viewBox="-22 -22 44 44" className="base-miniatura-pianta" aria-hidden="true">
      <path
        d={tracciatoPianta(pianta, 20)}
        strokeDasharray={pianta.tipo === 'segue_paralume' ? '5 3' : undefined}
      />
    </svg>
  );
}

/** Metà larghezza e altezza del fianco nelle miniature: proporzioni di una base da tavolo. */
const MEZZA = 48;
const ALTEZZA = 24;

export function MiniaturaFianco({ fianco }: { fianco: Fianco }) {
  return (
    <svg viewBox="-52 -28 104 32" className="base-miniatura-fianco" aria-hidden="true">
      <path d={sagomaFianco(fianco, MEZZA, ALTEZZA)} />
    </svg>
  );
}

/** Pianta e fianco, uno accanto all'altro; `altezza` relativa alla metà larghezza. */
export function MiniaturaBase({
  pianta,
  fianco,
  altezza,
}: Pick<BasePersonalizzata, 'pianta' | 'fianco'> & { altezza: number }) {
  return (
    <svg viewBox="0 -24 152 48" className="base-miniatura" aria-hidden="true">
      <path d={tracciatoPianta(pianta, 20)} transform="translate(22 0)" />
      <path d={sagomaFianco(fianco, MEZZA, altezza * MEZZA)} transform="translate(100 14)" />
    </svg>
  );
}

/** Ciò che sta dentro la base, in mm: x dall'asse, y verso il basso dalla cima (EditorCurva). */
export function DisegnoInterno({ interno }: { interno: InternoBase }) {
  const { altezzaMm, raggioMm } = interno;
  // La regola «piano» vale solo in cima: la si vede con una fascia sottile.
  const minima = altezzaMm * 0.04;
  return (
    <g className="base-interno">
      {interno.minimi.map(({ da, a, r }, i) => {
        const alta = Math.max((a - da) * altezzaMm, minima);
        return (
          <rect
            key={`vietata-${i}`}
            className="base-ingombro--vietata"
            x={0}
            y={(1 - a) * altezzaMm}
            width={Math.min(r, 1) * raggioMm}
            height={alta}
          />
        );
      })}
      {interno.ingombri.map((o, i) => (
        <rect
          key={i}
          className={`base-ingombro--${o.tipo}`}
          x={o.daRaggioMm}
          y={altezzaMm - o.aMm}
          width={o.aRaggioMm - o.daRaggioMm}
          height={o.aMm - o.daMm}
        />
      ))}
    </g>
  );
}
