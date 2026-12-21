import { LOCALE } from '../i18n/lingua.ts';

/** Funzioni numeriche dei controlli (Slider): limiti, passo, formato della lingua scelta. */

export function limita(valore: number, min: number, max: number): number {
  return Math.min(Math.max(valore, min), max);
}

/** Numero di decimali di un passo: 0.1 → 1, 0.25 → 2, 5 → 0. */
export function decimaliDelPasso(passo: number): number {
  if (!Number.isFinite(passo) || Number.isInteger(passo)) return 0;
  const testo = passo.toString();
  const esponente = /e-(\d+)$/.exec(testo);
  if (esponente) return Number(esponente[1]);
  return testo.split('.')[1]?.length ?? 0;
}

/**
 * Porta il valore sul passo più vicino partendo da `min` e lo limita all'intervallo.
 * Arrotonda ai decimali del passo per evitare risultati come 0.30000000000000004.
 */
export function arrotondaAlPasso(valore: number, min: number, max: number, passo: number): number {
  const decimali = decimaliDelPasso(passo);
  const passi = passo > 0 ? Math.round((valore - min) / passo) : 0;
  const sulPasso = passo > 0 ? min + passi * passo : valore;
  return Number(limita(sulPasso, min, max).toFixed(decimali));
}

/** Legge un numero scritto dall'utente, con la virgola o con il punto. null se non è un numero. */
export function leggiNumero(testo: string): number | null {
  const pulito = testo.trim().replace(/\s/g, '').replace(',', '.');
  if (!/^[-+]?(\d+\.?\d*|\.\d+)$/.test(pulito)) return null;
  const valore = Number(pulito);
  return Number.isFinite(valore) ? valore : null;
}

const formati = new Map<number, Intl.NumberFormat>();

/**
 * Formato della lingua scelta con un numero fisso di decimali (1,6 o 1.6 · 1200). Senza migliaia:
 * il testo deve poter essere riletto da `leggiNumero`, dove il punto vale come virgola decimale.
 */
export function formattaNumero(valore: number, decimali: number): string {
  let formato = formati.get(decimali);
  if (!formato) {
    formato = new Intl.NumberFormat(LOCALE, {
      minimumFractionDigits: decimali,
      maximumFractionDigits: decimali,
      useGrouping: false,
    });
    formati.set(decimali, formato);
  }
  return formato.format(valore);
}
