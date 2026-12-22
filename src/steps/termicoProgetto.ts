import { FILAMENTI, tgPerControllo, type Filamento } from '../data/filamenti.ts';
import { LAMPADINE } from '../data/lampadine.ts';
import type { MaterialePersonale } from '../data/materialePersonale.ts';
import type { Lampadina } from '../data/schemaLampadina.ts';
import { distanzaLampadinaDiffusore } from '../geometry/attacco.ts';
import { misureDiffusore } from '../geometry/diffusore.ts';
import {
  controlloTermico,
  temperaturaModuloStimata,
  type EsitoTermico,
  type IngressoDiffusore,
  type IngressoModulo,
} from '../physics/termico.ts';
import type { Progetto } from '../store/schema.ts';

/** Il materiale scelto nello step 4: un filamento del database o un materiale calibrato. */
export type MaterialeScelto =
  { tipo: 'database'; filamento: Filamento } | { tipo: 'personale'; materiale: MaterialePersonale };

export function materialeScelto(
  m: Progetto['materiale'],
  database: readonly Filamento[] = FILAMENTI,
): MaterialeScelto | null {
  if (m.filamentId === null) return null;
  const personale = m.personalizzati.find((p) => p.id === m.filamentId);
  if (personale) return { tipo: 'personale', materiale: personale };
  const filamento = database.find((f) => f.id === m.filamentId);
  return filamento ? { tipo: 'database', filamento } : null;
}

export type DatiTermici =
  | { ok: false; manca: 'lampadina' | 'materiale' }
  | {
      ok: true;
      lampadina: Lampadina;
      esito: EsitoTermico;
      tgC: number | null;
      tgStimata: boolean;
      distanzaMm: number;
      /** true se la lampadina non dichiara il diametro: distanza contata dal suo centro. */
      senzaDiametro: boolean;
      aerazione: boolean;
      /** Kit LED piatto: temperatura del disco a contatto con l'inserto; null per le lampadine. */
      modulo: IngressoModulo | null;
      /** Diffusore acceso (compito 9.2b); null senza. */
      diffusore: DatiDiffusore | null;
    };

export interface DatiDiffusore {
  /**
   * Distanza dal centro della sorgente alla parete del diffusore (mm); null se la lampadina non
   * dichiara le misure (il controllo del diffusore non si fa: va detto), Infinity se niente è
   * vicino (kit LED piatto con il diffusore aperto).
   */
  distanzaMm: number | null;
  /**
   * Il diffusore tocca o attraversa la lampadina (distanza ≤ 0, compito 9.2c): il modello della
   * parete non vale e il controllo del diffusore non si fa (`distanzaMm` null); va detto a parte.
   */
  tocca: boolean;
  tgC: number | null;
  tgStimata: boolean;
  aerazione: boolean;
}

/**
 * Dati del progetto per il controllo termico. Distanza dal centro della lampadina alla parete =
 * raggio della lampadina + distanza minima lampadina–parete dello step 2. Si usa la potenza piena
 * (la lampadina si può sempre portare al 100%).
 */
export function datiTermici(
  p: Pick<Progetto, 'lampadina' | 'materiale' | 'paralume'>,
  lampadine: readonly Lampadina[] = LAMPADINE,
): DatiTermici {
  const id = p.lampadina.bulbId;
  const lampadina =
    p.lampadina.personalizzate.find((l) => l.id === id) ?? lampadine.find((l) => l.id === id);
  if (!lampadina) return { ok: false, manca: 'lampadina' };
  const scelto = materialeScelto(p.materiale);
  if (!scelto) return { ok: false, manca: 'materiale' };

  const tg =
    scelto.tipo === 'database'
      ? tgPerControllo(scelto.filamento)
      : tgPerControllo({ type: scelto.materiale.type, tgC: scelto.materiale.tgC });
  const raggio = lampadina.sizeMm ? lampadina.sizeMm.d / 2 : 0;
  const distanzaMm = Math.max(1, raggio + p.paralume.attacco.distanzaMinimaMm);
  const aerazione = p.paralume.attacco.aerazione;
  const modulo = datiModulo(lampadina, p.paralume);
  const diffusore = datiDiffusore(lampadina, p);
  const ingressoDiffusore: IngressoDiffusore | null =
    diffusore?.distanzaMm != null && Number.isFinite(diffusore.distanzaMm)
      ? {
          distanzaMm: diffusore.distanzaMm,
          tgC: diffusore.tgC,
          aerazione: diffusore.aerazione,
          disco: lampadina.modulo?.discoMm ?? null,
        }
      : null;
  const esito = controlloTermico({
    potenzaW: lampadina.watt,
    tecnologia: lampadina.technology,
    distanzaMm,
    aerazione,
    tgC: tg?.tgC ?? null,
    maxTempLampadinaC: lampadina.maxTempC,
    modulo,
    diffusore: ingressoDiffusore,
  });
  return {
    ok: true,
    lampadina,
    esito,
    tgC: tg?.tgC ?? null,
    tgStimata: tg?.stimata ?? false,
    distanzaMm,
    senzaDiametro: lampadina.sizeMm === null,
    aerazione,
    modulo,
    diffusore,
  };
}

/** Tg (con il segno di stima) del filamento o materiale calibrato `id`; null se non si trova. */
function tgDi(id: string, m: Progetto['materiale']) {
  const scelto = materialeScelto({ ...m, filamentId: id });
  if (!scelto) return null;
  return scelto.tipo === 'database'
    ? tgPerControllo(scelto.filamento)
    : tgPerControllo({ type: scelto.materiale.type, tgC: scelto.materiale.tgC });
}

/**
 * Diffusore acceso (compito 9.2b): distanza dalla sorgente alla sua parete = raggio della
 * lampadina (0 per il kit LED piatto, che emette dalla faccia) + distanza minima tra la sorgente e
 * il diffusore montato (`distanzaLampadinaDiffusore`), come per la parete del paralume. Tg del suo
 * filamento (o di quello del paralume, se non è scelto). L'aria della stanza lo attraversa solo se
 * c'è l'aerazione e il diffusore è aperto in cima.
 */
export function datiDiffusore(
  lampadina: Lampadina,
  p: Pick<Progetto, 'materiale' | 'paralume'>,
): DatiDiffusore | null {
  const d = p.paralume.diffusore;
  if (!d.attivo) return null;
  const modulo = lampadina.modulo ?? null;
  const misure = lampadina.sizeMm;
  const ingombro = misure && misure.h !== null ? { d: misure.d, h: misure.h } : null;
  const distanza = distanzaLampadinaDiffusore(p.paralume, ingombro, modulo);
  const raggio = modulo ? 0 : lampadina.sizeMm ? lampadina.sizeMm.d / 2 : 0;
  const id = d.filamentoId ?? p.materiale.filamentId;
  const tg = id === null ? null : tgDi(id, p.materiale);
  const tocca = distanza !== null && distanza.distanzaMm <= 0;
  return {
    distanzaMm: distanza && !tocca ? Math.max(1, raggio + distanza.distanzaMm) : null,
    tocca,
    tgC: tg?.tgC ?? null,
    tgStimata: tg?.stimata ?? false,
    aerazione: p.paralume.attacco.aerazione && misureDiffusore(d).chiusura === 'aperto',
  };
}

/**
 * Kit LED piatto (compito 9.1c): il disco tocca l'inserto, stampato con lo stesso materiale del
 * paralume. Temperatura dichiarata dalla scheda (`maxTempC`) o, se manca, stima prudente
 * (`temperaturaModuloStimata`, segnata come stima), senza aerazione se un diffusore chiuso lo copre. Il driver esterno sta nel vano chiuso
 * dell'inserto solo con l'attacco `MODULO_LED` (con un altro attacco Lampalux non lo disegna).
 */
export function datiModulo(
  lampadina: Lampadina,
  paralume: Pick<Progetto['paralume'], 'attacco' | 'diffusore'>,
): IngressoModulo | null {
  const m = lampadina.modulo;
  if (!m) return null;
  const { attacco, diffusore } = paralume;
  const stimata = lampadina.maxTempC === null;
  // Un diffusore chiuso (disco o cupola) racchiude il disco: l'aria calda resta dentro (R9).
  const aerazione =
    attacco.aerazione && (!diffusore.attivo || misureDiffusore(diffusore).chiusura === 'aperto');
  return {
    temperaturaC:
      lampadina.maxTempC ?? temperaturaModuloStimata(lampadina.watt, m.discoMm, aerazione),
    stimata,
    driverInVano: m.driver.tipo === 'esterno' && attacco.tipo === 'MODULO_LED' && attacco.integrato,
  };
}
