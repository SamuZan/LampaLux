import type { ModuloLed } from '../data/schemaLampadina.ts';
import type { ProfiloStampa } from '../data/stampante.ts';
import type { ParametriOmbra, ScenaOmbra } from './ombraInversa.ts';
import type {
  EsitoGeometria,
  LavoroGeometria,
  RisultatoLavoro,
  RisultatoOmbraWorker,
  RisultatoTextureWorker,
  RichiestaGeometria,
  RispostaGeometria,
} from './protocollo.ts';
import type { RicettaTexture } from './texture/editor/ricetta.ts';
import type {
  OpzioniParalume,
  ParametriLampada,
  ParametriParalume,
  Qualita,
  RisultatoSupporto,
} from './tipi.ts';

/**
 * Lato interfaccia del Web Worker della geometria.
 *
 * Il worker lavora una richiesta alla volta. Se ne arrivano altre mentre è occupato (per esempio
 * trascinando uno slider) si tiene solo l'ultima: quelle intermedie terminano con `superata`.
 * Così l'anteprima segue lo slider senza accumulare lavoro arretrato.
 */

/** Il minimo di Worker che serve: permette di usare un finto worker nei test. */
export interface PortaWorker {
  postMessage(messaggio: RichiestaGeometria): void;
  onmessage: ((evento: MessageEvent<RispostaGeometria>) => void) | null;
  onerror: ((evento: ErrorEvent) => void) | null;
  terminate(): void;
}

type Risolvi = (esito: EsitoGeometria<RisultatoLavoro>) => void;

export class ClienteGeometria {
  private ultimoId = 0;
  private inCorso: { id: number; risolvi: Risolvi } | null = null;
  private inAttesa: { richiesta: RichiestaGeometria; risolvi: Risolvi } | null = null;

  constructor(private readonly worker: PortaWorker) {
    worker.onmessage = ({ data }) => this.suRisposta(data);
    worker.onerror = (evento) => {
      const dettagli = evento.message || 'errore nel worker';
      this.inCorso?.risolvi({ stato: 'errore', errore: 'interno', dettagli });
      this.inCorso = null;
      this.avviaSuccessiva();
    };
  }

  genera(
    parametri: ParametriParalume,
    qualita: Qualita,
    opzioni: OpzioniParalume = {},
  ): Promise<EsitoGeometria> {
    return this.richiedi(
      { tipo: 'paralume', parametri, opzioni },
      qualita,
    ) as Promise<EsitoGeometria>;
  }

  /** Base, zoccolo e stelo: usare un cliente diverso da quello del paralume (vedi sotto). */
  generaSupporto(
    lampada: ParametriLampada,
    paralume: ParametriParalume,
    qualita: Qualita,
    stampa: ProfiloStampa,
    modulo: ModuloLed | null,
  ): Promise<EsitoGeometria<RisultatoSupporto>> {
    return this.richiedi(
      { tipo: 'supporto', lampada, paralume, stampa, modulo },
      qualita,
    ) as Promise<EsitoGeometria<RisultatoSupporto>>;
  }

  /**
   * Maschera dei fori per ricreare un'ombra (compito 8.5a): conviene un canale suo, così non
   * annulla il paralume in calcolo (e viceversa).
   */
  ricreaOmbra(
    paralume: ParametriParalume,
    scena: ScenaOmbra,
    ombra: ParametriOmbra,
  ): Promise<EsitoGeometria<RisultatoOmbraWorker>> {
    return this.richiedi({ tipo: 'ombra', paralume, scena, ombra }, 'stampa') as Promise<
      EsitoGeometria<RisultatoOmbraWorker>
    >;
  }

  /**
   * Texture da un'immagine con la ricetta dell'editor (compito 13.5a), sul canale `texture`.
   * Un'immagine che non si legge o una ricetta non valida danno `errore: 'interno'`.
   */
  elaboraTexture(
    immagineDataUrl: string,
    ricetta: RicettaTexture,
  ): Promise<EsitoGeometria<RisultatoTextureWorker>> {
    return this.richiedi({ tipo: 'texture', immagineDataUrl, ricetta }, 'stampa') as Promise<
      EsitoGeometria<RisultatoTextureWorker>
    >;
  }

  private richiedi(
    lavoro: LavoroGeometria,
    qualita: Qualita,
  ): Promise<EsitoGeometria<RisultatoLavoro>> {
    return new Promise((risolvi) => {
      const richiesta = { id: ++this.ultimoId, lavoro, qualita };
      if (this.inCorso) {
        this.inAttesa?.risolvi({ stato: 'superata' });
        this.inAttesa = { richiesta, risolvi };
      } else {
        this.invia(richiesta, risolvi);
      }
    });
  }

  termina(): void {
    this.worker.terminate();
    this.inCorso?.risolvi({ stato: 'superata' });
    this.inAttesa?.risolvi({ stato: 'superata' });
    this.inCorso = null;
    this.inAttesa = null;
  }

  private invia(richiesta: RichiestaGeometria, risolvi: Risolvi): void {
    this.inCorso = { id: richiesta.id, risolvi };
    this.worker.postMessage(richiesta);
  }

  private suRisposta(risposta: RispostaGeometria): void {
    if (!this.inCorso || this.inCorso.id !== risposta.id) return;
    const { risolvi } = this.inCorso;
    this.inCorso = null;
    risolvi(
      risposta.ok
        ? { stato: 'pronto', risultato: risposta.risultato }
        : { stato: 'errore', errore: risposta.errore, dettagli: risposta.dettagli },
    );
    this.avviaSuccessiva();
  }

  private avviaSuccessiva(): void {
    const prossima = this.inAttesa;
    this.inAttesa = null;
    if (prossima) this.invia(prossima.richiesta, prossima.risolvi);
  }
}

/**
 * Un worker per l'anteprima e uno per l'export: così una modifica fatta mentre si prepara l'STL
 * non annulla l'export, e un export lungo non blocca l'anteprima. Base e stelo hanno un worker a
 * parte: cambiare l'altezza dello stelo non deve annullare il paralume in calcolo (e viceversa).
 * Ogni worker parte alla prima richiesta e resta attivo. I controlli lenti (isole sospese) hanno
 * un worker loro: mentre girano l'anteprima continua a seguire gli slider. Anche la maschera di
 * «ricrea l'ombra» ha il suo (`ombra`), come l'editor delle texture (`texture`).
 */
export type CanaleGeometria =
  'anteprima' | 'export' | 'supporto' | 'controlli' | 'ombra' | 'texture';

const clienti: Partial<Record<CanaleGeometria, ClienteGeometria>> = {};

export function clienteGeometria(canale: CanaleGeometria = 'anteprima'): ClienteGeometria {
  clienti[canale] ??= new ClienteGeometria(
    new Worker(new URL('./worker.ts', import.meta.url), {
      type: 'module',
      name: `geometria-${canale}`,
    }),
  );
  return clienti[canale];
}
