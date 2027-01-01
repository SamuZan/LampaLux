import { useId, useMemo, useState, type ReactNode } from 'react';
import { formatta } from '../i18n/formatta.ts';
import { nomeSistema } from '../i18n/nomiMultimateriale.ts';
import testi from '../i18n/testi.ts';
import { useEsitoGeometria } from '../store/esitoGeometria.ts';
import { useApp } from '../store/progetto.ts';
import { formattaNumero, leggiNumero } from '../ui/numeri.ts';
import { Richiudibile } from '../ui/Richiudibile.tsx';
import { Slider } from '../ui/Slider.tsx';
import { SourceLink } from '../ui/SourceLink.tsx';
import { TestoConTermini } from '../ui/TestoConTermini.tsx';
import { sistemaPerId } from '../data/multimateriale.ts';
import { risultatiSenzaLuce } from './risultatiProgetto.ts';
import type { StatoLuceParalume } from './useLuceParalume.ts';
import { descriviFilamento } from './zoneColore.ts';
import './PannelloRisultati.css';

const t = testi.passoSimulazione.risultati;

function Riga({ etichetta, children }: { etichetta: string; children: ReactNode }) {
  return (
    <div className="risultato-riga">
      <dt>
        <TestoConTermini testo={etichetta} />
      </dt>
      <dd>{children}</dd>
    </div>
  );
}

interface CampoPrezzoProps {
  etichetta: string;
  valore: number | null;
  onCambia: (valore: number | null) => void;
}

/** Prezzo facoltativo: vuoto = non impostato (null), l'app non usa prezzi predefiniti. */
export function CampoPrezzo({ etichetta, valore, onCambia }: CampoPrezzoProps) {
  const id = useId();
  const [testo, setTesto] = useState(valore === null ? '' : formattaNumero(valore, 2));
  const numero = leggiNumero(testo);
  const errore = testo.trim() !== '' && (numero === null || numero < 0);
  return (
    <div className="campo">
      <label htmlFor={id}>{etichetta}</label>
      <input
        id={id}
        inputMode="decimal"
        value={testo}
        aria-invalid={errore}
        aria-describedby={errore ? `${id}-errore` : undefined}
        onChange={(e) => {
          const nuovo = e.target.value;
          setTesto(nuovo);
          const letto = leggiNumero(nuovo);
          if (nuovo.trim() === '') onCambia(null);
          else if (letto !== null && letto >= 0) onCambia(letto);
        }}
      />
      {errore && (
        <span id={`${id}-errore`} className="campo-errore">
          {t.campoNonValido}
        </span>
      )}
    </div>
  );
}

const euro = (v: number) => formatta(t.energia.valoreEuro, { valore: formattaNumero(v, 2) });
/** Lumen persi e quota dei lumen entrati nel paralume. */
const perso = (lm: number, ingressoLm: number) =>
  formatta(t.luce.valorePerso, {
    lm: formattaNumero(lm, 0),
    percento: formattaNumero(ingressoLm > 0 ? (100 * lm) / ingressoLm : 0, 0),
  });
const grammi = (v: number) => formatta(t.filamento.valoreG, { valore: formattaNumero(v, 0) });

/** Pannello dei risultati (SPECIFICA, step 6 «Indicatori numerici»). */
export interface PannelloRisultatiProps {
  /** Luce del paralume (useLuceParalume, chiamato una volta nello step 6 e condiviso). */
  luceParalume: StatoLuceParalume;
}

export function PannelloRisultati({ luceParalume }: PannelloRisultatiProps) {
  const lampada = useApp((s) => s.progetto.lampada);
  const lampadina = useApp((s) => s.progetto.lampadina);
  const materiale = useApp((s) => s.progetto.materiale);
  const sistema = sistemaPerId(useApp((s) => s.progetto.export.sistemaMultimateriale));
  const paralume = useApp((s) => s.progetto.paralume);
  const simulazione = useApp((s) => s.progetto.simulazione);
  const aggiorna = useApp((s) => s.aggiornaSezione);
  const datiParalume = useEsitoGeometria((s) => s.datiParalume);
  const volumeSupportoMm3 = useEsitoGeometria((s) => s.volumeSupportoMm3);

  const r = useMemo(
    () =>
      risultatiSenzaLuce(
        { lampada, lampadina, materiale, paralume, simulazione },
        datiParalume,
        volumeSupportoMm3,
      ),
    [lampada, lampadina, materiale, paralume, simulazione, datiParalume, volumeSupportoMm3],
  );
  const costi = simulazione.costi;
  const cambiaCosti = (modifiche: Partial<typeof costi>) =>
    aggiorna('simulazione', { costi: { ...costi, ...modifiche } });

  // La luce del paralume si calcola nel worker: mentre lavora resta il risultato precedente.
  const { luce, inCorso: luceInCorso } = luceParalume;
  // Le lampadine dell'utente non hanno fonti: sono misure sue.
  const fonteLampadina =
    r.lampadina && 'sourceIds' in r.lampadina ? r.lampadina.sourceIds[0] : undefined;

  return (
    <div className="pannello-risultati">
      <h3>{t.titolo}</h3>
      <p className="nota">{t.introduzione}</p>

      <Richiudibile livello={4} className="gruppo-parametri" titolo={t.luce.titolo} apertoIniziale>
        <dl className="risultati-elenco">
          {r.flussoEmessoLm !== null && (
            <Riga etichetta={t.luce.emessi}>
              {formatta(t.luce.valoreLm, { valore: formattaNumero(r.flussoEmessoLm, 0) })}{' '}
              {fonteLampadina && <SourceLink id={fonteLampadina} />}
            </Riga>
          )}
          {luce?.ok && (
            <>
              <Riga etichetta={t.luce.uscita}>
                {formatta(t.luce.valoreLm, {
                  valore: formattaNumero(luce.paralume.flussoUscitaLm, 0),
                })}
              </Riga>
              <Riga etichetta={luce.paralume.diffusore ? t.luce.perditaTotale : t.luce.perdita}>
                {formatta(t.luce.valorePercento, {
                  valore: formattaNumero(luce.paralume.perdita * 100, 0),
                })}
              </Riga>
              {/* Con il diffusore (compito 9.2c) la perdita si divide tra i due strati. */}
              {luce.paralume.diffusore && (
                <>
                  <Riga etichetta={t.luce.persoDiffusore}>
                    {perso(
                      luce.paralume.ripartizioneLm.assorbitaDiffusore,
                      luce.paralume.flussoIngressoLm,
                    )}
                  </Riga>
                  <Riga etichetta={t.luce.persoParalume}>
                    {perso(
                      luce.paralume.ripartizioneLm.assorbitaParalume,
                      luce.paralume.flussoIngressoLm,
                    )}
                  </Riga>
                  <Riga etichetta={t.luce.luminanzaDiffusore}>
                    {formatta(t.luce.valoreCdM2, {
                      valore: formattaNumero(luce.paralume.diffusore.luminanzaMediaCdM2, 0),
                    })}
                  </Riga>
                </>
              )}
              <Riga etichetta={t.luce.luminanzaMedia}>
                {formatta(t.luce.valoreCdM2, {
                  valore: formattaNumero(luce.paralume.luminanzaMediaCdM2, 0),
                })}
              </Riga>
              <Riga etichetta={t.luce.luminanzaMassima}>
                {formatta(t.luce.valoreCdM2, {
                  valore: formattaNumero(luce.paralume.luminanzaMassimaCdM2, 0),
                })}
              </Riga>
              <Riga etichetta={t.luce.colore}>
                <span className="risultato-colore">
                  <span
                    className="risultato-riquadro"
                    style={{ backgroundColor: luce.paralume.colore.schermo.hex }}
                    aria-hidden="true"
                  />
                  <span>
                    <TestoConTermini
                      testo={formatta(t.luce.cct, {
                        valore: formattaNumero(
                          Math.round(luce.paralume.colore.temperatura.cctK / 10) * 10,
                          0,
                        ),
                      })}
                    />
                    {' · '}
                    <TestoConTermini
                      testo={formatta(t.luce.duv, {
                        valore: formattaNumero(luce.paralume.colore.temperatura.duv, 3),
                      })}
                    />
                  </span>
                </span>
              </Riga>
            </>
          )}
        </dl>
        {luce?.ok && luce.paralume.colore.schermo.fuoriGamut && (
          <p className="nota">{t.luce.fuoriGamut}</p>
        )}
        {luceInCorso && (
          <p className="nota" role="status">
            {t.luce.calcolo}
          </p>
        )}
        {luce && !luce.ok && (
          <p className="nota">
            <TestoConTermini testo={t.luce.motivi[luce.motivo]} />
          </p>
        )}
        {luce?.ok && (
          <>
            <h5>{t.luce.limitiTitolo}</h5>
            <ul className="risultati-limiti">
              {r.lampadina?.modulo ? (
                <li>
                  <TestoConTermini
                    testo={formatta(t.luce.limiti.modulo, {
                      d: formattaNumero(r.lampadina.modulo.discoMm.d, 0),
                    })}
                  />
                </li>
              ) : (
                <li>{t.luce.limiti.posizione}</li>
              )}
            </ul>
          </>
        )}
      </Richiudibile>

      <Richiudibile
        livello={4}
        className="gruppo-parametri"
        titolo={t.energia.titolo}
        riassunto={
          r.energia &&
          formatta(t.energia.valoreKwh, { valore: formattaNumero(r.energia.kwhAnno, 1) })
        }
      >
        <Slider
          etichetta={t.energia.ore}
          etichettaTesto={t.energia.ore}
          valore={costi.oreUsoGiorno}
          min={0}
          max={24}
          passo={0.5}
          unita="h"
          aiuto={t.energia.oreAiuto}
          onCambia={(oreUsoGiorno) => cambiaCosti({ oreUsoGiorno })}
        />
        <CampoPrezzo
          etichetta={t.energia.prezzo}
          valore={costi.prezzoEnergiaEuroKwh}
          onCambia={(prezzoEnergiaEuroKwh) => cambiaCosti({ prezzoEnergiaEuroKwh })}
        />
        {r.energia && (
          <dl className="risultati-elenco">
            <Riga etichetta={t.energia.watt}>
              {formatta(t.energia.valoreW, { valore: formattaNumero(r.energia.wattDichiarati, 1) })}{' '}
              {fonteLampadina && <SourceLink id={fonteLampadina} />}
            </Riga>
            <Riga etichetta={t.energia.kwh}>
              {formatta(t.energia.valoreKwh, { valore: formattaNumero(r.energia.kwhAnno, 1) })}
            </Riga>
            {r.energia.costoAnnoEuro !== null && (
              <Riga etichetta={t.energia.costo}>{euro(r.energia.costoAnnoEuro)}</Riga>
            )}
          </dl>
        )}
        {r.energia && r.energia.costoAnnoEuro === null && (
          <p className="nota">{t.energia.senzaPrezzo}</p>
        )}
        {r.energia && <p className="nota">{t.energia.nota}</p>}
        {!r.energia && <p className="nota">{t.luce.motivi.lampadina}</p>}
      </Richiudibile>

      <Richiudibile livello={4} className="gruppo-parametri" titolo={t.filamento.titolo}>
        <CampoPrezzo
          etichetta={t.filamento.prezzo}
          valore={costi.prezzoFilamentoEuroKg}
          onCambia={(prezzoFilamentoEuroKg) => cambiaCosti({ prezzoFilamentoEuroKg })}
        />
        {r.filamento ? (
          <>
            <dl className="risultati-elenco">
              <Riga etichetta={t.filamento.densita}>
                {formatta(t.filamento.valoreDensita, {
                  valore: formattaNumero(r.filamento.densitaGcm3, 2),
                })}{' '}
                {r.filamento.sourceIds.map((id) => (
                  <SourceLink key={id} id={id} />
                ))}
              </Riga>
              <Riga etichetta={t.filamento.paralume}>
                {r.filamento.grammiParalume === null
                  ? t.filamento.inCalcolo
                  : grammi(r.filamento.grammiParalume)}
              </Riga>
              {r.filamento.perFilamento?.map((f) => {
                const d = descriviFilamento(f.filamentId, materiale);
                return (
                  <Riga key={f.filamentId} etichetta={d?.nome ?? f.filamentId}>
                    <span className="risultato-filamento">
                      <span
                        className="colore-preview"
                        style={{ backgroundColor: d?.hex ?? '#808080' }}
                      />
                      {f.grammi === null
                        ? t.filamento.senzaDensitaFilamento
                        : f.costoEuro === null
                          ? grammi(f.grammi)
                          : formatta(t.filamento.valoreGEuro, {
                              grammi: formattaNumero(f.grammi, 0),
                              euro: formattaNumero(f.costoEuro, 2),
                            })}{' '}
                      {f.densitaGcm3 !== null &&
                        f.sourceIds.map((id) => <SourceLink key={id} id={id} />)}
                    </span>
                  </Riga>
                );
              })}
              {r.filamento.grammiSupportoMassimi !== null &&
                r.filamento.grammiSupportoMassimi > 0 && (
                  <Riga etichetta={t.filamento.supporto}>
                    {grammi(r.filamento.grammiSupportoMassimi)}
                  </Riga>
                )}
              {r.filamento.costoParalumeEuro !== null && (
                <Riga etichetta={t.filamento.costoParalume}>
                  {euro(r.filamento.costoParalumeEuro)}
                </Riga>
              )}
              {r.filamento.costoSupportoMassimoEuro !== null &&
                r.filamento.costoSupportoMassimoEuro > 0 && (
                  <Riga etichetta={t.filamento.costoSupporto}>
                    {euro(r.filamento.costoSupportoMassimoEuro)}
                  </Riga>
                )}
            </dl>
            {costi.prezzoFilamentoEuroKg === null && (
              <p className="nota">{t.filamento.senzaPrezzo}</p>
            )}
            {r.filamento.perFilamento &&
              r.filamento.perFilamento.length > 1 &&
              sistema?.tipo === 'cambio_filamento' && (
                <p className="nota">
                  <TestoConTermini
                    testo={formatta(t.filamento.notaSpurgo, {
                      sistema: nomeSistema(sistema),
                    })}
                  />
                </p>
              )}
            {r.filamento.vaseMode && (
              <p className="nota">
                <TestoConTermini testo={t.filamento.notaVase} />
              </p>
            )}
            {r.filamento.grammiSupportoMassimi !== null &&
              r.filamento.grammiSupportoMassimi > 0 && (
                <p className="nota">{t.filamento.notaSupporto}</p>
              )}
          </>
        ) : (
          <p className="nota">
            {materiale.filamentId === null ? t.filamento.senzaMateriale : t.filamento.senzaDensita}
          </p>
        )}
      </Richiudibile>
    </div>
  );
}
