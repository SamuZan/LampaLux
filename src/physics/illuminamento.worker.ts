import type { RichiestaIlluminamento, RispostaIlluminamento } from './clienteIlluminamento.ts';
import { calcolaIlluminamento, PARETI_STANZA } from './illuminamento.ts';

/**
 * Web Worker dell'illuminamento della stanza (compito 5.3b; luce del giorno dal 6.1b): il calcolo
 * (radiosity e griglie) può
 * durare qualche centinaio di millisecondi e non deve bloccare l'interfaccia. Le griglie tornano
 * trasferendo i buffer, senza copiarli.
 */

interface AmbitoWorker {
  onmessage: ((evento: MessageEvent<RichiestaIlluminamento>) => void) | null;
  postMessage(messaggio: RispostaIlluminamento, trasferibili?: Transferable[]): void;
}
const ambito = self as unknown as AmbitoWorker;

ambito.onmessage = ({ data }) => {
  try {
    const risultato = calcolaIlluminamento(data.ingresso);
    const griglie = [
      risultato.pavimento,
      risultato.pianoLavoro,
      ...PARETI_STANZA.map((p) => risultato.pareti[p]),
    ];
    const buffer = griglie.flatMap((g) => [
      g.lux.buffer,
      g.luxDiretti.buffer,
      ...(g.escluso ? [g.escluso.buffer] : []),
      ...(g.luxGiorno ? [g.luxGiorno.buffer] : []),
      ...(g.fattoreLuceDiurna ? [g.fattoreLuceDiurna.buffer] : []),
    ]);
    for (const o of risultato.occhi) {
      buffer.push(o.luxLampada.buffer);
      if (o.luxGiorno) buffer.push(o.luxGiorno.buffer);
      if (o.escluso) buffer.push(o.escluso.buffer);
    }
    ambito.postMessage({ id: data.id, ok: true, risultato }, buffer);
  } catch (errore) {
    const dettagli = errore instanceof Error ? errore.message : String(errore);
    ambito.postMessage({ id: data.id, ok: false, dettagli });
  }
};
