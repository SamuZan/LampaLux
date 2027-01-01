import { useEffect } from 'react';
import { INDIRIZZI } from '../app/rotte.ts';
import testi from '../i18n/testi.ts';
import { ESEMPI } from '../store/esempi.ts';
import { ID_STEP, type IdStep } from '../store/progetto.ts';
import { TestoConTermini } from '../ui/TestoConTermini.tsx';
import { PaginaInfo } from './PaginaInfo.tsx';
import litofania from './immagini/litofania.webp';
import passoExport from './immagini/passo-export.webp';
import passoForma from './immagini/passo-forma.webp';
import passoLampadina from './immagini/passo-lampadina.webp';
import passoMateriale from './immagini/passo-materiale.webp';
import passoStanza from './immagini/passo-stanza.webp';
import passoTipo from './immagini/passo-tipo.webp';
import stanzaGiorno from './immagini/stanza-giorno.webp';
import stanzaLux from './immagini/stanza-lux.webp';
import stanzaNotte from './immagini/stanza-notte.webp';

const t = testi.guida;

/** Immagini del programma, nell'ordine delle prime voci di `testi.guida.funzioni`. */
const FIGURE = [stanzaLux, litofania, stanzaGiorno];

const PASSI: Record<IdStep, string> = {
  tipo: passoTipo,
  forma: passoForma,
  lampadina: passoLampadina,
  materiale: passoMateriale,
  stanza: passoStanza,
  simulazione: stanzaNotte,
  export: passoExport,
};

/** Una lampada accesa per esempio: `esempio-<id>.webp`. */
const FOTO_ESEMPI = import.meta.glob<string>('./immagini/esempio-*.webp', {
  eager: true,
  import: 'default',
});

/** Parti a cui porta l'indice: l'indirizzo è `#guida/<parte>`. */
const idParte = (parte: string) => `guida-${parte}`;

/** Le immagini accompagnano il testo, che dice già tutto: per i lettori di schermo sono decorative. */
const Figura = ({ src }: { src: string }) => (
  <img src={src} width={900} height={600} loading="lazy" alt="" />
);

/**
 * Pagina «Guida»: che cosa fa Lampalux, i sette passi e gli esempi, spiegati per intero. La pagina
 * di inizio ne mostra solo una versione breve.
 */
export default function Guida({ parte }: { parte: string | null }) {
  const descrizioni: Record<string, string | undefined> = testi.galleria.descrizioni;

  useEffect(() => {
    if (!parte) return;
    const elemento = document.getElementById(idParte(parte));
    elemento?.scrollIntoView();
    elemento?.focus({ preventScroll: true });
  }, [parte]);

  const voce = (id: string, testo: string) => (
    <a href={INDIRIZZI.parteGuida(id)} aria-current={parte === id ? 'location' : undefined}>
      {testo}
    </a>
  );

  return (
    <PaginaInfo titolo={t.titolo} pagina="guida" focusSulTitolo={parte === null}>
      <p className="pagina-info-intro">{t.intro}</p>

      <div className="guida">
        <nav className="guida-indice" aria-label={t.indice}>
          <ul>
            <li>{voce('funzioni', t.funzioni.titolo)}</li>
            <li>
              {voce('percorso', t.percorso.titolo)}
              <ol>
                {ID_STEP.map((id) => (
                  <li key={id}>{voce(id, testi.step[id].nome)}</li>
                ))}
              </ol>
            </li>
            <li>{voce('esempi', t.esempi.titolo)}</li>
          </ul>
        </nav>

        <div>
          <section aria-labelledby={idParte('funzioni')}>
            <h2 id={idParte('funzioni')} tabIndex={-1}>
              {t.funzioni.titolo}
            </h2>
            <p>{t.funzioni.intro}</p>
            <div className="guida-voci">
              {t.funzioni.voci.map((v, i) => {
                const figura = FIGURE[i];
                return (
                  <section key={v.titolo} className={figura ? 'guida-riga' : undefined}>
                    {figura && <Figura src={figura} />}
                    <div>
                      <h3>{v.titolo}</h3>
                      <p>
                        <TestoConTermini testo={v.testo} />
                      </p>
                    </div>
                  </section>
                );
              })}
            </div>
          </section>

          <section aria-labelledby={idParte('percorso')}>
            <h2 id={idParte('percorso')} tabIndex={-1}>
              {t.percorso.titolo}
            </h2>
            <p>{t.percorso.intro}</p>
            <ol className="guida-passi">
              {ID_STEP.map((id, i) => (
                <li key={id} id={idParte(id)} tabIndex={-1} className="guida-riga">
                  <Figura src={PASSI[id]} />
                  <div>
                    <h3>
                      <span className="guida-numero">{i + 1}</span> {testi.step[id].nome}
                    </h3>
                    <p>{t.percorso.passi[id].testo}</p>
                    <ul>
                      {t.percorso.passi[id].punti.map((punto) => (
                        <li key={punto}>
                          <TestoConTermini testo={punto} />
                        </li>
                      ))}
                    </ul>
                  </div>
                </li>
              ))}
            </ol>
          </section>

          <section aria-labelledby={idParte('esempi')}>
            <h2 id={idParte('esempi')} tabIndex={-1}>
              {t.esempi.titolo}
            </h2>
            <p>
              {t.esempi.intro} <a href={INDIRIZZI.inizio}>{t.esempi.vai}</a>
            </p>
            <div className="guida-voci">
              {ESEMPI.map(({ id, progetto }) => {
                const foto = FOTO_ESEMPI[`./immagini/esempio-${id}.webp`];
                return (
                  <section key={id}>
                    {foto && <img src={foto} width={640} height={480} loading="lazy" alt="" />}
                    <h3>{progetto.meta.nome}</h3>
                    <p>
                      <TestoConTermini testo={descrizioni[id] ?? ''} />
                    </p>
                  </section>
                );
              })}
            </div>
          </section>
        </div>
      </div>
    </PaginaInfo>
  );
}
