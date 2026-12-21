import {
  calcolaMappaParalume,
  type RichiestaMappa,
  type RispostaMappa,
} from './clienteMappaParalume.ts';

/**
 * Web Worker della cubemap di trasmissione del paralume (compito 5.3e). La mappa torna trasferendo
 * il buffer, senza copiarlo.
 */

interface AmbitoWorker {
  onmessage: ((evento: MessageEvent<RichiestaMappa>) => void) | null;
  postMessage(messaggio: RispostaMappa, trasferibili?: Transferable[]): void;
}
const ambito = self as unknown as AmbitoWorker;

ambito.onmessage = ({ data }) => {
  try {
    const risultato = calcolaMappaParalume(data.ingresso);
    ambito.postMessage(
      { id: data.id, ok: true, risultato },
      risultato.ok ? [risultato.mappa.bande.buffer] : [],
    );
  } catch (errore) {
    const dettagli = errore instanceof Error ? errore.message : String(errore);
    ambito.postMessage({ id: data.id, ok: false, dettagli });
  }
};
