import { useId, useMemo, useState } from 'react';
import {
  ATTIVITA_LUCE,
  confrontaLivello,
  type AttivitaLuce,
  type LivelloLuce,
} from '../data/livelliLuce.ts';
import { formatta } from '../i18n/formatta.ts';
import testi from '../i18n/testi.ts';
import { riepilogoIlluminamento, type StatisticheLux } from '../physics/riepilogoLux.ts';
import { scalaHeatmap } from '../render/scalaLux.ts';
import {
  impostaAltezzaPianoLavoro,
  impostaHeatmap,
  impostaHeatmapGiorno,
  impostaHeatmapSu,
  limitiPianoLavoro,
  LIMITI_SIMULAZIONE,
} from '../store/azioniSimulazione.ts';
import { useIlluminamento } from '../store/illuminamento.ts';
import { useApp } from '../store/progetto.ts';
import { Interruttore } from '../ui/Interruttore.tsx';
import { LegendaLux } from '../ui/LegendaLux.tsx';
import { formattaNumero } from '../ui/numeri.ts';
import { Richiudibile } from '../ui/Richiudibile.tsx';
import { SceltaOpzioni } from '../ui/SceltaOpzioni.tsx';
import { Slider } from '../ui/Slider.tsx';
import { SourceLink } from '../ui/SourceLink.tsx';
import { TestoConTermini } from '../ui/TestoConTermini.tsx';
import { luxMediSeparati, type LuxMediSeparati } from './luceStanza.ts';
import './PannelloLuceStanza.css';

const t = testi.passoSimulazione.luceStanza;
const r = t.riepilogo;
const s = t.separati;

/** Solo il numero: l'unità sta nell'intestazione, così le tabelle entrano in uno smartphone. */
const lux = (v: number) => formattaNumero(v, 0);

function RigaLux({ nome, stat }: { nome: string; stat: StatisticheLux | null }) {
  return (
    <tr>
      <th scope="row">{nome}</th>
      <td>{stat ? lux(stat.medioLux) : r.nessunValore}</td>
      <td>{stat ? lux(stat.minimoLux) : r.nessunValore}</td>
      <td>{stat ? lux(stat.massimoLux) : r.nessunValore}</td>
      <td>
        {stat && stat.uniformita !== null ? formattaNumero(stat.uniformita, 2) : r.nessunValore}
      </td>
    </tr>
  );
}

function RigaSeparata({ nome, medi }: { nome: string; medi: LuxMediSeparati | null }) {
  return (
    <tr>
      <th scope="row">{nome}</th>
      <td>{medi ? lux(medi.lampada) : r.nessunValore}</td>
      <td>{medi ? lux(medi.giorno) : r.nessunValore}</td>
      <td>{medi ? lux(medi.totale) : r.nessunValore}</td>
    </tr>
  );
}

const l = t.livelli;

interface ConfrontoLivelloProps {
  livello: LivelloLuce;
  onCambia: (attivita: AttivitaLuce) => void;
  /** Lux medi della superficie su cui vale il livello (null = nessun punto). */
  stat: StatisticheLux | null;
}

/** Scelta dell'attività e confronto tra lux medi e livello indicativo (con fonte). */
function ConfrontoLivello({ livello, onCambia, stat }: ConfrontoLivelloProps) {
  const idScelta = useId();
  const superficie = l.superficie[livello.superficie];
  return (
    <>
      <h4>{l.titolo}</h4>
      <label htmlFor={idScelta}>{l.legenda}</label>{' '}
      <select
        id={idScelta}
        value={livello.id}
        onChange={(e) => onCambia(e.target.value as AttivitaLuce)}
      >
        {ATTIVITA_LUCE.map((id) => (
          <option key={id} value={id}>
            {l.attivita[id]}
          </option>
        ))}
      </select>
      <p>
        {formatta(l.intervallo, {
          min: formattaNumero(livello.intervalloLux.min, 0),
          max: formattaNumero(livello.intervalloLux.max, 0),
          superficie,
        })}{' '}
        {livello.sourceIds.map((id) => (
          <SourceLink key={id} id={id} />
        ))}
      </p>
      <p>
        {stat
          ? formatta(l.esito[confrontaLivello(stat.medioLux, livello)], {
              medio: formattaNumero(stat.medioLux, 0),
              superficie,
            })
          : l.nessunValore}
      </p>
      <p className="nota">
        <TestoConTermini testo={l.nota} />
      </p>
    </>
  );
}

export interface PannelloLuceStanzaProps {
  /** Livello indicativo scelto (stato dello step 6, condiviso con la parte «Giorno»). */
  livello: LivelloLuce;
  onCambiaLivello: (attivita: AttivitaLuce) => void;
}

/**
 * Pannello «Luce nella stanza» dello step 6 (compito 5.3d, di giorno dal 7.0a): heatmap, piano di
 * lavoro e riepilogo dei lux. Di notte solo la lampada; di giorno i lux sono lampada + giorno, con
 * le due parti separate, e la heatmap può mostrare il fattore di luce diurna.
 */
export function PannelloLuceStanza({ livello, onCambiaLivello }: PannelloLuceStanzaProps) {
  const simulazione = useApp((st) => st.progetto.simulazione);
  const altezzaStanza = useApp((st) => st.progetto.stanza.altezzaM);
  const heatmapSu = useApp((st) => st.heatmapSu);
  const heatmapGiorno = useApp((st) => st.heatmapGiorno);
  const { risultato, tipiAperture, inCorso, motivo, errore } = useIlluminamento();
  const modalita = simulazione.modalita;
  const giorno = modalita === 'giorno';
  const riepilogo = useMemo(
    () => (risultato ? riepilogoIlluminamento(risultato, tipiAperture) : null),
    [risultato, tipiAperture],
  );
  // Lampada e giorno separati: solo se il calcolo ha la luce del giorno (serve il luogo).
  const separati = useMemo(
    () => (giorno && risultato?.pavimento.luxGiorno ? luxMediSeparati(risultato) : null),
    [giorno, risultato],
  );
  // Durante il trascinamento solo lo slider si muove: il calcolo riparte al rilascio.
  const [bozzaAltezza, setBozzaAltezza] = useState<number | null>(null);
  const limiti = limitiPianoLavoro(altezzaStanza);
  const altezza = bozzaAltezza ?? simulazione.altezzaPianoLavoroM;
  const nomePianoLavoro = formatta(r.pianoLavoro, {
    altezza: formattaNumero(simulazione.altezzaPianoLavoroM, 2),
  });

  const perdita = (lumen: number) =>
    formatta(t.perdite.valore, {
      lumen: formattaNumero(lumen, 0),
      percento: formattaNumero(
        riepilogo && riepilogo.emessiLm > 0 ? (lumen / riepilogo.emessiLm) * 100 : 0,
        0,
      ),
    });
  const luceGiorno = giorno ? (risultato?.giorno ?? null) : null;
  const entratiGiorno = luceGiorno
    ? luceGiorno.lumenEntrati.cielo + luceGiorno.lumenEntrati.sole
    : 0;
  // Di notte `motivo` vuol dire «nessun calcolo»; di giorno il calcolo c'è lo stesso, senza lampada.
  const senzaLampada = motivo !== null;

  return (
    <div className="pannello-luce">
      <h3>{t.titolo}</h3>
      <p className="nota">{t.introduzione}</p>

      <Interruttore
        etichetta={t.heatmap.etichetta}
        attivo={simulazione.heatmap}
        onCambia={impostaHeatmap}
        aiuto={<TestoConTermini testo={t.heatmap.aiuto[modalita]} />}
      />
      {simulazione.heatmap && (
        <>
          <SceltaOpzioni
            legenda={t.superficie.legenda}
            aspetto="compatta"
            valore={heatmapSu}
            onCambia={impostaHeatmapSu}
            opzioni={[
              { valore: 'stanza', etichetta: t.superficie.stanza },
              { valore: 'piano_lavoro', etichetta: t.superficie.pianoLavoro },
            ]}
          />
          {giorno && (
            <>
              <p className="pannello-luce__termine">
                <TestoConTermini testo={t.heatmap.grandezza.termine} />
              </p>
              <SceltaOpzioni
                legenda={t.heatmap.grandezza.legenda}
                aspetto="compatta"
                valore={heatmapGiorno}
                onCambia={impostaHeatmapGiorno}
                opzioni={[
                  { valore: 'lux', etichetta: t.heatmap.grandezza.lux },
                  { valore: 'fattore_luce_diurna', etichetta: t.heatmap.grandezza.fld },
                ]}
              />
            </>
          )}
          <LegendaLux scala={scalaHeatmap(modalita, heatmapGiorno)} />
        </>
      )}

      <Slider
        etichetta={t.pianoLavoro.etichetta}
        etichettaTesto={t.pianoLavoro.etichetta}
        unita={testi.passoStanza.unita.metri}
        aiuto={t.pianoLavoro.aiuto}
        valore={altezza}
        min={limiti.min}
        max={limiti.max}
        passo={limiti.passo}
        predefinito={LIMITI_SIMULAZIONE.altezzaPianoLavoroM.predefinito}
        onCambia={setBozzaAltezza}
        onCambiaFine={(v) => {
          setBozzaAltezza(null);
          impostaAltezzaPianoLavoro(v);
        }}
      />

      {senzaLampada && (
        <p className="nota">
          <TestoConTermini testo={testi.passoSimulazione.risultati.luce.motivi[motivo]} />
        </p>
      )}
      {errore !== null ? (
        <p className="nota" role="alert">
          {t.errore}
        </p>
      ) : !riepilogo || (senzaLampada && !giorno) ? (
        inCorso &&
        !senzaLampada && (
          <p className="nota" role="status">
            {t.calcolo}
          </p>
        )
      ) : (
        <>
          <p className="nota pannello-luce__stato" role="status">
            {inCorso ? t.calcolo : ''}
          </p>
          <div className="pannello-luce__tabella">
            <table>
              <caption>{r.titolo[modalita]}</caption>
              <thead>
                <tr>
                  <th scope="col">{r.superficie}</th>
                  <th scope="col">{r.medio}</th>
                  <th scope="col">{r.minimo}</th>
                  <th scope="col">{r.massimo}</th>
                  <th scope="col">
                    <TestoConTermini testo={r.uniformita} />
                  </th>
                </tr>
              </thead>
              <tbody>
                <RigaLux nome={r.pavimento} stat={riepilogo.pavimento} />
                <RigaLux nome={nomePianoLavoro} stat={riepilogo.pianoLavoro} />
                <RigaLux nome={r.pareti} stat={riepilogo.pareti} />
              </tbody>
            </table>
          </div>

          <ConfrontoLivello
            livello={livello}
            onCambia={onCambiaLivello}
            stat={livello.superficie === 'pavimento' ? riepilogo.pavimento : riepilogo.pianoLavoro}
          />

          {separati && (
            <Richiudibile livello={4} className="gruppo-parametri" titolo={s.titoloBreve}>
              <div className="pannello-luce__tabella">
                <table>
                  <caption>{s.titolo}</caption>
                  <thead>
                    <tr>
                      <th scope="col">{s.superficie}</th>
                      <th scope="col">{s.lampada}</th>
                      <th scope="col">{s.giorno}</th>
                      <th scope="col">{s.totale}</th>
                    </tr>
                  </thead>
                  <tbody>
                    <RigaSeparata nome={r.pavimento} medi={separati.pavimento} />
                    <RigaSeparata nome={nomePianoLavoro} medi={separati.pianoLavoro} />
                    <RigaSeparata nome={r.pareti} medi={separati.pareti} />
                  </tbody>
                </table>
              </div>
            </Richiudibile>
          )}

          <Richiudibile livello={4} className="gruppo-parametri" titolo={t.perdite.titolo}>
            <dl className="risultati-elenco">
              {!senzaLampada && (
                <div className="risultato-riga">
                  <dt>{t.perdite.finestre}</dt>
                  <dd>{perdita(riepilogo.lumenPersiFinestre)}</dd>
                </div>
              )}
              {!senzaLampada && riepilogo.lumenPersiPorte > 0 && (
                <div className="risultato-riga">
                  <dt>{t.perdite.porte}</dt>
                  <dd>{perdita(riepilogo.lumenPersiPorte)}</dd>
                </div>
              )}
              {luceGiorno && (
                <div className="risultato-riga">
                  <dt>{t.perdite.giorno}</dt>
                  <dd>
                    {formatta(t.perdite.valoreGiorno, {
                      lumen: formattaNumero(luceGiorno.lumenUsciti, 0),
                      percento: formattaNumero(
                        entratiGiorno > 0 ? (luceGiorno.lumenUsciti / entratiGiorno) * 100 : 0,
                        0,
                      ),
                      entrati: formattaNumero(entratiGiorno, 0),
                    })}
                  </dd>
                </div>
              )}
            </dl>
            <p className="nota">
              <TestoConTermini testo={t.perdite.nota} />
            </p>
          </Richiudibile>
        </>
      )}
    </div>
  );
}
