import { useId, useMemo } from 'react';
import type { Esempio } from '../store/esempi.ts';
import { miniaturaEsempio } from './miniaturaEsempio.ts';

/**
 * Sagoma di un esempio vista di lato (miniaturaEsempio.ts), con i colori dei filamenti. Usata
 * dalla galleria di esempi e dalla pagina di inizio. Decorativa: il nome sta sempre accanto.
 */
export function MiniaturaSvg({ esempio, classe }: { esempio: Esempio; classe?: string }) {
  const m = useMemo(() => miniaturaEsempio(esempio.progetto), [esempio]);
  const id = useId().replace(/:/g, '');
  return (
    <svg className={classe ?? 'galleria-miniatura'} viewBox={m.viewBox} aria-hidden="true">
      <defs>
        <clipPath id={`sagoma-${id}`}>
          <path d={m.sagoma} />
        </clipPath>
        <pattern id={`fori-${id}`} width="14" height="14" patternUnits="userSpaceOnUse">
          <circle cx="7" cy="7" r="4.2" className="galleria-foro" />
        </pattern>
        <pattern id={`rilievo-${id}`} width="10" height="10" patternUnits="userSpaceOnUse">
          <path d="M0 10 L5 3 L10 10" className="galleria-rilievo" />
        </pattern>
      </defs>
      {m.linee.map((l, i) => (
        <line key={i} {...l} className="galleria-supporto-linea" />
      ))}
      {m.rettangoli.map((r, i) => (
        <rect
          key={i}
          x={r.x}
          y={r.y}
          width={r.larghezza}
          height={r.altezza}
          className="galleria-supporto"
        />
      ))}
      {m.base && <path d={m.base} className="galleria-supporto" />}
      <g clipPath={`url(#sagoma-${id})`}>
        {m.fasce.map((f, i) => (
          <rect key={i} x="-10000" width="20000" y={f.y} height={f.altezza} fill={f.hex} />
        ))}
        {m.fori && (
          <rect x="-10000" y="-10000" width="20000" height="20000" fill={`url(#fori-${id})`} />
        )}
        {m.rilievo && (
          <rect x="-10000" y="-10000" width="20000" height="20000" fill={`url(#rilievo-${id})`} />
        )}
      </g>
      {m.pieghe && <path d={m.pieghe} className="galleria-pieghe" />}
      <path d={m.sagoma} className="galleria-contorno" />
    </svg>
  );
}
