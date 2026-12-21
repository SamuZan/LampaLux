import { eDellUtente, type Lampadina } from '../data/schemaLampadina.ts';
import testi from '../i18n/testi.ts';

const t = testi.passoLampadina.badge;

/** «Verificata», «Da verificare» o «Inserita da te»: il testo dice lo stato, non solo il colore. */
export function BadgeLampadina({ lampadina: l }: { lampadina: Lampadina }) {
  const [classe, testo] = eDellUtente(l)
    ? ['utente', t.utente]
    : l.verified
      ? ['verificata', t.verificata]
      : ['da-verificare', t.daVerificare];
  return <span className={`badge badge--${classe}`}>{testo}</span>;
}
