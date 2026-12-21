import { useId, useRef, type KeyboardEvent, type PointerEvent } from 'react';
import testi from '../i18n/testi.ts';
import { formatta } from '../i18n/formatta.ts';
import { coloreDaPunto, coloreDaTasto, indiceTonalita, puntoDaColore } from './ruota.ts';
import { Slider } from './Slider.tsx';

const t = testi.ui.ruotaColori;

/** Colore come nello stato del progetto: tonalità in gradi, saturazione e valore 0–1. */
export interface ColoreHsv {
  h: number;
  s: number;
  v: number;
}

export interface ColorWheelProps {
  /** Nome del gruppo per i lettori di schermo (es. «Colore della luce»). */
  etichetta: string;
  colore: ColoreHsv;
  onCambia: (colore: ColoreHsv) => void;
  disabilitato?: boolean;
}

/** HSV → colore CSS hsl(), per il cursore e il campione. */
function hsvInCss({ h, s, v }: ColoreHsv): string {
  const l = v * (1 - s / 2);
  const sl = l === 0 || l === 1 ? 0 : (v - l) / Math.min(l, 1 - l);
  return `hsl(${h} ${sl * 100}% ${l * 100}%)`;
}

/**
 * Ruota dei colori: tonalità e saturazione sulla ruota, luminosità con lo slider.
 * - Mouse e touch: Pointer Events con cattura del puntatore, così il trascinamento continua anche
 *   fuori dalla ruota; `touch-action: none` evita che la pagina scorra mentre si trascina.
 * - Tastiera: il cursore è uno slider ARIA (frecce, Maiusc, Home/Fine; vedi ruota.ts) e il suo
 *   valore è letto a parole («blu (240°), saturazione 100%»).
 *
 * Esempio:
 *   <ColorWheel etichetta="Colore della luce" colore={{ h: 30, s: 0.8, v: 1 }} onCambia={setColore} />
 */
export function ColorWheel({ etichetta, colore, onCambia, disabilitato = false }: ColorWheelProps) {
  const ruota = useRef<HTMLDivElement>(null);
  const cursore = useRef<HTMLDivElement>(null);
  const idAiuto = useId();

  const daPuntatore = (e: PointerEvent<HTMLDivElement>) => {
    const r = ruota.current?.getBoundingClientRect();
    if (!r) return;
    const raggio = r.width / 2;
    const hs = coloreDaPunto(e.clientX - r.left - raggio, e.clientY - r.top - raggio, raggio);
    onCambia({ ...colore, ...hs });
  };

  const premi = (e: PointerEvent<HTMLDivElement>) => {
    if (disabilitato) return;
    // Senza preventDefault il mousedown che segue sposterebbe il focus sul pannello.
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    cursore.current?.focus();
    daPuntatore(e);
  };

  const trascina = (e: PointerEvent<HTMLDivElement>) => {
    if (e.currentTarget.hasPointerCapture(e.pointerId)) daPuntatore(e);
  };

  const tasto = (e: KeyboardEvent<HTMLDivElement>) => {
    const nuovo = coloreDaTasto(colore, e.key, e.shiftKey);
    if (!nuovo || disabilitato) return;
    e.preventDefault();
    onCambia({ ...colore, ...nuovo });
  };

  // Posizione del cursore in percentuale, così segue la ruota a qualunque dimensione.
  const punto = puntoDaColore(colore, 50);
  const tonalita = t.tonalita[indiceTonalita(colore.h)] ?? '';

  return (
    <div
      className={`ruota-colori ${disabilitato ? 'ruota-colori--disabilitata' : ''}`}
      role="group"
      aria-label={etichetta}
    >
      <div className="ruota-colori-riga">
        <div
          ref={ruota}
          className="ruota"
          onPointerDown={premi}
          onPointerMove={trascina}
          onPointerUp={(e) => e.currentTarget.releasePointerCapture(e.pointerId)}
        >
          <div
            ref={cursore}
            className="ruota-cursore"
            role="slider"
            tabIndex={disabilitato ? -1 : 0}
            aria-label={t.tonalitaSaturazione}
            aria-valuemin={0}
            aria-valuemax={359}
            aria-valuenow={Math.round(colore.h)}
            aria-valuetext={formatta(t.valore, {
              tonalita,
              gradi: Math.round(colore.h),
              saturazione: Math.round(colore.s * 100),
            })}
            aria-describedby={idAiuto}
            aria-disabled={disabilitato || undefined}
            onKeyDown={tasto}
            style={{
              left: `${50 + punto.x}%`,
              top: `${50 + punto.y}%`,
              background: hsvInCss({ ...colore, v: 1 }),
            }}
          />
        </div>
        <span
          className="ruota-campione"
          style={{ background: hsvInCss(colore) }}
          aria-hidden="true"
        />
      </div>
      <p id={idAiuto} className="nota">
        {t.aiuto}
      </p>
      <Slider
        etichetta={t.luminosita}
        etichettaTesto={t.luminosita}
        aiuto={t.aiutoLuminosita}
        valore={Math.round(colore.v * 100)}
        min={0}
        max={100}
        passo={1}
        unita="%"
        disabilitato={disabilitato}
        onCambia={(valore) => onCambia({ ...colore, v: valore / 100 })}
      />
    </div>
  );
}
