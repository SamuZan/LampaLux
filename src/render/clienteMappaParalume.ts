import type { Lampadina } from '../data/schemaLampadina.ts';
import { mappaTrasmissione, type MappaTrasmissione } from '../physics/gobo.ts';
import type { Spettro } from '../physics/spettro.ts';
import {
  ingressoLuce,
  type MotivoSenzaLuce,
  type ProgettoLuce,
} from '../steps/risultatiProgetto.ts';
import type { DatiParalume } from '../store/esitoGeometria.ts';

/**
 * Cubemap di trasmissione del paralume (src/physics/gobo.ts) calcolata nel Web Worker
 * mappaParalume.worker.ts: con i fori del pattern e il rilievo la parete ha decine di migliaia di
 * triangoli e il calcolo bloccherebbe l'interfaccia. Come il cliente dell'illuminamento, il worker
 * lavora un calcolo alla volta e tiene solo l'ultima richiesta: le intermedie finiscono `superata`.
 */

/** Texel per lato di ogni faccia della cubemap della stanza. */
export const LATO_GOBO = 64;

export interface IngressoMappa {
  progetto: ProgettoLuce;
  lampadina: Lampadina | null;
  dati: DatiParalume | null;
  /** Texel per lato di ogni faccia della cubemap. */
  lato: number;
}

/** Cubemap di trasmissione del paralume con la luce della lampadina, o il motivo per cui manca. */
export type MappaParalume =
  | { ok: true; mappa: MappaTrasmissione; spettro: Spettro; flussoLm: number }
  | { ok: false; motivo: MotivoSenzaLuce };

/** Il calcolo che fa il worker (funzione pura: la usano anche i test). */
export function calcolaMappaParalume({
  progetto,
  lampadina,
  dati,
  lato,
}: IngressoMappa): MappaParalume {
  const ingresso = ingressoLuce(progetto, lampadina, dati);
  if (!ingresso.ok) return ingresso;
  const { sorgente, triangoli, materiali, diffusore } = ingresso;
  return {
    ok: true,
    mappa: mappaTrasmissione(sorgente, triangoli, materiali, lato, diffusore),
    spettro: sorgente.spettro,
    flussoLm: sorgente.flussoLm,
  };
}

export interface RichiestaMappa {
  id: number;
  ingresso: IngressoMappa;
}

export type RispostaMappa =
  { id: number; ok: true; risultato: MappaParalume } | { id: number; ok: false; dettagli: string };

export type EsitoMappa =
  | { stato: 'pronto'; risultato: MappaParalume }
  | { stato: 'errore'; dettagli: string }
  | { stato: 'superata' };

/** Il minimo di Worker che serve: permette di usare un finto worker nei test. */
export interface PortaMappa {
  postMessage(messaggio: RichiestaMappa): void;
  onmessage: ((evento: MessageEvent<RispostaMappa>) => void) | null;
  onerror: ((evento: ErrorEvent) => void) | null;
  terminate(): void;
}

type Risolvi = (esito: EsitoMappa) => void;

export class ClienteMappaParalume {
  private ultimoId = 0;
  private inCorso: { id: number; risolvi: Risolvi } | null = null;
  private inAttesa: { richiesta: RichiestaMappa; risolvi: Risolvi } | null = null;

  constructor(private readonly worker: PortaMappa) {
    worker.onmessage = ({ data }) => this.suRisposta(data);
    worker.onerror = (evento) => {
      this.inCorso?.risolvi({ stato: 'errore', dettagli: evento.message || 'errore nel worker' });
      this.inCorso = null;
      this.avviaSuccessiva();
    };
  }

  calcola(ingresso: IngressoMappa): Promise<EsitoMappa> {
    return new Promise((risolvi) => {
      const richiesta = { id: ++this.ultimoId, ingresso };
      if (this.inCorso) {
        this.inAttesa?.risolvi({ stato: 'superata' });
        this.inAttesa = { richiesta, risolvi };
      } else this.invia(richiesta, risolvi);
    });
  }

  private invia(richiesta: RichiestaMappa, risolvi: Risolvi): void {
    this.inCorso = { id: richiesta.id, risolvi };
    this.worker.postMessage(richiesta);
  }

  private suRisposta(risposta: RispostaMappa): void {
    if (!this.inCorso || this.inCorso.id !== risposta.id) return;
    const { risolvi } = this.inCorso;
    this.inCorso = null;
    risolvi(
      risposta.ok
        ? { stato: 'pronto', risultato: risposta.risultato }
        : { stato: 'errore', dettagli: risposta.dettagli },
    );
    this.avviaSuccessiva();
  }

  private avviaSuccessiva(): void {
    const prossima = this.inAttesa;
    this.inAttesa = null;
    if (prossima) this.invia(prossima.richiesta, prossima.risolvi);
  }
}

let cliente: ClienteMappaParalume | null = null;

/** Il worker parte alla prima richiesta e resta attivo. */
export function clienteMappaParalume(): ClienteMappaParalume {
  cliente ??= new ClienteMappaParalume(
    new Worker(new URL('./mappaParalume.worker.ts', import.meta.url), {
      type: 'module',
      name: 'mappa-paralume',
    }),
  );
  return cliente;
}
