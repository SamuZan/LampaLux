/**
 * Cartella da cui si serve l'app (compito 12.1). Predefinita `/` (sviluppo, build normale,
 * programma per Windows); `/LampaLux/` per GitHub Pages (`npm run build:pages`).
 * Usato solo da vite.config.ts al momento della build: funzioni pure, senza dipendenze.
 */

/** Nome della variabile d'ambiente letta da vite.config.ts. */
export const VARIABILE_BASE = 'LAMPALUX_BASE';

/**
 * Variabile con l'origine pubblica del sito (es. `https://samuzan.github.io`), impostata solo da
 * `npm run build:pages` (revisione R12). Serve a scrivere URL assoluti nei `<meta>` dell'anteprima.
 */
export const VARIABILE_ORIGINE = 'LAMPALUX_ORIGINE';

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
 * Indirizzo del sito per i `<meta>` dell'anteprima (revisione R12). Con un'origine `https://…`
 * è assoluto (origine senza barra finale + base), altrimenti è la sola base, come prima: la build
 * normale e il programma per Windows non hanno un indirizzo pubblico. Origini non https ignorate.
 */
export function indirizzoSito(origine: string | undefined, base: string): string {
  const b = normalizzaBase(base);
  const o = (origine ?? '').trim().replace(/\/+$/, '');
  return /^https:\/\/[^/\s]+$/.test(o) ? `${o}${b}` : b;
}

/**
 * Campi del manifest della PWA che seguono la base. Con la base `/` restano `/` come prima di
 * 12.1: cambiare `id` cambierebbe l'identità dell'app già installata.
 */
export function campiManifestBase(base: string): { id: string; start_url: string; scope: string } {
  const b = normalizzaBase(base);
  return { id: b, start_url: b, scope: b };
}
