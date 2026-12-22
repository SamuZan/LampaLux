import { LOCALE } from '../i18n/lingua.ts';
import { useState } from 'react';
import {
  contaLicenze,
  creditiManualiSchema,
  famigliaLicenza,
  filtraPacchetti,
  licenzeGenerateSchema,
  type Pacchetto,
} from '../data/crediti.ts';
import creditiManuali from '../data/credits.manual.json';
import { TEXTURE } from '../data/texture.ts';
import testi from '../i18n/testi.ts';
import { formatta } from '../i18n/formatta.ts';
import { LinkEsterno } from '../ui/LinkEsterno.tsx';
import { Richiudibile } from '../ui/Richiudibile.tsx';
import { Warning } from '../ui/Warning.tsx';
import { PaginaInfo } from './PaginaInfo.tsx';

/**
 * Pagina "Crediti e licenze" (docs/SPECIFICA.md, "Pagine informative", A).
 * Dati: src/data/generated/licenses.json (npm run licenses), src/data/credits.manual.json e, per le
 * texture, src/data/texture/catalogo.json.
 */

// Il file generato può mancare (es. subito dopo il clone): con glob l'assenza non rompe la build.
const fileGenerati = import.meta.glob<unknown>('../data/generated/licenses.json', {
  eager: true,
  import: 'default',
});
const datiGenerati = Object.values(fileGenerati)[0];
const licenze = datiGenerati === undefined ? null : licenzeGenerateSchema.safeParse(datiGenerati);
const crediti = creditiManualiSchema.parse(creditiManuali);

const t = testi.crediti;
const nomiTexture: Readonly<Record<string, string>> = testi.texture.nomi;
const formatoData = new Intl.DateTimeFormat(LOCALE, { dateStyle: 'long', timeStyle: 'short' });
const formatoGiorno = new Intl.DateTimeFormat(LOCALE, { dateStyle: 'long' });

function BadgeLicenza({ licenza }: { licenza: string }) {
  return <span className={`badge badge--${famigliaLicenza(licenza)}`}>{licenza}</span>;
}

function SchedaPacchetto({ pacchetto: p }: { pacchetto: Pacchetto }) {
  return (
    <li className="scheda">
      <div className="scheda-testa">
        <h4>
          {p.nome} <span className="scheda-versione">{p.versione}</span>
        </h4>
        <BadgeLicenza licenza={p.licenza} />
      </div>
      {p.autore && (
        <p className="scheda-riga">
          {t.librerie.autore}: {p.autore}
        </p>
      )}
      {(p.repository || p.homepage) && (
        <p className="scheda-riga scheda-link">
          {p.repository && <LinkEsterno href={p.repository}>{t.librerie.repository}</LinkEsterno>}
          {p.homepage && p.homepage !== p.repository && (
            <LinkEsterno href={p.homepage}>{t.librerie.sito}</LinkEsterno>
          )}
        </p>
      )}
      {p.motivoEccezione && <p className="scheda-riga nota">{p.motivoEccezione}</p>}
      <Richiudibile titolo={t.librerie.testoLicenza}>
        <pre className="testo-licenza">{p.testoLicenza ?? t.librerie.senzaTesto}</pre>
      </Richiudibile>
      {p.testoNotice && (
        <Richiudibile titolo={t.librerie.notice}>
          <pre className="testo-licenza">{p.testoNotice}</pre>
        </Richiudibile>
      )}
    </li>
  );
}

function ElencoPacchetti({ pacchetti }: { pacchetti: Pacchetto[] }) {
  return (
    <ul className="schede">
      {pacchetti.map((p) => (
        <SchedaPacchetto key={p.id} pacchetto={p} />
      ))}
    </ul>
  );
}

function SezioneLibrerie({ pacchetti }: { pacchetti: Pacchetto[] }) {
  const [ricerca, setRicerca] = useState('');
  const [licenza, setLicenza] = useState('tutte');

  const distribuiti = pacchetti.filter((p) => p.distribuito);
  const nonDistribuiti = pacchetti.filter((p) => !p.distribuito);
  const filtrati = filtraPacchetti(distribuiti, { testo: ricerca, licenza });
  const dirette = filtrati.filter((p) => p.diretta);
  const indirette = filtrati.filter((p) => !p.diretta);
  const filtroAttivo = ricerca.trim() !== '' || licenza !== 'tutte';

  return (
    <section aria-labelledby="titolo-librerie">
      <h2 id="titolo-librerie">{t.librerie.titolo}</h2>
      <p>{t.librerie.intro}</p>

      <div className="filtri" role="search">
        <label>
          <span className="solo-lettori">{t.librerie.cerca}</span>
          <input
            type="search"
            placeholder={t.librerie.cerca}
            value={ricerca}
            onChange={(evento) => setRicerca(evento.target.value)}
          />
        </label>
        <label>
          <span>{t.librerie.filtroLicenza}</span>
          <select value={licenza} onChange={(evento) => setLicenza(evento.target.value)}>
            <option value="tutte">{t.librerie.tutte}</option>
            {contaLicenze(distribuiti).map(([nome, n]) => (
              <option key={nome} value={nome}>
                {formatta(t.librerie.opzioneLicenza, { licenza: nome, n })}
              </option>
            ))}
          </select>
        </label>
      </div>
      <p className="nota" aria-live="polite">
        {formatta(t.librerie.conteggio, { n: filtrati.length, totale: distribuiti.length })}
      </p>

      {filtrati.length === 0 && <p>{t.librerie.nessuna}</p>}

      {dirette.length > 0 && (
        <>
          <h3>{formatta(t.librerie.dirette, { n: dirette.length })}</h3>
          <ElencoPacchetti pacchetti={dirette} />
        </>
      )}

      {indirette.length > 0 &&
        (filtroAttivo ? (
          <>
            <h3>{formatta(t.librerie.indirette, { n: indirette.length })}</h3>
            <ElencoPacchetti pacchetti={indirette} />
          </>
        ) : (
          <Richiudibile
            className="gruppo"
            titolo={formatta(t.librerie.indirette, { n: indirette.length })}
          >
            <p className="nota">{t.librerie.indiretteIntro}</p>
            <ElencoPacchetti pacchetti={indirette} />
          </Richiudibile>
        ))}

      {nonDistribuiti.length > 0 && (
        <Richiudibile
          className="gruppo"
          titolo={formatta(t.librerie.nonDistribuiti, { n: nonDistribuiti.length })}
        >
          <p className="nota">{t.librerie.nonDistribuitiIntro}</p>
          <ElencoPacchetti pacchetti={nonDistribuiti} />
        </Richiudibile>
      )}
    </section>
  );
}

export default function Crediti() {
  const dati = licenze?.success ? licenze.data : null;

  return (
    <PaginaInfo titolo={t.titolo} pagina="crediti">
      <p className="pagina-info-intro">{t.intro}</p>

      {/* 1. Lampalux */}
      <section aria-labelledby="titolo-app">
        <h2 id="titolo-app">{testi.app.titolo}</h2>
        <dl className="dati">
          <dt>{t.app.versione}</dt>
          <dd>{dati?.app.versione ?? t.app.nonDisponibile}</dd>
          <dt>{t.app.commit}</dt>
          <dd>
            <code>{dati?.app.commit ?? t.app.nonDisponibile}</code>
          </dd>
          <dt>{t.app.dataDati}</dt>
          <dd>{dati ? formatoData.format(new Date(dati.generatoIl)) : t.app.nonDisponibile}</dd>
          <dt>{t.app.licenza}</dt>
          {/* Con il file LICENSE presente si mostra la sua prima riga (es. "MIT License"). */}
          <dd>{dati?.app.licenza?.split('\n')[0] ?? t.app.licenzaDaDefinire}</dd>
        </dl>
        {dati?.app.licenza && (
          <Richiudibile titolo={t.app.testoLicenza}>
            <pre className="testo-licenza">{dati.app.licenza}</pre>
          </Richiudibile>
        )}
      </section>

      {/* 2. Librerie */}
      {dati ? (
        <SezioneLibrerie pacchetti={dati.pacchetti} />
      ) : (
        <Warning livello="problema">
          {licenze === null ? t.librerie.mancanti : t.librerie.nonValidi}
        </Warning>
      )}

      {/* 3. Strumenti */}
      <section aria-labelledby="titolo-strumenti">
        <h2 id="titolo-strumenti">{t.strumenti.titolo}</h2>
        {crediti.strumenti.length === 0 ? (
          <p>{t.strumenti.nessuno}</p>
        ) : (
          <ul className="schede">
            {crediti.strumenti.map((s) => (
              <li key={s.id} className="scheda">
                <div className="scheda-testa">
                  <h3>
                    <LinkEsterno href={s.url}>{s.nome}</LinkEsterno>
                  </h3>
                  <BadgeLicenza licenza={s.licenza} />
                </div>
                <p className="scheda-riga">
                  {t.strumenti.generato}: {s.generato}
                </p>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* 4. Progetti di riferimento */}
      <section aria-labelledby="titolo-riferimenti">
        <h2 id="titolo-riferimenti">{t.riferimenti.titolo}</h2>
        <ul className="schede">
          {crediti.riferimenti.map((r) => (
            <li key={r.id} className="scheda">
              <div className="scheda-testa">
                <h3>{r.nome}</h3>
                {!r.verificato && (
                  <span className="badge badge--altra">{t.riferimenti.daVerificare}</span>
                )}
              </div>
              <p className="scheda-riga">
                {t.riferimenti.autore}: {r.autore ?? t.riferimenti.nonNoto}
              </p>
              <p className="scheda-riga">
                {t.riferimenti.licenza}: {r.licenza ?? t.riferimenti.nonNoto}
              </p>
              <p className="scheda-riga">
                <strong>{r.uso}</strong>
              </p>
              <p className="scheda-riga scheda-link">
                {r.url ? (
                  <LinkEsterno href={r.url}>{t.riferimenti.link}</LinkEsterno>
                ) : (
                  <span>{t.riferimenti.senzaLink}</span>
                )}
                <span className="nota">
                  {formatta(t.riferimenti.consultato, {
                    data: formatoGiorno.format(new Date(`${r.consultatoIl}T12:00:00`)),
                  })}
                </span>
              </p>
              {r.note && <p className="scheda-riga nota">{r.note}</p>}
            </li>
          ))}
        </ul>
      </section>

      {/* 5. Font e icone (solo se presenti) */}
      {crediti.fontIcone.length > 0 && (
        <section aria-labelledby="titolo-font">
          <h2 id="titolo-font">{t.fontIcone.titolo}</h2>
          <ul className="schede">
            {crediti.fontIcone.map((f) => (
              <li key={f.id} className="scheda">
                <div className="scheda-testa">
                  <h3>
                    <LinkEsterno href={f.url}>{f.nome}</LinkEsterno>
                  </h3>
                  <BadgeLicenza licenza={f.licenza} />
                </div>
                <p className="scheda-riga">
                  {t.riferimenti.autore}: {f.autore}
                </p>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* 6. Texture del catalogo */}
      <section aria-labelledby="titolo-texture">
        <h2 id="titolo-texture">{t.texture.titolo}</h2>
        <p>{t.texture.intro}</p>
        <ul className="schede">
          {TEXTURE.map(({ id, origine }) => (
            <li key={id} className="scheda">
              <div className="scheda-testa">
                <h3>{nomiTexture[id] ?? origine.nome}</h3>
                <BadgeLicenza licenza={origine.licenza} />
              </div>
              <p className="scheda-riga">
                {t.riferimenti.autore}: {origine.autore}
              </p>
              <p className="scheda-riga scheda-link">
                <span>
                  {t.texture.origine}: <LinkEsterno href={origine.url}>{origine.nome}</LinkEsterno>
                </span>
                <span className="nota">
                  {formatta(t.riferimenti.consultato, {
                    data: formatoGiorno.format(new Date(`${origine.consultatoIl}T12:00:00`)),
                  })}
                </span>
              </p>
            </li>
          ))}
        </ul>
      </section>

      {/* 7. Scaricamento */}
      {dati && (
        <p>
          <a
            className="pulsante primario"
            href={`${import.meta.env.BASE_URL}THIRD_PARTY_LICENSES.txt`}
            download="THIRD_PARTY_LICENSES.txt"
          >
            {t.scarica}
          </a>
        </p>
      )}
    </PaginaInfo>
  );
}
