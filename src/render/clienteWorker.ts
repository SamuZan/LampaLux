/**
 * Cliente di un Web Worker che fa un calcolo alla volta e tiene solo l'ultima richiesta: quelle
 * arrivate mentre il worker era occupato, tranne l'ultima, finiscono `superata`. Stesso schema dei
 * clienti della geometria, dell'illuminamento e della cubemap del paralume.
 */

export interface Richiesta<I> {
  id: number;
  ingresso: I;
}

export type Risposta<R> =
  { id: number; ok: true; risultato: R } | { id: number; ok: false; dettagli: string };

export type Esito<R> =
  { stato: 'pronto'; risultato: R } | { stato: 'errore'; dettagli: string } | { stato: 'superata' };

/** Il minimo di Worker che serve: permette di usare un finto worker nei test. */
export interface Porta<I, R> {
  postMessage(messaggio: Richiesta<I>): void;
  onmessage: ((evento: MessageEvent<Risposta<R>>) => void) | null;
  onerror: ((evento: ErrorEvent) => void) | null;
}

export class ClienteUltimaRichiesta<I, R> {
  private ultimoId = 0;
  private inCorso: { id: number; risolvi: (e: Esito<R>) => void } | null = null;
  private inAttesa: { richiesta: Richiesta<I>; risolvi: (e: Esito<R>) => void } | null = null;

  constructor(private readonly worker: Porta<I, R>) {
    worker.onmessage = ({ data }) => this.suRisposta(data);
    worker.onerror = (evento) => {
      this.inCorso?.risolvi({ stato: 'errore', dettagli: evento.message || 'errore nel worker' });
      this.inCorso = null;
      this.avviaSuccessiva();
    };
  }

  calcola(ingresso: I): Promise<Esito<R>> {
    return new Promise((risolvi) => {
      const richiesta = { id: ++this.ultimoId, ingresso };
      if (this.inCorso) {
        this.inAttesa?.risolvi({ stato: 'superata' });
        this.inAttesa = { richiesta, risolvi };
      } else this.invia(richiesta, risolvi);
    });
  }

  private invia(richiesta: Richiesta<I>, risolvi: (e: Esito<R>) => void): void {
    this.inCorso = { id: richiesta.id, risolvi };
    this.worker.postMessage(richiesta);
  }

  private suRisposta(risposta: Risposta<R>): void {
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
