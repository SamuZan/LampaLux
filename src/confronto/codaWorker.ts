/**
 * Cliente di un Web Worker per il confronto A/B (compito 8.3a): a differenza dei clienti
 * dell'anteprima (src/render/clienteWorker.ts), che tengono solo l'ultima richiesta, qui ogni
 * richiesta arriva in fondo: i calcoli di A e di B passano dallo stesso worker uno dopo l'altro,
 * senza che uno faccia «superare» l'altro.
 *
 * Annullare (AbortSignal): una richiesta ancora in coda si toglie; quella in corso ferma il worker
 * (`terminate`), perché un worker non si interrompe a metà di un calcolo. Il worker si ricrea alla
 * richiesta successiva. Il messaggio è `{ id, ...dati }`; la risposta `{ id, ok, risultato }` o
 * `{ id, ok: false, dettagli, errore? }`, come in tutti i worker dell'app.
 */

export type RispostaCoda<R> =
  | { id: number; ok: true; risultato: R }
  | { id: number; ok: false; dettagli: string; errore?: string };

export type EsitoCoda<R> =
  { ok: true; risultato: R } | { ok: false; dettagli: string; errore: string | null };

/** Il minimo di Worker che serve: permette di usare un finto worker nei test. */
export interface PortaCoda<M, R> {
  postMessage(messaggio: M & { id: number }): void;
  onmessage: ((evento: MessageEvent<RispostaCoda<R>>) => void) | null;
  onerror: ((evento: ErrorEvent) => void) | null;
  terminate(): void;
}

interface Voce<M, R> {
  id: number;
  dati: M;
  risolvi: (esito: EsitoCoda<R>) => void;
  rifiuta: (motivo: unknown) => void;
  segnale: AbortSignal | undefined;
  suAnnulla: () => void;
}

/** Errore con cui finisce una richiesta annullata (lo stesso nome di `fetch` annullato). */
export function erroreAnnullato(): DOMException {
  return new DOMException('Calcolo annullato', 'AbortError');
}

export function eAnnullato(errore: unknown): boolean {
  return errore instanceof DOMException && errore.name === 'AbortError';
}

export class ClienteCoda<M extends object, R> {
  private ultimoId = 0;
  private worker: PortaCoda<M, R> | null = null;
  private inCorso: Voce<M, R> | null = null;
  private readonly coda: Voce<M, R>[] = [];

  constructor(private readonly creaWorker: () => PortaCoda<M, R>) {}

  calcola(dati: M, segnale?: AbortSignal): Promise<EsitoCoda<R>> {
    return new Promise((risolvi, rifiuta) => {
      if (segnale?.aborted) {
        rifiuta(erroreAnnullato());
        return;
      }
      const voce: Voce<M, R> = {
        id: ++this.ultimoId,
        dati,
        risolvi,
        rifiuta,
        segnale,
        suAnnulla: () => this.annulla(voce),
      };
      segnale?.addEventListener('abort', voce.suAnnulla, { once: true });
      this.coda.push(voce);
      this.avviaSuccessiva();
    });
  }

  /** Richieste in coda o in corso (per i test e per lo stato del calcolo). */
  get inAttesa(): number {
    return this.coda.length + (this.inCorso ? 1 : 0);
  }

  /** Ferma il worker e annulla tutto (chiusura del confronto). */
  termina(): void {
    for (const voce of [...this.coda, ...(this.inCorso ? [this.inCorso] : [])]) {
      voce.segnale?.removeEventListener('abort', voce.suAnnulla);
      voce.rifiuta(erroreAnnullato());
    }
    this.coda.length = 0;
    this.inCorso = null;
    this.fermaWorker();
  }

  private annulla(voce: Voce<M, R>): void {
    const k = this.coda.indexOf(voce);
    if (k >= 0) this.coda.splice(k, 1);
    else if (this.inCorso === voce) {
      this.inCorso = null;
      this.fermaWorker();
    } else return;
    voce.rifiuta(erroreAnnullato());
    this.avviaSuccessiva();
  }

  private fermaWorker(): void {
    this.worker?.terminate();
    this.worker = null;
  }

  private porta(): PortaCoda<M, R> {
    if (this.worker) return this.worker;
    const worker = this.creaWorker();
    worker.onmessage = ({ data }) => this.suRisposta(data);
    worker.onerror = (evento) => {
      evento.preventDefault?.();
      this.concludi({ ok: false, dettagli: evento.message || 'errore nel worker', errore: null });
    };
    this.worker = worker;
    return worker;
  }

  private avviaSuccessiva(): void {
    if (this.inCorso) return;
    const voce = this.coda.shift();
    if (!voce) return;
    this.inCorso = voce;
    this.porta().postMessage({ ...voce.dati, id: voce.id });
  }

  private suRisposta(risposta: RispostaCoda<R>): void {
    if (!this.inCorso || this.inCorso.id !== risposta.id) return;
    this.concludi(
      risposta.ok
        ? { ok: true, risultato: risposta.risultato }
        : { ok: false, dettagli: risposta.dettagli, errore: risposta.errore ?? null },
    );
  }

  private concludi(esito: EsitoCoda<R>): void {
    const voce = this.inCorso;
    if (!voce) return;
    this.inCorso = null;
    voce.segnale?.removeEventListener('abort', voce.suAnnulla);
    voce.risolvi(esito);
    this.avviaSuccessiva();
  }
}

/** Al massimo `limite` lavori insieme; gli altri aspettano il loro turno (annullabili). */
export class Semaforo {
  private attivi = 0;
  private readonly attesa: { parti: () => void; segnale?: AbortSignal }[] = [];

  constructor(private readonly limite: number) {}

  async esegui<T>(lavoro: () => Promise<T>, segnale?: AbortSignal): Promise<T> {
    await this.entra(segnale);
    try {
      return await lavoro();
    } finally {
      this.attivi--;
      this.attesa.shift()?.parti();
    }
  }

  private entra(segnale?: AbortSignal): Promise<void> {
    if (segnale?.aborted) return Promise.reject(erroreAnnullato());
    if (this.attivi < this.limite) {
      this.attivi++;
      return Promise.resolve();
    }
    return new Promise((risolvi, rifiuta) => {
      const voce = {
        parti: () => {
          segnale?.removeEventListener('abort', annulla);
          this.attivi++;
          risolvi();
        },
        segnale,
      };
      const annulla = () => {
        const k = this.attesa.indexOf(voce);
        if (k >= 0) this.attesa.splice(k, 1);
        rifiuta(erroreAnnullato());
      };
      segnale?.addEventListener('abort', annulla, { once: true });
      this.attesa.push(voce);
    });
  }
}
