import type { Lampadina } from '../data/schemaLampadina.ts';

/**
 * Profilo indicativo della lampadina per l'anteprima 3D: serve solo a capire forma e ingombro
 * dentro il paralume, non è un modello realistico. Le misure esterne (diametro e altezza) vengono
 * da `sizeMm` del database; le proporzioni interne (quanto è alto l'attacco, dove si stringe il
 * vetro) sono scelte di disegno, uguali per tutte le lampadine dello stesso attacco.
 *
 * Il profilo è una mezza sezione [raggio, quota] in mm, da far ruotare intorno all'asse
 * (LatheGeometry). La quota 0 è l'estremo dell'attacco, `h` la punta del vetro.
 *
 * Kit LED piatto (compito 9.1c): disco di diametro e spessore `modulo.discoMm` della scheda, con la
 * faccia che emette in cima (quota `h`); è lì che sta la luce della scena, non al centro.
 */

export type Punto2 = readonly [number, number];

export interface ProfiloLampadina {
  /** Forma riconoscibile: goccia (E27), candela (E14), faretto (GU10), capsula (G9), disco (kit LED). */
  forma: 'goccia' | 'candela' | 'faretto' | 'capsula' | 'disco';
  /** Parte metallica (vite, perni): un cilindro dall'asse. */
  attacco: Punto2[];
  /** Vetro o plastica che emette la luce; termina sull'asse in cima. */
  vetro: Punto2[];
  /** Altezza totale (mm). */
  h: number;
  /** Quota del punto da cui parte la luce (mm): metà altezza, o la faccia del disco. */
  luce: number;
}

/** Punti di un arco di cerchio con centro (0, yc), da `da` ad `a` (radianti). */
function arco(raggio: number, yc: number, da: number, a: number, passi: number): Punto2[] {
  return Array.from({ length: passi + 1 }, (_, i) => {
    const angolo = da + ((a - da) * i) / passi;
    return [Math.max(0, raggio * Math.cos(angolo)), yc + raggio * Math.sin(angolo)] as const;
  });
}

const cilindro = (r: number, h: number): Punto2[] => [
  [0, 0],
  [r, 0],
  [r, h],
  [0, h],
];

/** Spessore disegnato della faccia che emette del disco, rispetto allo spessore (scelta di disegno). */
const FACCIA_DISCO = 0.15;

/**
 * Profilo per la lampadina, o null se non si può disegnare: striscia LED (non ha la forma di una
 * lampadina) oppure misure mancanti (una lampadina dell'utente senza ingombro: non si inventano).
 */
export function profiloLampadina(
  l: Pick<Lampadina, 'base' | 'sizeMm'> & { modulo?: Lampadina['modulo'] },
): ProfiloLampadina | null {
  if (l.base === 'MODULO_LED') {
    if (!l.modulo) return null;
    const { d, spessore } = l.modulo.discoMm;
    const R = d / 2;
    const corpo = spessore * (1 - FACCIA_DISCO);
    return {
      forma: 'disco',
      attacco: cilindro(R, corpo),
      vetro: [
        [R, corpo],
        [R, spessore],
        [0, spessore],
      ],
      h: spessore,
      luce: spessore,
    };
  }
  if (l.base === 'LED_STRIP' || !l.sizeMm || l.sizeMm.h === null) return null;
  const R = l.sizeMm.d / 2;
  const h = l.sizeMm.h;

  switch (l.base) {
    case 'E27': {
      // Goccia: vite, collo che si allarga, globo sferico in cima.
      const ha = 0.28 * h;
      const yc = Math.max(h - R, ha + R * 0.5);
      const globo = arco(R, yc, -Math.PI / 3, Math.PI / 2, 16).filter(([, y]) => y > ha);
      return {
        forma: 'goccia',
        attacco: cilindro(0.45 * R, ha),
        vetro: [[0.45 * R, ha], ...globo],
        h,
        luce: h / 2,
      };
    }
    case 'E14': {
      // Candela: vite più stretta, corpo che si allarga e finisce a punta, come una fiamma.
      const ha = 0.3 * h;
      return {
        forma: 'candela',
        attacco: cilindro(0.6 * R, ha),
        vetro: [
          [0.6 * R, ha],
          [0.95 * R, 0.45 * h],
          [R, 0.6 * h],
          [0.8 * R, 0.78 * h],
          [0.4 * R, 0.92 * h],
          [0, h],
        ],
        h,
        luce: h / 2,
      };
    }
    case 'GU10': {
      // Faretto: zoccolo con i perni, tronco di cono, frontale piatto.
      const ha = 0.22 * h;
      return {
        forma: 'faretto',
        attacco: cilindro(0.45 * R, ha),
        vetro: [
          [0.5 * R, ha],
          [R, 0.85 * h],
          [R, h],
          [0, h],
        ],
        h,
        luce: h / 2,
      };
    }
    case 'G9': {
      // Capsula: piedino stretto con i due perni ad anello, cilindro con la cima arrotondata.
      const ha = 0.22 * h;
      return {
        forma: 'capsula',
        attacco: cilindro(0.7 * R, ha),
        vetro: [[0.7 * R, ha], [R, ha + 0.05 * h], ...arco(R, h - R, 0, Math.PI / 2, 8)],
        h,
        luce: h / 2,
      };
    }
  }
}
