import { inDesktop } from './desktop.ts';

/**
 * Navigazione tra il wizard e le pagine informative, tramite l'ancora dell'indirizzo (#…).
 * Con l'ancora l'app funziona anche su un hosting statico senza configurare il server.
 *
 *   # (o nessuna)        pagina di inizio (esempi e progetti salvati)
 *   #progetto            wizard del progetto aperto
 *   #confronto           confronto A/B (A = progetto aperto, B scelto dal menu Progetto)
 *   #guida               Guida: funzioni, passi ed esempi spiegati per intero
 *   #guida/<parte>       Guida, posizionata su una parte dell'indice
 *   #crediti             Crediti e licenze
 *   #fonti               Fonti dei dati
 *   #fonti/<idFonte>     Fonti dei dati, posizionata sulla fonte (ancora fonte-<idFonte>)
 *   #installa            Installa l'app (app installabile e offline; non nella versione per Windows)
 *   #esempi-ui           esempi dei componenti (solo in sviluppo)
 */

export type Rotta =
  | { pagina: 'inizio' }
  | { pagina: 'app' }
  | { pagina: 'confronto' }
  | { pagina: 'guida'; parte: string | null }
  | { pagina: 'crediti' }
  | { pagina: 'fonti'; idFonte: string | null }
  | { pagina: 'installa' }
  | { pagina: 'esempi' };

export function leggiRotta(hash: string): Rotta {
  let percorso: string;
  try {
    percorso = decodeURIComponent(hash.replace(/^#\/?/, ''));
  } catch {
    return { pagina: 'inizio' };
  }
  if (percorso === 'progetto') return { pagina: 'app' };
  if (percorso === 'confronto') return { pagina: 'confronto' };
  if (percorso === 'guida') return { pagina: 'guida', parte: null };
  if (percorso.startsWith('guida/')) {
    return { pagina: 'guida', parte: percorso.slice('guida/'.length) || null };
  }
  if (percorso === 'crediti') return { pagina: 'crediti' };
  if (percorso === 'fonti') return { pagina: 'fonti', idFonte: null };
  if (percorso.startsWith('fonti/')) {
    return { pagina: 'fonti', idFonte: percorso.slice('fonti/'.length) || null };
  }
  if (percorso === 'installa' && !inDesktop()) return { pagina: 'installa' };
  if (percorso === 'esempi-ui') return { pagina: 'esempi' };
  return { pagina: 'inizio' };
}

export const INDIRIZZI = {
  inizio: '#',
  app: '#progetto',
  confronto: '#confronto',
  guida: '#guida',
  parteGuida: (parte: string) => `#guida/${encodeURIComponent(parte)}`,
  crediti: '#crediti',
  fonti: '#fonti',
  installa: '#installa',
  fonte: (idFonte: string) => `#fonti/${encodeURIComponent(idFonte)}`,
} as const;

/** Id dell'elemento HTML di una fonte nella pagina Fonti (SPECIFICA: ancora `#fonte-<id>`). */
export const idAncoraFonte = (idFonte: string) => `fonte-${idFonte}`;
