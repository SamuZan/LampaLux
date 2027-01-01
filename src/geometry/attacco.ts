import type { Manifold, ManifoldToplevel } from 'manifold-3d';
import { ATTACCHI_PORTALAMPADA, DIAMETRO_TUBETTO_MM, type Filetto } from '../data/attacchi.ts';
import type { Lampadina, ModuloLed } from '../data/schemaLampadina.ts';
import {
  misureInserto,
  PARAMETRI_INSERTO,
  parametriInsertoPer,
  quotaFacciaDisco,
  quotaInserto,
  versoLuce,
  type MisureInserto,
  type VersoLuce,
} from './attaccoModulo.ts';
import {
  distanzaSorgenteDiffusore,
  misureDiffusore,
  pianoGuida,
  quoteGuida,
  solidoGuida,
  type PianoGuida,
  type SorgenteNelDiffusore,
} from './diffusore.ts';
import { chiudiPieno } from './mesh.ts';
import { risolviParametri } from './parametri.ts';
import { LARGHEZZA_LINEA_MM } from './pattern/comune.ts';
import { solidoDaMesh } from './solido.ts';
import { superficieInterna } from './spessore.ts';
import { punto, type Griglia } from './superficie.ts';
import type {
  CodiceAvviso,
  DefinizioneParametro,
  ParametriParalume,
  ValoriParametri,
} from './tipi.ts';

/**
 * Attacco del portalampada (fase 6 della pipeline): una crociera piatta sul bordo basso o alto del
 * paralume, unita alla parete.
 *
 * - E27, E14, GU10, G9: foro centrale per il tubetto filettato M10×1 (bloccato da due dadi, il
 *   portalampada si avvita sopra) oppure, per E27, E14 e G9, per la camicia filettata del
 *   portalampada stretta dalla ghiera. Diametri dei filetti da src/data/attacchi.json.
 * - Striscia LED: sulla crociera una colonna con scanalature verticali, larghe quanto la
 *   striscia, in cui incollarla; con il passacavo la colonna è cava per i fili.
 *
 * - Kit LED piatto (`MODULO_LED`): la crociera diventa un anello d'appoggio con il foro grande
 *   quanto la tasca del disco; l'inserto con il disco è una parte a sé (src/geometry/attaccoModulo.ts).
 *
 * Con l'aerazione la crociera è fatta di razze (l'aria calda sale tra una razza e l'altra),
 * senza è un disco pieno. La crociera è piatta e poggia sul piatto di stampa (posizione «basso»)
 * o ci poggia capovolgendo il paralume (posizione «alto»): non ha sbalzi.
 */

const crociera: DefinizioneParametro[] = [
  { chiave: 'spessoreCrocieraMm', predefinito: 4, min: 2, max: 10, passo: 0.5, unita: 'mm' },
  { chiave: 'razze', predefinito: 3, min: 3, max: 8, passo: 1, unita: 'numero' },
  { chiave: 'larghezzaRazzaMm', predefinito: 8, min: 4, max: 20, passo: 1, unita: 'mm' },
  { chiave: 'larghezzaAnelloMm', predefinito: 6, min: 3, max: 20, passo: 0.5, unita: 'mm' },
  { chiave: 'giocoMm', predefinito: 0.4, min: 0, max: 1.5, passo: 0.1, unita: 'mm' },
];

const larghezzeStriscia = ATTACCHI_PORTALAMPADA.strisciaLed.larghezzeMm;

const colonnaLed: DefinizioneParametro[] = [
  { chiave: 'diametroColonnaMm', predefinito: 30, min: 20, max: 80, passo: 1, unita: 'mm' },
  { chiave: 'altezzaColonnaMm', predefinito: 120, min: 20, max: 250, passo: 5, unita: 'mm' },
  { chiave: 'strisce', predefinito: 4, min: 1, max: 8, passo: 1, unita: 'numero' },
  {
    chiave: 'larghezzaStrisciaMm',
    predefinito: larghezzeStriscia[Math.floor(larghezzeStriscia.length / 2)] ?? 10,
    min: Math.min(...larghezzeStriscia),
    max: Math.max(...larghezzeStriscia),
    passo: 2,
    unita: 'mm',
  },
  { chiave: 'diametroPassacavoMm', predefinito: 8, min: 4, max: 12, passo: 0.5, unita: 'mm' },
];

export const PARAMETRI_ATTACCO = {
  portalampada: crociera,
  strisciaLed: [...crociera, ...colonnaLed],
  // L'anello d'appoggio non ha mozzo: la sua larghezza la decide l'inserto.
  modulo: [...crociera.filter((p) => p.chiave !== 'larghezzaAnelloMm'), ...PARAMETRI_INSERTO],
};

/** Profondità delle scanalature della colonna LED. */
const PROFONDITA_CANALE_MM = 1;
/** Materiale minimo tra il foro e la parete: tre linee, come per i fori del pattern. */
const MARGINE_MINIMO_MM = 3 * LARGHEZZA_LINEA_MM;

/**
 * Parametri dell'attacco. Per `MODULO_LED`, con il kit scelto, solo quelli che servono (vedi
 * `parametriInsertoPer`); senza (`undefined`), tutti.
 */
export function parametriAttacco(
  tipo: ParametriParalume['attacco']['tipo'],
  modulo?: ModuloLed | null,
): DefinizioneParametro[] {
  if (tipo === 'LED_STRIP') return PARAMETRI_ATTACCO.strisciaLed;
  if (tipo !== 'MODULO_LED') return PARAMETRI_ATTACCO.portalampada;
  if (modulo === undefined) return PARAMETRI_ATTACCO.modulo;
  const inserto = new Set(PARAMETRI_INSERTO.map((p) => p.chiave));
  return [
    ...PARAMETRI_ATTACCO.modulo.filter((p) => !inserto.has(p.chiave)),
    ...parametriInsertoPer(modulo),
  ];
}

/** Filetto che attraversa la crociera; se la ghiera non esiste per l'attacco si usa il raccordo. */
export function filettoAttacco(
  attacco: ParametriParalume['attacco'],
  avvisi: Set<CodiceAvviso>,
): Filetto | null {
  const dati = ATTACCHI_PORTALAMPADA.attacchi.find((a) => a.id === attacco.tipo);
  if (!dati) return null;
  if (attacco.fissaggio === 'ghiera') {
    if (dati.ghiera) return dati.ghiera;
    avvisi.add('fissaggio_non_disponibile');
  }
  return dati.raccordo;
}

/**
 * Raggio orizzontale minimo della superficie tra due quote: anelli compresi tra le quote e, sulle
 * due quote, raggio interpolato tra gli anelli vicini (con un profilo lineare ci sono solo
 * l'anello in basso e quello in alto). Fuori dall'altezza vale l'anello più vicino.
 */
export function raggioMinimo(griglia: Griglia, zDa: number, zA: number): number {
  const quota = (i: number) => punto(griglia, i, 0).z;
  const raggio = (i: number, j: number) => {
    const p = punto(griglia, i, j);
    return Math.hypot(p.x, p.y);
  };
  /** Raggio della colonna j alla quota z (anelli in ordine dal basso). */
  const raggioA = (j: number, z: number) => {
    const ultimo = griglia.anelli - 1;
    if (z <= quota(0)) return raggio(0, j);
    if (z >= quota(ultimo)) return raggio(ultimo, j);
    let i = 0;
    while (i < ultimo - 1 && quota(i + 1) < z) i++;
    const t = (z - quota(i)) / (quota(i + 1) - quota(i) || 1);
    return raggio(i, j) + (raggio(i + 1, j) - raggio(i, j)) * t;
  };
  let minimo = Infinity;
  for (let j = 0; j < griglia.segmenti; j++) {
    minimo = Math.min(minimo, raggioA(j, zDa), raggioA(j, zA));
  }
  for (let i = 0; i < griglia.anelli; i++) {
    const z = quota(i);
    if (z < zDa || z > zA) continue;
    for (let j = 0; j < griglia.segmenti; j++) minimo = Math.min(minimo, raggio(i, j));
  }
  return minimo;
}

/** Misure della crociera già controllate: servono al solido e alla parete fisica della luce. */
export interface PianoCrociera {
  posizione: ParametriParalume['attacco']['posizione'];
  spessoreMm: number;
  /** Raggio del foro centrale (filetto o passacavo); 0 se non c'è. */
  raggioForoMm: number;
  /** Raggio del mozzo, o della colonna della striscia LED. */
  raggioCentroMm: number;
  /** Con l'aerazione: mozzo e razze; senza: disco pieno. */
  aerazione: boolean;
  razze: number;
  larghezzaRazzaMm: number;
  /** Lunghezza delle razze prima del taglio a metà parete. */
  raggioFuoriMm: number;
  led: boolean;
  altezzaColonnaMm: number;
  giocoMm: number;
  valori: ValoriParametri;
  /** Kit LED piatto: misure dell'inserto che appoggia sull'anello; null per gli altri attacchi. */
  inserto: MisureInserto | null;
  /**
   * Guida del diffusore (src/geometry/diffusore.ts); null se il diffusore è spento o la guida
   * non si può fare (la pipeline dà `diffusore_senza_guida`).
   */
  guida: PianoGuida | null;
}

/**
 * Misure della crociera, oppure null (attacco non integrato o che non entra, con l'avviso).
 * `modulo`: il kit LED della lampadina scelta, che serve solo all'attacco `MODULO_LED`.
 */
export function pianoCrociera(
  parametri: ParametriParalume,
  esterna: Griglia,
  avvisi: Set<CodiceAvviso>,
  modulo: ModuloLed | null = null,
): PianoCrociera | null {
  const { attacco, altezzaMm, diametroMm, parete } = parametri;
  if (!attacco.integrato) return null;

  const v: ValoriParametri = risolviParametri(parametriAttacco(attacco.tipo), attacco.parametri);
  const spessoreCrociera = Math.min(v['spessoreCrocieraMm'] ?? 4, altezzaMm);
  const gioco = v['giocoMm'] ?? 0;
  const led = attacco.tipo === 'LED_STRIP';

  // Foro centrale: filetto del portalampada, passaggio dei fili della striscia oppure, per il kit
  // LED, foro dell'anello d'appoggio grande quanto la tasca del disco.
  let raggioForo: number;
  let raggioCentro: number;
  let inserto: MisureInserto | null = null;
  if (attacco.tipo === 'MODULO_LED') {
    if (!modulo) {
      avvisi.add('modulo_mancante');
      return null;
    }
    inserto = misureInserto(attacco, modulo, v, DIAMETRO_TUBETTO_MM);
    raggioForo = inserto.raggioTasca;
    raggioCentro = inserto.raggioInserto;
  } else if (led) {
    raggioForo = attacco.passacavo ? ((v['diametroPassacavoMm'] ?? 8) + gioco) / 2 : 0;
    raggioCentro = (v['diametroColonnaMm'] ?? 30) / 2;
  } else {
    const filetto = filettoAttacco(attacco, avvisi);
    if (!filetto) return null;
    raggioForo = (filetto.diametroMm + gioco) / 2;
    raggioCentro = raggioForo + (v['larghezzaAnelloMm'] ?? 6);
  }

  // Deve restare materiale tra il foro (o la colonna) e la superficie interna della parete,
  // per tutta l'altezza della crociera e della colonna.
  const altezzaColonna = led
    ? Math.min(v['altezzaColonnaMm'] ?? 120, altezzaMm - spessoreCrociera)
    : 0;
  const ingombroZ = spessoreCrociera + altezzaColonna + (inserto?.altezza ?? 0);
  const [zDa, zA] =
    attacco.posizione === 'basso' ? [0, ingombroZ] : [altezzaMm - ingombroZ, altezzaMm];
  const raggioInterno = raggioMinimo(esterna, zDa, zA) - parete.spessoreMm;
  if (inserto) {
    // L'inserto (disco + gioco + parete della tasca, almeno 3 linee) deve entrare con il gioco;
    // con l'aerazione serve anche aria tra l'inserto e la parete, che sale tra le razze.
    if (inserto.raggioInserto + gioco > raggioInterno) {
      avvisi.add('attacco_non_entra');
      return null;
    }
    if (attacco.aerazione && inserto.raggioInserto + inserto.spazioAria > raggioInterno) {
      avvisi.add('aerazione_stretta');
    }
  } else {
    const ingombro = led ? raggioCentro : raggioForo;
    if (ingombro + MARGINE_MINIMO_MM >= raggioInterno) {
      avvisi.add('attacco_non_entra');
      return null;
    }
  }

  // Guida del diffusore intorno a ciò che occupa il centro, dal lato interno del paralume.
  // Le quote della guida sono dal piatto: con l'attacco in alto vanno lette dal bordo alto.
  const dalPiatto = (z: number) => (attacco.posizione === 'basso' ? z : altezzaMm - z);
  const guida = pianoGuida(
    parametri.diffusore,
    {
      spessoreCrociera,
      raggioOccupato: inserto ? inserto.raggioInserto + gioco : raggioCentro,
      raggioLibero: (daZ, aZ) => {
        const [z1, z2] = [dalPiatto(daZ), dalPiatto(aZ)].sort((a, b) => a - b);
        return raggioMinimo(esterna, z1 ?? 0, z2 ?? 0) - parete.spessoreMm;
      },
      altezzaParalume: altezzaMm,
      luceVersoInterno:
        !inserto || inserto.luce === (attacco.posizione === 'basso' ? 'alto' : 'basso'),
    },
    avvisi,
  );
  return {
    posizione: attacco.posizione,
    spessoreMm: spessoreCrociera,
    raggioForoMm: raggioForo,
    raggioCentroMm: raggioCentro,
    aerazione: attacco.aerazione,
    razze: Math.round(v['razze'] ?? 3),
    larghezzaRazzaMm: v['larghezzaRazzaMm'] ?? 8,
    raggioFuoriMm: diametroMm / 2 + 1,
    led,
    altezzaColonnaMm: altezzaColonna,
    giocoMm: gioco,
    valori: v,
    inserto,
    guida,
  };
}

/** Kit LED piatto nel paralume montato: faccia che emette e verso della luce (compito 9.1c). */
export interface SorgentePiatta {
  /** Quota del centro della faccia che emette, dal fondo del paralume (mm), sull'asse. */
  quotaMm: number;
  verso: VersoLuce;
  /** Diametro del disco (mm): la sorgente estesa delle ombre. */
  diametroMm: number;
}

/**
 * Dove sta e verso dove emette il disco del kit LED (`modulo` della lampadina scelta). Con
 * l'attacco `MODULO_LED` integrato: centro della faccia libera del disco nell'inserto, con le
 * stesse misure della geometria (`misureInserto`, `quotaInserto`). Con un altro attacco (kit
 * montato in modo che Lampalux non disegna): a metà altezza, verso l'interno del paralume.
 * Non controlla se l'inserto entra: quello è un avviso della geometria.
 */
export function sorgenteModulo(
  paralume: Pick<ParametriParalume, 'attacco' | 'altezzaMm'>,
  modulo: ModuloLed,
): SorgentePiatta {
  const { attacco, altezzaMm } = paralume;
  const diametroMm = modulo.discoMm.d;
  if (attacco.tipo !== 'MODULO_LED' || !attacco.integrato)
    return { quotaMm: altezzaMm / 2, verso: versoLuce(attacco), diametroMm };
  const v = risolviParametri(parametriAttacco(attacco.tipo), attacco.parametri);
  const spessoreAnello = Math.min(v['spessoreCrocieraMm'] ?? 4, altezzaMm);
  const m = misureInserto(attacco, modulo, v, DIAMETRO_TUBETTO_MM);
  const zInserto = quotaInserto(attacco.posizione, spessoreAnello, altezzaMm, m);
  return { quotaMm: quotaFacciaDisco(zInserto, m), verso: m.luce, diametroMm };
}

/** Parti del paralume da cui dipende dove il portalampada tiene la lampadina. */
export type ParalumeLampadina = Pick<
  ParametriParalume,
  'attacco' | 'altezzaMm' | 'modello' | 'parete'
>;

/** Mozzo della crociera su cui sta il portalampada (mm); null se la crociera non c'è. */
export function mozzoPortalampada({ attacco, altezzaMm, modello, parete }: ParalumeLampadina) {
  if (modello || !attacco.integrato || parete.modalita === 'vase_mode') return null;
  const filetto = filettoAttacco(attacco, new Set());
  if (!filetto) return null;
  const v = risolviParametri(parametriAttacco(attacco.tipo), attacco.parametri);
  return {
    raggio: (filetto.diametroMm + (v['giocoMm'] ?? 0)) / 2 + (v['larghezzaAnelloMm'] ?? 6),
    spessore: Math.min(v['spessoreCrocieraMm'] ?? 4, altezzaMm),
  };
}

/**
 * Portalampada tipico che sta sulla crociera; null se non se ne conoscono le misure o se è stretto
 * dalla ghiera (attraversa la crociera).
 */
export function corpoPortalampada(attacco: ParametriParalume['attacco']) {
  if (attacco.fissaggio === 'ghiera') return null;
  return ATTACCHI_PORTALAMPADA.attacchi.find((a) => a.id === attacco.tipo)?.corpo ?? null;
}

/**
 * Di quanto il centro della lampadina sta sopra (+) o sotto (−) la metà del paralume (mm). Si
 * monta al centro, con un tubetto lungo quanto serve; se è troppo lunga per starci con il
 * portalampada, la porta via dalla crociera il portalampada appoggiato. 0 quando non si può dire.
 */
export function spostamentoLampadinaMm(
  paralume: ParalumeLampadina,
  altezzaLampadinaMm: number | null | undefined,
): number {
  const mozzo = mozzoPortalampada(paralume);
  const corpo = corpoPortalampada(paralume.attacco);
  if (!mozzo || !corpo || altezzaLampadinaMm == null) return 0;
  const altezzaCorpo = corpo.altezzeMm.reduce((somma, h) => somma + h, 0);
  const piede = mozzo.spessore + altezzaCorpo - corpo.innestoMm;
  const manca = Math.max(0, piede - (paralume.altezzaMm - altezzaLampadinaMm) / 2);
  return paralume.attacco.posizione === 'basso' ? manca : 0 - manca;
}

/**
 * Quota della sorgente di luce dal fondo del paralume (mm), sull'asse: la faccia del disco per un
 * kit LED piatto, altrimenti il centro della lampadina dove la tiene il portalampada. È l'unica
 * regola: la usano scena, gobo, lux, ombre e spazio libero.
 */
export function quotaSorgenteMm(
  paralume: ParalumeLampadina,
  lampadina: Pick<Lampadina, 'sizeMm' | 'modulo'> | null,
): number {
  if (lampadina?.modulo) return sorgenteModulo(paralume, lampadina.modulo).quotaMm;
  return paralume.altezzaMm / 2 + spostamentoLampadinaMm(paralume, lampadina?.sizeMm?.h);
}

/** Misure dichiarate della lampadina che servono al diffusore (`sizeMm` del database). */
export interface IngombroLampadina {
  d: number;
  h: number;
}

/**
 * Distanza tra la sorgente e il diffusore montato (mm), con la stessa regola della distanza
 * lampadina–parete dello step 2: `vicino` se è sotto `attacco.distanzaMinimaMm` (avviso
 * `diffusore_vicino_lampadina`, da mostrare nell'interfaccia). La sorgente è la lampadina
 * (cilindro di `ingombro` dove la tiene il portalampada, come la scena), la colonna della
 * striscia LED o la faccia del kit LED piatto (`modulo`). Non controlla se la guida si può fare:
 * quello è l'avviso `diffusore_senza_guida` della geometria. null se il diffusore è spento o se
 * della lampadina non si conoscono le misure.
 */
export function distanzaLampadinaDiffusore(
  paralume: ParalumeLampadina & Pick<ParametriParalume, 'diffusore'>,
  ingombro: IngombroLampadina | null,
  modulo: ModuloLed | null,
): { distanzaMm: number; vicino: boolean } | null {
  const { attacco, altezzaMm, diffusore } = paralume;
  if (!diffusore.attivo) return null;
  const v = risolviParametri(parametriAttacco(attacco.tipo), attacco.parametri);
  const spessore = Math.min(v['spessoreCrocieraMm'] ?? 4, altezzaMm);
  const dalPiatto = (z: number) => (attacco.posizione === 'basso' ? z : altezzaMm - z);
  let sorgente: SorgenteNelDiffusore;
  if (modulo) {
    const faccia = sorgenteModulo(paralume, modulo);
    sorgente = { tipo: 'faccia', raggio: faccia.diametroMm / 2, quota: dalPiatto(faccia.quotaMm) };
  } else if (attacco.tipo === 'LED_STRIP') {
    const colonna = Math.min(v['altezzaColonnaMm'] ?? 120, altezzaMm - spessore);
    sorgente = {
      tipo: 'volume',
      raggio: (v['diametroColonnaMm'] ?? 30) / 2,
      da: spessore,
      a: spessore + colonna,
    };
  } else if (ingombro) {
    const centro = dalPiatto(altezzaMm / 2 + spostamentoLampadinaMm(paralume, ingombro.h));
    sorgente = {
      tipo: 'volume',
      raggio: ingombro.d / 2,
      da: centro - ingombro.h / 2,
      a: centro + ingombro.h / 2,
    };
  } else {
    return null;
  }
  const m = misureDiffusore(diffusore);
  const distanzaMm = distanzaSorgenteDiffusore(m, quoteGuida(m, spessore).bordo, sorgente);
  return { distanzaMm, vicino: distanzaMm < attacco.distanzaMinimaMm };
}

/**
 * Solido dell'attacco da unire al paralume, dalle misure di `pianoCrociera`. Ogni oggetto WASM
 * creato finisce in `oggetti`, che libera il chiamante.
 */
export function solidoAttacco(
  wasm: ManifoldToplevel,
  piano: PianoCrociera,
  parametri: ParametriParalume,
  esterna: Griglia,
  segmenti: number,
  oggetti: { delete(): void }[],
): Manifold {
  const { altezzaMm, parete } = parametri;
  const v = piano.valori;
  const { led, spessoreMm: spessoreCrociera, giocoMm: gioco } = piano;
  const { raggioForoMm: raggioForo, raggioCentroMm: raggioCentro } = piano;
  const altezzaColonna = piano.altezzaColonnaMm;

  const tieni = <T extends { delete(): void }>(m: T): T => {
    oggetti.push(m);
    return m;
  };

  // Crociera in coordinate locali: da z = 0 a z = spessore, poi spostata in posizione.
  const raggioFuori = piano.raggioFuoriMm;
  let disco: Manifold;
  if (piano.aerazione) {
    const n = piano.razze;
    const larghezza = piano.larghezzaRazzaMm;
    const parti = [
      tieni(wasm.Manifold.cylinder(spessoreCrociera, raggioCentro, raggioCentro, segmenti)),
    ];
    for (let k = 0; k < n; k++) {
      parti.push(
        tieni(
          tieni(
            tieni(wasm.Manifold.cube([raggioFuori, larghezza, spessoreCrociera])).translate([
              0,
              -larghezza / 2,
              0,
            ]),
          ).rotate([0, 0, (360 * k) / n]),
        ),
      );
    }
    disco = tieni(wasm.Manifold.union(parti));
  } else {
    disco = tieni(wasm.Manifold.cylinder(spessoreCrociera, raggioFuori, raggioFuori, segmenti));
  }

  // La crociera finisce a metà parete: si lega al paralume senza uscire dalla superficie esterna.
  const meta = superficieInterna(esterna, parete.spessoreMm / 2, new Set());
  const zCrociera = piano.posizione === 'basso' ? 0 : altezzaMm - spessoreCrociera;
  const pieno = tieni(solidoDaMesh(wasm, chiudiPieno(meta)));
  const limite = tieni(pieno.translate([0, 0, -zCrociera]));
  let solido = tieni(disco.intersect(limite));

  // Striscia LED: colonna verso l'interno del paralume, con le scanalature per le strisce.
  let zMin = -1;
  let zMax = spessoreCrociera + 1;
  if (led) {
    const altezza = altezzaColonna;
    const z0 = piano.posizione === 'basso' ? spessoreCrociera : -altezza;
    let colonna = tieni(
      tieni(wasm.Manifold.cylinder(altezza, raggioCentro, raggioCentro, segmenti)).translate([
        0,
        0,
        z0,
      ]),
    );
    const n = Math.round(v['strisce'] ?? 4);
    const larghezza = (v['larghezzaStrisciaMm'] ?? 10) + gioco;
    const canali = [];
    for (let k = 0; k < n; k++) {
      canali.push(
        tieni(
          tieni(
            tieni(wasm.Manifold.cube([2 * PROFONDITA_CANALE_MM, larghezza, altezza + 2])).translate(
              [raggioCentro - PROFONDITA_CANALE_MM, -larghezza / 2, z0 - 1],
            ),
          ).rotate([0, 0, (360 * k) / n]),
        ),
      );
    }
    if (canali.length > 0) colonna = tieni(colonna.subtract(tieni(wasm.Manifold.union(canali))));
    solido = tieni(solido.add(colonna));
    zMin = Math.min(zMin, z0 - 1);
    zMax = Math.max(zMax, z0 + altezza + 1);
  }

  if (piano.guida) {
    // La guida è costruita dal piatto verso l'interno: con l'attacco in alto si capovolge.
    const guida = solidoGuida(wasm, piano.guida, spessoreCrociera, segmenti, tieni);
    solido = tieni(
      solido.add(
        piano.posizione === 'basso'
          ? guida
          : tieni(tieni(guida.rotate([180, 0, 0])).translate([0, 0, spessoreCrociera])),
      ),
    );
  }

  if (raggioForo > 0) {
    const foro = tieni(
      tieni(wasm.Manifold.cylinder(zMax - zMin, raggioForo, raggioForo, segmenti)).translate([
        0,
        0,
        zMin,
      ]),
    );
    solido = tieni(solido.subtract(foro));
  }
  return tieni(solido.translate([0, 0, zCrociera]));
}
