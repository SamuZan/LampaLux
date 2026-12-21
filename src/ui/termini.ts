/**
 * Termini del glossario dentro i testi di it.json.
 *
 * Sintassi: `[[id]]` mostra il termine del glossario (es. "Lumen (lm)"), `[[id|parola]]` mostra la
 * parola indicata. Dentro una frase conviene sempre la seconda forma, per accordarla al testo.
 * Esempio: "I [[lumen|lumen]] dicono quanta luce produce, la [[cct|temperatura di colore]] se è calda."
 * Il componente TestoConTermini trasforma ogni marcatore in un <GlossaryTerm>.
 */

export type PezzoTesto =
  { tipo: 'testo'; valore: string } | { tipo: 'termine'; id: string; testo: string | null };

const MARCATORE = /\[\[([a-z0-9]+(?:-[a-z0-9]+)*)(?:\|([^\]]+))?\]\]/g;

export function analizzaTesto(testo: string): PezzoTesto[] {
  const pezzi: PezzoTesto[] = [];
  let ultimo = 0;
  for (const corrispondenza of testo.matchAll(MARCATORE)) {
    const inizio = corrispondenza.index;
    if (inizio > ultimo) pezzi.push({ tipo: 'testo', valore: testo.slice(ultimo, inizio) });
    pezzi.push({ tipo: 'termine', id: corrispondenza[1] ?? '', testo: corrispondenza[2] ?? null });
    ultimo = inizio + corrispondenza[0].length;
  }
  if (ultimo < testo.length) pezzi.push({ tipo: 'testo', valore: testo.slice(ultimo) });
  return pezzi;
}

/** Id dei termini citati in un testo (per i test). */
export function terminiCitati(testo: string): string[] {
  return analizzaTesto(testo).flatMap((pezzo) => (pezzo.tipo === 'termine' ? [pezzo.id] : []));
}
