/**
 * Memoria del browser (compito 8.1a): quanto spazio usano i dati di Lampalux e se il browser ha
 * promesso di non cancellarli. Funzioni senza React, che non fanno nulla dove l'API manca
 * (browser vecchi, test in Node).
 */

export interface Spazio {
  /** Byte usati dai dati del sito (IndexedDB, cache del service worker…). */
  usatoByte: number;
  /** Byte che il browser concede al sito. */
  quotaByte: number;
  /** true = archiviazione persistente concessa; false = negata; null = il browser non lo dice. */
  persistente: boolean | null;
}

type GestoreMemoria = Partial<StorageManager> | undefined;

const gestore = (): GestoreMemoria =>
  typeof navigator === 'undefined' ? undefined : (navigator.storage as GestoreMemoria);

let richiesta: Promise<boolean> | null = null;

/**
 * Chiede al browser di non cancellare i dati del sito quando lo spazio scarseggia. Si chiede una
 * volta sola per sessione (la risposta non cambia); false se negata o non disponibile.
 */
export function richiediPersistenza(): Promise<boolean> {
  if (!richiesta) {
    const persist = gestore()?.persist;
    richiesta = persist
      ? persist.call(navigator.storage).catch(() => false)
      : Promise.resolve(false);
  }
  return richiesta;
}

/** Solo per i test: dimentica la risposta della richiesta precedente. */
export function azzeraRichiestaPersistenza(): void {
  richiesta = null;
}

/** Spazio usato e quota, o null se il browser non li espone. */
export async function stimaSpazio(): Promise<Spazio | null> {
  const g = gestore();
  if (!g?.estimate) return null;
  try {
    const stima = await g.estimate.call(navigator.storage);
    const persistente = g.persisted ? await g.persisted.call(navigator.storage) : null;
    return { usatoByte: stima.usage ?? 0, quotaByte: stima.quota ?? 0, persistente };
  } catch {
    return null;
  }
}
