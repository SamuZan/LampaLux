import { createStore, del, entries, get, keys, set } from 'idb-keyval';
import { leggiProgetto, type ErroreProgetto } from './fileProgetto.ts';
import type { Progetto } from './schema.ts';

/**
 * Archivio dei progetti in IndexedDB (tramite idb-keyval).
 *
 * Due database separati, perché idb-keyval gestisce un solo object store per database:
 * - `lampalux-progetti` / `progetti`: chiave = meta.id, valore = Progetto;
 * - `lampalux-impostazioni` / `kv`: preferenze dell'app (per ora l'id dell'ultimo progetto aperto).
 */

const progetti = createStore('lampalux-progetti', 'progetti');
const impostazioni = createStore('lampalux-impostazioni', 'kv');
const CHIAVE_ULTIMO = 'ultimoProgettoId';

/**
 * Voce dell'elenco dei progetti salvati. Un progetto che non supera la validazione (dati rovinati,
 * versione più recente, migrazione mancante) resta nell'elenco come «non apribile», con il motivo:
 * nasconderlo farebbe sembrare perso il lavoro, che invece si può ancora scaricare.
 */
export type RiepilogoProgetto =
  | {
      id: string;
      nome: string;
      modificatoIl: string;
      apribile: true;
      /** Id del progetto di cui è una variante (`meta.variante.di`), o null. */
      varianteDi: string | null;
    }
  | {
      id: string;
      nome: string;
      modificatoIl: string | null;
      apribile: false;
      motivo: ErroreProgetto;
    };

/**
 * Riepiloghi già calcolati in questa sessione, per id, con la firma dei dati da cui vengono.
 * Validare un progetto intero (schema zod e migrazioni) costa: l'elenco rivalida solo le voci la
 * cui firma è cambiata. Ogni salvataggio cambia `meta.modificatoIl`, quindi anche la firma.
 */
const riepiloghiNoti = new Map<string, { firma: string; riepilogo: RiepilogoProgetto }>();

/** Firma dei dati salvati: versione dello schema e data di modifica; null = non si può dire. */
function firmaDi(valore: unknown): string | null {
  const modificatoIl = campoMeta(valore, 'modificatoIl');
  if (modificatoIl === null) return null;
  const versione = (valore as Record<string, unknown>)['versioneSchema'];
  return `${String(versione)}|${modificatoIl}`;
}

export async function salvaProgetto(progetto: Progetto): Promise<void> {
  await set(progetto.meta.id, progetto, progetti);
  const firma = firmaDi(progetto);
  if (firma)
    riepiloghiNoti.set(progetto.meta.id, { firma, riepilogo: riepilogoApribile(progetto) });
  await set(CHIAVE_ULTIMO, progetto.meta.id, impostazioni);
}

/** Restituisce null se il progetto non esiste o non supera la validazione. */
export async function caricaProgetto(id: string): Promise<Progetto | null> {
  const esito = leggiProgetto(await get<unknown>(id, progetti));
  return esito.ok ? esito.progetto : null;
}

/** Testo di un campo di `meta` in dati non validati, se c'è. */
function campoMeta(valore: unknown, campo: 'nome' | 'modificatoIl'): string | null {
  if (typeof valore !== 'object' || valore === null) return null;
  const meta = (valore as Record<string, unknown>)['meta'];
  if (typeof meta !== 'object' || meta === null) return null;
  const testo = (meta as Record<string, unknown>)[campo];
  return typeof testo === 'string' && testo.trim() ? testo : null;
}

function riepilogoApribile({ meta }: Progetto): RiepilogoProgetto {
  const { id, nome, modificatoIl, variante } = meta;
  return { id, nome, modificatoIl, apribile: true, varianteDi: variante?.di ?? null };
}

/** Riepilogo di una voce dell'archivio, validandola per intero. */
function riepiloga(chiave: string, valore: unknown): RiepilogoProgetto {
  let esito: ReturnType<typeof leggiProgetto>;
  try {
    esito = leggiProgetto(valore);
  } catch {
    // Una migrazione che fallisce non deve far sparire l'intero elenco.
    esito = { ok: false, errore: 'dati_non_validi', dettagli: [] };
  }
  if (esito.ok) return riepilogoApribile(esito.progetto);
  return {
    id: chiave,
    nome: campoMeta(valore, 'nome') ?? chiave,
    modificatoIl: campoMeta(valore, 'modificatoIl'),
    apribile: false,
    motivo: esito.errore,
  };
}

/**
 * Progetti salvati: prima gli apribili dal più recente, poi quelli non apribili. Si validano
 * solo le voci nuove o cambiate dall'ultimo elenco (vedi `riepiloghiNoti`).
 */
export async function elencaProgetti(): Promise<RiepilogoProgetto[]> {
  const voci = await entries<string, unknown>(progetti);
  const presenti = new Set<string>();
  const elenco = voci.map(([chiaveGrezza, valore]) => {
    const chiave = String(chiaveGrezza);
    presenti.add(chiave);
    const firma = firmaDi(valore);
    const noto = riepiloghiNoti.get(chiave);
    if (firma !== null && noto?.firma === firma) return noto.riepilogo;
    const riepilogo = riepiloga(chiave, valore);
    if (firma === null) riepiloghiNoti.delete(chiave);
    else riepiloghiNoti.set(chiave, { firma, riepilogo });
    return riepilogo;
  });
  // Voci eliminate altrove (per esempio da un'altra scheda del browser).
  for (const chiave of riepiloghiNoti.keys())
    if (!presenti.has(chiave)) riepiloghiNoti.delete(chiave);
  return elenco.sort(
    (a, b) =>
      Number(b.apribile) - Number(a.apribile) ||
      (b.modificatoIl ?? '').localeCompare(a.modificatoIl ?? ''),
  );
}

/** Dati salvati così come sono, senza validazione: per scaricare un progetto non apribile. */
export async function leggiProgettoGrezzo(id: string): Promise<unknown> {
  return get<unknown>(id, progetti);
}

export async function eliminaProgetto(id: string): Promise<void> {
  await del(id, progetti);
  riepiloghiNoti.delete(id);
  if ((await get<string>(CHIAVE_ULTIMO, impostazioni)) === id) {
    await del(CHIAVE_ULTIMO, impostazioni);
  }
}

/** true se nell'archivio non c'è nessun progetto, nemmeno uno non apribile (primo avvio). */
export async function archivioVuoto(): Promise<boolean> {
  return (await keys(progetti)).length === 0;
}

export async function caricaUltimoProgetto(): Promise<Progetto | null> {
  const id = await get<string>(CHIAVE_ULTIMO, impostazioni);
  return id ? caricaProgetto(id) : null;
}

export async function ricordaUltimoProgetto(id: string): Promise<void> {
  await set(CHIAVE_ULTIMO, id, impostazioni);
}
