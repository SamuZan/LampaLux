import testi from '../i18n/testi.ts';

const t = testi.anteprima.disegno;

/** Ferma o fa ripartire la rotazione della lampada (anteprima e vetrina della pagina di inizio). */
export function PulsanteGira({ gira, onGira }: { gira: boolean; onGira: (gira: boolean) => void }) {
  return (
    <button
      type="button"
      className="anteprima-pianta anteprima-gira"
      aria-label={gira ? t.ferma : t.gira}
      title={gira ? t.ferma : t.gira}
      onClick={() => onGira(!gira)}
    >
      <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">
        <path d={gira ? 'M3 2h3v12H3zM10 2h3v12h-3z' : 'M4 2l9 6-9 6z'} fill="currentColor" />
      </svg>
    </button>
  );
}
