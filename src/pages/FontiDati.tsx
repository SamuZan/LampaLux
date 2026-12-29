import { LOCALE } from '../i18n/lingua.ts';
import { useEffect, useState } from 'react';
import { idAncoraFonte } from '../app/rotte.ts';
import {
  CATEGORIE_FONTE,
  filtraFonti,
  raccogliVoci,
  riepilogoVoci,
  vociPerFonte,
  type Affidabilita,
  type CategoriaFonte,
  type Fonte,
} from '../data/fonti.ts';
import { FONTI } from '../data/registroFonti.ts';
import testi from '../i18n/testi.ts';
import { formatta } from '../i18n/formatta.ts';
import { LinkEsterno } from '../ui/LinkEsterno.tsx';
import { Richiudibile } from '../ui/Richiudibile.tsx';
import { PaginaInfo } from './PaginaInfo.tsx';

/**
 * Pagina "Fonti dei dati" (docs/SPECIFICA.md, "Pagine informative", B).
 * Le voci che citano le fonti vengono dai database JSON (lampadine, filamenti, preset, tabelle
 * fisiche). I riferimenti scritti come commento nel codice di src/physics non sono contati qui:
 * li controlla tests/fonti.test.ts.
 */

const databaseJson = import.meta.glob<unknown>(
  [
    '../data/bulbs/**/*.json',
    '../data/filaments/**/*.json',
    '../data/presets/**/*.json',
    '../physics/data/**/*.json',
    '../data/attacchi.json',
    '../data/stampante.json',
    '../data/multimateriale.json',
    '../data/powerbank.json',
  ],
  { eager: true, import: 'default' },
);
const VOCI = Object.entries(databaseJson).flatMap(([file, dati]) =>
  raccogliVoci(dati, file.replace(/^\.\.\//, 'src/')),
);
const RIEPILOGO = riepilogoVoci(VOCI);
const USI = vociPerFonte(VOCI);
const AFFIDABILITA: Affidabilita[] = ['alta', 'media', 'bassa'];

const t = testi.fonti;
const formatoGiorno = new Intl.DateTimeFormat(LOCALE, { dateStyle: 'long' });
const formattaGiorno = (iso: string) => formatoGiorno.format(new Date(`${iso}T12:00:00`));

function SchedaFonte({ fonte, evidenziata }: { fonte: Fonte; evidenziata: boolean }) {
  const usi = USI.get(fonte.id) ?? [];
  return (
    <li
      id={idAncoraFonte(fonte.id)}
      className={`scheda${evidenziata ? ' scheda--evidenziata' : ''}`}
      tabIndex={-1}
    >
      <div className="scheda-testa">
        <h4>{fonte.titolo}</h4>
        <span className={`badge badge--affidabilita-${fonte.affidabilita}`}>
          {t.livelli[fonte.affidabilita]}
        </span>
      </div>
      <dl className="dati">
        <dt>{t.campi.editore}</dt>
        <dd>{fonte.editore}</dd>
        <dt>{t.campi.tipo}</dt>
        <dd>{t.tipi[fonte.tipo]}</dd>
        <dt>{t.campi.consultata}</dt>
        <dd>{formattaGiorno(fonte.consultatoIl)}</dd>
        <dt>{t.campi.datiUsati}</dt>
        <dd>{fonte.datiUsati}</dd>
        <dt>{t.campi.licenza}</dt>
        <dd>{fonte.licenzaOTermini}</dd>
        {fonte.note && (
          <>
            <dt>{t.campi.note}</dt>
            <dd>{fonte.note}</dd>
          </>
        )}
      </dl>
      <p className="scheda-riga scheda-link">
        <LinkEsterno href={fonte.url}>{t.campi.link}</LinkEsterno>
        <code className="nota">{fonte.id}</code>
      </p>
      {usi.length === 0 ? (
        <p className="scheda-riga nota">{t.campi.nessunUso}</p>
      ) : (
        <Richiudibile titolo={formatta(t.campi.usi, { n: usi.length })}>
          <ul className="elenco-usi">
            {usi.map((origine) => (
              <li key={origine}>
                <code>{origine}</code>
              </li>
            ))}
          </ul>
        </Richiudibile>
      )}
    </li>
  );
}

export interface FontiDatiProps {
  /** Fonte da mostrare subito (da #fonti/<id>), o null. */
  idFonte: string | null;
}

export default function FontiDati({ idFonte }: FontiDatiProps) {
  const [ricerca, setRicerca] = useState('');
  const [categoria, setCategoria] = useState<CategoriaFonte | 'tutte'>('tutte');
  const [affidabilita, setAffidabilita] = useState<Affidabilita | 'tutte'>('tutte');

  // Arrivando da un SourceLink si scorre fino alla fonte e le si dà il focus.
  useEffect(() => {
    if (!idFonte) return;
    const elemento = document.getElementById(idAncoraFonte(idFonte));
    elemento?.scrollIntoView({ block: 'start' });
    elemento?.focus({ preventScroll: true });
  }, [idFonte]);

  const filtrate = filtraFonti(FONTI, { testo: ricerca, categoria, affidabilita });
  const date = FONTI.map((f) => f.consultatoIl).sort();
  const piuVecchio = RIEPILOGO.controlloPiuVecchio ?? date[0] ?? null;

  return (
    <PaginaInfo titolo={t.titolo} pagina="fonti" focusSulTitolo={!idFonte}>
      {/* 1. Introduzione */}
      <section className="pagina-info-intro">
        <p>{t.intro}</p>
        <ul>
          <li>{t.verificato}</li>
          <li>{t.stimato}</li>
          <li>{t.legendaAffidabilita}</li>
        </ul>
      </section>

      {/* 2. Riepilogo numerico */}
      <section aria-labelledby="titolo-riepilogo">
        <h2 id="titolo-riepilogo">{t.riepilogo.titolo}</h2>
        <dl className="riepilogo">
          <div>
            <dt>{t.riepilogo.fonti}</dt>
            <dd>{FONTI.length}</dd>
          </div>
          <div>
            <dt>{t.riepilogo.lampadine}</dt>
            <dd>{formatta(t.riepilogo.dettaglio, { ...RIEPILOGO.lampadine })}</dd>
          </div>
          <div>
            <dt>{t.riepilogo.filamenti}</dt>
            <dd>{formatta(t.riepilogo.dettaglio, { ...RIEPILOGO.filamenti })}</dd>
          </div>
          <div>
            <dt>{t.riepilogo.controlloPiuVecchio}</dt>
            <dd>{piuVecchio ? formattaGiorno(piuVecchio) : t.riepilogo.nessuno}</dd>
          </div>
        </dl>
      </section>

      {/* 3. Fonti per categoria, con ricerca e filtri */}
      <section aria-labelledby="titolo-elenco">
        <h2 id="titolo-elenco">{t.elenco}</h2>
        <div className="filtri" role="search">
          <label>
            <span className="solo-lettori">{t.cerca}</span>
            <input
              type="search"
              placeholder={t.cerca}
              value={ricerca}
              onChange={(evento) => setRicerca(evento.target.value)}
            />
          </label>
          <label>
            <span>{t.categoria}</span>
            <select
              value={categoria}
              onChange={(evento) => setCategoria(evento.target.value as CategoriaFonte | 'tutte')}
            >
              <option value="tutte">{t.tutteCategorie}</option>
              {CATEGORIE_FONTE.map((c) => (
                <option key={c} value={c}>
                  {t.categorie[c]}
                </option>
              ))}
            </select>
          </label>
          <label>
            <span>{t.affidabilita}</span>
            <select
              value={affidabilita}
              onChange={(evento) => setAffidabilita(evento.target.value as Affidabilita | 'tutte')}
            >
              <option value="tutte">{t.tutteAffidabilita}</option>
              {AFFIDABILITA.map((livello) => (
                <option key={livello} value={livello}>
                  {t.livelli[livello]}
                </option>
              ))}
            </select>
          </label>
        </div>
        <p className="nota" aria-live="polite">
          {formatta(t.conteggio, { n: filtrate.length, totale: FONTI.length })}
        </p>

        {filtrate.length === 0 && <p>{t.nessuna}</p>}
        {CATEGORIE_FONTE.map((c) => {
          const gruppo = filtrate
            .filter((fonte) => fonte.categoria === c)
            .sort((a, b) => a.titolo.localeCompare(b.titolo, LOCALE));
          if (gruppo.length === 0) return null;
          return (
            <div key={c}>
              <h3>{t.categorie[c]}</h3>
              <ul className="schede">
                {gruppo.map((fonte) => (
                  <SchedaFonte key={fonte.id} fonte={fonte} evidenziata={fonte.id === idFonte} />
                ))}
              </ul>
            </div>
          );
        })}
      </section>

      {/* 4. Limiti e precisione */}
      <section aria-labelledby="titolo-limiti">
        <h2 id="titolo-limiti">{t.limiti.titolo}</h2>
        <ul>
          <li>{t.limiti.stime}</li>
          <li>{t.limiti.norme}</li>
          <li>{t.limiti.cambiamenti}</li>
          <li>{t.limiti.segnala}</li>
        </ul>
      </section>
    </PaginaInfo>
  );
}
