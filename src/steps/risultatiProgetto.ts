import {
  FILAMENTI,
  riflettanzaPerCalcolo,
  tdPerCalcolo,
  type Filamento,
} from '../data/filamenti.ts';
import { LAMPADINE } from '../data/lampadine.ts';
import type { Lampadina } from '../data/schemaLampadina.ts';
import { lampadinaScelta } from '../render/luceLampadina.ts';
import { lampadinaInUso } from '../store/alimentazione.ts';
import { LARGHEZZA_LINEA_MM } from '../geometry/pattern/comune.ts';
import {
  sorgenteModulo,
  spostamentoLampadinaMm,
  type SorgentePiatta,
} from '../geometry/attacco.ts';
import type { VersoLuce } from '../geometry/attaccoModulo.ts';
import type { PareteFisica } from '../geometry/tipi.ts';
import { spettroLampadina } from '../physics/colore.ts';
import { INDICE_RIFRAZIONE_PLA } from '../physics/constants.ts';
import {
  capovolgiDistribuzione,
  distribuzioneDaFascio,
  distribuzioneDaFotometria,
  distribuzioneIsotropa,
  distribuzioneLambertiana,
  type Distribuzione,
  type Vec3,
} from '../physics/distribuzione.ts';
import { alphaDaTd } from '../physics/filamento.ts';
import {
  areaTriangolo,
  simulaParalume,
  type MaterialeParete,
  type RisultatoParalume,
  type SorgenteParalume,
  type TriangoloParalume,
} from '../physics/paralume.ts';
import type { DatiParalume } from '../store/esitoGeometria.ts';
import { cctEffettiva, hsvInRgb, lumenStimati, regolazioni } from '../store/luce.ts';
import type { Progetto } from '../store/schema.ts';

/**
 * Dati del pannello dei risultati (step 6): luce in uscita dal paralume, colore, luminanza,
 * consumo e costo dell'energia, grammi e costo del filamento. Solo calcoli: i testi sono in
 * it.json → `risultati`. Come termicoProgetto.ts, unisce progetto, database e fisica.
 */

export type MotivoSenzaLuce =
  | 'lampadina'
  | 'spenta'
  | 'materiale'
  | 'senza_td'
  | 'senza_td_diffusore'
  | 'geometria'
  | 'modello_importato';

export type RisultatoLuce =
  { ok: true; paralume: RisultatoParalume } | { ok: false; motivo: MotivoSenzaLuce };

export interface Energia {
  /** Potenza elettrica dichiarata alla massima intensità (W). */
  wattDichiarati: number;
  kwhAnno: number;
  /** null se il prezzo dell'energia non è impostato. */
  costoAnnoEuro: number | null;
}

export interface Filo {
  densitaGcm3: number;
  /** Fonti della densità (filamento del database o filamento base del materiale calibrato). */
  sourceIds: readonly string[];
  /** In vase mode: parete di una linea sulla superficie laterale, senza il fondo. */
  vaseMode: boolean;
  grammiParalume: number | null;
  /** Base, zoccolo e stelo pieni al 100%: il valore vero dipende dal riempimento dello slicer. */
  grammiSupportoMassimi: number | null;
  costoParalumeEuro: number | null;
  costoSupportoMassimoEuro: number | null;
  /**
   * Con le zone colore: grammi e costo del paralume per ogni filamento diverso, dal basso; null con
   * un solo filamento. Il volume di ogni fascia è la parte del volume del paralume che le spetta
   * secondo la parete fisica (area × spessore, o area × linea in vase mode).
   */
  perFilamento: FiloFilamento[] | null;
}

export interface FiloFilamento {
  filamentId: string;
  /** null se il filamento non dichiara la densità. */
  densitaGcm3: number | null;
  sourceIds: readonly string[];
  grammi: number | null;
  costoEuro: number | null;
}

export interface Risultati {
  lampadina: Lampadina | null;
  /** Lumen emessi dalla lampadina con le regolazioni dello step 3. */
  flussoEmessoLm: number | null;
  luce: RisultatoLuce;
  energia: Energia | null;
  /** null se manca il materiale o la sua densità. */
  filamento: Filo | null;
}

const n = INDICE_RIFRAZIONE_PLA;
const GIORNI_ANNO = 365;

/** Quota più bassa e più alta della parete fisica (mm). */
export function quoteParete(parete: PareteFisica): { zMin: number; zMax: number } {
  let zMin = Infinity;
  let zMax = -Infinity;
  for (let k = 2; k < parete.posizioni.length; k += 3) {
    const z = parete.posizioni[k] ?? 0;
    zMin = Math.min(zMin, z);
    zMax = Math.max(zMax, z);
  }
  return { zMin, zMax };
}

/**
 * Triangoli della parete fisica del worker (src/geometry/pareteFisica.ts): fori aperti, spessore
 * di ogni triangolo, materiale dalla quota relativa del baricentro (zone colore).
 */
export function triangoliParete(
  parete: PareteFisica,
  materialeDi: (zRelativa: number) => number,
): TriangoloParalume[] {
  const { posizioni, spessoriMm, aperti } = parete;
  const { zMin, zMax } = quoteParete(parete);
  const altezza = zMax - zMin;
  const v = (k: number): Vec3 => [posizioni[k] ?? 0, posizioni[k + 1] ?? 0, posizioni[k + 2] ?? 0];
  const triangoli: TriangoloParalume[] = [];
  for (let t = 0; t < aperti.length; t++) {
    const [a, b, c] = [v(t * 9), v(t * 9 + 3), v(t * 9 + 6)];
    const zMedia = (a[2] + b[2] + c[2]) / 3;
    triangoli.push({
      a,
      b,
      c,
      aperto: aperti[t] === 1,
      spessoreMm: spessoriMm[t] ?? 0,
      materiale: materialeDi(altezza > 0 ? (zMedia - zMin) / altezza : 0),
    });
  }
  return triangoli;
}

/** Indice della fascia che contiene la quota relativa `z` (0–1); la cima (1) è dell'ultima. */
export function indiceZona(zone: readonly { da: number; a: number }[], z: number): number {
  const k = zone.findIndex((zona) => z >= zona.da && z < zona.a);
  if (k >= 0) return k;
  const ultima = zone[zone.length - 1];
  return ultima && z >= ultima.a ? zone.length - 1 : -1;
}

/** Materiale scelto per id: filamento del database o materiale calibrato. */
export function trovaMateriale(
  id: string,
  m: Progetto['materiale'],
  database: readonly Filamento[],
): { fisica: MaterialeParete | null; base: Filamento | null } | null {
  const personale = m.personalizzati.find((p) => p.id === id);
  if (personale) {
    return {
      fisica: {
        indiceRifrazione: n,
        alphaPerMm: personale.alphaPerMm,
        riflettanzaInfinita: personale.riflettanzaInfinita,
      },
      base: database.find((f) => f.id === personale.filamentoBaseId) ?? null,
    };
  }
  const f = database.find((x) => x.id === id);
  if (!f) return null;
  const td = tdPerCalcolo(f, database);
  const rInf = riflettanzaPerCalcolo(f);
  return {
    fisica: td
      ? {
          indiceRifrazione: n,
          alphaPerMm: alphaDaTd(td.tdMm, f.hex, n, rInf),
          riflettanzaInfinita: rInf,
        }
      : null,
    base: f,
  };
}

/** Ingressi del calcolo della luce: sorgente, parete a triangoli e materiali. */
export type IngressoLuce =
  | {
      ok: true;
      sorgente: SorgenteParalume;
      triangoli: TriangoloParalume[];
      materiali: MaterialeParete[];
      /**
       * Diffusore montato (secondo strato, compito 9.2b): triangoli con il materiale in fondo a
       * `materiali`; vuoto senza diffusore.
       */
      diffusore: TriangoloParalume[];
    }
  | { ok: false; motivo: MotivoSenzaLuce };

/** Le parti del progetto che servono al calcolo della luce del paralume. */
export interface ProgettoLuce {
  lampadina: Progetto['lampadina'];
  materiale: Progetto['materiale'];
  /** true se il paralume è un modello importato (la parete fisica non c'è). */
  modelloImportato: boolean;
  posizioneAttacco: Progetto['paralume']['attacco']['posizione'];
  /**
   * Kit LED piatto (compito 9.1c): faccia che emette nell'inserto, verso e diametro del disco;
   * null per le lampadine.
   */
  modulo: SorgentePiatta | null;
  /** Di quanto il portalampada sposta la lampadina dal centro (`spostamentoLampadinaMm`). */
  spostaLampadinaMm: number;
  /**
   * Filamento (o materiale calibrato) del diffusore, compito 9.2b; null o assente = quello del
   * paralume. Conta solo se la geometria ha il diffusore montato (`DatiParalume.pareteDiffusore`).
   */
  filamentoDiffusore?: string | null;
}

/** Materiali della parete: 0 quello principale, poi uno per zona colore, o il motivo per cui manca. */
export function materialiParete(
  m: Progetto['materiale'],
  database: readonly Filamento[] = FILAMENTI,
): MaterialeParete[] | MotivoSenzaLuce {
  if (m.filamentId === null) return 'materiale';
  const materiali: MaterialeParete[] = [];
  for (const id of [m.filamentId, ...m.zone.map((z) => z.filamentId)]) {
    const trovato = trovaMateriale(id, m, database);
    if (!trovato) return 'materiale';
    if (!trovato.fisica) return 'senza_td';
    materiali.push(trovato.fisica);
  }
  return materiali;
}

/**
 * Perché la luce del paralume non si può calcolare, o null se si può: gli stessi controlli di
 * `ingressoLuce`, senza preparare i triangoli (src/render/useGoboParalume.ts lo usa prima di
 * mandare il calcolo al worker).
 */
export function motivoSenzaLuce(
  p: ProgettoLuce,
  lampadina: Lampadina | null,
  dati: DatiParalume | null,
  database: readonly Filamento[] = FILAMENTI,
): MotivoSenzaLuce | null {
  if (!lampadina) return 'lampadina';
  if (!p.lampadina.acceso) return 'spenta';
  if (p.materiale.filamentId === null) return 'materiale';
  if (p.modelloImportato) return 'modello_importato';
  if (!dati) return 'geometria';
  if (!dati.pareteFisica) return 'modello_importato';
  const materiali = materialiParete(p.materiale, database);
  if (typeof materiali === 'string') return materiali;
  const diffusore = materialeDiffusore(p, dati, database);
  return typeof diffusore === 'string' ? diffusore : null;
}

/**
 * Materiale del diffusore montato (compito 9.2b): il suo filamento o, se non è scelto, quello del
 * paralume; null se la geometria non ha il diffusore; il motivo se manca o non ha il TD
 * (`senza_td_diffusore`, compito 9.2c).
 */
export function materialeDiffusore(
  p: Pick<ProgettoLuce, 'materiale' | 'filamentoDiffusore'>,
  dati: DatiParalume | null,
  database: readonly Filamento[] = FILAMENTI,
): MaterialeParete | MotivoSenzaLuce | null {
  if (!dati?.pareteDiffusore) return null;
  const id = p.filamentoDiffusore ?? p.materiale.filamentId;
  if (id === null) return 'materiale';
  const trovato = trovaMateriale(id, p.materiale, database);
  if (!trovato) return 'materiale';
  // Il motivo dice di quale filamento si tratta: i traslucidi del database non hanno il TD.
  return trovato.fisica ?? 'senza_td_diffusore';
}

/** Parete del paralume pronta per la fisica: triangoli, materiali e centro della lampadina (mm). */
export type PareteLuce =
  | { ok: true; triangoli: TriangoloParalume[]; materiali: MaterialeParete[]; centroMm: Vec3 }
  | { ok: false; motivo: MotivoSenzaLuce };

/**
 * Triangoli e materiali della parete fisica, senza controllare la lampadina: li usa anche l'ombra
 * del paralume al sole (compito 6.1a), che c'è anche a lampada spenta. Il centro è quello della
 * lampadina: sull'asse, a metà altezza della parete (come nell'anteprima).
 */
export function pareteLuce(
  p: Pick<ProgettoLuce, 'materiale' | 'modelloImportato'>,
  dati: DatiParalume | null,
  database: readonly Filamento[] = FILAMENTI,
): PareteLuce {
  if (p.materiale.filamentId === null) return { ok: false, motivo: 'materiale' };
  if (p.modelloImportato) return { ok: false, motivo: 'modello_importato' };
  if (!dati) return { ok: false, motivo: 'geometria' };
  if (!dati.pareteFisica) return { ok: false, motivo: 'modello_importato' };
  const materiali = materialiParete(p.materiale, database);
  if (typeof materiali === 'string') return { ok: false, motivo: materiali };
  const materialeDi = (z: number) => indiceZona(p.materiale.zone, z) + 1;
  const { zMin, zMax } = quoteParete(dati.pareteFisica);
  return {
    ok: true,
    triangoli: triangoliParete(dati.pareteFisica, materialeDi),
    materiali,
    centroMm: [0, 0, (zMin + zMax) / 2],
  };
}

/**
 * Come la lampadina distribuisce la luce, con l'asse in coordinate della lampada (z in alto): dal
 * file IES/LDT della lampadina dell'utente, se c'è, altrimenti dall'angolo del fascio. Lampadina
 * sull'asse, dove la tiene il portalampada (come nell'anteprima): con l'attacco in basso guarda in alto, con
 * l'attacco in alto guarda in basso. Kit LED piatto (compito 9.1c): emette da una faccia sola,
 * verso `versoModulo` (predefinito: verso l'interno del paralume), con la legge del coseno tagliata
 * al fascio dichiarato; il file IES/LDT, misurato con la faccia verso il basso, si capovolge se la
 * faccia guarda in alto. Usata anche dal rendering realistico (src/render/realistica).
 */
export function distribuzioneLampadina(
  lampadina: Lampadina,
  posizioneAttacco: ProgettoLuce['posizioneAttacco'],
  versoModulo?: VersoLuce,
): { distribuzione: Distribuzione; asse: Vec3 } {
  const fotometria = 'fotometria' in lampadina ? lampadina.fotometria : null;
  if (lampadina.base === 'MODULO_LED') {
    const verso = versoModulo ?? (posizioneAttacco === 'alto' ? 'basso' : 'alto');
    const asse: Vec3 = verso === 'alto' ? [0, 0, 1] : [0, 0, -1];
    if (!fotometria)
      return { distribuzione: distribuzioneLambertiana(lampadina.beamAngleDeg, asse), asse };
    const daFile = distribuzioneDaFotometria(fotometria.dati);
    return { distribuzione: verso === 'alto' ? capovolgiDistribuzione(daFile) : daFile, asse };
  }
  const asse: Vec3 = posizioneAttacco === 'alto' ? [0, 0, -1] : [0, 0, 1];
  const distribuzione = fotometria
    ? distribuzioneDaFotometria(fotometria.dati)
    : lampadina.beamAngleDeg === null
      ? distribuzioneIsotropa
      : distribuzioneDaFascio(lampadina.beamAngleDeg, asse);
  return { distribuzione, asse };
}

/**
 * Prepara il calcolo della luce del paralume dal progetto: usato dal pannello dei risultati e dalla
 * cubemap del gobo della stanza (src/render/mappaParalume.worker.ts).
 */
export function ingressoLuce(
  p: ProgettoLuce,
  lampadina: Lampadina | null,
  dati: DatiParalume | null,
  database: readonly Filamento[] = FILAMENTI,
): IngressoLuce {
  const motivo = motivoSenzaLuce(p, lampadina, dati, database);
  if (motivo) return { ok: false, motivo };
  const parete = pareteLuce(p, dati, database);
  if (!lampadina || !parete.ok)
    return { ok: false, motivo: parete.ok ? 'geometria' : parete.motivo };
  const { triangoli } = parete;
  const materiali = [...parete.materiali];
  // Secondo strato: il diffusore, con il suo materiale in fondo all'elenco.
  const materialeD = materialeDiffusore(p, dati, database);
  const diffusore: TriangoloParalume[] = [];
  if (materialeD && typeof materialeD !== 'string' && dati?.pareteDiffusore) {
    diffusore.push(...triangoliParete(dati.pareteDiffusore, () => materiali.length));
    materiali.push(materialeD);
  }
  // La luce parte dalla faccia del disco (kit LED piatto) o da dove il portalampada tiene la
  // lampadina: di solito al centro del paralume.
  const [cx, cy, cz] = parete.centroMm;
  const posizioneMm: Vec3 = p.modulo
    ? [0, 0, p.modulo.quotaMm]
    : [cx, cy, cz + p.spostaLampadinaMm];

  const r = regolazioni(lampadina.control);
  const spettro = spettroLampadina({
    cctK: cctEffettiva(lampadina, p.lampadina),
    coloreRgb: r.colore ? hsvInRgb(p.lampadina.colore) : null,
    bianco: r.bianco ? p.lampadina.bianco : 0,
  });
  const { distribuzione } = distribuzioneLampadina(lampadina, p.posizioneAttacco, p.modulo?.verso);

  return {
    ok: true,
    sorgente: {
      flussoLm: lumenStimati(lampadina, p.lampadina),
      spettro,
      posizioneMm,
      distribuzione,
    },
    triangoli,
    materiali,
    diffusore,
  };
}

/** Parte del progetto da cui dipende la luce del paralume. */
export function progettoLuce(
  p: Pick<Progetto, 'lampadina' | 'materiale' | 'paralume'>,
): ProgettoLuce {
  return {
    lampadina: p.lampadina,
    materiale: p.materiale,
    modelloImportato: p.paralume.modello !== null,
    posizioneAttacco: p.paralume.attacco.posizione,
    modulo: sorgentePiatta(p),
    spostaLampadinaMm: spostamentoLampadinaMm(p.paralume, lampadinaScelta(p.lampadina)?.sizeMm?.h),
    filamentoDiffusore: p.paralume.diffusore.filamentoId,
  };
}

/** Faccia che emette del kit LED piatto scelto (compito 9.1c), o null per le altre lampadine. */
export function sorgentePiatta(
  p: {
    lampadina: Progetto['lampadina'];
    paralume: Pick<Progetto['paralume'], 'attacco' | 'altezzaMm'>;
  },
  database: readonly Lampadina[] = LAMPADINE,
): SorgentePiatta | null {
  const modulo = lampadinaScelta(p.lampadina, database)?.modulo ?? null;
  return modulo ? sorgenteModulo(p.paralume, modulo) : null;
}

/**
 * Luce in uscita dal paralume (`simulaParalume`): con il rilievo la parete ha decine di migliaia di
 * triangoli, quindi nell'app si calcola nel Web Worker luceParalume.worker.ts (compito 7.7).
 */
export function calcolaLuce(
  p: ProgettoLuce,
  lampadina: Lampadina | null,
  dati: DatiParalume | null,
  database: readonly Filamento[] = FILAMENTI,
): RisultatoLuce {
  const ingresso = ingressoLuce(p, lampadina, dati, database);
  if (!ingresso.ok) return ingresso;
  return {
    ok: true,
    paralume: simulaParalume(
      ingresso.sorgente,
      ingresso.triangoli,
      ingresso.materiali,
      ingresso.diffusore,
    ),
  };
}

function calcolaFilamento(
  p: Pick<Progetto, 'materiale' | 'paralume' | 'simulazione'>,
  dati: DatiParalume | null,
  volumeSupportoMm3: number | null,
  database: readonly Filamento[],
): Filo | null {
  if (p.materiale.filamentId === null) return null;
  const base = trovaMateriale(p.materiale.filamentId, p.materiale, database)?.base ?? null;
  if (!base || base.densityGcm3 === null) return null;
  const densita = base.densityGcm3;
  const vaseMode = p.paralume.parete.modalita === 'vase_mode';
  let volumeParalume: number | null = null;
  if (dati) {
    if (!vaseMode) volumeParalume = dati.volumeMm3;
    else if (dati.pareteFisica) {
      const area = triangoliParete(dati.pareteFisica, () => 0).reduce(
        (s, t) => s + areaTriangolo(t),
        0,
      );
      volumeParalume = area * LARGHEZZA_LINEA_MM;
    }
  }
  // g/cm³ → g/mm³: un centimetro cubo sono 1000 mm³.
  const grammi = (mm3: number | null) => (mm3 === null ? null : (mm3 * densita) / 1000);
  const prezzo = p.simulazione.costi.prezzoFilamentoEuroKg;
  const costo = (g: number | null) => (g === null || prezzo === null ? null : (g / 1000) * prezzo);
  const perFilamento = filamentoPerZona(p, dati, volumeParalume, vaseMode, database);
  const grammiParalume = perFilamento
    ? perFilamento.reduce<number | null>(
        (s, f) => (s === null || f.grammi === null ? null : s + f.grammi),
        0,
      )
    : grammi(volumeParalume);
  const grammiSupportoMassimi = grammi(volumeSupportoMm3);
  return {
    densitaGcm3: densita,
    sourceIds: base.sourceIds,
    vaseMode,
    grammiParalume,
    grammiSupportoMassimi,
    costoParalumeEuro: costo(grammiParalume),
    costoSupportoMassimoEuro: costo(grammiSupportoMassimi),
    perFilamento,
  };
}

/**
 * Frazione dell'area di un triangolo sotto la quota `h`, date le quote dei suoi vertici: esatta,
 * perché la quota varia linearmente sul triangolo (distribuzione triangolare).
 */
export function frazioneAreaSotto(za: number, zb: number, zc: number, h: number): number {
  const [z0, z1, z2] = [za, zb, zc].sort((x, y) => x - y) as [number, number, number];
  if (h <= z0) return 0;
  if (h >= z2) return 1;
  if (h <= z1) return (h - z0) ** 2 / ((z2 - z0) * (z1 - z0));
  return 1 - (z2 - h) ** 2 / ((z2 - z0) * (z2 - z1));
}

/** Grammi e costo per filamento con le zone colore (vedi `Filo.perFilamento`). */
function filamentoPerZona(
  p: Pick<Progetto, 'materiale' | 'simulazione'>,
  dati: DatiParalume | null,
  volumeParalume: number | null,
  vaseMode: boolean,
  database: readonly Filamento[],
): FiloFilamento[] | null {
  const { zone } = p.materiale;
  if (zone.length < 2) return null;
  // Peso di ogni fascia: area × spessore dei triangoli chiusi (in vase mode basta l'area), con
  // l'area di ogni triangolo divisa esattamente alle quote dei confini: i triangoli della parete
  // possono essere alti quanto tutto il paralume (cilindro).
  const pesi = zone.map(() => 0);
  if (dati?.pareteFisica) {
    const { zMin, zMax } = quoteParete(dati.pareteFisica);
    const quota = (f: number) => zMin + f * (zMax - zMin);
    for (const t of triangoliParete(dati.pareteFisica, () => 0)) {
      if (t.aperto) continue;
      const peso = areaTriangolo(t) * (vaseMode ? 1 : t.spessoreMm);
      const sotto = (f: number) => frazioneAreaSotto(t.a[2], t.b[2], t.c[2], quota(f));
      zone.forEach((z, k) => {
        const parte = (k === zone.length - 1 ? 1 : sotto(z.a)) - (k === 0 ? 0 : sotto(z.da));
        pesi[k] = (pesi[k] ?? 0) + peso * parte;
      });
    }
  }
  const totale = pesi.reduce((s, x) => s + x, 0);
  const prezzo = p.simulazione.costi.prezzoFilamentoEuroKg;
  const ids = [...new Set(zone.map((z) => z.filamentId))];
  return ids.map((filamentId) => {
    const base = trovaMateriale(filamentId, p.materiale, database)?.base ?? null;
    const densita = base?.densityGcm3 ?? null;
    const peso = zone.reduce(
      (s, z, k) => (z.filamentId === filamentId ? s + (pesi[k] ?? 0) : s),
      0,
    );
    const volume = volumeParalume === null || totale <= 0 ? null : (volumeParalume * peso) / totale;
    const grammi = volume === null || densita === null ? null : (volume * densita) / 1000;
    return {
      filamentId,
      densitaGcm3: densita,
      sourceIds: base?.sourceIds ?? [],
      grammi,
      costoEuro: grammi === null || prezzo === null ? null : (grammi / 1000) * prezzo,
    };
  });
}

/** Risultati senza la luce del paralume: calcoli veloci, fatti nel thread principale. */
export function risultatiSenzaLuce(
  p: Pick<Progetto, 'lampada' | 'lampadina' | 'materiale' | 'paralume' | 'simulazione'>,
  dati: DatiParalume | null,
  volumeSupportoMm3: number | null,
  lampadine: readonly Lampadina[] = LAMPADINE,
  database: readonly Filamento[] = FILAMENTI,
): Omit<Risultati, 'luce'> {
  const lampadina = lampadinaInUso(lampadinaScelta(p.lampadina, lampadine), p.lampada);
  const { oreUsoGiorno, prezzoEnergiaEuroKwh } = p.simulazione.costi;
  const kwhAnno = lampadina ? (lampadina.watt / 1000) * oreUsoGiorno * GIORNI_ANNO : 0;
  return {
    lampadina,
    flussoEmessoLm: lampadina ? lumenStimati(lampadina, p.lampadina) : null,
    energia: lampadina
      ? {
          wattDichiarati: lampadina.watt,
          kwhAnno,
          costoAnnoEuro: prezzoEnergiaEuroKwh === null ? null : kwhAnno * prezzoEnergiaEuroKwh,
        }
      : null,
    filamento: calcolaFilamento(p, dati, volumeSupportoMm3, database),
  };
}

/** Tutti i risultati del progetto. `dati` e `volumeSupportoMm3` vengono dal worker (anteprima). */
export function calcolaRisultati(
  p: Pick<Progetto, 'lampada' | 'lampadina' | 'materiale' | 'paralume' | 'simulazione'>,
  dati: DatiParalume | null,
  volumeSupportoMm3: number | null,
  lampadine: readonly Lampadina[] = LAMPADINE,
  database: readonly Filamento[] = FILAMENTI,
): Risultati {
  const base = risultatiSenzaLuce(p, dati, volumeSupportoMm3, lampadine, database);
  return { ...base, luce: calcolaLuce(progettoLuce(p), base.lampadina, dati, database) };
}
