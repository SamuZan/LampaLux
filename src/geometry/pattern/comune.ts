import type {
  ContestoPattern,
  DefinizioneParametro,
  Foro,
  Punto2,
  ValoriParametri,
} from '../tipi.ts';

/**
 * Parti comuni dei pattern di fori.
 *
 * Misure di stampa ricavate dall'ugello di riferimento (0,4 mm, CONTRIBUTING.it.md): una costola tra due
 * fori non può essere più sottile di due linee, e un foro più piccolo di tre linee si chiude.
 */
export const LARGHEZZA_LINEA_MM = 0.4;
export const FORO_MINIMO_MM = 3 * LARGHEZZA_LINEA_MM;

export const margine: DefinizioneParametro = {
  chiave: 'margineMm',
  predefinito: 15,
  min: 3,
  max: 60,
  passo: 1,
  unita: 'mm',
};

export const costola: DefinizioneParametro = {
  chiave: 'costolaMm',
  predefinito: 2,
  min: 2 * LARGHEZZA_LINEA_MM,
  max: 10,
  passo: 0.1,
  unita: 'mm',
};

export const passo = (predefinito: number, min = 4, max = 40): DefinizioneParametro => ({
  chiave: 'passoMm',
  predefinito,
  min,
  max,
  passo: 0.5,
  unita: 'mm',
});

/**
 * Dimensione di un foro in una cella larga `cellaMm`: con densità 1 lascia solo la costola, con
 * densità 0 sparisce. La densità è la frazione d'area aperta, quindi il lato cresce con la radice.
 * Restituisce 0 se il foro sarebbe troppo piccolo per essere stampato.
 */
export function dimensioneForo(cellaMm: number, costolaMm: number, densita: number): number {
  const d = (cellaMm - costolaMm) * Math.sqrt(Math.min(Math.max(densita, 0), 1));
  return d >= FORO_MINIMO_MM ? d : 0;
}

/**
 * Foro «a goccia» alto `d` mm: un cerchio con la punta verso l'alto a 45°. Si stampa in verticale
 * senza supporti, perché nessuna parte del bordo superiore sporge più di 45°.
 */
export function goccia(d: number, segmentiArco = 12): Punto2[] {
  const r = d / (1 + Math.SQRT2);
  const cy = -d / 2 + r;
  const punti: Punto2[] = [{ x: 0, y: d / 2 }];
  // Arco da 135° a 405° (= 45°) in senso antiorario, passando per il basso.
  for (let k = 0; k <= segmentiArco; k++) {
    const a = ((135 + (270 * k) / segmentiArco) * Math.PI) / 180;
    punti.push({ x: r * Math.cos(a), y: cy + r * Math.sin(a) });
  }
  return punti;
}

/** Esagono con la punta in alto e raggio inscritto `rho` (lati verticali a destra e sinistra). */
export function esagono(rho: number): Punto2[] {
  const R = (rho * 2) / Math.sqrt(3);
  return Array.from({ length: 6 }, (_, k) => {
    const a = ((90 + 60 * k) * Math.PI) / 180;
    return { x: R * Math.cos(a), y: R * Math.sin(a) };
  });
}

export interface Righe {
  /** Distanza voluta tra i centri lungo il giro. */
  passoOrizzontaleMm: number;
  /** Distanza tra le righe. */
  passoVerticaleMm: number;
  /** Righe alterne spostate di mezzo passo (disposizione a nido d'ape). */
  sfalsate: boolean;
}

/**
 * Dispone i fori a righe nella fascia tra i due margini. Ogni riga ha un numero intero di fori
 * lungo il giro, scelto in base al perimetro a quell'altezza, così il passo resta vicino a quello
 * voluto anche dove il paralume si stringe. `forma` riceve la cella effettiva e restituisce il
 * contorno del foro, oppure null per non forarla.
 */
export function disponiARighe(
  contesto: ContestoPattern,
  valori: ValoriParametri,
  righe: Righe,
  forma: (h: number, u: number, cellaMm: number) => Punto2[] | null,
): Foro[] {
  const H = contesto.altezzaMm;
  const m = valori['margineMm'] ?? margine.predefinito;
  const fascia = H - 2 * m;
  const numeroRighe = Math.floor(fascia / righe.passoVerticaleMm);
  if (numeroRighe < 1) return [];
  // Righe centrate nella fascia.
  const primo = m + (fascia - (numeroRighe - 1) * righe.passoVerticaleMm) / 2;
  const fori: Foro[] = [];
  for (let k = 0; k < numeroRighe; k++) {
    const h = (primo + k * righe.passoVerticaleMm) / H;
    const perimetro = contesto.perimetroMm(h);
    const colonne = Math.max(3, Math.round(perimetro / righe.passoOrizzontaleMm));
    const cella = Math.min(perimetro / colonne, righe.passoOrizzontaleMm);
    const spostamento = righe.sfalsate && k % 2 === 1 ? 0.5 : 0;
    for (let c = 0; c < colonne; c++) {
      const u = (c + spostamento) / colonne;
      const contorno = forma(h, u, cella);
      if (contorno) fori.push({ u, h, contorno });
    }
  }
  return fori;
}
