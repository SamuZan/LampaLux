import { useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import testi from '../i18n/testi.ts';
import { formatta } from '../i18n/formatta.ts';
import { posizionaRiquadro, type Posizione } from './posizione.ts';

export interface TooltipProps {
  /** Testo (o contenuto) dell'aiuto. */
  children: ReactNode;
  /** Di cosa parla l'aiuto, per i lettori di schermo: "Aiuto: <argomento>". */
  argomento: string;
}

/**
 * Icona (?) con un breve aiuto. Si apre passando sopra con il mouse o con il focus da tastiera;
 * un clic (o un tocco su smartphone) lo tiene aperto finché non si tocca altrove o si preme Esc.
 *
 * Esempio:
 *   <Tooltip argomento="Spessore della parete">Più la parete è spessa, meno luce passa.</Tooltip>
 */
const RITARDO_CHIUSURA_MS = 150;

export function Tooltip({ children, argomento }: TooltipProps) {
  const id = useId();
  const pulsante = useRef<HTMLButtonElement>(null);
  const riquadro = useRef<HTMLSpanElement>(null);
  const [sospeso, setSospeso] = useState(false);
  const [fissato, setFissato] = useState(false);
  const [posizione, setPosizione] = useState<Posizione | null>(null);
  const visibile = sospeso || fissato;

  // Il riquadro è `position: fixed`: lo si misura e lo si colloca dentro lo schermo.
  useLayoutEffect(() => {
    if (!visibile || !pulsante.current || !riquadro.current) return;
    const ancora = pulsante.current.getBoundingClientRect();
    const { width, height } = riquadro.current.getBoundingClientRect();
    setPosizione(
      posizionaRiquadro(ancora, width, height, {
        width: document.documentElement.clientWidth,
        height: window.innerHeight,
      }),
    );
  }, [visibile]);

  useEffect(() => {
    if (!visibile) return;
    const chiudi = () => {
      setSospeso(false);
      setFissato(false);
      setPosizione(null);
    };
    const suTasto = (evento: KeyboardEvent) => {
      if (evento.key !== 'Escape') return;
      // Dentro una finestra modale Esc chiude prima l'aiuto, non la finestra.
      evento.preventDefault();
      chiudi();
    };
    const suTocco = (evento: PointerEvent) => {
      const bersaglio = evento.target as Node;
      if (!pulsante.current?.contains(bersaglio) && !riquadro.current?.contains(bersaglio))
        chiudi();
    };
    document.addEventListener('keydown', suTasto);
    document.addEventListener('pointerdown', suTocco);
    // Scorrendo la pagina l'ancora si sposta: più semplice chiudere che inseguirla.
    window.addEventListener('scroll', chiudi, { capture: true, passive: true });
    window.addEventListener('resize', chiudi);
    return () => {
      document.removeEventListener('keydown', suTasto);
      document.removeEventListener('pointerdown', suTocco);
      window.removeEventListener('scroll', chiudi, { capture: true });
      window.removeEventListener('resize', chiudi);
    };
  }, [visibile]);

  // WCAG 1.4.13: il riquadro resta aperto anche quando il puntatore ci passa sopra, così si può
  // leggere o ingrandire con la lente. Il breve ritardo permette di attraversare lo spazio tra
  // pulsante e riquadro; rientrare in uno dei due annulla la chiusura.
  const timerChiusura = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const mostra = () => {
    clearTimeout(timerChiusura.current);
    setSospeso(true);
  };
  const nascondi = () => {
    clearTimeout(timerChiusura.current);
    timerChiusura.current = setTimeout(() => {
      setSospeso(false);
      if (!fissato) setPosizione(null);
    }, RITARDO_CHIUSURA_MS);
  };
  useEffect(() => () => clearTimeout(timerChiusura.current), []);

  return (
    <span className="tooltip">
      <button
        ref={pulsante}
        type="button"
        className="tooltip-pulsante"
        aria-label={formatta(testi.ui.tooltip.apri, { argomento })}
        aria-describedby={visibile ? id : undefined}
        aria-expanded={fissato}
        onMouseEnter={mostra}
        onMouseLeave={nascondi}
        onFocus={mostra}
        onBlur={nascondi}
        onClick={() => setFissato((prima) => !prima)}
      >
        <span aria-hidden="true">?</span>
      </button>
      {visibile && (
        <span
          ref={riquadro}
          id={id}
          role="tooltip"
          onMouseEnter={mostra}
          onMouseLeave={nascondi}
          // I termini del glossario dentro l'aiuto si raggiungono con Tab: il riquadro resta aperto.
          onFocus={mostra}
          onBlur={nascondi}
          className={`tooltip-riquadro${posizione?.sopra ? ' tooltip-riquadro--sopra' : ''}`}
          style={{
            top: posizione?.top ?? 0,
            left: posizione?.left ?? 0,
            visibility: posizione ? 'visible' : 'hidden',
          }}
        >
          {children}
        </span>
      )}
    </span>
  );
}
