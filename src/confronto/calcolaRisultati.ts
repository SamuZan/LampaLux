import type { ModuloLed } from '../data/schemaLampadina.ts';
import { quotaSorgenteMm } from '../geometry/attacco.ts';
import { profiloStampa, type ProfiloStampa } from '../data/stampante.ts';
import type {
  CodiceAvviso,
  CodiceErrore,
  OpzioniParalume,
  ParametriLampada,
  ParametriParalume,
  RisultatoGeometria,
  RisultatoSupporto,
  SchemaDivisione,
} from '../geometry/tipi.ts';
import { quotaLumenPerBanda } from '../physics/colore.ts';
import type { Vec3 } from '../physics/distribuzione.ts';
import type {
  IngressoGiorno,
  IngressoIlluminamento,
  RisultatoIlluminamento,
} from '../physics/illuminamento.ts';
import {
  riepilogoIlluminamento,
  statisticheFattoreLuceDiurna,
  type RiepilogoIlluminamento,
  type StatisticheFattoreLuceDiurna,
} from '../physics/riepilogoLux.ts';
import type { IngressoMappa, MappaParalume } from '../render/clienteMappaParalume.ts';
import { LATO_GOBO } from '../render/clienteMappaParalume.ts';
import {
  ingombriLampada,
  ingressoGiorno,
  ingressoIlluminamento,
  tipiAperture,
} from '../render/ingressoStanza.ts';
import { lampadinaScelta, moduloScelto } from '../render/luceLampadina.ts';
import { lampadinaInUso } from '../store/alimentazione.ts';
import { misureLampada } from '../render/misureLampada.ts';
import { posizioneLampada, raggioIngombroLampada } from '../render/stanza.ts';
import type { IngressoLuceParalume } from '../steps/clienteLuceParalume.ts';
import { luxMediSeparati, type LuxMediSeparati } from '../steps/luceStanza.ts';
import {
  motivoSenzaLuce,
  progettoLuce,
  risultatiSenzaLuce,
  type MotivoSenzaLuce,
  type Risultati,
  type RisultatoLuce,
} from '../steps/risultatiProgetto.ts';
import { calcolaStabilita, type RisultatoStabilita } from '../steps/stabilitaProgetto.ts';
import { datiTermici, type DatiTermici } from '../steps/termicoProgetto.ts';
import type { DatiParalume, DatiSupporto } from '../store/esitoGeometria.ts';
import type { Progetto } from '../store/schema.ts';
import { erroreAnnullato } from './codaWorker.ts';

/**
 * Tutti i risultati di un progetto, senza la scena e senza React (confronto A/B, compito 8.3a).
 *
 * I passi sono quelli degli hook dell'anteprima e dello step 6, con le **stesse funzioni**: gli
 * hook usano `datiDaParalume`, `datiDaSupporto` e `preparaLux` qui sotto, e il resto (luce del
 * paralume, cubemap, riepilogo dei lux, stabilità, termico, filamento, energia) sono funzioni pure
 * già condivise. I calcoli pesanti passano da `Calcolatori` (nell'app i Web Worker del confronto,
 * src/confronto/calcolatoriWorker.ts; nei test le stesse funzioni chiamate direttamente).
 */

// ── Passi condivisi con gli hook ────────────────────────────────────────────

/** Dati del paralume per i risultati, dal risultato del worker (src/render/useGeometriaParalume.ts). */
export function datiDaParalume(r: RisultatoGeometria): DatiParalume {
  return {
    volumeMm3: r.volumeMm3,
    pareteFisica: r.pareteFisica,
    pareteDiffusore: r.pareteDiffusore,
    ...(r.pareteFisica ? {} : { modello: { posizioni: r.posizioni, indici: r.indici } }),
  };
}

/** Volume del supporto e dati per la stabilità (src/render/useSupportoLampada.ts). */
export function datiDaSupporto(r: RisultatoSupporto): {
  volumeSupportoMm3: number;
  datiSupporto: DatiSupporto;
} {
  const { parti, quotaParalumeMm, diametroBaseMm, improntaMm, zavorra, powerBank, texture } = r;
  return {
    volumeSupportoMm3: parti.reduce((s, p) => s + p.volumeMm3 * p.quoteMontaggioMm.length, 0),
    datiSupporto: {
      parti: parti.map(({ tipo, volumeMm3, baricentroMm, quoteMontaggioMm, stampa }) => ({
        tipo,
        volumeMm3,
        baricentroMm,
        quoteMontaggioMm,
        entraNelPiatto: stampa.entraNelPiatto,
      })),
      improntaMm,
      zavorra,
      powerBank,
      quotaParalumeMm,
      diametroBaseMm,
      texture,
    },
  };
}

/** Le parti del progetto da cui dipende l'ingresso del calcolo dei lux. */
export interface ProgettoLux {
  stanza: Progetto['stanza'];
  lampada: Progetto['lampada'];
  paralume: Pick<Progetto['paralume'], 'diametroMm' | 'altezzaMm'>;
  altezzaPianoLavoroM: number;
  /** Quota della sorgente dal fondo del paralume (mm): `quotaSorgenteMm` (src/geometry/attacco.ts). */
  quotaSorgenteMm: number;
}

/**
 * Ingresso del calcolo dei lux (src/render/useIlluminamentoStanza.ts): sorgente come la luce
 * puntiforme della scena (dove il portalampada tiene la lampadina, o faccia del kit LED piatto), ingombri della lampada, cubemap del
 * paralume e luce del giorno. null se non c'è niente da calcolare (lampada che non illumina e
 * notte). `quotaParalumeMm` viene dal worker del supporto (null finché non ha risposto).
 */
export function preparaLux(
  p: ProgettoLux,
  mappa: MappaParalume,
  quotaParalumeMm: number | null,
  giorno: IngressoGiorno | null,
): { ingresso: IngressoIlluminamento; centroLampadaM: Vec3 } | null {
  const quoteBande = mappa.ok ? quotaLumenPerBanda(mappa.spettro) : null;
  const misure = misureLampada(
    p.lampada,
    p.paralume,
    { quotaParalumeMm, parti: [], avvisi: [] },
    p.quotaSorgenteMm,
  );
  const posizione = posizioneLampada(
    p.stanza,
    p.lampada.tipo,
    raggioIngombroLampada(p.lampada, p.paralume),
  );
  const centroLampadaM: Vec3 = [posizione.xM, posizione.yM, posizione.zM + misure.centroLuce];
  if (!(mappa.ok && quoteBande) && !giorno) return null;
  const ingombri = ingombriLampada(p.lampada, posizione, misure);
  const ingresso = ingressoIlluminamento(
    p.stanza,
    p.altezzaPianoLavoroM,
    mappa.ok && quoteBande
      ? { centroM: centroLampadaM, flussoLm: mappa.flussoLm, mappa: mappa.mappa, quoteBande }
      : null,
    ingombri,
    giorno,
  );
  return { ingresso, centroLampadaM };
}

// ── Calcoli pesanti ─────────────────────────────────────────────────────────

export type EsitoCalcolo<R> =
  { ok: true; risultato: R } | { ok: false; dettagli: string; errore: string | null };

/**
 * I calcoli lunghi (Web Worker nell'app). Ognuno rifiuta con un `AbortError` se il segnale viene
 * annullato; un errore del calcolo è un esito (`ok: false`), non un rifiuto.
 */
export interface Calcolatori {
  paralume(
    parametri: ParametriParalume,
    opzioni: OpzioniParalume,
    segnale: AbortSignal,
  ): Promise<EsitoCalcolo<RisultatoGeometria>>;
  supporto(
    lampada: ParametriLampada,
    paralume: ParametriParalume,
    stampa: ProfiloStampa,
    modulo: ModuloLed | null,
    segnale: AbortSignal,
  ): Promise<EsitoCalcolo<RisultatoSupporto>>;
  mappa(ingresso: IngressoMappa, segnale: AbortSignal): Promise<EsitoCalcolo<MappaParalume>>;
  luce(ingresso: IngressoLuceParalume, segnale: AbortSignal): Promise<EsitoCalcolo<RisultatoLuce>>;
  lux(
    ingresso: IngressoIlluminamento,
    segnale: AbortSignal,
  ): Promise<EsitoCalcolo<RisultatoIlluminamento>>;
}

// ── Risultati ───────────────────────────────────────────────────────────────

export type ErroreParte = CodiceErrore | 'interno';

/** Lux della stanza di notte (solo la lampada). */
export type LuxNotte =
  | { ok: true; riepilogo: RiepilogoIlluminamento }
  | { ok: false; motivo: MotivoSenzaLuce | 'errore' };

/** Lux della stanza di giorno all'ora del progetto: lampada (se illumina) + cielo e sole. */
export type LuxGiorno =
  | {
      ok: true;
      riepilogo: RiepilogoIlluminamento;
      separati: {
        pavimento: LuxMediSeparati | null;
        pianoLavoro: LuxMediSeparati | null;
        pareti: LuxMediSeparati | null;
      };
      /** Fattore di luce diurna sul piano di lavoro (%), come il pannello «Giorno». */
      fattoreLuceDiurna: StatisticheFattoreLuceDiurna | null;
      /** false senza latitudine e longitudine: solo il fattore di luce diurna, niente sole. */
      soleNoto: boolean;
      /** Perché la lampada non è nel calcolo; null se c'è. */
      motivoSenzaLampada: MotivoSenzaLuce | null;
    }
  | { ok: false; motivo: 'errore' };

export interface Stampabilita {
  errore: { paralume: ErroreParte | null; supporto: ErroreParte | null };
  /** Avvisi di paralume e supporto, senza ripetizioni (testi in it.json → geometria.avvisi). */
  avvisi: CodiceAvviso[];
  /** Pezzi del paralume da stampare (1 se entra intero); null se la geometria non c'è. */
  pezzi: number | null;
  divisione: SchemaDivisione | null;
  entraNelPiatto: boolean | null;
  areaSbalziMm2: number | null;
  /** Isole sospese (con almeno una l'STL è bloccato); null se la geometria non c'è. */
  isoleSospese: number | null;
}

export interface RisultatiProgetto {
  /** Id e data di modifica del progetto calcolato (`firmaProgetto`). */
  firma: string;
  /** Luce del paralume, colore, energia e filamento (come il pannello dei risultati). */
  paralume: Risultati;
  notte: LuxNotte;
  giorno: LuxGiorno;
  stabilita: RisultatoStabilita;
  termico: DatiTermici;
  stampa: Stampabilita;
  /** Mesh già calcolate, per l'anteprima 3D del confronto (8.3b); null se mancano. */
  anteprima: { paralume: RisultatoGeometria | null; supporto: RisultatoSupporto | null };
}

/** I calcoli lunghi di un progetto (paralume, supporto, luce, cubemap, lux di notte e di giorno). */
export const PASSI_CALCOLO = 6;

export interface Avanzamento {
  fatti: number;
  totali: number;
}

/** Cambia quando il progetto salvato cambia: per sapere se i risultati valgono ancora. */
export function firmaProgetto(p: Progetto): string {
  return `${p.meta.id}|${p.meta.modificatoIl}`;
}

function controlla(segnale: AbortSignal): void {
  if (segnale.aborted) throw erroreAnnullato();
}

/**
 * Calcola tutti i risultati di `p`. Rifiuta con un `AbortError` se `segnale` viene annullato (i
 * calcoli in coda si tolgono, quello in corso si ferma). Gli errori dei singoli calcoli non
 * fermano gli altri: finiscono nel risultato (geometria non valida, lux non calcolati, …).
 */
export async function calcolaRisultatiProgetto(
  p: Progetto,
  calcolatori: Calcolatori,
  segnale: AbortSignal,
  alProgresso: (a: Avanzamento) => void = () => {},
): Promise<RisultatiProgetto> {
  controlla(segnale);
  let fatti = 0;
  const avanza = (n = 1) => {
    fatti += n;
    alProgresso({ fatti, totali: PASSI_CALCOLO });
  };
  alProgresso({ fatti, totali: PASSI_CALCOLO });
  const stampa = profiloStampa(p.export.stampante);
  const modulo = moduloScelto(p.lampadina);

  // 1. Geometria: come l'anteprima (qualità «anteprima», solo lo schema dei pezzi), più le isole
  //    sospese del worker «controlli» (src/app/useControlloIsole.ts) nella stessa richiesta.
  const [geoParalume, geoSupporto] = await Promise.all([
    calcolatori
      .paralume(
        p.paralume,
        { dividi: p.export.dividiInParti, stampa, controllaIsole: true, modulo },
        segnale,
      )
      .finally(() => avanza()),
    calcolatori.supporto(p.lampada, p.paralume, stampa, modulo, segnale).finally(() => avanza()),
  ]);
  controlla(segnale);
  const dati = geoParalume.ok ? datiDaParalume(geoParalume.risultato) : null;
  const supporto = geoSupporto.ok ? datiDaSupporto(geoSupporto.risultato) : null;

  // 2. Luce del paralume e cubemap (src/steps/useLuceParalume.ts, src/render/useMappaParalume.ts).
  const progetto = progettoLuce(p);
  const lampadina = lampadinaInUso(lampadinaScelta(p.lampadina), p.lampada);
  const motivo = motivoSenzaLuce(progetto, lampadina, dati);
  let luce: RisultatoLuce;
  let mappa: MappaParalume;
  if (motivo) {
    luce = { ok: false, motivo };
    mappa = { ok: false, motivo };
    avanza(2);
  } else {
    const [esitoLuce, esitoMappa] = await Promise.all([
      calcolatori.luce({ progetto, lampadina, dati }, segnale).finally(() => avanza()),
      calcolatori
        .mappa({ progetto, lampadina, dati, lato: LATO_GOBO }, segnale)
        .finally(() => avanza()),
    ]);
    // Come gli hook: un errore del worker vale «geometria» (dettagli in console).
    if (!esitoLuce.ok) console.error('Luce del paralume non calcolata:', esitoLuce.dettagli);
    if (!esitoMappa.ok) console.error('Cubemap del paralume non calcolata:', esitoMappa.dettagli);
    luce = esitoLuce.ok ? esitoLuce.risultato : { ok: false, motivo: 'geometria' };
    mappa = esitoMappa.ok ? esitoMappa.risultato : { ok: false, motivo: 'geometria' };
  }
  controlla(segnale);

  // 3. Lux della stanza di notte e di giorno all'ora del progetto (useIlluminamentoStanza.ts).
  const lux: ProgettoLux = {
    stanza: p.stanza,
    lampada: p.lampada,
    paralume: p.paralume,
    altezzaPianoLavoroM: p.simulazione.altezzaPianoLavoroM,
    quotaSorgenteMm: quotaSorgenteMm(p.paralume, lampadinaScelta(p.lampadina)),
  };
  const quota = supporto?.datiSupporto.quotaParalumeMm ?? null;
  const tipi = tipiAperture(p.stanza.aperture);
  const ingressoDelGiorno = ingressoGiorno(p.stanza, { ...p.simulazione, modalita: 'giorno' });
  const preparatoNotte = preparaLux(lux, mappa, quota, null);
  const preparatoGiorno = preparaLux(lux, mappa, quota, ingressoDelGiorno);
  const calcolaLux = async (preparato: ReturnType<typeof preparaLux>) => {
    try {
      return preparato ? await calcolatori.lux(preparato.ingresso, segnale) : null;
    } finally {
      avanza();
    }
  };
  const [esitoNotte, esitoGiorno] = await Promise.all([
    calcolaLux(preparatoNotte),
    calcolaLux(preparatoGiorno),
  ]);
  controlla(segnale);
  const motivoLampada = mappa.ok ? null : mappa.motivo;
  let notte: LuxNotte;
  if (!esitoNotte) notte = { ok: false, motivo: motivoLampada ?? 'errore' };
  else if (!esitoNotte.ok) notte = { ok: false, motivo: 'errore' };
  else notte = { ok: true, riepilogo: riepilogoIlluminamento(esitoNotte.risultato, tipi) };
  const giorno: LuxGiorno =
    esitoGiorno?.ok === true
      ? {
          ok: true,
          riepilogo: riepilogoIlluminamento(esitoGiorno.risultato, tipi),
          separati: luxMediSeparati(esitoGiorno.risultato),
          fattoreLuceDiurna: statisticheFattoreLuceDiurna([esitoGiorno.risultato.pianoLavoro]),
          soleNoto: ingressoDelGiorno !== null && ingressoDelGiorno.adesso !== null,
          motivoSenzaLampada: motivoLampada,
        }
      : { ok: false, motivo: 'errore' };

  // 4. Calcoli veloci: pannello dei risultati, stabilità, termico, stampabilità.
  const paralume: Risultati = {
    ...risultatiSenzaLuce(p, dati, supporto?.volumeSupportoMm3 ?? null),
    luce,
  };
  const geo = geoParalume.ok ? geoParalume.risultato : null;
  const divisione = geo?.divisione ?? null;
  return {
    firma: firmaProgetto(p),
    paralume,
    notte,
    giorno,
    stabilita: calcolaStabilita(p, dati, supporto?.datiSupporto ?? null),
    termico: datiTermici(p),
    stampa: {
      errore: {
        paralume: geoParalume.ok ? null : erroreParte(geoParalume.errore),
        supporto: geoSupporto.ok ? null : erroreParte(geoSupporto.errore),
      },
      avvisi: [
        ...new Set([
          ...(geo?.avvisi ?? []),
          ...(geoSupporto.ok ? geoSupporto.risultato.avvisi : []),
        ]),
      ],
      pezzi: geo ? (divisione ? divisione.bande * divisione.settori : 1) : null,
      divisione,
      entraNelPiatto: geo?.stampa.entraNelPiatto ?? null,
      areaSbalziMm2: geo?.stampa.areaSbalziMm2 ?? null,
      isoleSospese: geo?.isoleSospese?.numero ?? null,
    },
    anteprima: { paralume: geo, supporto: geoSupporto.ok ? geoSupporto.risultato : null },
  };
}

const ERRORI_GEOMETRIA: readonly string[] = [
  'misure_non_valide',
  'parete_troppo_spessa',
  'mesh_non_manifold',
  'forma_autointersecante',
] satisfies readonly CodiceErrore[];

function erroreParte(codice: string | null): ErroreParte {
  return codice !== null && ERRORI_GEOMETRIA.includes(codice)
    ? (codice as CodiceErrore)
    : 'interno';
}
