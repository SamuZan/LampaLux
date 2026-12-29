import { useId, useRef, type KeyboardEvent, type PointerEvent } from 'react';

export interface SelettoreAngoloProps {
  etichetta: string;
  /** Come si usa, con il mouse e da tastiera. */
  istruzioni: string;
  /** Gradi antiorari visti dall'alto, 0–359; 0 = destra. */
  valore: number;
  /** Testo del valore, mostrato e letto dai lettori di schermo. */
  testoValore: string;
  /** Contorno visto dall'alto da disegnare al centro (path SVG, misura massima `RAGGIO_CONTORNO`). */
  contorno: string;
  passo: number;
  passoGrande: number;
  onCambia: (gradi: number) => void;
}

/** Misura massima del contorno nel disegno, in unità dell'SVG (che è largo 100). */
export const RAGGIO_CONTORNO = 30;
const RAGGIO_PALLINO = 41;

/**
 * Direzione attorno a un centro: un pallino che si trascina sul giro. È uno slider ARIA, quindi con la
 * tastiera funziona come gli altri (frecce, Pagina su/giù, Inizio).
 */
export function SelettoreAngolo({
  etichetta,
  istruzioni,
  valore,
  testoValore,
  contorno,
  passo,
  passoGrande,
  onCambia,
}: SelettoreAngoloProps) {
  const id = useId();
  const svg = useRef<SVGSVGElement>(null);
  const trascina = useRef(false);

  const imposta = (gradi: number) => {
    const nuovo = (((Math.round(gradi / passo) * passo) % 360) + 360) % 360;
    if (nuovo !== valore) onCambia(nuovo);
  };
  const verso = (e: PointerEvent<SVGSVGElement>) => {
    const r = svg.current?.getBoundingClientRect();
    if (!r) return;
    const dx = e.clientX - (r.left + r.width / 2);
    const dy = r.top + r.height / 2 - e.clientY;
    // Vicino al centro la direzione salterebbe a ogni pixel.
    if (Math.hypot(dx, dy) > r.width / 20) imposta((Math.atan2(dy, dx) * 180) / Math.PI);
  };
  const tasto = (e: KeyboardEvent<SVGSVGElement>) => {
    const passi: Record<string, number> = {
      ArrowRight: passo,
      ArrowUp: passo,
      ArrowLeft: -passo,
      ArrowDown: -passo,
      PageUp: passoGrande,
      PageDown: -passoGrande,
      Home: -valore,
    };
    const di = passi[e.key];
    if (di === undefined) return;
    e.preventDefault();
    imposta(valore + di);
  };

  const rad = (valore * Math.PI) / 180;
  const x = RAGGIO_PALLINO * Math.cos(rad);
  const y = -RAGGIO_PALLINO * Math.sin(rad);
  return (
    <div className="selettore-angolo">
      <p className="selettore-angolo-etichetta" id={`${id}-etichetta`}>
        {etichetta}
      </p>
      <div className="selettore-angolo-corpo">
        <svg
          ref={svg}
          viewBox="-50 -50 100 100"
          className="selettore-angolo-disegno"
          tabIndex={0}
          role="slider"
          aria-labelledby={`${id}-etichetta`}
          aria-describedby={`${id}-istruzioni`}
          aria-valuemin={0}
          aria-valuemax={359}
          aria-valuenow={Math.round(valore)}
          aria-valuetext={testoValore}
          onKeyDown={tasto}
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId);
            trascina.current = true;
            verso(e);
          }}
          onPointerMove={(e) => trascina.current && verso(e)}
          onPointerUp={() => (trascina.current = false)}
          onPointerCancel={() => (trascina.current = false)}
        >
          <circle className="selettore-angolo-giro" r={RAGGIO_PALLINO} />
          <path className="selettore-angolo-contorno" d={contorno} />
          <line className="selettore-angolo-linea" x1={0} y1={0} x2={x} y2={y} />
          <circle className="selettore-angolo-pallino" cx={x} cy={y} r={6} />
        </svg>
        <div>
          <p className="selettore-angolo-valore">{testoValore}</p>
          <p className="nota" id={`${id}-istruzioni`}>
            {istruzioni}
          </p>
        </div>
      </div>
    </div>
  );
}
