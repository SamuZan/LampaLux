/**
 * Cartella da cui si serve l'app (compito 12.1). Predefinita `/` (sviluppo, build normale,
 * programma per Windows); `/LampaLux/` per GitHub Pages (`npm run build:pages`).
 * Usato solo da vite.config.ts al momento della build: funzioni pure, senza dipendenze.
 */

/** Nome della variabile d'ambiente letta da vite.config.ts. */
export const VARIABILE_BASE = 'LAMPALUX_BASE';

/**
 * Normalizza la base: sempre con barra iniziale e finale, senza barre doppie.
 * Nessun valore (o solo spazi/barre) → `/`. Es. `LampaLux` → `/LampaLux/`.
 */
export function normalizzaBase(valore: string | undefined): string {
  const parti = (valore ?? '')
    .trim()
    .split('/')
    .filter((p) => p.length > 0);
  return parti.length === 0 ? '/' : `/${parti.join('/')}/`;
}

/**
 * Campi del manifest della PWA che seguono la base. Con la base `/` restano `/` come prima di
 * 12.1: cambiare `id` cambierebbe l'identità dell'app già installata.
 */
export function campiManifestBase(base: string): { id: string; start_url: string; scope: string } {
  const b = normalizzaBase(base);
  return { id: b, start_url: b, scope: b };
}
