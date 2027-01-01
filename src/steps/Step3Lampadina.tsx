import { useId, useMemo, useState } from 'react';
import { LAMPADINE } from '../data/lampadine.ts';
import type { Lampadina, LampadinaUtente } from '../data/schemaLampadina.ts';
import testi from '../i18n/testi.ts';
import { formatta } from '../i18n/formatta.ts';
import {
  alimentazioneInUso,
  alimentazioniLampadina,
  lampadinaInUso,
  type FiltroAlimentazione,
} from '../store/alimentazione.ts';
import { statoIniziale } from '../store/luce.ts';
import { useEsitoGeometria } from '../store/esitoGeometria.ts';
import { useApp } from '../store/progetto.ts';
import { formattaNumero } from '../ui/numeri.ts';
import { Interruttore } from '../ui/Interruttore.tsx';
import { Richiudibile } from '../ui/Richiudibile.tsx';
import { Slider } from '../ui/Slider.tsx';
import { TestoConTermini } from '../ui/TestoConTermini.tsx';
import { Warning } from '../ui/Warning.tsx';
import { AvvisoAlimentazione } from './AvvisoAlimentazione.tsx';
import { AvvisoPassaggio } from './AvvisoPassaggio.tsx';
import { BadgeLampadina } from './BadgeLampadina.tsx';
import { ComeSiAccende } from './ComeSiAccende.tsx';
import { ControlliLuce } from './ControlliLuce.tsx';
import {
  elencoVisibile,
  etichettaAttacco,
  filtraLampadine,
  filtriVuoti,
  lumenMassimi,
  lumenVisibili,
  opzioniFiltro,
  ORDINE_FILTRI,
  QUALSIASI,
  scegliFiltro,
  type CampoFiltro,
  type FiltriLampadine,
} from './filtriLampadine.ts';
import { FormLampadina } from './FormLampadina.tsx';
import { IntestazioneStep } from './IntestazioneStep.tsx';
import { lampadineAdatte } from './lampadineAdatte.ts';
import { MenuFiltri } from './MenuFiltri.tsx';
import { riassuntoLuce } from './riassunti.ts';
import { SchedaLampadina } from './SchedaLampadina.tsx';
import './Step3Lampadina.css';

const t = testi.passoLampadina;

const ETICHETTE_FILTRI: Record<CampoFiltro, string> = {
  brand: t.filtri.brand,
  base: t.filtri.base,
  control: t.filtri.controllo,
  smart: t.filtri.smart,
};

function testoOpzione(campo: CampoFiltro, valore: string): string {
  if (campo === 'control') return t.controlli[valore as Lampadina['control']];
  if (campo === 'smart') return valore === 'si' ? t.filtri.si : t.filtri.no;
  if (campo === 'base') return etichettaAttacco(valore as Lampadina['base']);
  return valore;
}

/**
 * Step 3: filtri progressivi in un menu richiudibile, elenco delle lampadine trovate con la scheda
 * apribile sotto ogni voce, regolazioni della luce della lampadina scelta, form.
 */
const FILTRI_ALIMENTAZIONE = [
  {
    tipo: 'lampadina_ricaricabile',
    etichetta: t.filtri.ricaricabili,
    aiuto: t.filtri.aiutoRicaricabili,
  },
  { tipo: 'power_bank', etichetta: t.filtri.usb, aiuto: t.filtri.aiutoUsb },
] as const;

export function Step3Lampadina() {
  const stato = useApp((s) => s.progetto.lampadina);
  const aggiorna = useApp((s) => s.aggiornaSezione);
  const lampada = useApp((s) => s.progetto.lampada);
  const personalizzate = stato.personalizzate;
  const prefisso = useId();

  // Una lampada a batteria parte dalle luci che le vanno bene; gli interruttori sono sempre visibili.
  const [solo, setSolo] = useState<FiltroAlimentazione | null>(() => {
    const inUso = alimentazioneInUso(lampada);
    return inUso === 'filo' ? null : inUso;
  });
  // Forma già calcolata: si sa quanto spazio resta intorno a ogni lampadina.
  const paralume = useApp((s) => s.progetto.paralume);
  const superfici = useEsitoGeometria((s) => s.datiParalume);
  const misurabile = Boolean(superfici?.pareteFisica ?? superfici?.modello);
  const [soloAdatte, setSoloAdatte] = useState(true);
  const filtroAdatte = soloAdatte && misurabile;

  const tutte = useMemo<Lampadina[]>(() => [...personalizzate, ...LAMPADINE], [personalizzate]);
  const perAlimentazione = useMemo(
    () => (solo ? tutte.filter((l) => alimentazioniLampadina(l).includes(solo)) : tutte),
    [tutte, solo],
  );
  const misurate = useMemo(
    () =>
      filtroAdatte && superfici
        ? lampadineAdatte(perAlimentazione, { lampada, paralume }, superfici)
        : null,
    [filtroAdatte, superfici, perAlimentazione, lampada, paralume],
  );
  // Se nessuna ci sta si mostrano le più vicine a starci, dicendolo.
  const nessunaAdatta = misurate !== null && misurate.adatte.length === 0;
  const mostrate = misurate && (nessunaAdatta ? misurate.strette.slice(0, 3) : misurate.adatte);
  const disponibili = mostrate ? mostrate.map((m) => m.lampadina) : perAlimentazione;
  const distanza = (l: Lampadina): number | null => {
    const m = mostrate?.find((x) => x.lampadina === l)?.misura;
    return m && !m.senzaPosto ? (m.vicino?.distanzaMm ?? null) : null;
  };
  const [filtri, setFiltri] = useState<FiltriLampadine>(filtriVuoti);
  // Con la forma pronta l'elenco parte già dalle lampadine che ci stanno: i filtri restano chiusi.
  const [menuAperto, setMenuAperto] = useState(!misurabile);
  const [schedaAperta, setSchedaAperta] = useState<string | null>(null);
  const cambiaLumen = (modifiche: Partial<FiltriLampadine>) =>
    setFiltri((f) => ({ ...f, ...modifiche }));

  const elenco = filtraLampadine(disponibili, filtri);
  // Limite dei cursori: la lampadina più potente fra quelle che passano le tendine.
  const massimo = lumenMassimi(
    filtraLampadine(disponibili, { ...filtri, lumenMin: 0, lumenMax: Number.POSITIVE_INFINITY }),
  );
  const scelta = tutte.find((l) => l.id === stato.bulbId) ?? null;

  /** Le tendine ripartono: le scelte di prima possono non esistere più nell'elenco. */
  const mostra = (nuovo: FiltroAlimentazione | null) => {
    setSolo(nuovo);
    setFiltri(nuovo ? filtriVuoti() : { ...filtriVuoti(), brand: QUALSIASI });
    setMenuAperto(true);
  };

  // Nuova lampadina: riparte solo lo stato della luce, la geometria della lampada non cambia.
  // Il menu dei filtri si chiude (si riapre dal suo titolo).
  const scegli = (l: Lampadina) => {
    aggiorna('lampadina', statoIniziale(l));
    setMenuAperto(false);
  };

  const aggiungi = (l: LampadinaUtente) =>
    aggiorna('lampadina', { personalizzate: [...personalizzate, l], ...statoIniziale(l) });

  const elimina = (l: Lampadina) => {
    if (!window.confirm(formatta(t.scheda.confermaElimina, { nome: l.model }))) return;
    aggiorna('lampadina', {
      personalizzate: personalizzate.filter((p) => p.id !== l.id),
      bulbId: null,
    });
  };

  return (
    <section className="step" aria-labelledby="titolo-step-lampadina">
      <IntestazioneStep id="lampadina" />

      {stato.bulbId !== null && !scelta && (
        <Warning livello="problema" titolo={t.scheda.nonTrovata.titolo}>
          {t.scheda.nonTrovata.testo}
        </Warning>
      )}

      {scelta && <AvvisoAlimentazione lampadina={scelta} onMostra={mostra} />}
      {scelta && <AvvisoPassaggio lampadina={scelta} />}

      <Richiudibile
        livello={3}
        className="gruppo-parametri"
        titolo={t.elenco.titolo}
        riassunto={scelta?.brand}
        apertoIniziale
      >
        {scelta && (
          <p className="lampadina-scelta">
            {formatta(t.luce.lampadinaScelta, { nome: `${scelta.brand} ${scelta.model}` })}
          </p>
        )}
        {misurabile && (
          <Interruttore
            etichetta={t.filtri.adatte}
            aiuto={formatta(t.filtri.aiutoAdatte, {
              minimo: formattaNumero(paralume.attacco.distanzaMinimaMm, 0),
            })}
            attivo={soloAdatte}
            onCambia={(attivo) => {
              setSoloAdatte(attivo);
              setFiltri(filtriVuoti());
              setMenuAperto(!attivo);
            }}
          />
        )}
        {FILTRI_ALIMENTAZIONE.map(({ tipo, etichetta, aiuto }) => (
          <Interruttore
            key={tipo}
            etichetta={etichetta}
            aiuto={<TestoConTermini testo={aiuto} />}
            attivo={solo === tipo}
            onCambia={(attivo) => {
              setSolo(attivo ? tipo : null);
              setFiltri(filtriVuoti());
            }}
          />
        ))}

        <MenuFiltri
          campi={ORDINE_FILTRI}
          scelte={filtri}
          etichette={ETICHETTE_FILTRI}
          opzioni={(campo) =>
            opzioniFiltro(disponibili, filtri, campo).map(
              (v) => [v, testoOpzione(campo, v)] as const,
            )
          }
          onScegli={(campo, valore) => setFiltri((f) => scegliFiltro(f, campo, valore))}
          onAzzera={() => setFiltri(filtriVuoti())}
          aperto={menuAperto}
          onCambiaAperto={setMenuAperto}
        >
          {lumenVisibili(filtri) && (
            <>
              <Slider
                etichetta={t.filtri.lumenMin}
                etichettaTesto={t.filtri.lumenMin}
                valore={Math.min(filtri.lumenMin, massimo)}
                min={0}
                max={massimo}
                passo={50}
                unita="lm"
                onCambia={(lumenMin) =>
                  cambiaLumen({ lumenMin, lumenMax: Math.max(lumenMin, filtri.lumenMax) })
                }
              />
              <Slider
                etichetta={t.filtri.lumenMax}
                etichettaTesto={t.filtri.lumenMax}
                valore={Math.min(filtri.lumenMax, massimo)}
                min={0}
                max={massimo}
                passo={50}
                unita="lm"
                onCambia={(lumenMax) =>
                  cambiaLumen({ lumenMax, lumenMin: Math.min(lumenMax, filtri.lumenMin) })
                }
              />
            </>
          )}
        </MenuFiltri>

        {nessunaAdatta && (
          <Warning livello="attenzione" titolo={t.elenco.nessunaAdatta.titolo}>
            {elenco.length === 0
              ? t.elenco.nessunaAdatta.attacco
              : formatta(t.elenco.nessunaAdatta.spazio, {
                  minimo: formattaNumero(paralume.attacco.distanzaMinimaMm, 0),
                })}
          </Warning>
        )}
        {!solo && !filtroAdatte && !elencoVisibile(filtri) ? (
          <p className="nota">{t.elenco.primaDeiFiltri}</p>
        ) : (
          <>
            <h4 className="titolo-trovate">
              {filtroAdatte && !nessunaAdatta ? t.elenco.adatte : t.elenco.trovate}
            </h4>
            <p className="nota" aria-live="polite">
              {elenco.length === 0
                ? t.elenco.nessuna
                : elenco.length === 1
                  ? t.elenco.conteggioUna
                  : formatta(t.elenco.conteggio, { n: elenco.length })}
            </p>
            <ul className="lista-lampadine">
              {elenco.map((l) => {
                const nome = `${l.brand} ${l.model}`;
                const aperta = schedaAperta === l.id;
                const idScheda = `${prefisso}-scheda-${l.id}`;
                const libero = distanza(l);
                return (
                  <li
                    key={l.id}
                    className={`lampadina-card${l.id === scelta?.id ? ' scelta' : ''}${aperta ? ' con-scheda' : ''}`}
                  >
                    <button
                      type="button"
                      className="lampadina-scegli"
                      aria-pressed={l.id === scelta?.id}
                      aria-label={formatta(t.elenco.scegli, { nome })}
                      onClick={() => scegli(l)}
                    >
                      <span className="lampadina-marca">{l.brand}</span>
                      <span className="lampadina-modello">{l.model}</span>
                      <span className="lampadina-dati">
                        {formattaNumero(l.lumen, 0)} lm ·{' '}
                        {formattaNumero(l.watt, l.watt % 1 ? 1 : 0)} W · {etichettaAttacco(l.base)}{' '}
                        · {t.controlli[l.control]}
                      </span>
                      {libero !== null && (
                        <span className="lampadina-dati">
                          {formatta(t.elenco.libero, { mm: formattaNumero(libero, 0) })}
                        </span>
                      )}
                    </button>
                    <div className="lampadina-azioni">
                      <BadgeLampadina lampadina={l} />
                      <button
                        type="button"
                        className="pulsante-secondario"
                        aria-expanded={aperta}
                        aria-controls={idScheda}
                        aria-label={formatta(t.scheda.apriEtichetta, { nome })}
                        onClick={() => setSchedaAperta(aperta ? null : l.id)}
                      >
                        {t.scheda.apri}
                      </button>
                    </div>
                    <div id={idScheda} hidden={!aperta} className="lampadina-dettagli">
                      {aperta && <SchedaLampadina lampadina={l} onElimina={() => elimina(l)} />}
                    </div>
                  </li>
                );
              })}
            </ul>
          </>
        )}
      </Richiudibile>

      <Richiudibile
        livello={3}
        className="gruppo-parametri"
        titolo={t.luce.titolo}
        riassunto={riassuntoLuce(stato)}
      >
        {scelta ? (
          <>
            <ComeSiAccende lampadina={scelta} />
            <ControlliLuce lampadina={lampadinaInUso(scelta, lampada)} />
          </>
        ) : (
          <p className="nota">{t.scheda.nessuna}</p>
        )}
      </Richiudibile>

      <Richiudibile livello={3} className="gruppo-parametri" titolo={t.form.titolo}>
        <FormLampadina onAggiungi={aggiungi} />
      </Richiudibile>
    </section>
  );
}
