import { createStore, promisifyRequest } from 'idb-keyval';
import { z } from 'zod';
import { create } from 'zustand';
import { immagineIncorporata, LUNGHEZZA_MASSIMA_NOME_TEXTURE } from './schema.ts';
import { richiediPersistenza } from './spazio.ts';

/**
 * «Le mie texture» (compito 13.4): immagini dell'utente da riusare in più progetti, in IndexedDB.
 * Database a parte (idb-keyval gestisce un solo object store per database): `lampalux-texture` /
 * `texture`, chiave = id. Il progetto tiene sempre una copia dell'immagine: qui si può eliminare
 * senza cambiare nessun progetto.
 */

export const MASSIMO_TEXTURE_PERSONALI = 30;

const texturePersonaleSchema = z.object({
  id: z.string().min(1),
  nome: z.string().trim().min(1).max(LUNGHEZZA_MASSIMA_NOME_TEXTURE),
  /** PNG in grigio, al massimo 512 px di lato: 1 (bianco) = sporge. */
  immagineDataUrl: immagineIncorporata.pipe(z.string()),
  creataIl: z.iso.datetime(),
});

export type TexturePersonale = z.infer<typeof texturePersonaleSchema>;

/** `piena`: limite raggiunto; `spazio`: il browser non ha più posto; `archivio`: altro errore. */
export type ErroreRaccolta = 'piena' | 'spazio' | 'archivio';
export type EsitoRaccolta = { ok: true } | { ok: false; errore: ErroreRaccolta };

interface StatoRaccolta {
  /** Dalla più recente; null = non ancora letta. */
  voci: TexturePersonale[] | null;
  /** L'ultima lettura è fallita. */
  illeggibile: boolean;
}

export const useTexturePersonali = create<StatoRaccolta>(() => ({
  voci: null,
  illeggibile: false,
}));

const raccolta = createStore('lampalux-texture', 'texture');

/** Una voce rovinata si salta, senza cancellarla: potrebbe venire da una versione più recente. */
async function leggiValide(archivio: IDBObjectStore): Promise<TexturePersonale[]> {
  const grezze = await promisifyRequest<unknown[]>(archivio.getAll());
  return grezze.flatMap((grezza) => {
    const esito = texturePersonaleSchema.safeParse(grezza);
    return esito.success ? [esito.data] : [];
  });
}

export async function ricaricaTexturePersonali(): Promise<void> {
  try {
    const voci = await raccolta('readonly', leggiValide);
    voci.sort((a, b) => b.creataIl.localeCompare(a.creataIl));
    useTexturePersonali.setState({ voci, illeggibile: false });
  } catch (errore) {
    console.error('Raccolta delle texture non leggibile', errore);
    useTexturePersonali.setState({ illeggibile: true });
  }
}

/** Esegue una modifica in una sola transazione (tutto o niente) e poi rilegge la raccolta. */
async function modifica(
  lavoro: (archivio: IDBObjectStore) => Promise<EsitoRaccolta>,
): Promise<EsitoRaccolta> {
  let esito: EsitoRaccolta;
  try {
    esito = await raccolta('readwrite', async (archivio) => {
      const fatto = await lavoro(archivio);
      // Lo spazio può mancare anche solo alla chiusura della transazione.
      if (fatto.ok) await promisifyRequest(archivio.transaction);
      return fatto;
    });
  } catch (errore) {
    console.error('Raccolta delle texture non modificata', errore);
    const finito = (errore as { name?: unknown } | null)?.name === 'QuotaExceededError';
    esito = { ok: false, errore: finito ? 'spazio' : 'archivio' };
  }
  await ricaricaTexturePersonali();
  return esito;
}

/**
 * Aggiunge un'immagine. Se c'è già identica non la duplica e tiene il nome che ha. Con `sostituisce`
 * cambia invece l'immagine di quella voce, che tiene nome e data; se nel frattempo è sparita (altra
 * scheda) l'immagine si aggiunge, così il lavoro non si perde.
 */
export async function salvaTexturePersonale(
  nome: string,
  immagineDataUrl: string,
  sostituisce?: string,
): Promise<EsitoRaccolta> {
  const esito = await modifica(async (archivio) => {
    const nuova = texturePersonaleSchema.parse({
      id: crypto.randomUUID(),
      nome,
      immagineDataUrl,
      creataIl: new Date().toISOString(),
    });
    const voci = await leggiValide(archivio);
    const vecchia = voci.find((v) => v.id === sostituisce);
    if (vecchia) {
      await promisifyRequest(archivio.put({ ...vecchia, immagineDataUrl }, vecchia.id));
      return { ok: true };
    }
    if (!voci.some((v) => v.immagineDataUrl === immagineDataUrl)) {
      if (voci.length >= MASSIMO_TEXTURE_PERSONALI) return { ok: false, errore: 'piena' };
      await promisifyRequest(archivio.put(nuova, nuova.id));
    }
    return { ok: true };
  });
  // Come per i progetti: i dati vanno protetti dalla pulizia automatica del browser.
  if (esito.ok) void richiediPersistenza();
  return esito;
}

/** Cambia il nome; se nel frattempo la voce è sparita (altra scheda) non fa nulla. */
export function rinominaTexturePersonale(id: string, nome: string): Promise<EsitoRaccolta> {
  return modifica(async (archivio) => {
    const voce = (await leggiValide(archivio)).find((v) => v.id === id);
    if (voce)
      await promisifyRequest(archivio.put(texturePersonaleSchema.parse({ ...voce, nome }), id));
    return { ok: true };
  });
}

export function eliminaTexturePersonale(id: string): Promise<EsitoRaccolta> {
  return modifica(async (archivio) => {
    await promisifyRequest(archivio.delete(id));
    return { ok: true };
  });
}
