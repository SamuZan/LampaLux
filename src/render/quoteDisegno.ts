/**
 * Quote del disegno a linee: dai punti della lampada già proiettati sullo schermo (px) alle linee
 * da disegnare nell'svg. Funzioni pure, testate in tests/vista-disegno.test.ts.
 */

export type Punto = readonly [x: number, y: number];

export interface PuntiQuote {
  /** Fondo e cima del paralume, sul fianco sinistro e destro visti dalla camera. */
  bassoSinistra: Punto;
  bassoDestra: Punto;
  altoSinistra: Punto;
  altoDestra: Punto;
  /** Asse della lampada: punto d'appoggio e cima. */
  asseBasso: Punto;
  asseAlto: Punto;
  /** Punto più basso della lampada sullo schermo. */
  fondoY: number;
  /** Bordo sinistro della parte più larga (paralume o base). */
  sinistraX: number;
  /** Misurare anche l'altezza totale (lampade con base). */
  totale: boolean;
}

export interface Quote {
  /** Linee di quota, di richiamo e trattini alle estremità. */
  linee: string;
  asse: string;
  altezza: Punto;
  diametro: Punto;
  totale: Punto | null;
}

/** Distanza delle linee di quota dalla lampada, e spazio per il numero accanto (px). */
const STACCO = 26;
const TESTO_ALTO = 22;
const TESTO_LARGO = 66;
const TESTO_TOTALE = 120;

const limita = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v));
const n = (v: number) => v.toFixed(1);
const linea = ([x1, y1]: Punto, [x2, y2]: Punto) => `M${n(x1)} ${n(y1)}L${n(x2)} ${n(y2)}`;
/** Trattino a 45°, come nei disegni di architettura. */
const trattino = ([x, y]: Punto) => linea([x - 4, y + 4], [x + 4, y - 4]);

export function calcolaQuote(p: PuntiQuote, larghezza: number, altezza: number): Quote {
  const destra = limita(
    Math.max(p.bassoDestra[0], p.altoDestra[0]) + STACCO,
    0,
    larghezza - TESTO_LARGO,
  );
  const sotto = limita(p.fondoY + STACCO, 0, altezza - TESTO_ALTO);
  const [su, giu]: [Punto, Punto] = [
    [destra, p.altoDestra[1]],
    [destra, p.bassoDestra[1]],
  ];
  const [sx, dx]: [Punto, Punto] = [
    [p.bassoSinistra[0], sotto],
    [p.bassoDestra[0], sotto],
  ];
  const linee = [
    linea(su, giu),
    trattino(su),
    trattino(giu),
    linea([p.altoDestra[0] + 6, su[1]], [destra + 6, su[1]]),
    linea([p.bassoDestra[0] + 6, giu[1]], [destra + 6, giu[1]]),
    linea(sx, dx),
    trattino(sx),
    trattino(dx),
    linea([sx[0], sotto - 12], [sx[0], sotto + 6]),
    linea([dx[0], sotto - 12], [dx[0], sotto + 6]),
  ];

  let totale: Punto | null = null;
  const x = p.sinistraX - STACCO;
  // Su schermi stretti il numero non ci sta: resta scritto solo dove si legge intero.
  if (p.totale && x >= TESTO_TOTALE) {
    const [alto, basso]: [Punto, Punto] = [
      [x, p.asseAlto[1]],
      [x, p.asseBasso[1]],
    ];
    linee.push(
      linea(alto, basso),
      trattino(alto),
      trattino(basso),
      linea([x - 6, alto[1]], [p.altoSinistra[0] - 6, alto[1]]),
      linea([x - 6, basso[1]], [p.sinistraX - 6, basso[1]]),
    );
    totale = [x - 10, (alto[1] + basso[1]) / 2];
  }

  return {
    linee: linee.join(''),
    asse: linea([p.asseAlto[0], p.asseAlto[1] - 20], [p.asseBasso[0], sotto - 8]),
    altezza: [destra + 10, (su[1] + giu[1]) / 2],
    diametro: [(sx[0] + dx[0]) / 2, sotto + 18],
    totale,
  };
}
