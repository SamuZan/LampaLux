import { calcolaOmbraSole, type IngressoOmbraSole, type OmbraSole } from './clienteOmbraSole.ts';
import type { Richiesta, Risposta } from './clienteWorker.ts';

/** Web Worker dell'ombra del paralume al sole (compito 6.1a). La mappa torna trasferendo il buffer. */

interface AmbitoWorker {
  onmessage: ((evento: MessageEvent<Richiesta<IngressoOmbraSole>>) => void) | null;
  postMessage(messaggio: Risposta<OmbraSole>, trasferibili?: Transferable[]): void;
}
const ambito = self as unknown as AmbitoWorker;

ambito.onmessage = ({ data }) => {
  try {
    const risultato = calcolaOmbraSole(data.ingresso);
    ambito.postMessage(
      { id: data.id, ok: true, risultato },
      risultato.ok ? [risultato.rgba.buffer] : [],
    );
  } catch (errore) {
    const dettagli = errore instanceof Error ? errore.message : String(errore);
    ambito.postMessage({ id: data.id, ok: false, dettagli });
  }
};
