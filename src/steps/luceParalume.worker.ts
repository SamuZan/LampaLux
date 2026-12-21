import type { Richiesta, Risposta } from '../render/clienteWorker.ts';
import type { IngressoLuceParalume } from './clienteLuceParalume.ts';
import { calcolaLuce, type RisultatoLuce } from './risultatiProgetto.ts';

/** Web Worker della luce del paralume per il pannello dei risultati (compito 7.7). */

interface AmbitoWorker {
  onmessage: ((evento: MessageEvent<Richiesta<IngressoLuceParalume>>) => void) | null;
  postMessage(messaggio: Risposta<RisultatoLuce>): void;
}
const ambito = self as unknown as AmbitoWorker;

ambito.onmessage = ({ data }) => {
  try {
    const { progetto, lampadina, dati } = data.ingresso;
    ambito.postMessage({
      id: data.id,
      ok: true,
      risultato: calcolaLuce(progetto, lampadina, dati),
    });
  } catch (errore) {
    const dettagli = errore instanceof Error ? errore.message : String(errore);
    ambito.postMessage({ id: data.id, ok: false, dettagli });
  }
};
