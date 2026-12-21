import { LOCALE } from './lingua.ts';

/** Sostituisce i segnaposto `{nome}` di un testo di it.json con i valori indicati. */
export function formatta(testo: string, valori: Record<string, string | number>): string {
  return testo.replace(/\{(\w+)\}/g, (intero, chiave: string) =>
    chiave in valori ? String(valori[chiave]) : intero,
  );
}

/** Testo per confronti di ricerca: minuscolo e senza accenti ("Città" → "citta"). */
export function normalizzaPerRicerca(testo: string): string {
  return testo
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

/** Data di oggi in ora locale (AAAA-MM-GG). */
export function oggi(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

const formatoMb = new Intl.NumberFormat(LOCALE, {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
});
const formatoGb = new Intl.NumberFormat(LOCALE, { maximumFractionDigits: 2 });

/** Byte in MB con una cifra decimale («4,4 MB»); da 1 GB in su in GB («2,5 GB»). */
export function formattaByte(byte: number): string {
  const mb = byte / 1_000_000;
  if (mb >= 1000) return `${formatoGb.format(mb / 1000)} GB`;
  return `${formatoMb.format(mb)} MB`;
}
