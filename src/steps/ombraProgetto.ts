import type { Lampadina } from '../data/schemaLampadina.ts';
import { quotaSorgenteMm } from '../geometry/attacco.ts';
import { impronta } from '../confronto/differenze.ts';
import {
  LIMITI_LARGHEZZA_M,
  ombraPredefinita,
  ombraSimulata,
  type ParametriOmbra,
  type ScenaOmbra,
} from '../geometry/ombraInversa.ts';
import { immagine as patternImmagine } from '../geometry/pattern/immagine.ts';
import { risolviParametri } from '../geometry/parametri.ts';
import type { MappaGrigi } from '../geometry/tipi.ts';
import type { MappaTrasmissione } from '../physics/gobo.ts';
import { misureLampada } from '../render/misureLampada.ts';
import {
  posizioneLampada,
  raggioIngombroLampada,
  sistemaParete,
  type MisureStanza,
  type Parete,
} from '../render/stanza.ts';
import type { Progetto } from '../store/schema.ts';

/**
 * «Ricrea un'ombra» nello step 2 (compito 8.5b): funzioni pure fra il progetto, il worker della
 * maschera (src/geometry/ombraInversa.ts) e l'interfaccia (src/steps/PannelloOmbra.tsx).
 */

type Paralume = Progetto['paralume'];
type Pattern = Paralume['pattern'];

// ── Scena e ingresso del worker ─────────────────────────────────────────────

/**
 * Dove sta la lampadina nella stanza, con lo stesso calcolo di `preparaLux`
 * (src/confronto/calcolaRisultati.ts): posizione della lampada, quota del paralume dal worker del
 * supporto (null finché non ha risposto) e sorgente dove la tiene il
 * portalampada (`quotaSorgenteMm`).
 */
export function scenaOmbra(
  progetto: Pick<Progetto, 'stanza' | 'lampada' | 'paralume'>,
  quotaParalumeMm: number | null,
  lampadina: Lampadina | null,
): ScenaOmbra {
  const { stanza, lampada, paralume } = progetto;
  const modulo = lampadina?.modulo ?? null;
  const misure = misureLampada(
    lampada,
    paralume,
    { quotaParalumeMm, parti: [], avvisi: [] },
    quotaSorgenteMm(paralume, lampadina),
  );
  const posizione = posizioneLampada(
    stanza,
    lampada.tipo,
    raggioIngombroLampada(lampada, paralume),
  );
  return {
    stanza: {
      larghezzaM: stanza.larghezzaM,
      profonditaM: stanza.profonditaM,
      altezzaM: stanza.altezzaM,
    },
    centroLampadaM: [posizione.xM, posizione.yM, posizione.zM + misure.centroLuce],
    rotazioneDeg: stanza.lampada.rotazioneDeg,
    // Sorgente estesa: il diffusore, che le ombre le fa partire dalla sua superficie (compito
    // 9.2b), oppure il disco del kit LED piatto (9.1c), oppure il vetro della lampadina.
    diametroLampadinaMm: paralume.diffusore.attivo
      ? paralume.diffusore.diametroMm
      : modulo
        ? modulo.discoMm.d
        : (lampadina?.sizeMm?.d ?? null),
  };
}

export interface IngressoOmbra {
  paralume: Paralume;
  scena: ScenaOmbra;
  ombra: ParametriOmbra;
}

/**
 * Ingresso del worker, o null se non c'è niente da calcolare (nessuna ombra, modello importato,
 * vase mode). La maschera già scritta nel pattern non è un ingresso: si toglie, così scriverla
 * non fa ripartire il calcolo.
 */
export function ingressoOmbra(paralume: Paralume, scena: ScenaOmbra): IngressoOmbra | null {
  const { ombra } = paralume.pattern;
  if (!ombra || paralume.modello || paralume.parete.modalita === 'vase_mode') return null;
  return {
    paralume: { ...paralume, pattern: { ...paralume.pattern, immagineDataUrl: null } },
    scena,
    ombra,
  };
}

/** Impronta dell'ingresso: due ingressi con la stessa impronta danno la stessa maschera. */
export function improntaOmbra(ingresso: IngressoOmbra): string {
  return impronta(JSON.stringify(ingresso));
}

/**
 * Scelta di «Ricrea un'ombra»: pattern «immagine» con la maschera come immagine, densità piena e
 * una sola ripetizione (altrimenti il retino rimpicciolisce i fori o ripete la maschera). La
 * maschera arriva dal worker.
 */
export function patternConOmbra(pattern: Pattern, scena: ScenaOmbra): Pattern {
  return {
    ...pattern,
    tipo: 'immagine',
    densitaBasso: 1,
    densitaAlto: 1,
    parametri: { ...pattern.parametri, ripetizioni: 1 },
    immagineDataUrl: null,
    ombra: pattern.ombra ?? sopraIlPavimento(ombraPredefinita(scena)),
  };
}

/**
 * La prima volta l'immagine è centrata all'altezza della lampadina: con una lampada bassa metà
 * finirebbe sotto il pavimento. Si alza quanto basta per un'immagine quadrata (le proporzioni
 * vere arrivano con l'immagine).
 */
function sopraIlPavimento(ombra: ParametriOmbra): ParametriOmbra {
  const v = Math.max(ombra.centroM.v, ombra.larghezzaM / 2);
  return { ...ombra, centroM: { ...ombra.centroM, v } };
}

/** Ritorno a un altro disegno di fori: la maschera calcolata non serve più. */
export function patternSenzaOmbra(pattern: Pattern, tipo: Pattern['tipo']): Pattern {
  return {
    ...pattern,
    tipo,
    ombra: null,
    immagineDataUrl: pattern.ombra ? null : pattern.immagineDataUrl,
  };
}

/** Cambio di parete: l'immagine torna davanti alla lampada sulla parete nuova. */
export function ombraSuParete(
  ombra: ParametriOmbra,
  scena: ScenaOmbra,
  parete: Parete,
): ParametriOmbra {
  return { ...ombra, parete, centroM: ombraPredefinita(scena, parete).centroM };
}

// ── Rettangolo dell'immagine e lampada sulla parete ─────────────────────────

export interface RettangoloParete {
  /** Bordo sinistro e bordo alto (m, coordinate della parete: u da sinistra, v dal pavimento). */
  sinistra: number;
  alto: number;
  larghezza: number;
  altezza: number;
}

/** Rettangolo dell'immagine; `aspetto` = altezza / larghezza dell'immagine bersaglio. */
export function rettangoloOmbra(
  ombra: Pick<ParametriOmbra, 'centroM' | 'larghezzaM'>,
  aspetto: number,
): RettangoloParete {
  const altezza = ombra.larghezzaM * aspetto;
  return {
    sinistra: ombra.centroM.u - ombra.larghezzaM / 2,
    alto: ombra.centroM.v + altezza / 2,
    larghezza: ombra.larghezzaM,
    altezza,
  };
}

/** Centro e larghezza riportati dentro la parete e dentro `LIMITI_LARGHEZZA_M`. */
export function limitaOmbra(
  ombra: Pick<ParametriOmbra, 'centroM' | 'larghezzaM'>,
  lunghezzaM: number,
  altezzaM: number,
): Pick<ParametriOmbra, 'centroM' | 'larghezzaM'> {
  const limita = (x: number, min: number, max: number) => Math.min(Math.max(x, min), max);
  return {
    centroM: { u: limita(ombra.centroM.u, 0, lunghezzaM), v: limita(ombra.centroM.v, 0, altezzaM) },
    larghezzaM: limita(ombra.larghezzaM, LIMITI_LARGHEZZA_M.min, LIMITI_LARGHEZZA_M.max),
  };
}

export interface LampadaSuParete {
  /** Piede della perpendicolare dal centro della lampadina alla parete (m). */
  u: number;
  v: number;
  /** Distanza del centro della lampadina dalla parete (m). */
  distanzaM: number;
}

export function lampadaSuParete(scena: ScenaOmbra, parete: Parete): LampadaSuParete {
  const s = sistemaParete(parete, scena.stanza.larghezzaM, scena.stanza.profonditaM);
  const [x, y, z] = scena.centroLampadaM;
  const dx = x - s.origine[0];
  const dy = y - s.origine[1];
  return {
    u: dx * s.direzione[0] + dy * s.direzione[1],
    v: z,
    distanzaM: dx * s.normale[0] + dy * s.normale[1],
  };
}

/**
 * Posizione della lampada (xM, yM) a `distanzaM` dalla parete, spostandola solo lungo la
 * perpendicolare. `spostaLampada` la riporta poi dentro la stanza.
 */
export function posizioneADistanza(
  lampada: { xM: number; yM: number },
  stanza: MisureStanza,
  parete: Parete,
  distanzaM: number,
): { xM: number; yM: number } {
  const s = sistemaParete(parete, stanza.larghezzaM, stanza.profonditaM);
  const attuale =
    (lampada.xM - s.origine[0]) * s.normale[0] + (lampada.yM - s.origine[1]) * s.normale[1];
  const delta = distanzaM - attuale;
  return { xM: lampada.xM + s.normale[0] * delta, yM: lampada.yM + s.normale[1] * delta };
}

/** Distanze possibili dalla parete: la lampada resta dentro la stanza con il suo ingombro. */
export function limitiDistanza(
  stanza: MisureStanza,
  parete: Parete,
  raggioM: number,
): { min: number; max: number } {
  const profondita =
    parete === 'frontale' || parete === 'posteriore' ? stanza.profonditaM : stanza.larghezzaM;
  const min = Math.min(raggioM, profondita / 2);
  return { min, max: Math.max(min, profondita - raggioM) };
}

// ── Parete troppo vicina o troppo lontana ───────────────────────────────────

/**
 * Scelte di progetto (non dati tecnici), motivate in docs/fisica.md, sezione 16:
 * - **vicina**: un angolo dell'immagine è visto dalla lampadina a più di 45° dalla perpendicolare
 *   alla parete. La luce che arriva su una parete cala come cos³ dell'angolo: a 45° è circa un terzo
 *   di quella davanti alla lampada, e il disegno ai bordi esce scuro e stirato.
 * - **lontana**: l'immagine usa meno di `FORI_MINIMI_IN_LARGHEZZA` fori del retino in larghezza
 *   (la parete è tanto più lontana del paralume che l'immagine occupa una fascia stretta del
 *   paralume): il disegno diventa una griglia di pochi punti.
 */
export const ANGOLO_MASSIMO_DEG = 45;
export const FORI_MINIMI_IN_LARGHEZZA = 12;

export interface DistanzaParete {
  vicina: boolean;
  lontana: boolean;
  /** Angolo massimo fra la perpendicolare e un angolo dell'immagine (gradi). */
  angoloMassimoDeg: number;
  /** Fori del retino lungo la larghezza dell'immagine; null se le distanze non ci sono. */
  foriInLarghezza: number | null;
}

export function valutaDistanza(
  lampada: LampadaSuParete,
  rettangolo: RettangoloParete,
  distanze: { paralumeMm: number | null; pareteMm: number | null },
  passoForiMm: number,
): DistanzaParete {
  let lontanoMassimo = 0;
  for (const u of [rettangolo.sinistra, rettangolo.sinistra + rettangolo.larghezza]) {
    for (const v of [rettangolo.alto, rettangolo.alto - rettangolo.altezza]) {
      lontanoMassimo = Math.max(lontanoMassimo, Math.hypot(u - lampada.u, v - lampada.v));
    }
  }
  const angoloMassimoDeg =
    lampada.distanzaM > 0 ? (Math.atan2(lontanoMassimo, lampada.distanzaM) * 180) / Math.PI : 90;
  const { paralumeMm, pareteMm } = distanze;
  const foriInLarghezza =
    paralumeMm && pareteMm && passoForiMm > 0
      ? (rettangolo.larghezza * 1000 * paralumeMm) / pareteMm / passoForiMm
      : null;
  return {
    vicina: angoloMassimoDeg > ANGOLO_MASSIMO_DEG,
    lontana: foriInLarghezza !== null && foriInLarghezza < FORI_MINIMI_IN_LARGHEZZA,
    angoloMassimoDeg,
    foriInLarghezza,
  };
}

/** Passo dei fori del retino del pattern «immagine» (mm). */
export function passoForiMm(pattern: Pattern): number {
  return risolviParametri(patternImmagine.parametri, pattern.parametri)['passoMm'] ?? 6;
}

// ── Vista notturna della parete ─────────────────────────────────────────────

/**
 * La parete vista di fronte, di notte, con la sola luce della lampada: per ogni pixel la cubemap
 * del gobo nella direzione lampadina → punto (`ombraSimulata`, sull'intera parete) per
 * cos θ / d², come la luce diretta della scena. Normalizzata al massimo (0–1) e con la correzione
 * gamma sRGB approssimata (1/2,2), per lo schermo. Senza rimbalzi.
 */
export function vistaNotturnaParete(
  mappa: MappaTrasmissione,
  scena: ScenaOmbra,
  parete: Parete,
  larghezzaPx: number,
  quoteBande?: readonly number[],
): MappaGrigi {
  const { stanza } = scena;
  const s = sistemaParete(parete, stanza.larghezzaM, stanza.profonditaM);
  const altezzaPx = Math.max(1, Math.round((larghezzaPx * stanza.altezzaM) / s.lunghezza));
  const gobo = ombraSimulata(
    mappa,
    scena,
    { parete, centroM: { u: s.lunghezza / 2, v: stanza.altezzaM / 2 }, larghezzaM: s.lunghezza },
    larghezzaPx,
    altezzaPx,
    quoteBande,
  );
  const lampada = lampadaSuParete(scena, parete);
  const valori = new Float32Array(larghezzaPx * altezzaPx);
  let massimo = 0;
  for (let y = 0; y < altezzaPx; y++) {
    const v = stanza.altezzaM - ((y + 0.5) / altezzaPx) * stanza.altezzaM;
    for (let x = 0; x < larghezzaPx; x++) {
      const u = ((x + 0.5) / larghezzaPx) * s.lunghezza;
      const d2 = (u - lampada.u) ** 2 + (v - lampada.v) ** 2 + lampada.distanzaM ** 2;
      const coseno = lampada.distanzaM > 0 ? lampada.distanzaM / Math.sqrt(d2) : 0;
      const e = ((gobo.valori[y * larghezzaPx + x] ?? 0) * coseno) / d2;
      valori[y * larghezzaPx + x] = e;
      massimo = Math.max(massimo, e);
    }
  }
  if (massimo > 0)
    for (let k = 0; k < valori.length; k++) valori[k] = ((valori[k] ?? 0) / massimo) ** (1 / 2.2);
  return { larghezza: larghezzaPx, altezza: altezzaPx, valori };
}
