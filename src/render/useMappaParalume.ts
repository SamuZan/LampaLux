import { useEffect, useMemo, useState } from 'react';
import { spostamentoLampadinaMm } from '../geometry/attacco.ts';
import type { Lampadina } from '../data/schemaLampadina.ts';
import {
  motivoSenzaLuce,
  sorgentePiatta,
  type MotivoSenzaLuce,
  type ProgettoLuce,
} from '../steps/risultatiProgetto.ts';
import { useEsitoGeometria, type DatiParalume } from '../store/esitoGeometria.ts';
import { useApp } from '../store/progetto.ts';
import { clienteMappaParalume, LATO_GOBO, type MappaParalume } from './clienteMappaParalume.ts';
import { lampadinaScelta } from './luceLampadina.ts';
import { lampadinaInUso } from '../store/alimentazione.ts';

// Senza three.js: lo usa anche lo step 7, che sta nel chunk principale (compito 7.7).

export interface IngressoLuceProgetto {
  progetto: ProgettoLuce;
  lampadina: Lampadina | null;
  dati: DatiParalume | null;
  /** Perché la luce del paralume non si può calcolare, o null. */
  motivo: MotivoSenzaLuce | null;
}

/**
 * Ciò da cui dipende la luce del paralume, letto dallo store con riferimenti stabili: lo usano la
 * cubemap (qui sotto) e il pannello dei risultati (src/steps/useLuceParalume.ts).
 */
export function useIngressoLuce(): IngressoLuceProgetto {
  const statoLampadina = useApp((s) => s.progetto.lampadina);
  const materiale = useApp((s) => s.progetto.materiale);
  const modelloImportato = useApp((s) => s.progetto.paralume.modello !== null);
  const posizioneAttacco = useApp((s) => s.progetto.paralume.attacco.posizione);
  const attacco = useApp((s) => s.progetto.paralume.attacco);
  const altezzaMm = useApp((s) => s.progetto.paralume.altezzaMm);
  const filamentoDiffusore = useApp((s) => s.progetto.paralume.diffusore.filamentoId);
  const dati = useEsitoGeometria((s) => s.datiParalume);

  // Kit LED piatto: la quota della faccia dipende dall'attacco e dall'altezza del paralume. Si
  // confronta il risultato (JSON), così cambiare un'altra misura non ricalcola la cubemap.
  const chiaveModulo = JSON.stringify(
    sorgentePiatta({ lampadina: statoLampadina, paralume: { attacco, altezzaMm } }),
  );
  const spostaLampadinaMm = useApp(({ progetto: p }) =>
    spostamentoLampadinaMm(p.paralume, lampadinaScelta(p.lampadina)?.sizeMm?.h),
  );
  const progetto = useMemo(
    (): ProgettoLuce => ({
      lampadina: statoLampadina,
      materiale,
      modelloImportato,
      posizioneAttacco,
      modulo: JSON.parse(chiaveModulo) as ProgettoLuce['modulo'],
      spostaLampadinaMm,
      filamentoDiffusore,
    }),
    [
      statoLampadina,
      materiale,
      modelloImportato,
      posizioneAttacco,
      chiaveModulo,
      spostaLampadinaMm,
      filamentoDiffusore,
    ],
  );
  // Solo tipo e alimentazione della lampada: cambiare la base non ricalcola la luce.
  const tipo = useApp((s) => s.progetto.lampada.tipo);
  const alimentazione = useApp((s) => s.progetto.lampada.alimentazione);
  const lampadina = useMemo(
    () => lampadinaInUso(lampadinaScelta(statoLampadina), { tipo, alimentazione }),
    [statoLampadina, tipo, alimentazione],
  );
  const motivo = useMemo(
    () => motivoSenzaLuce(progetto, lampadina, dati),
    [progetto, lampadina, dati],
  );
  return { progetto, lampadina, dati, motivo };
}

/**
 * Cubemap di trasmissione del paralume (compito 5.3a), calcolata una volta sola per il gobo e per
 * il calcolo dei lux (5.3c), nel Web Worker (5.3e). Si ricalcola solo quando cambiano la parete del
 * paralume (dal worker della geometria), il materiale o la lampadina con le sue regolazioni.
 * Mentre il worker lavora resta la mappa precedente; la prima volta il motivo è `geometria`.
 */
export function useMappaParalume(): MappaParalume {
  const { progetto, lampadina, dati, motivo } = useIngressoLuce();
  const [calcolata, setCalcolata] = useState<MappaParalume | null>(null);

  useEffect(() => {
    if (motivo) return;
    let valido = true;
    void clienteMappaParalume()
      .calcola({ progetto, lampadina, dati, lato: LATO_GOBO })
      .then((esito) => {
        if (!valido || esito.stato === 'superata') return;
        if (esito.stato === 'pronto') setCalcolata(esito.risultato);
        else {
          console.error('Cubemap del paralume non calcolata:', esito.dettagli);
          setCalcolata({ ok: false, motivo: 'geometria' });
        }
      });
    return () => {
      valido = false;
    };
  }, [motivo, progetto, lampadina, dati]);

  return useMemo(
    (): MappaParalume =>
      motivo ? { ok: false, motivo } : (calcolata ?? { ok: false, motivo: 'geometria' }),
    [motivo, calcolata],
  );
}
