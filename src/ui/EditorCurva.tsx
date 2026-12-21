import {
  useId,
  useRef,
  useState,
  type KeyboardEvent,
  type MouseEvent,
  type PointerEvent,
} from 'react';
import {
  MASSIMO_PUNTI,
  PUNTI_SPLINE_PREDEFINITI,
  raggioSpline,
} from '../geometry/profili/spline.ts';
import type { PuntoControllo } from '../geometry/tipi.ts';
import testi from '../i18n/testi.ts';
import { formatta } from '../i18n/formatta.ts';
import { formattaNumero } from './numeri.ts';
import { aggiungiPunto, eliminaPunto, puntiIniziali, spostaPunto } from './puntiCurva.ts';

export interface EditorCurvaProps {
  /** Punti salvati nel progetto (paralume.profilo.puntiControllo); meno di due = predefiniti. */
  punti: readonly PuntoControllo[];
  altezzaMm: number;
  /** Metà del diametro massimo: corrisponde a r = 1. */
  raggioMm: number;
  /** Ogni variazione, anche durante il trascinamento: per l'anteprima veloce. */
  onCambia: (punti: PuntoControllo[]) => void;
  /** Forma definitiva: al rilascio, da tastiera, aggiungendo o eliminando un punto. */
  onCambiaFine?: (punti: PuntoControllo[]) => void;
}

/** Altezza del disegno in pixel: serve a tenere i punti della stessa grandezza a ogni scala. */
const ALTEZZA_PX = 300;
const PASSO = 0.01;
const PASSO_GRANDE = 0.05;

/**
 * Editor del profilo a curva libera: il disegno mostra la sagoma del paralume in proporzione
 * (metà destra modificabile, metà sinistra a specchio). I punti si trascinano con il mouse o con
 * il dito; con la tastiera si spostano con le frecce. Doppio clic su uno spazio vuoto aggiunge un
 * punto in quella posizione.
 *
 * Esempio:
 *   <EditorCurva punti={profilo.puntiControllo} altezzaMm={220} raggioMm={80}
 *     onCambia={anteprima} onCambiaFine={salva} />
 */
export function EditorCurva({
  punti: salvati,
  altezzaMm,
  raggioMm,
  onCambia,
  onCambiaFine,
}: EditorCurvaProps) {
  const t = testi.ui.editorCurva;
  const id = useId();
  const svg = useRef<SVGSVGElement>(null);
  const [selezionato, setSelezionato] = useState<number | null>(null);
  const trascinato = useRef<number | null>(null);
  const punti = puntiIniziali(salvati);

  // Sistema del disegno in mm: x da −raggio a +raggio, y verso il basso (0 = bordo alto).
  const margine = Math.max(raggioMm, altezzaMm) * 0.06;
  const unitaPerPx = (altezzaMm + 2 * margine) / ALTEZZA_PX;
  const x = (r: number) => r * raggioMm;
  const y = (h: number) => (1 - h) * altezzaMm;

  const cambia = (nuovi: PuntoControllo[], definitivo: boolean) => {
    onCambia(nuovi);
    if (definitivo) onCambiaFine?.(nuovi);
  };

  /** Da coordinate dello schermo a punto della curva (h, r). */
  const daSchermo = (clientX: number, clientY: number): PuntoControllo | null => {
    const matrice = svg.current?.getScreenCTM();
    if (!svg.current || !matrice) return null;
    const p = new DOMPoint(clientX, clientY).matrixTransform(matrice.inverse());
    // La metà sinistra è lo specchio della destra: conta la distanza dall'asse.
    return { r: Math.abs(p.x) / raggioMm, h: 1 - p.y / altezzaMm };
  };

  const inizia = (indice: number) => (e: PointerEvent<SVGCircleElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    trascinato.current = indice;
    setSelezionato(indice);
  };
  const muovi = (e: PointerEvent<SVGSVGElement>) => {
    const indice = trascinato.current;
    if (indice === null) return;
    const verso = daSchermo(e.clientX, e.clientY);
    if (verso) cambia(spostaPunto(punti, indice, verso), false);
  };
  const termina = () => {
    if (trascinato.current === null) return;
    trascinato.current = null;
    onCambiaFine?.(punti);
  };

  const aggiungi = (posizione?: PuntoControllo) => {
    const esito = aggiungiPunto(punti, posizione);
    if (!esito) return;
    setSelezionato(esito.indice);
    cambia(esito.punti, true);
  };
  const elimina = (indice: number) => {
    cambia(eliminaPunto(punti, indice), true);
    setSelezionato(null);
  };

  const doppioClic = (e: MouseEvent<SVGSVGElement>) => {
    if (e.target !== e.currentTarget && !(e.target instanceof SVGPathElement)) return;
    const posizione = daSchermo(e.clientX, e.clientY);
    if (posizione) aggiungi(posizione);
  };

  const tasto = (indice: number) => (e: KeyboardEvent<SVGCircleElement>) => {
    const p = punti[indice];
    if (!p) return;
    const passo = e.shiftKey ? PASSO_GRANDE : PASSO;
    const spostamenti: Record<string, PuntoControllo> = {
      ArrowRight: { h: p.h, r: p.r + passo },
      ArrowLeft: { h: p.h, r: p.r - passo },
      ArrowUp: { h: p.h + passo, r: p.r },
      ArrowDown: { h: p.h - passo, r: p.r },
    };
    const verso = spostamenti[e.key];
    if (verso) {
      e.preventDefault();
      cambia(spostaPunto(punti, indice, verso), true);
    } else if (e.key === 'Delete' || e.key === 'Backspace') {
      e.preventDefault();
      elimina(indice);
    }
  };

  // Curva campionata: metà destra e metà sinistra a specchio.
  const campioni = Array.from({ length: 121 }, (_, k) => {
    const h = k / 120;
    return { h, r: raggioSpline(h, punti) };
  });
  const destra = campioni.map((c) => `${x(c.r)},${y(c.h)}`);
  const sinistra = [...campioni].reverse().map((c) => `${-x(c.r)},${y(c.h)}`);
  const linea = `M${destra.join(' L')}`;
  const sagoma = `M${[...destra, ...sinistra].join(' L')} Z`;

  const raggioPunto = 7 * unitaPerPx;
  const raggioPresa = 16 * unitaPerPx;
  const eliminabile = selezionato !== null && selezionato > 0 && selezionato < punti.length - 1;
  const percentuale = (v: number) => formattaNumero(v * 100, 0);

  return (
    <div className="editor-curva" role="group" aria-labelledby={`${id}-etichetta`}>
      <p className="editor-curva-etichetta" id={`${id}-etichetta`}>
        {t.etichetta}
      </p>
      <p className="nota" id={`${id}-istruzioni`}>
        {t.istruzioni}
      </p>
      <svg
        ref={svg}
        className="editor-curva-disegno"
        viewBox={`${-raggioMm - margine} ${-margine} ${2 * (raggioMm + margine)} ${altezzaMm + 2 * margine}`}
        style={{ height: ALTEZZA_PX }}
        onPointerMove={muovi}
        onPointerUp={termina}
        onPointerCancel={termina}
        onDoubleClick={doppioClic}
      >
        <path className="editor-curva-sagoma" d={sagoma} />
        <line className="editor-curva-asse" x1={0} y1={y(0)} x2={0} y2={y(1)} />
        <line className="editor-curva-piatto" x1={-x(1)} y1={y(0)} x2={x(1)} y2={y(0)} />
        <path className="editor-curva-linea" d={linea} />
        {punti.map((p, k) => (
          <g key={k}>
            <circle
              className="editor-curva-presa"
              cx={x(p.r)}
              cy={y(p.h)}
              r={raggioPresa}
              onPointerDown={inizia(k)}
            />
            <circle
              className={`editor-curva-punto${k === selezionato ? ' editor-curva-punto--selezionato' : ''}`}
              cx={x(p.r)}
              cy={y(p.h)}
              r={raggioPunto}
              tabIndex={0}
              role="button"
              aria-describedby={`${id}-istruzioni`}
              aria-label={formatta(t.punto, {
                numero: k + 1,
                totale: punti.length,
                altezza: percentuale(p.h),
                raggio: percentuale(p.r),
              })}
              onPointerDown={inizia(k)}
              onFocus={() => setSelezionato(k)}
              onKeyDown={tasto(k)}
            />
          </g>
        ))}
      </svg>
      <div className="editor-curva-azioni">
        <button
          type="button"
          onClick={() => aggiungi()}
          disabled={punti.length >= MASSIMO_PUNTI}
          title={
            punti.length >= MASSIMO_PUNTI
              ? formatta(t.massimo, { massimo: MASSIMO_PUNTI })
              : undefined
          }
        >
          {t.aggiungi}
        </button>
        <button
          type="button"
          onClick={() => selezionato !== null && elimina(selezionato)}
          disabled={!eliminabile}
        >
          {t.elimina}
        </button>
        <button type="button" onClick={() => cambia([...PUNTI_SPLINE_PREDEFINITI], true)}>
          {t.ripristina}
        </button>
      </div>
    </div>
  );
}
