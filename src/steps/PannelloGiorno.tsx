import { useMemo } from 'react';
import { formatta } from '../i18n/formatta.ts';
import testi from '../i18n/testi.ts';
import type { LivelloLuce } from '../data/livelliLuce.ts';
import { quotaSopraSoglia, statisticheFattoreLuceDiurna } from '../physics/riepilogoLux.ts';
import { albaTramonto, intervalliSoleSuPunto } from '../physics/sole.ts';
import { apertureSole } from '../render/ingressoStanza.ts';
import { useIlluminamento } from '../store/illuminamento.ts';
import { ID_STEP, useApp } from '../store/progetto.ts';
import { formattaNumero } from '../ui/numeri.ts';
import { Richiudibile } from '../ui/Richiudibile.tsx';
import { SourceLink } from '../ui/SourceLink.tsx';
import { TestoConTermini } from '../ui/TestoConTermini.tsx';
import { Warning } from '../ui/Warning.tsx';
import { formattaOra } from './formattaOra.ts';
import './PannelloGiorno.css';

const t = testi.passoSimulazione.giorno;

const percento = (v: number) => formatta(t.fld.valore, { valore: formattaNumero(v, 1) });

/** Coordinate del luogo, o null se non è impostato. */
function useLuogo() {
  const latitudine = useApp((s) => s.progetto.stanza.geo.latitudine);
  const longitudine = useApp((s) => s.progetto.stanza.geo.longitudine);
  return latitudine === null || longitudine === null ? null : { latitudine, longitudine };
}

/** Alba, tramonto e ore in cui il sole diretto arriva sulla lampada (serve il luogo). */
function SoleDelGiorno({ latitudine, longitudine }: { latitudine: number; longitudine: number }) {
  const data = useApp((s) => s.progetto.simulazione.data);
  const orientamentoNordDeg = useApp((s) => s.progetto.stanza.geo.orientamentoNordDeg);
  const aperture = useApp((s) => s.progetto.stanza.aperture);
  const larghezzaM = useApp((s) => s.progetto.stanza.larghezzaM);
  const profonditaM = useApp((s) => s.progetto.stanza.profonditaM);
  const altezzaM = useApp((s) => s.progetto.stanza.altezzaM);
  // Il centro arriva come array nuovo a ogni calcolo dei lux (anche quando cambia solo l'ora):
  // si leggono i tre numeri, così gli intervalli si ricalcolano solo se la lampada si sposta.
  const xM = useIlluminamento((s) => s.centroLampadaM?.[0] ?? null);
  const yM = useIlluminamento((s) => s.centroLampadaM?.[1] ?? null);
  const zM = useIlluminamento((s) => s.centroLampadaM?.[2] ?? null);

  const { alba, tramonto } = useMemo(
    () => albaTramonto(data, latitudine, longitudine),
    [data, latitudine, longitudine],
  );
  const intervalli = useMemo(() => {
    if (xM === null || yM === null || zM === null) return null;
    const misure = { larghezzaM, profonditaM, altezzaM };
    return intervalliSoleSuPunto(
      data,
      latitudine,
      longitudine,
      orientamentoNordDeg,
      apertureSole(aperture, misure),
      misure,
      [xM, yM, zM],
    );
  }, [
    data,
    latitudine,
    longitudine,
    orientamentoNordDeg,
    aperture,
    larghezzaM,
    profonditaM,
    altezzaM,
    xM,
    yM,
    zM,
  ]);

  return (
    <>
      {alba === null || tramonto === null ? (
        <p className="nota">{t.sole.nessuno}</p>
      ) : (
        <dl className="risultati-elenco">
          <div className="risultato-riga">
            <dt>{t.sole.alba}</dt>
            <dd>{formattaOra(alba)}</dd>
          </div>
          <div className="risultato-riga">
            <dt>{t.sole.tramonto}</dt>
            <dd>{formattaOra(tramonto)}</dd>
          </div>
        </dl>
      )}
      {intervalli && (
        <>
          <h4>{t.sole.sullaLampada}</h4>
          {intervalli.length === 0 ? (
            <p className="nota">{t.sole.maiSullaLampada}</p>
          ) : (
            <ul className="pannello-giorno__intervalli">
              {intervalli.map((i) => (
                <li key={i.daMinuti}>
                  {formatta(t.sole.intervallo, {
                    da: formattaOra(i.daMinuti),
                    a: formattaOra(i.aMinuti),
                  })}
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </>
  );
}

/** Ciò che spiega i risultati di giorno, sempre in vista: manca il luogo, o fuori è buio. */
export function AvvisiGiorno() {
  const luogo = useLuogo();
  const risultato = useIlluminamento((s) => s.risultato);
  const vaiAStep = useApp((s) => s.vaiAStep);
  if (luogo === null)
    return (
      <Warning livello="attenzione" titolo={t.luogoMancante}>
        <p>
          <TestoConTermini testo={t.senzaLuogo} />
        </p>
        <div className="base-azioni">
          <button type="button" onClick={() => vaiAStep(ID_STEP.indexOf('stanza'))}>
            {t.indicaLuogo}
          </button>
        </div>
      </Warning>
    );
  const buioFuori = risultato?.giorno?.esternoOrizzontaleLx.totale === 0;
  return buioFuori ? <p className="nota">{t.notteFuori}</p> : null;
}

/** «Sole e luce del giorno» (compito 6.3): fattore di luce diurna, alba e tramonto, sole sulla lampada. */
export function PannelloGiorno({ livello }: { livello: LivelloLuce }) {
  const luogo = useLuogo();
  const { risultato, inCorso } = useIlluminamento();
  const fld = useMemo(
    () => (risultato ? statisticheFattoreLuceDiurna([risultato.pianoLavoro]) : null),
    [risultato],
  );
  // Lux totali (lampada + giorno) sul pavimento rispetto al minimo del livello scelto.
  const sogliaLux = livello.intervalloLux.min;
  const quota = useMemo(
    () => (risultato ? quotaSopraSoglia([risultato.pavimento], sogliaLux) : null),
    [risultato, sogliaLux],
  );
  const data = useApp((s) => s.progetto.simulazione.data);
  const latitudine = luogo?.latitudine ?? null;
  const longitudine = luogo?.longitudine ?? null;
  const ore = useMemo(() => {
    if (latitudine === null || longitudine === null) return undefined;
    const { alba, tramonto } = albaTramonto(data, latitudine, longitudine);
    if (alba === null || tramonto === null) return undefined;
    return formatta(t.sole.riassunto, { da: formattaOra(alba), a: formattaOra(tramonto) });
  }, [data, latitudine, longitudine]);

  return (
    <Richiudibile
      livello={3}
      className="gruppo-parametri pannello-giorno"
      titolo={t.titolo}
      riassunto={ore}
    >
      <p className="nota">{t.introduzione}</p>

      <h4>
        <TestoConTermini testo={t.fld.titolo} />
      </h4>
      {fld ? (
        <>
          <dl className="risultati-elenco">
            <div className="risultato-riga">
              <dt>{t.fld.medio}</dt>
              <dd>{percento(fld.medio)}</dd>
            </div>
            <div className="risultato-riga">
              <dt>{t.fld.minimo}</dt>
              <dd>{percento(fld.minimo)}</dd>
            </div>
          </dl>
          <p className="nota">{t.fld.nota}</p>
        </>
      ) : (
        inCorso && (
          <p className="nota" role="status">
            {testi.passoSimulazione.luceStanza.calcolo}
          </p>
        )
      )}

      {quota !== null && (
        <>
          <h4>{t.soglia.titolo}</h4>
          <p>
            {formatta(t.soglia.valore, {
              percento: formattaNumero(quota * 100, 0),
              lux: formattaNumero(sogliaLux, 0),
            })}{' '}
            {livello.sourceIds.map((id) => (
              <SourceLink key={id} id={id} />
            ))}
          </p>
          <p className="nota">
            {formatta(t.soglia.nota, {
              attivita: testi.passoSimulazione.luceStanza.livelli.attivita[livello.id],
            })}
          </p>
        </>
      )}

      {luogo !== null && <SoleDelGiorno {...luogo} />}
    </Richiudibile>
  );
}
