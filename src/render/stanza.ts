import { convertRgbToLrgb, parseHex } from 'culori/fn';
import type { Progetto } from '../store/schema.ts';

/**
 * Geometria della stanza (compito 5.1): funzioni pure, senza three.js, usate dalla scena 3D e
 * dall'interfaccia dello step 5.
 *
 * Sistema della stanza (metri): origine nell'angolo frontale-sinistro del pavimento, x verso la
 * parete destra, y verso la parete posteriore, z verso l'alto. La parete frontale sta su y = 0,
 * la posteriore su y = profondità, la sinistra su x = 0, la destra su x = larghezza.
 * Nella scena three.js (y verso l'alto) un punto (x, y, z) della stanza diventa (x, z, −y), la
 * stessa rotazione di geometriaScena.ts.
 *
 * Su ogni parete la coordinata `u` va da sinistra a destra **vista dall'interno** (come
 * `posizioneM` delle aperture) e `v` dal pavimento in su.
 */

export type Stanza = Progetto['stanza'];
export type Apertura = Stanza['aperture'][number];
export type Arredo = Stanza['arredi'][number];
export type Parete = Apertura['parete'];
export type TipoArredo = Arredo['tipo'];
export type TipoLampada = Progetto['lampada']['tipo'];

/** Le sole misure della stanza: chi le usa non si ricalcola quando si sposta la lampada. */
export type MisureStanza = Pick<Stanza, 'larghezzaM' | 'profonditaM' | 'altezzaM'>;

export type Punto2 = readonly [number, number];
export type Punto3 = readonly [number, number, number];

export interface SistemaParete {
  /** Angolo sinistro della parete (visto dall'interno), sul pavimento. */
  origine: Punto2;
  /** Versore lungo la parete, da sinistra a destra vista dall'interno. */
  direzione: Punto2;
  /** Versore perpendicolare alla parete, verso l'interno della stanza. */
  normale: Punto2;
  lunghezza: number;
}

export function sistemaParete(
  parete: Parete,
  larghezza: number,
  profondita: number,
): SistemaParete {
  switch (parete) {
    case 'frontale':
      return { origine: [larghezza, 0], direzione: [-1, 0], normale: [0, 1], lunghezza: larghezza };
    case 'destra':
      return {
        origine: [larghezza, profondita],
        direzione: [0, -1],
        normale: [-1, 0],
        lunghezza: profondita,
      };
    case 'posteriore':
      return {
        origine: [0, profondita],
        direzione: [1, 0],
        normale: [0, -1],
        lunghezza: larghezza,
      };
    case 'sinistra':
      return { origine: [0, 0], direzione: [0, 1], normale: [1, 0], lunghezza: profondita };
  }
}

/** Punto della stanza alla coordinata (u, v) di una parete, spostato di `scostamento` verso l'interno. */
export function puntoSuParete(s: SistemaParete, u: number, v: number, scostamento = 0): Punto3 {
  return [
    s.origine[0] + s.direzione[0] * u + s.normale[0] * scostamento,
    s.origine[1] + s.direzione[1] * u + s.normale[1] * scostamento,
    v,
  ];
}

/** Da coordinate della stanza a coordinate della scena three.js. */
export function inScena([x, y, z]: Punto3): Punto3 {
  return [x, z, -y];
}

/** Pixel lasciati liberi nella pianta: in alto il pulsante della vista, in basso la nota. */
export const MARGINI_PIANTA_PX = { sopra: 64, sotto: 96, lati: 16 } as const;
/** Bordo di pavimento intorno alla stanza nella pianta, per vedere bene i muri (m). */
const BORDO_PIANTA_M = 0.3;

/**
 * Inquadratura della pianta (camera ortogonale dall'alto, parete frontale in basso) in una tela
 * di `larghezzaPx` × `altezzaPx`: `zoom` = pixel per metro, così che tutta la stanza stia fuori
 * dai margini; `scostamentoM` = quanto spostare la camera verso la parete frontale (+z della
 * scena) perché la stanza stia al centro dello spazio libero e non dietro la nota.
 */
export function inquadraturaPianta(
  misure: Pick<MisureStanza, 'larghezzaM' | 'profonditaM'>,
  larghezzaPx: number,
  altezzaPx: number,
): { zoom: number; scostamentoM: number } {
  const { sopra, sotto, lati } = MARGINI_PIANTA_PX;
  const liberaX = Math.max(larghezzaPx - 2 * lati, 1);
  const liberaY = Math.max(altezzaPx - sopra - sotto, 1);
  const zoom = Math.min(
    liberaX / (misure.larghezzaM + 2 * BORDO_PIANTA_M),
    liberaY / (misure.profonditaM + 2 * BORDO_PIANTA_M),
  );
  // Centro dello spazio libero rispetto al centro della tela, in pixel (positivo = più in alto).
  const suPx = (sotto - sopra) / 2;
  return { zoom, scostamentoM: suPx / zoom };
}

/**
 * Direzione sul pavimento (vettore unitario nel sistema della stanza) di un azimut geografico
 * (gradi dal nord in senso orario), sapendo che la parete frontale guarda verso l'esterno
 * (−y) con azimut `orientamentoNordDeg`. Esempio: con 90° (frontale verso est) il nord è +x.
 * Vista dall'alto, gli angoli antiorari sono positivi; un azimut più grande è più in senso orario.
 */
export function direzioneAzimut(orientamentoNordDeg: number, azimutDeg: number): Punto2 {
  const a = ((orientamentoNordDeg - azimutDeg) * Math.PI) / 180;
  return [Math.sin(a), -Math.cos(a)];
}

/** Inverso di `inScena`: da un punto della scena (X, Y, Z) alla stanza (x, y, z) = (X, −Z, Y). */
export function daScena([x, y, z]: Punto3): Punto3 {
  return [x, -z, y];
}

/** Rettangolo sul piano di una parete (o di un'apertura): u da sinistra a destra, v dal basso. */
export interface Rettangolo {
  u0: number;
  u1: number;
  v0: number;
  v1: number;
}

/**
 * Angoli di un rettangolo di parete in senso antiorario visti dall'interno: la faccia è rivolta
 * verso la stanza (dall'esterno la si vede di schiena e three.js non la disegna).
 */
export function quadSuParete(s: SistemaParete, r: Rettangolo, scostamento = 0): Punto3[] {
  return [
    puntoSuParete(s, r.u0, r.v0, scostamento),
    puntoSuParete(s, r.u1, r.v0, scostamento),
    puntoSuParete(s, r.u1, r.v1, scostamento),
    puntoSuParete(s, r.u0, r.v1, scostamento),
  ];
}

/** Pavimento e soffitto, rivolti verso l'interno (normali +z e −z). */
export function quadPavimento(stanza: MisureStanza): Punto3[] {
  const { larghezzaM: l, profonditaM: p } = stanza;
  return [
    [0, 0, 0],
    [l, 0, 0],
    [l, p, 0],
    [0, p, 0],
  ];
}

export function quadSoffitto(stanza: MisureStanza): Punto3[] {
  const { larghezzaM: l, profonditaM: p, altezzaM: h } = stanza;
  return [
    [0, 0, h],
    [0, p, h],
    [l, p, h],
    [l, 0, h],
  ];
}

/** Angolo nel piano della stanza (antiorario da +x) di un versore: è la rotazione intorno alla verticale. */
export function angoloPiano([dx, dy]: Punto2): number {
  return Math.atan2(dy, dx);
}

// ── Aperture ────────────────────────────────────────────────────────────────

/** Spazio minimo tra un'apertura e gli angoli, il pavimento o il soffitto. */
export const MARGINE_APERTURA_M = 0.05;
const MISURA_MINIMA_M = 0.1;

const limita = (x: number, min: number, max: number) => Math.min(Math.max(x, min), max);

/**
 * Riporta un'apertura dentro la sua parete: misure non più grandi della parete, nessuna
 * sporgenza oltre gli angoli o il soffitto. Le porte partono sempre dal pavimento. Serve quando
 * la stanza viene rimpicciolita dopo aver aggiunto le aperture.
 */
export function limitaApertura(apertura: Apertura, stanza: MisureStanza): Apertura {
  const { lunghezza } = sistemaParete(apertura.parete, stanza.larghezzaM, stanza.profonditaM);
  const margine = MARGINE_APERTURA_M;
  const larghezzaM = limita(
    apertura.larghezzaM,
    Math.min(MISURA_MINIMA_M, lunghezza),
    Math.max(lunghezza - 2 * margine, MISURA_MINIMA_M),
  );
  const posizioneM = limita(apertura.posizioneM, 0, Math.max(lunghezza - larghezzaM, 0));
  const porta = apertura.tipo === 'porta';
  const altezzaMassima = Math.max(stanza.altezzaM - margine, MISURA_MINIMA_M);
  const altezzaM = limita(
    apertura.altezzaM,
    Math.min(MISURA_MINIMA_M, altezzaMassima),
    altezzaMassima,
  );
  const altezzaDalPavimentoM = porta
    ? 0
    : limita(apertura.altezzaDalPavimentoM, 0, Math.max(altezzaMassima - altezzaM, 0));
  return { ...apertura, larghezzaM, posizioneM, altezzaM, altezzaDalPavimentoM };
}

export function rettangoloApertura(apertura: Apertura): Rettangolo {
  return {
    u0: apertura.posizioneM,
    u1: apertura.posizioneM + apertura.larghezzaM,
    v0: apertura.altezzaDalPavimentoM,
    v1: apertura.altezzaDalPavimentoM + apertura.altezzaM,
  };
}

/**
 * Misure iniziali di una nuova apertura: valori indicativi di partenza, che l'utente modifica.
 * Non sono dati tecnici e non entrano nei calcoli finché l'utente non li conferma.
 */
const APERTURA_INIZIALE: Record<
  Apertura['tipo'],
  Omit<Apertura, 'id' | 'parete' | 'posizioneM'>
> = {
  finestra: {
    tipo: 'finestra',
    larghezzaM: 1.2,
    altezzaM: 1.4,
    altezzaDalPavimentoM: 0.9,
    vetro: 'doppio',
    oscurante: { tipo: 'nessuno', apertura: 1 },
    aperta: false,
  },
  porta: {
    tipo: 'porta',
    larghezzaM: 0.8,
    altezzaM: 2.1,
    altezzaDalPavimentoM: 0,
    vetro: 'nessuno',
    oscurante: { tipo: 'nessuno', apertura: 1 },
    aperta: false,
  },
};

const nuovoId = (prefisso: string) => `${prefisso}-${crypto.randomUUID().slice(0, 8)}`;

/** Nuova apertura al centro della parete, già adattata alla stanza. */
export function creaApertura(
  tipo: Apertura['tipo'],
  parete: Parete,
  stanza: MisureStanza,
): Apertura {
  const iniziale = APERTURA_INIZIALE[tipo];
  const { lunghezza } = sistemaParete(parete, stanza.larghezzaM, stanza.profonditaM);
  return limitaApertura(
    {
      ...iniziale,
      oscurante: { ...iniziale.oscurante },
      id: nuovoId(tipo),
      parete,
      posizioneM: (lunghezza - iniziale.larghezzaM) / 2,
    },
    stanza,
  );
}

/** Coppie di aperture della stessa parete che si sovrappongono (per un avviso nell'interfaccia). */
export function apertureSovrapposte(stanza: Stanza): [string, string][] {
  const aperture = stanza.aperture.map((a) => limitaApertura(a, stanza));
  const coppie: [string, string][] = [];
  aperture.forEach((a, i) => {
    const ra = rettangoloApertura(a);
    for (const b of aperture.slice(i + 1)) {
      if (b.parete !== a.parete) continue;
      const rb = rettangoloApertura(b);
      if (ra.u0 < rb.u1 && rb.u0 < ra.u1 && ra.v0 < rb.v1 && rb.v0 < ra.v1)
        coppie.push([a.id, b.id]);
    }
  });
  return coppie;
}

/**
 * Pannelli pieni di una parete con i buchi delle aperture. La parete si divide in una griglia
 * con i bordi delle aperture come linee e si tengono le celle che non cadono in nessun buco:
 * funziona anche con aperture sovrapposte o che toccano gli angoli.
 */
export function pannelliParete(
  lunghezza: number,
  altezza: number,
  buchi: readonly Rettangolo[],
): Rettangolo[] {
  const tagli = (valori: number[], massimo: number) =>
    [...new Set([0, massimo, ...valori.map((x) => limita(x, 0, massimo))])].sort((a, b) => a - b);
  const us = tagli(
    buchi.flatMap((b) => [b.u0, b.u1]),
    lunghezza,
  );
  const vs = tagli(
    buchi.flatMap((b) => [b.v0, b.v1]),
    altezza,
  );
  const pannelli: Rettangolo[] = [];
  for (let j = 0; j + 1 < vs.length; j++) {
    const v0 = vs[j] ?? 0;
    const v1 = vs[j + 1] ?? 0;
    let corrente: Rettangolo | null = null;
    for (let i = 0; i + 1 < us.length; i++) {
      const u0 = us[i] ?? 0;
      const u1 = us[i + 1] ?? 0;
      const um = (u0 + u1) / 2;
      const vm = (v0 + v1) / 2;
      const vuota = buchi.some((b) => um > b.u0 && um < b.u1 && vm > b.v0 && vm < b.v1);
      if (vuota) {
        corrente = null;
      } else if (corrente) {
        // Celle piene vicine sulla stessa riga: un solo pannello.
        corrente.u1 = u1;
      } else {
        corrente = { u0, u1, v0, v1 };
        pannelli.push(corrente);
      }
    }
  }
  return pannelli;
}

/** Distanza dell'oscurante dal vetro: le tende stanno dentro la stanza, le tapparelle fuori. */
export const SCOSTAMENTO_TENDA_M = 0.08;
export const SCOSTAMENTO_TAPPARELLA_M = -0.03;

/**
 * Parti dell'oscurante in coordinate dell'apertura (u dal bordo sinistro, v dal fondo).
 * Tenda: due teli che dai lati coprono insieme (1 − apertura) della larghezza. Tapparella:
 * scende dall'alto e copre (1 − apertura) dell'altezza.
 */
export function pannelliOscurante(apertura: Apertura): Rettangolo[] {
  const { tipo, apertura: aperto } = apertura.oscurante;
  const chiuso = 1 - aperto;
  const l = apertura.larghezzaM;
  const h = apertura.altezzaM;
  if (tipo === 'nessuno' || chiuso <= 0) return [];
  if (tipo === 'tenda') {
    const telo = (l * chiuso) / 2;
    return [
      { u0: 0, u1: telo, v0: 0, v1: h },
      { u0: l - telo, u1: l, v0: 0, v1: h },
    ];
  }
  return [{ u0: 0, u1: l, v0: h * aperto, v1: h }];
}

/**
 * Parte dell'apertura non coperta dall'oscurante, in coordinate dell'apertura (come
 * `pannelliOscurante`): la striscia centrale tra i teli della tenda, la parte bassa sotto la
 * tapparella. null se l'oscurante è tutto chiuso. Insieme ai pannelli copre tutta l'apertura.
 */
export function parteLiberaOscurante(apertura: Apertura): Rettangolo | null {
  const { tipo, apertura: aperto } = apertura.oscurante;
  const l = apertura.larghezzaM;
  const h = apertura.altezzaM;
  if (tipo === 'nessuno' || aperto >= 1) return { u0: 0, u1: l, v0: 0, v1: h };
  if (aperto <= 0) return null;
  if (tipo === 'tenda') {
    const telo = (l * (1 - aperto)) / 2;
    return { u0: telo, u1: l - telo, v0: 0, v1: h };
  }
  return { u0: 0, u1: l, v0: 0, v1: h * aperto };
}

// ── Arredi ──────────────────────────────────────────────────────────────────

/** Misure iniziali degli arredi: valori indicativi di partenza, modificabili. */
const MISURE_ARREDO: Record<TipoArredo, Pick<Arredo, 'larghezzaM' | 'profonditaM' | 'altezzaM'>> = {
  tavolo: { larghezzaM: 1.6, profonditaM: 0.9, altezzaM: 0.75 },
  scrivania: { larghezzaM: 1.2, profonditaM: 0.6, altezzaM: 0.75 },
  divano: { larghezzaM: 2, profonditaM: 0.9, altezzaM: 0.8 },
  letto: { larghezzaM: 1.6, profonditaM: 2, altezzaM: 0.5 },
  poltrona: { larghezzaM: 0.8, profonditaM: 0.8, altezzaM: 0.85 },
  armadio: { larghezzaM: 1.2, profonditaM: 0.6, altezzaM: 2.2 },
  sedia: { larghezzaM: 0.45, profonditaM: 0.5, altezzaM: 0.9 },
  mobile_basso: { larghezzaM: 1.6, profonditaM: 0.45, altezzaM: 0.5 },
  // Schermo con il suo piedistallo (circa 55 pollici); profondità = quella del piedistallo.
  televisione: { larghezzaM: 1.25, profonditaM: 0.25, altezzaM: 0.78 },
  blocco: { larghezzaM: 0.5, profonditaM: 0.5, altezzaM: 0.5 },
};

/** Nuovo arredo al centro della stanza, già adattato alle sue misure. */
export function creaArredo(tipo: TipoArredo, stanza: MisureStanza): Arredo {
  return limitaArredo(
    {
      id: nuovoId(tipo),
      tipo,
      xM: stanza.larghezzaM / 2,
      yM: stanza.profonditaM / 2,
      rotazioneDeg: 0,
      ...MISURE_ARREDO[tipo],
    },
    stanza,
  );
}

/** Altezza della seduta di sedie e poltrone (indicativa): ci si può appoggiare una lampada. */
export const ALTEZZA_SEDUTA_M: Partial<Record<TipoArredo, number>> = {
  sedia: 0.45,
  poltrona: 0.42,
};

/**
 * Quota del piano su cui si appoggia una lampada, misurata dalla base dell'arredo: la cima, la
 * seduta per sedie e poltrone; null per la televisione (non ci si appoggia nulla).
 */
export function quotaPiano(arredo: Arredo): number | null {
  if (arredo.tipo === 'televisione') return null;
  const seduta = ALTEZZA_SEDUTA_M[arredo.tipo];
  return seduta === undefined ? arredo.altezzaM : Math.min(arredo.altezzaM, seduta);
}

/**
 * Quota della base di un arredo. Tutti stanno sul pavimento, tranne la televisione: se il suo
 * centro è sopra un altro arredo (un mobile basso, un tavolo…) si appoggia sul suo piano.
 */
export function quotaBaseArredo(
  arredo: Arredo,
  stanza: Pick<Stanza, 'arredi'> & MisureStanza,
): number {
  if (arredo.tipo !== 'televisione') return 0;
  return stanza.arredi
    .filter((a) => a.id !== arredo.id)
    .map((a) => limitaArredo(a, stanza))
    .filter((a) => puntoSottoArredo(a, arredo.xM, arredo.yM))
    .reduce((quota, a) => Math.max(quota, quotaPiano(a) ?? 0), 0);
}

/** Tavoli e scrivanie si disegnano con piano e gambe. */
export const ARREDI_CON_GAMBE: readonly TipoArredo[] = ['tavolo', 'scrivania'];

/**
 * Una parte (scatola) del disegno di un arredo, nelle coordinate dell'arredo nella scena: x lungo
 * la larghezza, y in alto dalla base, z lungo la profondità con −z verso lo schienale (a 0° lo
 * schienale sta verso la parete di fondo e sedia e poltrona guardano la parete frontale).
 */
export interface ParteArredo {
  centro: Punto3;
  /** Larghezza, altezza, profondità (m). */
  misure: Punto3;
  materiale: 'struttura' | 'schermo';
}

const SPESSORE_PIANO = 0.04;
const LATO_GAMBA = 0.05;

/**
 * Le parti con cui si disegna un arredo: forme semplici ma riconoscibili, tutte dentro il suo
 * ingombro (larghezza × profondità × altezza). Proporzioni interne indicative, scelte di disegno.
 */
export function partiArredo(arredo: Arredo): ParteArredo[] {
  const { larghezzaM: l, profonditaM: p, altezzaM: h, tipo } = arredo;
  const scatola = (
    x: number,
    y0: number,
    z: number,
    larghezza: number,
    altezza: number,
    profondita: number,
    materiale: ParteArredo['materiale'] = 'struttura',
  ): ParteArredo => ({
    centro: [x, y0 + altezza / 2, z],
    misure: [larghezza, altezza, profondita],
    materiale,
  });
  /** Quattro gambe quadrate di lato `lato`, alte `altezza`, agli angoli dell'ingombro. */
  const gambe = (altezza: number, lato: number) => {
    const gx = l / 2 - lato / 2;
    const gz = p / 2 - lato / 2;
    return (
      [
        [-gx, -gz],
        [gx, -gz],
        [gx, gz],
        [-gx, gz],
      ] as const
    ).map(([x, z]) => scatola(x, 0, z, lato, altezza, lato));
  };

  if (ARREDI_CON_GAMBE.includes(tipo) && h > SPESSORE_PIANO) {
    return [
      scatola(0, h - SPESSORE_PIANO, 0, l, SPESSORE_PIANO, p),
      ...gambe(h - SPESSORE_PIANO, LATO_GAMBA),
    ];
  }

  const seduta = Math.min(ALTEZZA_SEDUTA_M[tipo] ?? h, h);
  if (tipo === 'sedia' && h > seduta) {
    const spessore = Math.min(0.04, seduta / 2);
    const schienale = Math.min(0.03, p / 4);
    return [
      ...gambe(seduta - spessore, Math.min(0.035, l / 4)),
      scatola(0, seduta - spessore, 0, l, spessore, p),
      // Schienale: un pannello sottile sul lato posteriore, dalla seduta alla cima.
      scatola(0, seduta, -p / 2 + schienale / 2, l, h - seduta, schienale),
    ];
  }

  if (tipo === 'poltrona' && h > seduta) {
    const bracciolo = Math.min(0.16, l / 5);
    const schienale = Math.min(0.2, p / 3);
    const altezzaBraccioli = Math.min(h, seduta + 0.2);
    return [
      // Seduta (cuscino) tra i braccioli, davanti allo schienale.
      scatola(0, 0, schienale / 2, l - 2 * bracciolo, seduta, p - schienale),
      scatola(-l / 2 + bracciolo / 2, 0, 0, bracciolo, altezzaBraccioli, p),
      scatola(l / 2 - bracciolo / 2, 0, 0, bracciolo, altezzaBraccioli, p),
      scatola(0, 0, -p / 2 + schienale / 2, l - 2 * bracciolo, h, schienale),
    ];
  }

  if (tipo === 'televisione') {
    // Piedistallo basso e largo, colonnina, schermo sottile (scuro) sopra.
    const piede = Math.min(0.03, h / 10);
    const colonna = Math.min(0.07, h / 6);
    const spessoreSchermo = Math.min(0.05, p);
    return [
      scatola(0, 0, 0, l * 0.45, piede, p),
      scatola(0, piede, 0, Math.min(0.08, l / 4), colonna, Math.min(0.04, p)),
      scatola(0, piede + colonna, 0, l, h - piede - colonna, spessoreSchermo, 'schermo'),
    ];
  }

  return [scatola(0, 0, 0, l, h, p)];
}

const RAD = Math.PI / 180;

/**
 * Angoli dell'arredo sul pavimento. La rotazione è in senso antiorario vista dall'alto, intorno
 * al centro (xM, yM); a 0° la larghezza è lungo x.
 */
export function angoliArredo(arredo: Arredo): Punto2[] {
  const c = Math.cos(arredo.rotazioneDeg * RAD);
  const s = Math.sin(arredo.rotazioneDeg * RAD);
  const a = arredo.larghezzaM / 2;
  const b = arredo.profonditaM / 2;
  return (
    [
      [-a, -b],
      [a, -b],
      [a, b],
      [-a, b],
    ] as const
  ).map(([u, v]) => [arredo.xM + u * c - v * s, arredo.yM + u * s + v * c] as const);
}

/** Il punto (x, y) del pavimento sta sotto l'arredo? */
export function puntoSottoArredo(arredo: Arredo, x: number, y: number): boolean {
  const c = Math.cos(arredo.rotazioneDeg * RAD);
  const s = Math.sin(arredo.rotazioneDeg * RAD);
  const dx = x - arredo.xM;
  const dy = y - arredo.yM;
  const u = dx * c + dy * s;
  const v = -dx * s + dy * c;
  return Math.abs(u) <= arredo.larghezzaM / 2 && Math.abs(v) <= arredo.profonditaM / 2;
}

/** Riporta il centro dell'arredo dentro la stanza, in modo che nessun angolo esca dalle pareti. */
export function limitaArredo(arredo: Arredo, stanza: MisureStanza): Arredo {
  const angoli = angoliArredo({ ...arredo, xM: 0, yM: 0 });
  const mezzoX = Math.max(...angoli.map(([x]) => Math.abs(x)));
  const mezzoY = Math.max(...angoli.map(([, y]) => Math.abs(y)));
  const centra = (valore: number, mezzo: number, massimo: number) =>
    mezzo * 2 >= massimo ? massimo / 2 : limita(valore, mezzo, massimo - mezzo);
  return {
    ...arredo,
    xM: centra(arredo.xM, mezzoX, stanza.larghezzaM),
    yM: centra(arredo.yM, mezzoY, stanza.profonditaM),
    altezzaM: Math.min(arredo.altezzaM, stanza.altezzaM),
  };
}

// ── Lampada ─────────────────────────────────────────────────────────────────

/** Raggio dell'ingombro della lampada sul pavimento (m): base per piantana e tavolo, altrimenti il paralume. */
export function raggioIngombroLampada(
  lampada: Progetto['lampada'],
  paralume: Pick<Progetto['paralume'], 'diametroMm'>,
): number {
  const conBase = lampada.tipo === 'piantana' || lampada.tipo === 'tavolo';
  const diametroMm = conBase
    ? Math.max(lampada.base.diametroMm, paralume.diametroMm)
    : paralume.diametroMm;
  return diametroMm / 2000;
}

/**
 * Quota su cui appoggia la lampada nel punto (x, y): il soffitto per le sospensioni (z del
 * rosone), altrimenti il piano più alto degli arredi sotto quel punto, o il pavimento.
 */
export function quotaAppoggio(stanza: Stanza, tipo: TipoLampada, x: number, y: number): number {
  if (tipo === 'sospensione') return stanza.altezzaM;
  return stanza.arredi
    .map((a) => limitaArredo(a, stanza))
    .filter((a) => puntoSottoArredo(a, x, y))
    .reduce((quota, a) => {
      const piano = quotaPiano(a);
      return piano === null ? quota : Math.max(quota, quotaBaseArredo(a, stanza) + piano);
    }, 0);
}

/**
 * Posizione della lampada nella stanza, sempre coerente con le misure attuali: centro dentro le
 * pareti (con il suo ingombro) e quota ricalcolata con `quotaAppoggio`. `stanza.lampada.zM` è
 * aggiornato quando la lampada viene spostata, ma la quota da usare è quella restituita qui
 * (cambia se si modificano altezza della stanza o arredi).
 */
export function posizioneLampada(
  stanza: Stanza,
  tipo: TipoLampada,
  raggio: number,
  x = stanza.lampada.xM,
  y = stanza.lampada.yM,
): { xM: number; yM: number; zM: number } {
  const centra = (valore: number, massimo: number) =>
    raggio * 2 >= massimo ? massimo / 2 : limita(valore, raggio, massimo - raggio);
  const xM = centra(x, stanza.larghezzaM);
  const yM = centra(y, stanza.profonditaM);
  return { xM, yM, zM: quotaAppoggio(stanza, tipo, xM, yM) };
}

// ── Superfici ───────────────────────────────────────────────────────────────

/**
 * Luminanza relativa di un RGB lineare, con i coefficienti sRGB
 * (sourceId: w3c-wcag22-luminanza-relativa).
 */
export function luminanzaLineare([r, g, b]: Punto3): number {
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/**
 * Colore della superficie per la scena (RGB lineare 0–1): la tinta scelta dall'utente con la
 * luminanza pari alla riflettanza. Se scalare la tinta porterebbe un canale oltre 1 (tinte
 * sature con riflettanza alta), la si schiarisce verso il bianco fino alla riflettanza voluta.
 * Una tinta nera diventa grigia.
 */
export function albedoSuperficie(coloreHex: string, riflettanza: number): Punto3 {
  const obiettivo = limita(riflettanza, 0, 1);
  const rgb = parseHex(coloreHex);
  const lineare = rgb ? convertRgbToLrgb(rgb) : { r: 1, g: 1, b: 1 };
  let c: Punto3 = [lineare.r, lineare.g, lineare.b];
  if (luminanzaLineare(c) <= 0) c = [1, 1, 1];
  const scala = obiettivo / luminanzaLineare(c);
  const scalato = c.map((x) => x * scala) as unknown as Punto3;
  if (Math.max(...scalato) <= 1) return scalato;
  // Tinta portata al massimo (canale più alto = 1), poi mescolata con il bianco.
  const massimo = Math.max(...c);
  const pieno = c.map((x) => x / massimo) as unknown as Punto3;
  const yPieno = luminanzaLineare(pieno);
  const t = yPieno >= 1 ? 0 : (obiettivo - yPieno) / (1 - yPieno);
  return pieno.map((x) => x + t * (1 - x)) as unknown as Punto3;
}
