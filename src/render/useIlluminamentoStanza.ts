import { useEffect, useMemo, useRef } from 'react';
import { quotaSorgenteMm } from '../geometry/attacco.ts';
import { lampadinaScelta } from './luceLampadina.ts';
import { preparaLux } from '../confronto/calcolaRisultati.ts';
import { clienteIlluminamento } from '../physics/clienteIlluminamento.ts';
import { useIlluminamento } from '../store/illuminamento.ts';
import { useApp } from '../store/progetto.ts';
import { ingressoGiorno, tipiAperture } from './ingressoStanza.ts';
import type { MappaParalume } from './clienteMappaParalume.ts';
import type { StatoSupporto } from './useSupportoLampada.ts';

/**
 * Calcolo dei lux della stanza nel Web Worker (compito 5.3c), mentre `attivo` (step 6). Il
 * risultato va nello store `useIlluminamento`, letto dalla heatmap e dal pannello dello step 6.
 * Mentre si trascina la lampada o mentre l'animazione dell'ora avanza, il cliente del worker tiene
 * solo l'ultima richiesta: i lux si ricalcolano appena il worker è libero, con i dati più recenti.
 * Un risultato arrivato quando ne è già partito uno più nuovo si mostra lo stesso (è il più recente
 * pronto): altrimenti, con richieste più frequenti del calcolo, i lux non si aggiornerebbero mai.
 *
 * In modalità «giorno» (compito 6.1b) si aggiungono la luce del cielo e del sole e il fattore di
 * luce diurna; se la lampada non illumina (spenta, senza lampadina, …) si calcola lo stesso, senza
 * lampada, e `motivo` dice perché la lampada manca.
 */
export function useIlluminamentoStanza(
  attivo: boolean,
  paralume: MappaParalume,
  supporto: StatoSupporto,
): void {
  const stanza = useApp((s) => s.progetto.stanza);
  const lampada = useApp((s) => s.progetto.lampada);
  const datiParalume = useApp((s) => s.progetto.paralume);
  const scelta = useApp((s) => lampadinaScelta(s.progetto.lampadina));
  const simulazione = useApp((s) => s.progetto.simulazione);
  const altezzaPiano = simulazione.altezzaPianoLavoroM;
  const imposta = useIlluminamento((s) => s.imposta);

  // Solo i campi che cambiano la luce del giorno: la heatmap accesa o spenta non ricalcola.
  const { modalita, data, minutiDelGiorno, cielo } = simulazione;
  const giorno = useMemo(
    () => ingressoGiorno(stanza, { modalita, data, minutiDelGiorno, cielo }),
    [stanza, modalita, data, minutiDelGiorno, cielo],
  );

  // Stesso ingresso del confronto A/B (src/confronto/calcolaRisultati.ts). Del paralume contano
  // solo diametro e altezza: gli altri parametri arrivano con la cubemap.
  const { diametroMm, altezzaMm } = datiParalume;
  const sorgenteMm = quotaSorgenteMm(datiParalume, scelta);
  const quotaParalumeMm = supporto.quotaParalumeMm;
  const preparato = useMemo(
    () =>
      preparaLux(
        {
          stanza,
          lampada,
          paralume: { diametroMm, altezzaMm },
          altezzaPianoLavoroM: altezzaPiano,
          quotaSorgenteMm: sorgenteMm,
        },
        paralume,
        quotaParalumeMm,
        giorno,
      ),
    [
      stanza,
      lampada,
      diametroMm,
      altezzaMm,
      altezzaPiano,
      sorgenteMm,
      paralume,
      quotaParalumeMm,
      giorno,
    ],
  );

  // Numero dell'ultima richiesta inviata e limite sotto cui i risultati non valgono più (dopo
  // l'uscita dallo step o quando non c'è più niente da calcolare).
  const richieste = useRef({ ultimaInviata: 0, scartaFinoA: 0 });
  useEffect(() => {
    if (!attivo) return;
    const r = richieste.current;
    return () => {
      r.scartaFinoA = r.ultimaInviata;
    };
  }, [attivo]);

  useEffect(() => {
    if (!attivo) return;
    const motivo = paralume.ok ? null : paralume.motivo;
    if (!preparato) {
      richieste.current.scartaFinoA = richieste.current.ultimaInviata;
      if (motivo) imposta({ risultato: null, inCorso: false, motivo, errore: null });
      return;
    }
    const r = richieste.current;
    const numero = ++r.ultimaInviata;
    imposta({ inCorso: true, motivo, centroLampadaM: preparato.centroLampadaM });
    const tipi = tipiAperture(stanza.aperture);
    void clienteIlluminamento()
      .calcola(preparato.ingresso)
      .then((esito) => {
        if (numero <= r.scartaFinoA || esito.stato === 'superata') return;
        const inCorso = numero !== r.ultimaInviata;
        if (esito.stato === 'pronto') {
          imposta({ risultato: esito.risultato, tipiAperture: tipi, inCorso, errore: null });
        } else {
          console.error('Calcolo dei lux non riuscito:', esito.dettagli);
          imposta({ risultato: null, inCorso, errore: esito.dettagli });
        }
      });
  }, [attivo, paralume, preparato, stanza.aperture, imposta]);
}
