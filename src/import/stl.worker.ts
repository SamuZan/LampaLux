import { codificaMesh, leggiStl, type ErroreStl } from './stl.ts';

/**
 * Web Worker che legge un file STL (CONTRIBUTING.it.md: la geometria pesante non gira nel thread
 * principale). Riceve i byte del file e risponde con il modello già codificato per il progetto.
 */

export type RispostaStl =
  | {
      ok: true;
      triangoli: number;
      ingombroMm: { x: number; y: number; z: number };
      posizioni: string;
      indici: string;
    }
  | { ok: false; errore: ErroreStl; dettagli: string[] };

interface AmbitoWorker {
  onmessage: ((evento: MessageEvent<ArrayBuffer>) => void) | null;
  postMessage(messaggio: RispostaStl): void;
}
const ambito = self as unknown as AmbitoWorker;

ambito.onmessage = ({ data }) => {
  const esito = leggiStl(data);
  if (!esito.ok) {
    ambito.postMessage(esito);
    return;
  }
  const { triangoli, ingombroMm } = esito.modello;
  ambito.postMessage({ ok: true, triangoli, ingombroMm, ...codificaMesh(esito.modello) });
};
