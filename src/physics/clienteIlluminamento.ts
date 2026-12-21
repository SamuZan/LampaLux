import type { IngressoIlluminamento, RisultatoIlluminamento } from './illuminamento.ts';

/**
 * Lato interfaccia del Web Worker dell'illuminamento (illuminamento.worker.ts). Come per la
 * geometria (src/geometry/cliente.ts) il worker lavora un calcolo alla volta e, se ne arrivano
 * altri mentre è occupato, tiene solo l'ultimo: quelli intermedi terminano con `superata`.
 */

export interface RichiestaIlluminamento {
  id: number;
  ingresso: IngressoIlluminamento;
}

export type RispostaIlluminamento =
  | { id: number; ok: true; risultato: RisultatoIlluminamento }
  | { id: number; ok: false; dettagli: string };

export type EsitoIlluminamento =
  | { stato: 'pronto'; risultato: RisultatoIlluminamento }
  | { stato: 'errore'; dettagli: string }
  | { stato: 'superata' };

/** Il minimo di Worker che serve: permette di usare un finto worker nei test. */
export interface PortaIlluminamento {
  postMessage(messaggio: RichiestaIlluminamento): void;
  onmessage: ((evento: MessageEvent<RispostaIlluminamento>) => void) | null;
  onerror: ((evento: ErrorEvent) => void) | null;
  terminate(): void;
}

type Risolvi = (esito: EsitoIlluminamento) => void;

export class ClienteIlluminamento {
  private ultimoId = 0;
  private inCorso: { id: number; risolvi: Risolvi } | null = null;
  private inAttesa: { richiesta: RichiestaIlluminamento; risolvi: Risolvi } | null = null;

  constructor(private readonly worker: PortaIlluminamento) {
    worker.onmessage = ({ data }) => this.suRisposta(data);
    worker.onerror = (evento) => {
      this.inCorso?.risolvi({ stato: 'errore', dettagli: evento.message || 'errore nel worker' });
      this.inCorso = null;
      this.avviaSuccessiva();
    };
  }

  calcola(ingresso: IngressoIlluminamento): Promise<EsitoIlluminamento> {
    return new Promise((risolvi) => {
      const richiesta = { id: ++this.ultimoId, ingresso };
      if (this.inCorso) {
        this.inAttesa?.risolvi({ stato: 'superata' });
        this.inAttesa = { richiesta, risolvi };
      } else this.invia(richiesta, risolvi);
    });
  }

  termina(): void {
    this.worker.terminate();
    this.inCorso?.risolvi({ stato: 'superata' });
    this.inAttesa?.risolvi({ stato: 'superata' });
    this.inCorso = null;
    this.inAttesa = null;
  }

  private invia(richiesta: RichiestaIlluminamento, risolvi: Risolvi): void {
    this.inCorso = { id: richiesta.id, risolvi };
    this.worker.postMessage(richiesta);
  }

  private suRisposta(risposta: RispostaIlluminamento): void {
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

let cliente: ClienteIlluminamento | null = null;

/** Il worker parte alla prima richiesta e resta attivo. */
export function clienteIlluminamento(): ClienteIlluminamento {
  cliente ??= new ClienteIlluminamento(
    new Worker(new URL('./illuminamento.worker.ts', import.meta.url), {
      type: 'module',
      name: 'illuminamento',
    }),
  );
  return cliente;
}
