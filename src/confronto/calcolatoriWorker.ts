import type { LavoroGeometria } from '../geometry/protocollo.ts';
import type { Qualita, RisultatoGeometria, RisultatoSupporto } from '../geometry/tipi.ts';
import type { IngressoIlluminamento, RisultatoIlluminamento } from '../physics/illuminamento.ts';
import type { IngressoMappa, MappaParalume } from '../render/clienteMappaParalume.ts';
import type { IngressoLuceParalume } from '../steps/clienteLuceParalume.ts';
import type { RisultatoLuce } from '../steps/risultatiProgetto.ts';
import type { Calcolatori, EsitoCalcolo } from './calcolaRisultati.ts';
import { ClienteCoda, type EsitoCoda, type PortaCoda } from './codaWorker.ts';

/**
 * Calcolatori del confronto A/B nell'app: gli stessi script dei Web Worker dell'anteprima
 * (geometria, luce del paralume, cubemap, illuminamento), ma **istanze proprie**, condivise dai
 * calcoli di A e di B. Con i worker dell'anteprima, che tengono solo l'ultima richiesta, un calcolo
 * del confronto farebbe «superare» quello della scena (e viceversa). I worker partono alla prima
 * richiesta e si fermano con `terminaCalcolatori()` alla chiusura del confronto.
 */

type Coda<M extends object, R> = ClienteCoda<M, R>;

interface Code {
  geometria: Coda<
    { lavoro: LavoroGeometria; qualita: Qualita },
    RisultatoGeometria | RisultatoSupporto
  >;
  luce: Coda<{ ingresso: IngressoLuceParalume }, RisultatoLuce>;
  mappa: Coda<{ ingresso: IngressoMappa }, MappaParalume>;
  lux: Coda<{ ingresso: IngressoIlluminamento }, RisultatoIlluminamento>;
}

let code: Code | null = null;

/** Vite riconosce i worker solo nella forma letterale `new Worker(new URL(…), …)`. */
const porta = <M, R>(w: Worker) => w as unknown as PortaCoda<M, R>;

function creaCode(): Code {
  return {
    geometria: new ClienteCoda(() =>
      porta(
        new Worker(new URL('../geometry/worker.ts', import.meta.url), {
          type: 'module',
          name: 'confronto-geometria',
        }),
      ),
    ),
    luce: new ClienteCoda(() =>
      porta(
        new Worker(new URL('../steps/luceParalume.worker.ts', import.meta.url), {
          type: 'module',
          name: 'confronto-luce',
        }),
      ),
    ),
    mappa: new ClienteCoda(() =>
      porta(
        new Worker(new URL('../render/mappaParalume.worker.ts', import.meta.url), {
          type: 'module',
          name: 'confronto-mappa',
        }),
      ),
    ),
    lux: new ClienteCoda(() =>
      porta(
        new Worker(new URL('../physics/illuminamento.worker.ts', import.meta.url), {
          type: 'module',
          name: 'confronto-illuminamento',
        }),
      ),
    ),
  };
}

const esito = <R>(e: EsitoCoda<R>): EsitoCalcolo<R> => e;

export function calcolatoriWorker(): Calcolatori {
  code ??= creaCode();
  const c = code;
  return {
    paralume: async (parametri, opzioni, segnale) =>
      esito(
        await c.geometria.calcola(
          { lavoro: { tipo: 'paralume', parametri, opzioni }, qualita: 'anteprima' },
          segnale,
        ),
      ) as EsitoCalcolo<RisultatoGeometria>,
    supporto: async (lampada, paralume, stampa, modulo, segnale) =>
      esito(
        await c.geometria.calcola(
          { lavoro: { tipo: 'supporto', lampada, paralume, stampa, modulo }, qualita: 'anteprima' },
          segnale,
        ),
      ) as EsitoCalcolo<RisultatoSupporto>,
    luce: async (ingresso, segnale) => esito(await c.luce.calcola({ ingresso }, segnale)),
    mappa: async (ingresso, segnale) => esito(await c.mappa.calcola({ ingresso }, segnale)),
    lux: async (ingresso, segnale) => esito(await c.lux.calcola({ ingresso }, segnale)),
  };
}

/** Ferma i worker del confronto e annulla i calcoli rimasti. */
export function terminaCalcolatori(): void {
  if (!code) return;
  for (const coda of Object.values(code) as ClienteCoda<object, unknown>[]) coda.termina();
  code = null;
}
