import { multimaterialePredefinito } from '../data/multimateriale.ts';
import { sceltaPredefinita } from '../data/stampante.ts';
import { livelloImmagineIntero, nuovoId } from './predefiniti.ts';
import {
  VERSIONE_SCHEMA,
  basePersonalizzataPredefinita,
  progettoSchema,
  type Progetto,
} from './schema.ts';

/**
 * Lettura e scrittura dei progetti come JSON (file esportati e voci di IndexedDB).
 *
 * File `.json` esportato:
 *   { "formato": "lampalux-progetto", "esportatoIl": "<ISO>", "progetto": { ...Progetto } }
 * In IndexedDB si salva direttamente l'oggetto Progetto (senza involucro).
 */

export const FORMATO_FILE = 'lampalux-progetto';

export type ErroreProgetto =
  | 'file_troppo_grande'
  | 'json_non_valido'
  | 'formato_sconosciuto'
  | 'versione_futura'
  | 'dati_non_validi';

/**
 * Dimensione massima di un file di progetto importato. Un progetto normale pesa pochi kB; le
 * immagini incorporate (al massimo 3 MB l'una) e un modello STL importato lo fanno crescere.
 */
export const DIMENSIONE_MASSIMA_PROGETTO = 64 * 1024 * 1024;

export type EsitoLettura =
  { ok: true; progetto: Progetto } | { ok: false; errore: ErroreProgetto; dettagli: string[] };

function eOggetto(valore: unknown): valore is Record<string, unknown> {
  return typeof valore === 'object' && valore !== null && !Array.isArray(valore);
}

/** Un passo di migrazione: riceve i dati della versione n e restituisce quelli della n + 1. */
export type Migrazione = (dati: Record<string, unknown>) => Record<string, unknown>;

/**
 * Passi di migrazione: `MIGRAZIONI[n]` porta un progetto dalla versione n alla n + 1.
 * Quando si cambia lo schema in modo incompatibile (campo nuovo obbligatorio, campo rinominato o
 * tolto, valori con un altro significato) si alza VERSIONE_SCHEMA e si aggiunge qui il passo.
 * tests/progetto.test.ts controlla che non ne manchi nessuno.
 */
export const MIGRAZIONI: Readonly<Record<number, Migrazione>> = {
  // 1 → 2: la stampante diventa una scelta del progetto (i progetti esistenti erano pensati per
  // la stampante di riferimento, che resta la loro) e il paralume può essere un modello importato
  // (nei progetti esistenti è sempre quello generato).
  1: (dati) => {
    const esportazione = dati['export'];
    const paralume = dati['paralume'];
    const oggetto = (v: unknown): v is Record<string, unknown> =>
      typeof v === 'object' && v !== null;
    return {
      ...dati,
      ...(oggetto(esportazione)
        ? { export: { stampante: sceltaPredefinita(), ...esportazione } }
        : {}),
      ...(oggetto(paralume) ? { paralume: { modello: null, ...paralume } } : {}),
    };
  },
  // 2 → 3: l'immagine unica del rilievo diventa un livello che fa tutto il giro e tutta
  // l'altezza, senza rotazione: la mappa di grigi composta è la stessa di prima.
  2: (dati) => {
    const paralume = dati['paralume'];
    if (!eOggetto(paralume) || !eOggetto(paralume['parete'])) return dati;
    const parete = paralume['parete'];
    const rilievo = parete['rilievo'];
    if (!eOggetto(rilievo)) return dati;
    const { immagineDataUrl, ...resto } = rilievo;
    const daImmagine =
      typeof immagineDataUrl === 'string' && immagineDataUrl
        ? [livelloImmagineIntero(immagineDataUrl)]
        : [];
    const livelli = Array.isArray(resto['livelli']) ? resto['livelli'] : daImmagine;
    return {
      ...dati,
      paralume: { ...paralume, parete: { ...parete, rilievo: { ...resto, livelli } } },
    };
  },
  // 3 → 4: sistema multimateriale e slicer scelti. Prima le zone colore erano pensate per l'AMS
  // lite della stampante di riferimento: ogni progetto riceve il predefinito della sua stampante
  // (per la A1 l'AMS lite, per una stampante senza sistema automatico il cambio manuale a quota).
  3: (dati) => {
    const esportazione = dati['export'];
    if (!eOggetto(esportazione)) return dati;
    const stampante = esportazione['stampante'];
    const idStampante =
      eOggetto(stampante) && typeof stampante['id'] === 'string'
        ? stampante['id']
        : sceltaPredefinita().id;
    return {
      ...dati,
      export: { ...multimaterialePredefinito(idStampante), ...esportazione },
    };
  },
  // 4 → 5: un progetto può essere la variante B di un altro (confronto A/B, compito 8.3a). I
  // progetti esistenti non lo sono.
  4: (dati) => {
    const meta = dati['meta'];
    if (!eOggetto(meta)) return dati;
    return { ...dati, meta: { variante: null, ...meta } };
  },
  // 5 → 6: «ricrea l'ombra» (compito 8.5a). Nei progetti esistenti l'immagine del pattern è
  // dell'utente, non una maschera calcolata dall'ombra.
  5: (dati) => {
    const paralume = dati['paralume'];
    if (!eOggetto(paralume) || !eOggetto(paralume['pattern'])) return dati;
    return {
      ...dati,
      paralume: { ...paralume, pattern: { ombra: null, ...paralume['pattern'] } },
    };
  },
  // 6 → 7: livelli `texture` nel rilievo (compito 13.6). I progetti esistenti non ne hanno e
  // restano uguali: la versione cambia perché un'app vecchia dica «versione più recente» invece di
  // «dati non validi».
  6: (dati) => dati,
  // 7 → 8: base personalizzata e alimentazione (compito 14.1). I progetti esistenti hanno la base
  // standard e il filo: la geometria resta la stessa.
  7: (dati) => {
    const lampada = dati['lampada'];
    if (!eOggetto(lampada) || !eOggetto(lampada['base'])) return dati;
    return {
      ...dati,
      lampada: {
        alimentazione: { tipo: 'filo' },
        ...lampada,
        base: {
          modo: 'standard',
          personalizzata: basePersonalizzataPredefinita(),
          ...lampada['base'],
        },
      },
    };
  },
};

/**
 * Porta i dati di una versione precedente alla versione corrente applicando i passi in sequenza
 * (1 → 2 → 3…). Senza `versioneSchema` il progetto è della versione 1.
 */
export function migra(
  dati: Record<string, unknown>,
  migrazioni: Readonly<Record<number, Migrazione>> = MIGRAZIONI,
  versioneFinale: number = VERSIONE_SCHEMA,
): Record<string, unknown> {
  const iniziale = dati['versioneSchema'];
  let versione = typeof iniziale === 'number' && Number.isInteger(iniziale) ? iniziale : 1;
  let migrati = dati;
  while (versione < versioneFinale) {
    const passo = migrazioni[versione];
    if (!passo)
      throw new Error(`Manca la migrazione dalla versione ${versione} alla ${versione + 1}`);
    versione += 1;
    migrati = { ...passo(migrati), versioneSchema: versione };
  }
  return migrati;
}

/** Valida un oggetto Progetto (da IndexedDB o già estratto da un file). */
export function leggiProgetto(dati: unknown): EsitoLettura {
  if (!eOggetto(dati)) {
    return { ok: false, errore: 'formato_sconosciuto', dettagli: [] };
  }
  const versione = dati['versioneSchema'];
  if (typeof versione === 'number' && versione > VERSIONE_SCHEMA) {
    const dettagli = [`versioneSchema ${versione} > ${VERSIONE_SCHEMA}`];
    return { ok: false, errore: 'versione_futura', dettagli };
  }

  // Una versione che non esiste (negativa) o una migrazione che fallisce: dati rovinati, non un
  // errore che ferma chi sta aprendo il file o l'archivio.
  let migrati: Record<string, unknown>;
  try {
    migrati = migra(dati);
  } catch (errore) {
    return { ok: false, errore: 'dati_non_validi', dettagli: [String(errore)] };
  }
  const esito = progettoSchema.safeParse(migrati);
  if (!esito.success) {
    const dettagli = esito.error.issues.map(
      (problema) => `${problema.path.join('.') || '(radice)'}: ${problema.message}`,
    );
    return { ok: false, errore: 'dati_non_validi', dettagli };
  }
  return { ok: true, progetto: esito.data };
}

export function progettoInJson(progetto: Progetto, adesso: Date = new Date()): string {
  const file = { formato: FORMATO_FILE, esportatoIl: adesso.toISOString(), progetto };
  return JSON.stringify(file, null, 2);
}

/**
 * Legge il testo di un file `.json` esportato. Il progetto importato riceve un id nuovo, così non
 * sovrascrive mai un progetto già presente nell'archivio (per esempio importando due volte lo stesso file).
 */
/** Legge un file `.json` scelto dall'utente, rifiutando subito quelli troppo grandi. */
export async function progettoDaFile(file: File, adesso: Date = new Date()): Promise<EsitoLettura> {
  if (file.size > DIMENSIONE_MASSIMA_PROGETTO) {
    return { ok: false, errore: 'file_troppo_grande', dettagli: [`${file.size} byte`] };
  }
  return progettoDaJson(await file.text(), adesso);
}

export function progettoDaJson(testo: string, adesso: Date = new Date()): EsitoLettura {
  let dati: unknown;
  try {
    dati = JSON.parse(testo);
  } catch (errore) {
    return { ok: false, errore: 'json_non_valido', dettagli: [String(errore)] };
  }
  return progettoDaDatiFile(dati, adesso);
}

/**
 * Come `progettoDaJson`, per un file già letto come JSON (lo usa anche il link del progetto,
 * src/app/linkProgetto.ts): controlla il formato, migra, valida e assegna un id nuovo.
 */
export function progettoDaDatiFile(dati: unknown, adesso: Date = new Date()): EsitoLettura {
  if (!eOggetto(dati) || dati['formato'] !== FORMATO_FILE) {
    return { ok: false, errore: 'formato_sconosciuto', dettagli: [] };
  }
  const esito = leggiProgetto(dati['progetto']);
  if (!esito.ok) return esito;
  const meta = { ...esito.progetto.meta, id: nuovoId(), modificatoIl: adesso.toISOString() };
  return { ok: true, progetto: { ...esito.progetto, meta } };
}

/** Nome di file sicuro su Windows, macOS e Linux, ricavato dal nome del progetto. */
export function nomeFileProgetto(progetto: Progetto): string {
  return `${baseNomeFile(progetto)}.lampalux.json`;
}

/** Parte comune dei nomi di file del progetto (senza estensione), es. «lampada-salotto». */
export function baseNomeFile(progetto: Progetto): string {
  const base = progetto.meta.nome
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9-_ ]+/g, '')
    .trim()
    .replace(/\s+/g, '-')
    .toLowerCase()
    .slice(0, 60);
  return base || 'progetto';
}
