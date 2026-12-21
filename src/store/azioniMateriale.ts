import { sceltaSistema } from '../data/multimateriale.ts';
import { nuovoId } from './predefiniti.ts';
import { useApp } from './progetto.ts';
import type { Progetto } from './schema.ts';

/**
 * Azioni delle zone colore dello step 4 (compito 7.1b). Come in azioniStanza.ts: funzioni pure
 * `(zone, …) → zone` e in fondo le azioni che le applicano allo store.
 *
 * Invariante: `materiale.zone` è vuoto (un solo colore, `materiale.filamentId`) oppure ha almeno
 * due fasce **contigue e ordinate dal basso**, la prima da 0 e l'ultima fino a 1, ognuna alta
 * almeno `FASCIA_MINIMA`. Ogni funzione restituisce zone che rispettano l'invariante.
 */

export type Zona = Progetto['materiale']['zone'][number];

/** Altezza minima di una fascia (frazione dell'altezza del paralume): scelta dell'interfaccia. */
export const FASCIA_MINIMA = 0.02;
/** Passo dei confini con la tastiera (frazione dell'altezza): scelta dell'interfaccia. */
export const PASSO_CONFINE = 0.01;
/** Le quote si salvano arrotondate al millesimo. */
const arrotonda = (x: number) => Math.round(x * 1000) / 1000;

/**
 * Riporta un elenco qualsiasi all'invariante: ordina per `da`, rende contigui i confini (ognuno a
 * metà tra la fine di una fascia e l'inizio della successiva), allarga le fasce troppo basse.
 * Con meno di due fasce restituisce [].
 */
export function normalizzaZone(zone: readonly Zona[]): Zona[] {
  if (zone.length < 2) return [];
  const ordinate = [...zone].sort((x, y) => x.da - y.da).slice(0, Math.floor(1 / FASCIA_MINIMA));
  const n = ordinate.length;
  // Confini interni, poi spinti in modo che ogni fascia sia alta almeno FASCIA_MINIMA.
  const confini = ordinate.slice(1).map((z, k) => {
    const precedente = ordinate[k] as Zona;
    const c = (precedente.a + z.da) / 2;
    return Number.isFinite(c) ? c : (k + 1) / n;
  });
  for (let k = 0; k < confini.length; k++) {
    const minimo = (k === 0 ? 0 : (confini[k - 1] as number)) + FASCIA_MINIMA;
    const massimo = 1 - (confini.length - k) * FASCIA_MINIMA;
    confini[k] = arrotonda(Math.min(Math.max(confini[k] as number, minimo), massimo));
  }
  return ordinate.map((z, k) => ({
    ...z,
    da: k === 0 ? 0 : (confini[k - 1] as number),
    a: k === n - 1 ? 1 : (confini[k] as number),
  }));
}

/** Due fasce a metà altezza, entrambe con il filamento principale: il punto di partenza. */
export function zoneIniziali(filamentId: string): Zona[] {
  return [
    { id: nuovoId(), filamentId, da: 0, a: 0.5 },
    { id: nuovoId(), filamentId, da: 0.5, a: 1 },
  ];
}

/** Divide a metà la fascia `id` (stesso filamento); se è troppo bassa non cambia nulla. */
export function conFasciaDivisa(
  zone: readonly Zona[],
  id: string,
  nuovoFilamento?: string,
): Zona[] {
  const k = zone.findIndex((z) => z.id === id);
  const zona = zone[k];
  if (!zona || zona.a - zona.da < 2 * FASCIA_MINIMA) return [...zone];
  const meta = arrotonda((zona.da + zona.a) / 2);
  const sopra: Zona = {
    id: nuovoId(),
    filamentId: nuovoFilamento ?? zona.filamentId,
    da: meta,
    a: zona.a,
  };
  return normalizzaZone([...zone.slice(0, k), { ...zona, a: meta }, sopra, ...zone.slice(k + 1)]);
}

/**
 * Aggiunge una fascia in cima con il filamento dato: prende la metà alta della fascia più alta, o
 * della fascia più spessa se quella in cima è troppo bassa.
 */
export function conFasciaAggiunta(zone: readonly Zona[], filamentId: string): Zona[] {
  const cima = zone[zone.length - 1];
  if (!cima) return [];
  const bersaglio =
    cima.a - cima.da >= 2 * FASCIA_MINIMA
      ? cima
      : zone.reduce((x, y) => (y.a - y.da > x.a - x.da ? y : x), cima);
  return conFasciaDivisa(zone, bersaglio.id, filamentId);
}

/**
 * Sposta il confine tra la fascia `indice` e la successiva, tenendo entrambe alte almeno
 * FASCIA_MINIMA.
 */
export function conConfineSpostato(
  zone: readonly Zona[],
  indice: number,
  posizione: number,
): Zona[] {
  const sotto = zone[indice];
  const sopra = zone[indice + 1];
  if (!sotto || !sopra || !Number.isFinite(posizione)) return [...zone];
  const c = arrotonda(
    Math.min(Math.max(posizione, sotto.da + FASCIA_MINIMA), sopra.a - FASCIA_MINIMA),
  );
  return zone.map((z, k) =>
    k === indice ? { ...z, a: c } : k === indice + 1 ? { ...z, da: c } : z,
  );
}

/**
 * Elimina la fascia `id`: lo spazio va alla fascia sotto (o a quella sopra, se era la prima). Se
 * resta una fascia sola il risultato è [] (vedi `eliminaFascia`).
 */
export function senzaFascia(zone: readonly Zona[], id: string): Zona[] {
  const k = zone.findIndex((z) => z.id === id);
  const zona = zone[k];
  if (!zona) return [...zone];
  const resto = zone.filter((z) => z.id !== id);
  if (resto.length < 2) return [];
  return resto.map((z, j) => {
    if (k > 0 && j === k - 1) return { ...z, a: zona.a };
    if (k === 0 && j === 0) return { ...z, da: 0 };
    return z;
  });
}

export function conFilamentoFascia(zone: readonly Zona[], id: string, filamentId: string): Zona[] {
  return zone.map((z) => (z.id === id ? { ...z, filamentId } : z));
}

// ── Azioni sullo store ──────────────────────────────────────────────────────

function modificaZone(cambia: (zone: readonly Zona[]) => Zona[]): void {
  const { progetto, aggiornaSezione } = useApp.getState();
  aggiornaSezione('materiale', { zone: cambia(progetto.materiale.zone) });
}

/** Attiva le fasce (serve un filamento principale) o le toglie tornando al solo filamento principale. */
export function attivaZone(attive: boolean): void {
  const { progetto, aggiornaSezione } = useApp.getState();
  const { filamentId, zone } = progetto.materiale;
  if (!attive) aggiornaSezione('materiale', { zone: [] });
  else if (zone.length === 0 && filamentId !== null)
    aggiornaSezione('materiale', { zone: zoneIniziali(filamentId) });
}

export const aggiungiFascia = (filamentId: string) =>
  modificaZone((z) => conFasciaAggiunta(z, filamentId));

export const dividiFascia = (id: string) => modificaZone((z) => conFasciaDivisa(z, id));

export const spostaConfine = (indice: number, posizione: number) =>
  modificaZone((z) => conConfineSpostato(z, indice, posizione));

export const impostaFilamentoFascia = (id: string, filamentId: string) =>
  modificaZone((z) => conFilamentoFascia(z, id, filamentId));

/**
 * Elimina una fascia. Se ne resta una sola, le fasce si tolgono e il suo filamento diventa il
 * filamento principale (il paralume resta del colore che si vedeva).
 */
export function eliminaFascia(id: string): void {
  const { progetto, aggiornaSezione } = useApp.getState();
  const { zone } = progetto.materiale;
  const resto = senzaFascia(zone, id);
  if (resto.length > 0) aggiornaSezione('materiale', { zone: resto });
  else {
    const rimasta = zone.find((z) => z.id !== id);
    aggiornaSezione('materiale', {
      zone: [],
      ...(rimasta ? { filamentId: rimasta.filamentId } : {}),
    });
  }
}

/** Sceglie il sistema multimateriale e lo slicer della sua famiglia 3MF. */
export function impostaSistemaMultimateriale(sistemaId: string): void {
  const { progetto, aggiornaSezione } = useApp.getState();
  const scelta = sceltaSistema(progetto.export.stampante.id, sistemaId);
  if (scelta) aggiornaSezione('export', scelta);
}
