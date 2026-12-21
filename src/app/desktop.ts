/**
 * Versione per Windows (fase 11). Il guscio Electron (desktop/main.ts) serve `dist/` dallo schema
 * `app://lampalux/` senza preload né API nella pagina: l'unico segno del desktop è il protocollo.
 * Questo è l'unico modulo dell'app che sa del desktop (compito 11.2).
 */
export function inDesktop(): boolean {
  return globalThis.location?.protocol === 'app:';
}
