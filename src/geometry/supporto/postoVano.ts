import { risolviParametri } from '../parametri.ts';
import type { Punto2 } from '../stabilita.ts';
import type { DefinizioneParametro, ParametriLampada } from '../tipi.ts';
import { PARETE_MINIMA_MM, type MisureSupporto } from './parametri.ts';

/**
 * Vano del power bank (compito 14.4c): misure e posizione in pianta. Funzioni pure; i solidi sono in
 * vanoPowerBank.ts, la scelta tra «accanto» e «sotto» in regoleBase.ts.
 *
 * Sistema del vano: x verso la finestra di ricarica (`uscitaCavoDeg`), y di lato, z in alto; il lato
 * lungo del power bank sta lungo x, così sul fianco si affaccia il lato corto.
 */

/**
 * Parametri del vano (`lampada.parametri`). Sono misure di progetto da controllare con il righello
 * sul proprio power bank e sul proprio cavetto, non dati di prodotto. Testi in it.json →
 * geometria.parametri.
 */
export const PARAMETRI_POWER_BANK: DefinizioneParametro[] = [
  { chiave: 'giocoPowerBankMm', predefinito: 1, min: 0.5, max: 4, passo: 0.5, unita: 'mm' },
  { chiave: 'larghezzaSpinaMm', predefinito: 16, min: 8, max: 25, passo: 0.5, unita: 'mm' },
  { chiave: 'spessoreSpinaMm', predefinito: 9, min: 4, max: 14, passo: 0.5, unita: 'mm' },
  { chiave: 'diametroCavettoMm', predefinito: 5, min: 3, max: 8, passo: 0.5, unita: 'mm' },
  { chiave: 'viteCoperchioMm', predefinito: 3, min: 2.5, max: 4, passo: 0.5, unita: 'mm' },
];

/** Il coperchio sta più in alto del piano d'appoggio: la base poggia sul suo bordo. */
export const RIENTRO_COPERCHIO_MM = 0.8;
/** Coperchio del power bank: abbastanza spesso per linguette e testa svasata della vite. */
export const SPESSORE_COPERCHIO_BATTERIA_MM = 4;
/** Linguette a punta (45° sopra e sotto): larghezza, mezzeria dal fondo del coperchio. */
export const LINGUETTA = { larghezza: 10, quota: 2.4 };
/** Quanto la linguetta resta sotto la base anche con il coperchio spinto tutto dall'altra parte. */
const PRESA_LINGUETTA_MM = 1;
/**
 * Limiti del gioco del coperchio, quando quello di stampa è insolito. Con meno, inclinato, non entrerebbe
 * dalle linguette; con più scenderebbe del doppio del gioco, fino a toccare il piano d'appoggio.
 */
const GIOCO_COPERCHIO_MM = { min: 0.2, max: RIENTRO_COPERCHIO_MM / 2 };
/** Distanza delle linguette dal centro del vano, in frazioni della sua lunghezza. */
export const POSTO_LINGUETTE = 0.3;
/** Quanto la finestra lascia coperto ogni angolo del power bank, oltre al gioco: lo tiene dentro. */
const BATTUTA_MM = 3;

export interface MisureVano {
  /** Vano, gioco compreso. */
  lunghezza: number;
  larghezza: number;
  /** Quota su cui poggia il power bank (faccia alta del coperchio) e soffitto del vano. */
  fondo: number;
  cima: number;
  /** Quanto pieno serve sopra il vano, solco del cavetto compreso. */
  soffitto: number;
  finestra: number;
  spina: { larghezza: number; altezza: number };
  /** Lato del solco nel soffitto in cui passa il cavetto. */
  cavetto: number;
  vite: number;
  /** Gioco del coperchio nella base, da ogni lato, e sporgenza delle sue linguette. */
  gioco: number;
  linguetta: number;
  /** Raggio dell'orecchio del coperchio attorno alla vite. */
  orecchio: number;
}

/** null se la lampada non va con un power bank. */
export function misureVano(
  lampada: ParametriLampada,
  { parete, gioco: giocoStampa }: MisureSupporto,
): MisureVano | null {
  const { alimentazione } = lampada;
  if (alimentazione.tipo !== 'power_bank') return null;
  const v = risolviParametri(PARAMETRI_POWER_BANK, lampada.parametri);
  const { l, w, h } = alimentazione.misureMm;
  const [lungo, corto] = [Math.max(l, w), Math.min(l, w)];
  const gioco = v['giocoPowerBankMm'] ?? 1;
  const cavetto = v['diametroCavettoMm'] ?? 5;
  const vite = v['viteCoperchioMm'] ?? 3;
  const giocoCoperchio = Math.min(
    Math.max(giocoStampa, GIOCO_COPERCHIO_MM.min),
    GIOCO_COPERCHIO_MM.max,
  );
  const fondo = RIENTRO_COPERCHIO_MM + SPESSORE_COPERCHIO_BATTERIA_MM;
  return {
    lunghezza: lungo + 2 * gioco,
    larghezza: corto + 2 * gioco,
    fondo,
    cima: fondo + h + gioco,
    soffitto: Math.max(parete, cavetto + PARETE_MINIMA_MM),
    finestra: Math.max(corto - 2 * (BATTUTA_MM + gioco), corto / 2),
    spina: { larghezza: v['larghezzaSpinaMm'] ?? 16, altezza: v['spessoreSpinaMm'] ?? 9 },
    cavetto,
    vite,
    gioco: giocoCoperchio,
    linguetta: PRESA_LINGUETTA_MM + 2 * giocoCoperchio,
    orecchio: vite + 2.5,
  };
}

/** Rettangolo con x misurata dal lato del vano verso la finestra. */
export interface Riquadro {
  x: readonly [number, number];
  y: readonly [number, number];
}

/** Il vano, e l'ingombro in pianta del coperchio con linguette e orecchio. */
export function ingombroVano(v: MisureVano): [Riquadro, ...Riquadro[]] {
  const [l, meta] = [v.lunghezza, v.larghezza / 2];
  const linguetta = LINGUETTA.larghezza / 2 + 1;
  const orecchio = v.orecchio + v.gioco;
  return [
    { x: [-l, 0], y: [-meta, meta] },
    {
      x: [(-0.5 - POSTO_LINGUETTE) * l - linguetta, (-0.5 + POSTO_LINGUETTE) * l + linguetta],
      y: [-meta - v.linguetta - v.gioco, -meta],
    },
    { x: [-l / 2 - orecchio, -l / 2 + orecchio], y: [meta, meta + v.orecchio + orecchio] },
  ];
}

/** I riquadri stanno dentro il contorno (in mm, punti in ordine) e ad almeno `margine` dal bordo. */
export interface Vincolo {
  contorno: readonly Punto2[];
  margine: number;
  riquadri: readonly Riquadro[];
}

/** Passo dei punti sul contorno: l'errore sulla distanza da un angolo resta sotto 0,05 mm. */
const PASSO_CONTORNO_MM = 1;

function dentro(contorno: readonly Punto2[], x: number, y: number): boolean {
  let si = false;
  contorno.forEach((a, i) => {
    const b = contorno[(i + 1) % contorno.length] ?? a;
    if (a[1] > y !== b[1] > y && x < a[0] + ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1])) si = !si;
  });
  return si;
}

/**
 * Posizione più lontana possibile, tra `min` e `max`, del lato verso la finestra: vicino al fianco le
 * prese si raggiungono meglio. null se il vano non entra da nessuna parte.
 */
export function posizioneVano(
  vincoli: readonly Vincolo[],
  direzioneDeg: number,
  min: number,
  max: number,
): number | null {
  const a = (-direzioneDeg * Math.PI) / 180;
  const [c, s] = [Math.cos(a), Math.sin(a)];
  // Ogni punto del contorno vieta al vano un intervallo di posizioni.
  const vietati: [number, number][] = [];
  const girati = vincoli.map(({ contorno, margine, riquadri }) => {
    const punti = contorno.map(([x, y]): Punto2 => [x * c - y * s, x * s + y * c]);
    punti.forEach((p, i) => {
      const q = punti[(i + 1) % punti.length] ?? p;
      const passi = Math.max(
        1,
        Math.ceil(Math.hypot(q[0] - p[0], q[1] - p[1]) / PASSO_CONTORNO_MM),
      );
      for (let k = 0; k < passi; k++) {
        const x = p[0] + ((q[0] - p[0]) * k) / passi;
        const y = p[1] + ((q[1] - p[1]) * k) / passi;
        for (const r of riquadri) {
          const fuori = Math.max(r.y[0] - y, y - r.y[1], 0);
          if (fuori >= margine && fuori > 0) continue;
          const dx = Math.sqrt(margine * margine - fuori * fuori);
          vietati.push([x - r.x[1] - dx, x - r.x[0] + dx]);
        }
      }
    });
    return { punti, riquadri };
  });

  let x = max;
  while (x >= min) {
    const attuale = x;
    const giu = vietati.reduce((m, [da, fino]) => (da < x && x < fino ? Math.min(m, da) : m), x);
    if (giu < x) {
      x = giu;
      continue;
    }
    // Nessun bordo tocca i riquadri: sono tutti dentro o tutti fuori, basta un punto ciascuno.
    const tuttiDentro = girati.every(({ punti, riquadri }) =>
      riquadri.every((r) => dentro(punti, attuale + (r.x[0] + r.x[1]) / 2, (r.y[0] + r.y[1]) / 2)),
    );
    if (tuttiDentro) return x;
    // Del tutto fuori: si salta al bordo più vicino, verso il centro.
    x = vietati.reduce((m, [da, fino]) => (fino <= attuale ? Math.max(m, da) : m), -Infinity);
  }
  return null;
}
