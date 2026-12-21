import type { TIPI_LAMPADA } from '../store/schema.ts';

type TipoLampada = (typeof TIPI_LAMPADA)[number];

/**
 * Sagome dei tipi di lampada per la scelta dello step 1. Decorative (il nome e la descrizione
 * dell'opzione dicono già tutto): linee in currentColor, quindi seguono il tema chiaro o scuro,
 * paralume nel colore della luce.
 */

const PARALUME = { fill: 'var(--luce)', fillOpacity: 0.85, stroke: 'currentColor' };

function Disegno({ tipo }: { tipo: TipoLampada }) {
  switch (tipo) {
    case 'terra':
      return (
        <>
          <line x1="4" y1="76" x2="56" y2="76" />
          <rect x="24" y="70" width="12" height="6" />
          <path d="M18 28 H42 L46 70 H14 Z" {...PARALUME} />
        </>
      );
    case 'piantana':
      return (
        <>
          <line x1="4" y1="76" x2="56" y2="76" />
          <rect x="20" y="70" width="20" height="6" rx="1" />
          <line x1="30" y1="70" x2="30" y2="26" />
          <path d="M22 6 H38 L42 26 H18 Z" {...PARALUME} />
        </>
      );
    case 'tavolo':
      return (
        <>
          <line x1="4" y1="76" x2="56" y2="76" />
          <line x1="6" y1="50" x2="54" y2="50" />
          <line x1="10" y1="50" x2="10" y2="76" />
          <line x1="50" y1="50" x2="50" y2="76" />
          <rect x="24" y="45" width="12" height="5" rx="1" />
          <line x1="30" y1="45" x2="30" y2="36" />
          <path d="M23 20 H37 L40 36 H20 Z" {...PARALUME} />
        </>
      );
    case 'sospensione':
      return (
        <>
          <line x1="4" y1="4" x2="56" y2="4" />
          <line x1="30" y1="4" x2="30" y2="30" />
          <path d="M26 30 H34 L46 52 H14 Z" {...PARALUME} />
          <line x1="4" y1="76" x2="56" y2="76" strokeDasharray="3 3" />
        </>
      );
  }
}

export function IllustrazioneTipo({ tipo }: { tipo: TipoLampada }) {
  return (
    <svg
      className="illustrazione-tipo"
      viewBox="0 0 60 80"
      aria-hidden="true"
      focusable="false"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinejoin="round"
      strokeLinecap="round"
    >
      <Disegno tipo={tipo} />
    </svg>
  );
}
