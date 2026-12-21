import type { Manifold, ManifoldToplevel } from 'manifold-3d';
import type { ProfiloStampa } from '../data/stampante.ts';
import type { Diffusore } from '../store/schema.ts';
import { LARGHEZZA_LINEA_MM } from './pattern/comune.ts';
import { pareteMinimaMm } from './stampabilita.ts';
import {
  FONDO_MM,
  femminaBaionetta,
  INCASTRO_MINIMO_BAIONETTA_MM,
  maschioBaionetta,
  misureBaionetta,
  SPORGENZA_DENTE_MM,
  type MisureGiunto,
} from './supporto/giunti.ts';
import { PARETE_MINIMA_MM } from './supporto/parametri.ts';
import type { CodiceAvviso, DefinizioneParametro, PareteFisica, Punto3 } from './tipi.ts';

/**
 * Diffusore a cilindro cavo stampato a parte (compito 9.2a), incastrato su una **guida circolare**
 * dell'attacco: la crociera dei portalampada, la crociera sotto la colonna della striscia LED o
 * l'anello d'appoggio del kit LED piatto. Guida e diffusore stanno dal lato interno del paralume.
 *
 * Coordinate «dal piatto»: z = 0 sulla faccia della crociera che appoggia sul piatto di stampa
 * (sotto con l'attacco in basso, sopra con l'attacco in alto: il paralume si stampa capovolto) e
 * z verso l'interno del paralume. Il diffusore ha l'origine sul bordo che entra nella guida.
 *
 * - **Pressione**: la guida è un anello con una **scanalatura** larga quanto la parete del
 *   diffusore più il gioco per lato; il bordo del diffusore ci entra fino in fondo. Con il
 *   **dentino**, un anello in rilievo a 45° sul fuori del diffusore scatta in un incavo uguale
 *   della guida (interferenza `INTERFERENZA_DENTINO_MM`).
 * - **Baionetta**: la guida è un anello con le scanalature della baionetta di
 *   src/geometry/supporto/giunti.ts, con il tetto del giro inclinato a 45° (si stampa senza
 *   supporti); il bordo del diffusore ha i due denti.
 *
 * La guida parte sempre dal piatto, anche tra le razze: un anello che cominciasse sulla crociera
 * sarebbe sospeso dove le razze non ci sono. Tutte le misure di guida e incastri sono di progetto
 * (da provare con una stampa vera), non dati di prodotto.
 */

/** Limiti dell'interfaccia (compito 9.2c); etichette e aiuto in it.json → geometria.parametri. */
export const PARAMETRI_DIFFUSORE = {
  diametroMm: {
    chiave: 'diametroDiffusoreMm',
    predefinito: 120,
    min: 20,
    max: 250,
    passo: 1,
    unita: 'mm',
  },
  altezzaMm: {
    chiave: 'altezzaDiffusoreMm',
    predefinito: 150,
    min: 20,
    max: 256,
    passo: 1,
    unita: 'mm',
  },
  spessoreMm: {
    chiave: 'spessoreDiffusoreMm',
    predefinito: 0.8,
    min: 0.4,
    max: 4,
    passo: 0.1,
    unita: 'mm',
  },
  giocoMm: {
    chiave: 'giocoDiffusoreMm',
    predefinito: 0.3,
    min: 0,
    max: 1,
    passo: 0.05,
    unita: 'mm',
  },
} as const satisfies Record<string, DefinizioneParametro>;

/** Profondità della scanalatura della guida a pressione. */
export const PROFONDITA_GUIDA_MM = 5;
/**
 * Lunghezza dell'incastro a baionetta: punta, dente, tetto del giro a 45° (alto quanto il dente
 * sporge) con il gioco più grande ammesso, e sopra un po' di anello. Viene 10 mm.
 */
export const INCASTRO_BAIONETTA_MM = Math.ceil(
  INCASTRO_MINIMO_BAIONETTA_MM + SPORGENZA_DENTE_MM + PARAMETRI_DIFFUSORE.giocoMm.max,
);
/** Il dentino sporge oltre il gioco di tanto: è lo scatto. */
export const INTERFERENZA_DENTINO_MM = 0.2;
/** Materiale minimo tra guida e paralume, tra diffusore e paralume, tra guida e centro: 3 linee. */
const MARGINE_MM = 3 * LARGHEZZA_LINEA_MM;
const RADICE_2 = Math.SQRT2;

/** Misure del diffusore che non dipendono dal paralume, tutte in mm. */
export interface MisureDiffusore {
  raggio: number;
  spessore: number;
  /** Raggio della superficie interna. */
  raggioInterno: number;
  altezza: number;
  gioco: number;
  incastro: Diffusore['incastro'];
  /** Chiusura che si costruisce: la cupola troppo bassa diventa un disco (`cupolaTroppoBassa`). */
  chiusura: Diffusore['chiusura'];
  cupolaTroppoBassa: boolean;
  /** Tratto del bordo dentro la guida. */
  lunghezzaIncastro: number;
  /** Dentino dell'incastro a pressione: sporgenza radiale e quota del vertice dal bordo; null = senza. */
  dentino: { sporgenza: number; quota: number } | null;
  /** Baionetta: misure per giunti.ts; null con la pressione. */
  giunto: MisureGiunto | null;
  /** Aperto, a pressione, senza dentino: si può stampare in vase mode (una parete a spirale). */
  vaseMode: boolean;
}

export function misureDiffusore(d: Diffusore): MisureDiffusore {
  const raggio = d.diametroMm / 2;
  const spessore = Math.min(d.spessoreMm, raggio / 2);
  const baionetta = d.incastro === 'baionetta';
  const lunghezzaIncastro = baionetta ? INCASTRO_BAIONETTA_MM : PROFONDITA_GUIDA_MM;
  // Sopra la guida resta sempre almeno un tratto di cilindro.
  const altezza = Math.max(d.altezzaMm, lunghezzaIncastro + 2);
  // La cupola a 45° è alta quanto il raggio e comincia sopra l'incastro.
  const cupolaTroppoBassa = d.chiusura === 'cupola' && altezza < raggio + lunghezzaIncastro + 2;
  const sporgenza = d.giocoMm + INTERFERENZA_DENTINO_MM;
  const dentino = !baionetta && d.dentino ? { sporgenza, quota: PROFONDITA_GUIDA_MM / 2 } : null;
  return {
    raggio,
    spessore,
    raggioInterno: raggio - spessore,
    altezza,
    gioco: d.giocoMm,
    incastro: d.incastro,
    chiusura: cupolaTroppoBassa ? 'disco' : d.chiusura,
    cupolaTroppoBassa,
    lunghezzaIncastro,
    dentino,
    giunto: baionetta ? misureBaionetta(raggio, d.giocoMm) : null,
    vaseMode: d.chiusura === 'aperto' && !baionetta && !d.dentino,
  };
}

/** Sporgenza massima verso il paralume oltre il raggio del diffusore (denti, dentino). */
function sporgenzaFuori(m: MisureDiffusore): number {
  if (m.giunto) return SPORGENZA_DENTE_MM;
  return m.dentino?.sporgenza ?? 0;
}

/** Quote (dal piatto) del bordo del diffusore e della cima della guida, sopra una crociera `s`. */
export function quoteGuida(m: MisureDiffusore, spessoreCrociera: number) {
  return m.incastro === 'baionetta'
    ? {
        // Con il bordo a questa quota i denti stanno nel giro con il gioco sopra e sotto, come il
        // maschio in battuta di giunti.ts; il fondo della femmina è più in basso di FONDO_MM.
        bordo: spessoreCrociera + FONDO_MM,
        cima: spessoreCrociera + INCASTRO_BAIONETTA_MM + FONDO_MM,
      }
    : { bordo: spessoreCrociera, cima: spessoreCrociera + PROFONDITA_GUIDA_MM };
}

/** Guida già controllata: serve al solido del paralume e alla parte `diffusore`. */
export interface PianoGuida {
  misure: MisureDiffusore;
  /** Raggio del foro interno della guida e raggio esterno. */
  raggioForo: number;
  raggioFuori: number;
  /** Quota (dal piatto) della cima della guida. */
  cima: number;
  /** Quota (dal piatto) del bordo del diffusore montato. */
  bordo: number;
}

/** Cosa serve per controllare la guida, misurato dall'attacco (src/geometry/attacco.ts). */
export interface SpazioGuida {
  spessoreCrociera: number;
  /** Raggio occupato al centro: mozzo, colonna LED o inserto del kit (con il gioco). */
  raggioOccupato: number;
  /** Raggio libero dentro il paralume tra due quote dal piatto (superficie interna). */
  raggioLibero: (daZ: number, aZ: number) => number;
  altezzaParalume: number;
  /** false se la luce del kit LED esce dal lato opposto (il diffusore resterebbe al buio). */
  luceVersoInterno: boolean;
}

/**
 * Guida del diffusore, oppure null se non si può fare (centro troppo largo, paralume troppo
 * stretto, luce del kit verso l'esterno): il chiamante dà `diffusore_senza_guida`. Con la guida
 * possibile, avvisi sul diffusore: vicino al paralume, che non passa dall'apertura, più alto.
 */
export function pianoGuida(
  d: Diffusore,
  spazio: SpazioGuida,
  avvisi: Set<CodiceAvviso>,
): PianoGuida | null {
  if (!d.attivo || !spazio.luceVersoInterno) return null;
  const m = misureDiffusore(d);
  const { bordo, cima } = quoteGuida(m, spazio.spessoreCrociera);
  const raggioForo = m.raggioInterno - m.gioco - PARETE_MINIMA_MM;
  const raggioFuori =
    (m.giunto ? m.giunto.raggioFemmina : m.raggio + m.gioco + (m.dentino?.sporgenza ?? 0)) +
    PARETE_MINIMA_MM;
  if (raggioForo < spazio.raggioOccupato + MARGINE_MM) return null;
  if (raggioFuori + MARGINE_MM > spazio.raggioLibero(0, cima)) return null;

  const altezza = spazio.altezzaParalume;
  const fine = Math.min(bordo + m.altezza, altezza);
  if (m.raggio + MARGINE_MM > spazio.raggioLibero(bordo, fine))
    avvisi.add('diffusore_vicino_paralume');
  // Si infila dall'apertura opposta alla crociera: tutto il tragitto deve essere abbastanza largo.
  if (m.raggio + sporgenzaFuori(m) + m.gioco > spazio.raggioLibero(bordo, altezza)) {
    avvisi.add('diffusore_non_passa');
  }
  if (bordo + m.altezza > altezza) avvisi.add('diffusore_sporge');
  return { misure: m, raggioForo, raggioFuori, cima, bordo };
}

type Tieni = <T extends { delete(): void }>(oggetto: T) => T;

/**
 * Guida nelle coordinate dal piatto (z = 0 sul piatto, verso l'interno del paralume), da unire
 * alla crociera.
 */
export function solidoGuida(
  wasm: ManifoldToplevel,
  piano: PianoGuida,
  spessoreCrociera: number,
  segmenti: number,
  tieni: Tieni,
): Manifold {
  const m = piano.misure;
  const { raggioForo: a, raggioFuori: b, cima } = piano;
  if (m.giunto) {
    const anello = tieni(
      wasm.Manifold.revolve(
        [
          [
            [a, 0],
            [b, 0],
            [b, cima],
            [a, cima],
          ],
        ],
        segmenti,
      ),
    );
    const femmina = tieni(
      femminaBaionetta(
        wasm,
        m.giunto,
        INCASTRO_BAIONETTA_MM,
        m.gioco,
        segmenti,
        tieni,
        true,
      ).translate([0, 0, cima]),
    );
    return tieni(anello.subtract(femmina));
  }
  // Pressione: scanalatura tra le due pareti, dal fondo (sopra la crociera) alla cima.
  const dentro = m.raggioInterno - m.gioco;
  const fuori = m.raggio + m.gioco;
  const s = spessoreCrociera;
  const incavo: [number, number][] = [];
  if (m.dentino) {
    // Incavo a 45° grande quanto il dentino più il gioco sul vertice.
    const zc = s + m.dentino.quota;
    const p = m.dentino.sporgenza;
    incavo.push([fuori, zc + p], [fuori + p, zc], [fuori, zc - p]);
  }
  const profilo: [number, number][] = [
    [a, 0],
    [b, 0],
    [b, cima],
    [fuori, cima],
    ...incavo,
    [fuori, s],
    [dentro, s],
    [dentro, cima],
    [a, cima],
  ];
  return tieni(wasm.Manifold.revolve([profilo], segmenti));
}

/**
 * Diffusore con il bordo dell'incastro a z = 0 e la chiusura in alto. Si stampa così (bordo sul
 * piatto), tranne con il disco piatto: allora capovolto, con il disco sul piatto.
 */
export function solidoDiffusore(
  wasm: ManifoldToplevel,
  m: MisureDiffusore,
  segmenti: number,
  tieni: Tieni,
): Manifold {
  const { raggio: r, raggioInterno: ri, spessore: t, altezza: h } = m;
  const fuori: [number, number][] = [[r, 0]];
  if (m.dentino) {
    const { sporgenza: p, quota: zd } = m.dentino;
    fuori.push([r, zd - p], [r + p, zd], [r, zd + p]);
  }
  let chiusura: [number, number][];
  if (m.chiusura === 'aperto') {
    chiusura = [
      [r, h],
      [ri, h],
    ];
  } else if (m.chiusura === 'disco') {
    chiusura = [
      [r, h],
      [0, h],
      [0, h - t],
      [ri, h - t],
    ];
  } else {
    // Cupola conica a 45°: la superficie interna è parallela a quella esterna, a distanza t.
    chiusura = [
      [r, h - r],
      [0, h],
      [0, h - t * RADICE_2],
      [ri, h - r + t - t * RADICE_2],
    ];
  }
  let solido = tieni(wasm.Manifold.revolve([[[ri, 0], ...fuori, ...chiusura]], segmenti));
  if (m.giunto) {
    // Denti della baionetta sul fuori del bordo: il perno pieno di giunti.ts torna cavo.
    const l = INCASTRO_BAIONETTA_MM;
    const maschio = tieni(
      maschioBaionetta(wasm, m.giunto, l, segmenti, tieni).translate([0, 0, l]),
    );
    const cavo = tieni(
      tieni(wasm.Manifold.cylinder(l + 1, ri, ri, segmenti)).translate([0, 0, -0.5]),
    );
    solido = tieni(tieni(solido.add(maschio)).subtract(cavo));
  }
  return solido;
}

/** Avvisi della parte `diffusore` sulla stampante scelta (oltre a ingombro e sbalzi). */
export function avvisiStampaDiffusore(
  m: MisureDiffusore,
  stampa: ProfiloStampa,
  avvisi: Set<CodiceAvviso>,
): void {
  // In vase mode la parete è una linea sola; altrimenti almeno due linee.
  const minimo = m.vaseMode ? stampa.ugelloMm : pareteMinimaMm(stampa);
  if (m.spessore < minimo - 1e-9) avvisi.add('diffusore_troppo_sottile');
  if (m.cupolaTroppoBassa) avvisi.add('cupola_troppo_bassa');
}

/** Cosa c'è al centro del diffusore, nelle coordinate dal piatto (mm). */
export type SorgenteNelDiffusore =
  /** Lampadina: cilindro di raggio `raggio` sull'asse tra le quote `da` e `a`. */
  | { tipo: 'volume'; raggio: number; da: number; a: number }
  /** Kit LED piatto: faccia che emette di raggio `raggio` a quota `quota`, verso la chiusura. */
  | { tipo: 'faccia'; raggio: number; quota: number };

/**
 * Distanza minima tra la sorgente e il diffusore (mm), con le misure del diffusore montato:
 * in orizzontale per una lampadina o una colonna LED (superficie interna del cilindro), in
 * verticale verso la chiusura se c'è (per la cupola la distanza perpendicolare dal bordo della
 * sorgente). Per il kit LED piatto conta solo la chiusura: il bordo del disco non emette.
 * `Infinity` se niente è vicino (diffusore aperto e kit LED).
 */
export function distanzaSorgenteDiffusore(
  m: MisureDiffusore,
  bordo: number,
  sorgente: SorgenteNelDiffusore,
): number {
  let distanza = Infinity;
  if (sorgente.tipo === 'volume') distanza = m.raggioInterno - sorgente.raggio;
  const cima = sorgente.tipo === 'volume' ? sorgente.a : sorgente.quota;
  if (m.chiusura === 'disco') {
    distanza = Math.min(distanza, bordo + m.altezza - m.spessore - cima);
  } else if (m.chiusura === 'cupola') {
    const zInterna = bordo + m.altezza - m.spessore * RADICE_2 - sorgente.raggio;
    distanza = Math.min(distanza, (zInterna - cima) / RADICE_2);
  }
  return distanza;
}

/** Lati del poligono che approssima il diffusore nella parete fisica della luce. */
const LATI_PARETE_DIFFUSORE = 64;

/**
 * Parete fisica del diffusore montato (compito 9.2b), per il calcolo della luce a due strati
 * (src/physics/paralume.ts): la **superficie interna**, quella che la lampadina vede, con lo
 * spessore della parete; coordinate del paralume (z dal fondo, come `pareteFisica`), quindi con
 * l'attacco in alto le quote dal piatto si capovolgono. Tubo da `bordo` alla chiusura: aperto
 * (la bocca in alto è un bordo libero), disco piatto (faccia interna a `bordo + altezza −
 * spessore`) o cupola conica a 45° (superficie interna parallela a quella esterna, spessore
 * perpendicolare). La bocca in basso, dentro la guida, resta sempre aperta. In vase mode lo
 * spessore stampato è una linea dello slicer (`LARGHEZZA_LINEA_MM`), non `spessoreMm`.
 * I triangoli sono orientati in modo coerente e condividono i vertici (bocche riconoscibili).
 * La guida non è nella parete (bassa, attorno al bordo del diffusore: vedi docs/fisica.md).
 */
export function pareteDiffusore(
  guida: PianoGuida,
  posizione: 'alto' | 'basso',
  altezzaParalumeMm: number,
): PareteFisica {
  const m = guida.misure;
  const spessore = m.vaseMode ? LARGHEZZA_LINEA_MM : m.spessore;
  const r = m.raggioInterno;
  const cima = guida.bordo + m.altezza;
  const zParalume = (z: number) => (posizione === 'basso' ? z : altezzaParalumeMm - z);
  // Profilo (raggio, quota dal piatto) dal bordo verso la chiusura.
  const profilo: [number, number][] = [[r, guida.bordo]];
  if (m.chiusura === 'aperto') profilo.push([r, cima]);
  else if (m.chiusura === 'disco') profilo.push([r, cima - spessore], [0, cima - spessore]);
  else {
    const apice = cima - spessore * RADICE_2;
    profilo.push([r, apice - r], [0, apice]);
  }
  const n = LATI_PARETE_DIFFUSORE;
  const punto = ([raggio, z]: [number, number], j: number): Punto3 => {
    const a = (2 * Math.PI * (j % n)) / n;
    return { x: raggio * Math.cos(a), y: raggio * Math.sin(a), z: zParalume(z) };
  };
  const posizioni: number[] = [];
  const aggiungi = (...p: Punto3[]) => p.forEach((q) => posizioni.push(q.x, q.y, q.z));
  for (let k = 0; k + 1 < profilo.length; k++) {
    const sotto = profilo[k] as [number, number];
    const sopra = profilo[k + 1] as [number, number];
    for (let j = 0; j < n; j++) {
      const [a, b, c, d] = [
        punto(sotto, j),
        punto(sotto, j + 1),
        punto(sopra, j + 1),
        punto(sopra, j),
      ];
      if (sopra[0] === 0) aggiungi(a, b, d);
      else aggiungi(a, b, c, a, c, d);
    }
  }
  const triangoli = posizioni.length / 9;
  return {
    posizioni: Float64Array.from(posizioni),
    spessoriMm: new Float64Array(triangoli).fill(spessore),
    aperti: new Uint8Array(triangoli),
  };
}
