import { useId, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import type { ParametriOmbra } from '../geometry/ombraInversa.ts';
import testi from '../i18n/testi.ts';
import { formatta } from '../i18n/formatta.ts';
import { formattaNumero } from '../ui/numeri.ts';
import { limitaOmbra, rettangoloOmbra, type LampadaSuParete } from './ombraProgetto.ts';

type Posto = Pick<ParametriOmbra, 'centroM' | 'larghezzaM'>;

export interface VistaPareteProps {
  /** Lunghezza e altezza della parete (m). */
  lunghezzaM: number;
  altezzaM: number;
  lampada: LampadaSuParete;
  /** Raggio del paralume (m), per disegnare la lampada. */
  raggioLampadaM: number;
  posto: Posto;
  /** Altezza / larghezza dell'immagine. */
  aspetto: number;
  immagine: string | null;
  /** Descrizione della parete (testo per i lettori di schermo). */
  descrizione: string;
  /** Posizione e grandezza definitive: alla fine del trascinamento o a ogni tasto. */
  onCambia: (posto: Posto) => void;
}

const PASSO_M = 0.05;
const PASSO_FINE_M = 0.01;

interface Trascinamento {
  modo: 'sposta' | 'ridimensiona';
  idPuntatore: number;
  inizio: { u: number; v: number };
  posto: Posto;
}

/**
 * Vista 2D di una parete vista dall'interno della stanza, con la lampada e il rettangolo
 * dell'immagine di «Ricrea un'ombra» (compito 8.5b): il rettangolo si trascina, l'angolo in basso
 * a destra lo ridimensiona (le proporzioni restano quelle dell'immagine) e con la tastiera si
 * sposta con le frecce e si allarga con + e −. Durante il trascinamento la posizione resta locale:
 * il progetto cambia al rilascio.
 */
export function VistaParete({
  lunghezzaM: L,
  altezzaM: H,
  lampada,
  raggioLampadaM,
  posto,
  aspetto,
  immagine,
  descrizione,
  onCambia,
}: VistaPareteProps) {
  const t = testi.passoForma.fori.ombra.parete;
  const idIstruzioni = useId();
  const tela = useRef<SVGSVGElement>(null);
  const trascina = useRef<Trascinamento | null>(null);
  const [bozza, setBozza] = useState<Posto | null>(null);
  const attuale = bozza ?? posto;
  const r = rettangoloOmbra(attuale, aspetto);
  const limita = (p: Posto) => limitaOmbra(p, L, H);

  /** Dal puntatore alle coordinate della parete (m): u da sinistra, v dal pavimento. */
  const sullaParete = (evento: PointerEvent): { u: number; v: number } | null => {
    const svg = tela.current;
    const matrice = svg?.getScreenCTM();
    if (!svg || !matrice) return null;
    const punto = new DOMPoint(evento.clientX, evento.clientY).matrixTransform(matrice.inverse());
    return { u: punto.x, v: H - punto.y };
  };

  const inizia = (modo: Trascinamento['modo'], evento: PointerEvent<SVGElement>) => {
    const inizio = sullaParete(evento);
    if (!inizio || evento.button !== 0) return;
    evento.stopPropagation();
    evento.currentTarget.setPointerCapture(evento.pointerId);
    trascina.current = { modo, idPuntatore: evento.pointerId, inizio, posto: attuale };
  };

  const muovi = (evento: PointerEvent<SVGElement>) => {
    const g = trascina.current;
    if (!g || g.idPuntatore !== evento.pointerId) return;
    const p = sullaParete(evento);
    if (!p) return;
    if (g.modo === 'sposta') {
      setBozza(
        limita({
          ...g.posto,
          centroM: {
            u: g.posto.centroM.u + p.u - g.inizio.u,
            v: g.posto.centroM.v + p.v - g.inizio.v,
          },
        }),
      );
      return;
    }
    // L'angolo in alto a sinistra resta fermo; la larghezza segue il puntatore.
    const fermo = rettangoloOmbra(g.posto, aspetto);
    const larghezzaM = limita({
      ...g.posto,
      larghezzaM: Math.max(p.u - fermo.sinistra, 0),
    }).larghezzaM;
    setBozza({
      larghezzaM,
      centroM: { u: fermo.sinistra + larghezzaM / 2, v: fermo.alto - (larghezzaM * aspetto) / 2 },
    });
  };

  const finisci = (evento: PointerEvent<SVGElement>) => {
    const g = trascina.current;
    if (!g || g.idPuntatore !== evento.pointerId) return;
    trascina.current = null;
    // Al centimetro: il trascinamento non ha bisogno di più precisione (i campi sì).
    const cm = (x: number) => Math.round(x * 100) / 100;
    if (bozza)
      onCambia(
        limita({
          centroM: { u: cm(bozza.centroM.u), v: cm(bozza.centroM.v) },
          larghezzaM: cm(bozza.larghezzaM),
        }),
      );
    setBozza(null);
  };

  const suTasto = (evento: KeyboardEvent<SVGElement>) => {
    const passo = evento.shiftKey ? PASSO_FINE_M : PASSO_M;
    const { u, v } = posto.centroM;
    const spostamenti: Record<string, [number, number]> = {
      ArrowLeft: [-passo, 0],
      ArrowRight: [passo, 0],
      ArrowUp: [0, passo],
      ArrowDown: [0, -passo],
    };
    const spostamento = spostamenti[evento.key];
    let nuovo: Posto | null = null;
    if (spostamento)
      nuovo = { ...posto, centroM: { u: u + spostamento[0], v: v + spostamento[1] } };
    else if (evento.key === '+' || evento.key === '=')
      nuovo = { ...posto, larghezzaM: posto.larghezzaM + passo };
    else if (evento.key === '-' || evento.key === '_')
      nuovo = { ...posto, larghezzaM: posto.larghezzaM - passo };
    if (!nuovo) return;
    evento.preventDefault();
    onCambia(limita(nuovo));
  };

  const y = (v: number) => H - v;
  const maniglia = Math.max(0.06, Math.min(L, H) * 0.035);
  const spessoreLinea = Math.min(L, H) * 0.006;

  return (
    <figure className="vista-parete">
      <svg
        ref={tela}
        viewBox={`0 0 ${L} ${H}`}
        role="group"
        aria-label={descrizione}
        onPointerMove={muovi}
        onPointerUp={finisci}
        onPointerCancel={finisci}
      >
        <rect className="vista-parete-muro" x={0} y={0} width={L} height={H} />
        <circle
          className="vista-parete-lampada"
          cx={lampada.u}
          cy={y(lampada.v)}
          r={Math.max(raggioLampadaM, maniglia / 2)}
          strokeWidth={spessoreLinea}
        />
        <g
          className="vista-parete-immagine"
          tabIndex={0}
          role="img"
          aria-label={formatta(t.rettangolo, {
            u: formattaNumero(posto.centroM.u, 2),
            v: formattaNumero(posto.centroM.v, 2),
            larghezza: formattaNumero(posto.larghezzaM, 2),
          })}
          aria-describedby={idIstruzioni}
          onKeyDown={suTasto}
          onPointerDown={(e) => inizia('sposta', e)}
        >
          {immagine && (
            <image
              href={immagine}
              x={r.sinistra}
              y={y(r.alto)}
              width={r.larghezza}
              height={r.altezza}
              preserveAspectRatio="none"
            />
          )}
          <rect
            className="vista-parete-cornice"
            x={r.sinistra}
            y={y(r.alto)}
            width={r.larghezza}
            height={r.altezza}
            strokeWidth={spessoreLinea}
          />
        </g>
        <rect
          className="vista-parete-maniglia"
          x={r.sinistra + r.larghezza - maniglia / 2}
          y={y(r.alto - r.altezza) - maniglia / 2}
          width={maniglia}
          height={maniglia}
          aria-hidden="true"
          onPointerDown={(e) => inizia('ridimensiona', e)}
        />
      </svg>
      <figcaption id={idIstruzioni} className="nota">
        {t.istruzioni}
      </figcaption>
    </figure>
  );
}
