import { useId, useMemo, useState, type ReactNode } from 'react';
import {
  FILAMENTI,
  riflettanzaPerCalcolo,
  tdPerCalcolo,
  type Filamento,
  type TdPerCalcolo,
} from '../data/filamenti.ts';
import { SPESSORI_CAMPIONE_MM } from '../geometry/campioneCalibrazione.ts';
import { formatta } from '../i18n/formatta.ts';
import testi from '../i18n/testi.ts';
import { pendenzaLuminosa } from '../physics/calibrazione.ts';
import { INDICE_RIFRAZIONE_PLA } from '../physics/constants.ts';
import { alphaDaTd } from '../physics/filamento.ts';
import { useApp } from '../store/progetto.ts';
import { formattaNumero } from '../ui/numeri.ts';
import { Richiudibile } from '../ui/Richiudibile.tsx';
import { SourceLink } from '../ui/SourceLink.tsx';
import { TestoConTermini } from '../ui/TestoConTermini.tsx';
import {
  DEFINIZIONE_FILAMENTI,
  elencoFilamentiVisibile,
  ORDINE_FILTRI_FILAMENTI,
  type CampoFiltroFilamento,
  type FiltriFilamenti,
} from './filtriFilamenti.ts';
import { filtraScelte, opzioniScelta, scegli, scelteVuote } from './filtriProgressivi.ts';
import { IntestazioneStep } from './IntestazioneStep.tsx';
import { MenuFiltri } from './MenuFiltri.tsx';
import { materialeScelto } from './termicoProgetto.ts';
import './Step4Filamento.css';

const t = testi.passoMateriale;
const n = INDICE_RIFRAZIONE_PLA;

/**
 * α luminoso del filamento secondo il database: la pendenza che la calibrazione misurerebbe sugli
 * spessori del campione a gradini, così il valore si confronta direttamente con una calibrazione.
 */
function alphaLuminoso(f: Filamento, td: TdPerCalcolo): number {
  const rInf = riflettanzaPerCalcolo(f);
  return pendenzaLuminosa(alphaDaTd(td.tdMm, f.hex, n, rInf), SPESSORI_CAMPIONE_MM, n, rInf);
}

/** Badge del TD: dichiarato dal produttore, stimato dai filamenti simili o assente. */
function Badge({ td }: { td: TdPerCalcolo | null }) {
  if (td === null)
    return <span className="badge-filamento badge-stimato">{t.badge.daCalibrare}</span>;
  return td.stimato ? (
    <span className="badge-filamento badge-stimato">{t.badge.stimato}</span>
  ) : (
    <span className="badge-filamento badge-verificato">{t.badge.verificata}</span>
  );
}

function Dato({ etichetta, children }: { etichetta: string; children: ReactNode }) {
  return (
    <div className="dato">
      <span className="dato-etichetta">
        <TestoConTermini testo={etichetta} />
      </span>
      <span className="dato-valore">{children}</span>
    </div>
  );
}

const temperatura = (c: number) =>
  formatta(t.scheda.valoreTemperatura, { valore: formattaNumero(c, 0) });

/** Scheda di un filamento del database: si apre sotto la sua voce con il pulsante «Scheda». */
function SchedaFilamento({ filamento, td }: { filamento: Filamento; td: TdPerCalcolo | null }) {
  return (
    <div className="scheda-filamento">
      <div className="scheda-filamento-dati">
        <Dato etichetta={t.scheda.marca}>{filamento.brand}</Dato>
        <Dato etichetta={t.scheda.linea}>{filamento.line}</Dato>
        <Dato etichetta={t.scheda.tipo}>{filamento.type}</Dato>
        <Dato etichetta={t.scheda.limpidezza}>{t.filtri[filamento.clarity]}</Dato>
        {td && (
          <>
            <Dato etichetta={t.scheda.td}>
              {td.stimato
                ? formatta(t.scheda.valoreTdStimato, {
                    valore: formattaNumero(td.tdMm, 2),
                    n: td.campioni,
                  })
                : formatta(t.scheda.valoreTd, { valore: formattaNumero(td.tdMm, 2) })}
            </Dato>
            <Dato etichetta={t.scheda.alpha}>
              {formatta(t.scheda.valoreAlpha, {
                valore: formattaNumero(alphaLuminoso(filamento, td), 3),
              })}
            </Dato>
          </>
        )}
        {filamento.densityGcm3 !== null && (
          <Dato etichetta={t.scheda.densita}>
            {formatta(t.scheda.valoreDensita, {
              valore: formattaNumero(filamento.densityGcm3, 2),
            })}
          </Dato>
        )}
        {filamento.tgC !== null && (
          <Dato etichetta={t.scheda.tg}>{temperatura(filamento.tgC)}</Dato>
        )}
        {filamento.vicatC !== null && (
          <Dato etichetta={t.scheda.vicat}>{temperatura(filamento.vicatC)}</Dato>
        )}
        <div className="dato fonti-dato">
          <span className="dato-etichetta">{t.scheda.fonti}</span>
          <div className="fonti-container">
            {filamento.sourceIds.map((id) => (
              <SourceLink key={id} id={id} />
            ))}
          </div>
        </div>
      </div>
      {!td && (
        <p className="nota">
          <TestoConTermini testo={t.scheda.senzaTd} />
        </p>
      )}
    </div>
  );
}

const ETICHETTE_FILTRI: Record<CampoFiltroFilamento, string> = {
  brand: t.filtri.brand,
  type: t.filtri.tipo,
  clarity: t.filtri.limpidezza,
};

const testoOpzione = (campo: CampoFiltroFilamento, valore: string) =>
  campo === 'clarity' ? t.filtri[valore as Filamento['clarity']] : valore;

/**
 * Step 4: scelta del filamento dal database con filtri progressivi (come lo step 3) e scheda
 * apribile sotto ogni voce; `children` va prima delle informazioni.
 */
export function Step4Filamento({ children }: { children?: ReactNode }) {
  const stato = useApp((s) => s.progetto.materiale);
  const aggiorna = useApp((s) => s.aggiornaSezione);
  const prefisso = useId();
  const [filtri, setFiltri] = useState<FiltriFilamenti>(() => scelteVuote(ORDINE_FILTRI_FILAMENTI));
  const [menuAperto, setMenuAperto] = useState(true);
  const [schedaAperta, setSchedaAperta] = useState<string | null>(null);

  const elenco = useMemo(() => filtraScelte(DEFINIZIONE_FILAMENTI, FILAMENTI, filtri), [filtri]);

  /** TD da usare per ogni filamento (dichiarato, stimato o assente): decide il badge. */
  const tdDi = useMemo(() => new Map(FILAMENTI.map((f) => [f.id, tdPerCalcolo(f)])), []);

  const scelto = materialeScelto(stato);
  const filamento = scelto?.tipo === 'database' ? scelto.filamento : null;

  // Scelto il filamento, il menu dei filtri si chiude (si riapre dal suo titolo).
  const scegliFilamento = (f: Filamento) => {
    aggiorna('materiale', { filamentId: f.id });
    setMenuAperto(false);
  };

  return (
    <section className="step" aria-labelledby="titolo-step-materiale">
      <IntestazioneStep id="materiale" />

      <Richiudibile
        livello={3}
        className="gruppo-parametri"
        titolo={t.elenco.titolo}
        apertoIniziale
      >
        <p className="nota">{t.elenco.introduzione}</p>

        <MenuFiltri
          campi={ORDINE_FILTRI_FILAMENTI}
          scelte={filtri}
          etichette={ETICHETTE_FILTRI}
          opzioni={(campo) =>
            opzioniScelta(DEFINIZIONE_FILAMENTI, FILAMENTI, filtri, campo).map(
              (v) => [v, testoOpzione(campo, v)] as const,
            )
          }
          onScegli={(campo, valore) =>
            setFiltri((f) => scegli(ORDINE_FILTRI_FILAMENTI, f, campo, valore))
          }
          onAzzera={() => setFiltri(scelteVuote(ORDINE_FILTRI_FILAMENTI))}
          aperto={menuAperto}
          onCambiaAperto={setMenuAperto}
        />

        {!elencoFilamentiVisibile(filtri) ? (
          <p className="nota">{t.elenco.primaDeiFiltri}</p>
        ) : (
          <>
            <h4 className="titolo-trovati">{t.elenco.trovati}</h4>
            <p className="nota" aria-live="polite">
              {elenco.length === 0
                ? t.elenco.nessuna
                : formatta(t.elenco.conteggio, { n: elenco.length })}
            </p>
            <ul className="lista-filamenti">
              {elenco.map((f) => {
                const nome = `${f.brand} ${f.line} ${f.colorName}`;
                const aperta = schedaAperta === f.id;
                const idScheda = `${prefisso}-scheda-${f.id}`;
                const td = tdDi.get(f.id) ?? null;
                return (
                  <li
                    key={f.id}
                    className={`filamento-card${f.id === filamento?.id ? ' scelto' : ''}`}
                  >
                    <button
                      type="button"
                      className="filamento-scegli"
                      aria-pressed={f.id === filamento?.id}
                      aria-label={formatta(t.scheda.scegli, { nome })}
                      onClick={() => scegliFilamento(f)}
                    >
                      <span className="filamento-colore">
                        <span className="colore-preview" style={{ backgroundColor: f.hex }} />
                        <span className="filamento-nome">{f.colorName}</span>
                      </span>
                      <span className="filamento-dati">
                        <span className="filamento-marca">{f.brand}</span>
                        <span className="filamento-linea">{f.line}</span>
                        <span className="filamento-tipo">{f.type}</span>
                        <span className="filamento-limpidezza">{t.filtri[f.clarity]}</span>
                      </span>
                    </button>
                    <div className="filamento-azioni">
                      <Badge td={td} />
                      {f.sourceIds[0] && <SourceLink id={f.sourceIds[0]} />}
                      <button
                        type="button"
                        className="pulsante-secondario"
                        aria-expanded={aperta}
                        aria-controls={idScheda}
                        aria-label={formatta(t.scheda.apriEtichetta, { nome })}
                        onClick={() => setSchedaAperta(aperta ? null : f.id)}
                      >
                        {t.scheda.apri}
                      </button>
                    </div>
                    <div id={idScheda} hidden={!aperta} className="filamento-dettagli">
                      {aperta && <SchedaFilamento filamento={f} td={td} />}
                    </div>
                  </li>
                );
              })}
            </ul>
          </>
        )}

        {filamento && (
          <p className="filamento-scelto">
            <span className="colore-preview" style={{ backgroundColor: filamento.hex }} />
            {formatta(t.elenco.scelto, {
              nome: `${filamento.brand} ${filamento.line} ${filamento.colorName}`,
            })}
          </p>
        )}
      </Richiudibile>

      {scelto?.tipo === 'personale' && (
        <Richiudibile
          livello={3}
          className="gruppo-parametri"
          titolo={t.scheda.titoloPersonale}
          apertoIniziale
        >
          <div className="scheda-filamento">
            <div className="scheda-filamento-colore">
              <div className="colore-preview" style={{ backgroundColor: scelto.materiale.hex }} />
              <span className="filamento-nome">{scelto.materiale.nome}</span>
              <span className="badge-filamento badge-personale">{t.badge.personale}</span>
            </div>
            <div className="scheda-filamento-dati">
              <Dato etichetta={t.scheda.tipo}>{scelto.materiale.type}</Dato>
              <Dato etichetta={t.scheda.alpha}>
                {formatta(t.scheda.valoreAlpha, {
                  valore: formattaNumero(scelto.materiale.alphaLuminosoPerMm, 3),
                })}
              </Dato>
              {scelto.materiale.tdEquivalenteMm !== null && (
                <Dato etichetta={t.scheda.tdEquivalente}>
                  {formatta(t.scheda.valoreTd, {
                    valore: formattaNumero(scelto.materiale.tdEquivalenteMm, 2),
                  })}
                </Dato>
              )}
              {scelto.materiale.tgC !== null && (
                <Dato etichetta={t.scheda.tg}>{temperatura(scelto.materiale.tgC)}</Dato>
              )}
              <Dato etichetta={t.scheda.calibratoIl}>{scelto.materiale.calibratoIl}</Dato>
            </div>
          </div>
        </Richiudibile>
      )}

      {children}

      <Richiudibile livello={3} className="gruppo-parametri" titolo={t.info.titolo}>
        <p>{t.info.descrizione}</p>
        <ul className="info-lista">
          {[t.info.alpha, t.info.td, t.info.densita, t.info.tg, t.info.vicat].map((testo) => (
            <li key={testo}>
              <TestoConTermini testo={testo} />
            </li>
          ))}
        </ul>
      </Richiudibile>
    </section>
  );
}
