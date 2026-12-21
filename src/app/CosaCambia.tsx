import { differenzeParametri } from '../confronto/differenze.ts';
import testi from '../i18n/testi.ts';
import type { Progetto } from '../store/schema.ts';
import { TestoConTermini } from '../ui/TestoConTermini.tsx';
import { perSezione, testoCambiamento } from './valoriConfronto.ts';

const SEZIONI: Readonly<Record<string, string>> = testi.confronto.sezioni;

/** «Cosa cambia»: i parametri diversi tra A e B, per sezione del wizard (compito 8.3b). */
export function CosaCambia({ a, b }: { a: Progetto; b: Progetto }) {
  const sezioni = perSezione(differenzeParametri(a, b));
  if (sezioni.length === 0) return <p>{testi.confronto.vista.nessunaDifferenza}</p>;
  return (
    <div className="confronto-cambia">
      {sezioni.map(([sezione, differenze]) => (
        <section key={sezione}>
          <h4>{SEZIONI[sezione] ?? sezione}</h4>
          <dl>
            {differenze.map((d) => (
              <div key={d.percorso}>
                <dt>
                  <TestoConTermini testo={d.etichetta} />
                </dt>
                <dd>{testoCambiamento(d, a, b)}</dd>
              </div>
            ))}
          </dl>
        </section>
      ))}
    </div>
  );
}
