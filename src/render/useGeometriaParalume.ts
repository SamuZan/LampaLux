import { useEffect, useState } from 'react';
import type { BufferGeometry } from 'three';
import { datiDaParalume } from '../confronto/calcolaRisultati.ts';
import { profiloStampa } from '../data/stampante.ts';
import { clienteGeometria } from '../geometry/cliente.ts';
import type { CodiceAvviso, CodiceErrore } from '../geometry/tipi.ts';
import { useEsitoGeometria } from '../store/esitoGeometria.ts';
import { useApp } from '../store/progetto.ts';
import { creaGeometriaScena } from './geometriaScena.ts';
import { moduloScelto } from './luceLampadina.ts';

export interface StatoGeometria {
  /** Ultima geometria valida (resta visibile mentre se ne calcola una nuova o se c'è un errore). */
  geometria: BufferGeometry | null;
  /** Misure con cui è stata calcolata: finché non arriva la nuova, l'anteprima la stira. */
  misureMm: { altezza: number; diametro: number } | null;
  avvisi: CodiceAvviso[];
  errore: CodiceErrore | 'interno' | null;
}

/**
 * Geometria del paralume per l'anteprima, calcolata nel Web Worker a qualità «anteprima».
 * Si aggiorna quando cambiano i parametri del paralume; le richieste superate vengono ignorate.
 */
export function useGeometriaParalume(): StatoGeometria {
  const paralume = useApp((s) => s.progetto.paralume);
  // In anteprima si calcola solo se e come andrà diviso: i pezzi si tagliano all'export.
  const dividi = useApp((s) => s.progetto.export.dividiInParti);
  const stampante = useApp((s) => s.progetto.export.stampante);
  const modulo = useApp((s) => moduloScelto(s.progetto.lampadina));
  const [stato, setStato] = useState<StatoGeometria>({
    geometria: null,
    misureMm: null,
    avvisi: [],
    errore: null,
  });

  useEffect(() => {
    let attivo = true;
    void clienteGeometria()
      .genera(paralume, 'anteprima', { dividi, stampa: profiloStampa(stampante), modulo })
      .then((esito) => {
        if (!attivo || esito.stato === 'superata') return;
        if (esito.stato === 'errore') {
          setStato((prima) => ({ ...prima, errore: esito.errore }));
          useEsitoGeometria.getState().imposta('paralume', { avvisi: [], errore: esito.errore });
          useEsitoGeometria.getState().impostaDati({ datiParalume: null });
          return;
        }
        useEsitoGeometria
          .getState()
          .imposta('paralume', { avvisi: esito.risultato.avvisi, errore: null });
        useEsitoGeometria.getState().impostaDati({ datiParalume: datiDaParalume(esito.risultato) });
        // La geometria precedente la libera l'effetto qui sotto, quando viene sostituita.
        setStato({
          geometria: creaGeometriaScena(esito.risultato),
          misureMm: { altezza: paralume.altezzaMm, diametro: paralume.diametroMm },
          avvisi: esito.risultato.avvisi,
          errore: null,
        });
      });
    return () => {
      attivo = false;
    };
  }, [paralume, dividi, stampante, modulo]);

  // Libera la memoria della GPU quando l'anteprima si chiude.
  useEffect(() => () => stato.geometria?.dispose(), [stato.geometria]);

  return stato;
}
