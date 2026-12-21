import { useEffect, useState } from 'react';
import type { BufferGeometry } from 'three';
import { datiDaSupporto } from '../confronto/calcolaRisultati.ts';
import { profiloStampa } from '../data/stampante.ts';
import { clienteGeometria } from '../geometry/cliente.ts';
import type { CodiceAvviso, TipoParte } from '../geometry/tipi.ts';
import { useEsitoGeometria } from '../store/esitoGeometria.ts';
import { useApp } from '../store/progetto.ts';
import { creaGeometriaScena } from './geometriaScena.ts';
import { moduloScelto } from './luceLampadina.ts';

export interface ParteScena {
  tipo: TipoParte;
  geometria: BufferGeometry;
  /** Quote (mm) a cui disegnare la parte, una per copia. */
  quoteMm: number[];
}

export interface StatoSupporto {
  parti: ParteScena[];
  /** Quota del fondo del paralume (mm); null finché il worker non ha risposto. */
  quotaParalumeMm: number | null;
  avvisi: CodiceAvviso[];
}

/**
 * Base, zoccolo e stelo per l'anteprima, calcolati nel loro Web Worker. Lo zoccolo segue il fondo
 * del paralume, quindi si ricalcolano anche quando cambia il paralume.
 */
export function useSupportoLampada(): StatoSupporto {
  const lampada = useApp((s) => s.progetto.lampada);
  const paralume = useApp((s) => s.progetto.paralume);
  const stampante = useApp((s) => s.progetto.export.stampante);
  const modulo = useApp((s) => moduloScelto(s.progetto.lampadina));
  const [stato, setStato] = useState<StatoSupporto>({
    parti: [],
    quotaParalumeMm: null,
    avvisi: [],
  });

  useEffect(() => {
    let attivo = true;
    void clienteGeometria('supporto')
      .generaSupporto(lampada, paralume, 'anteprima', profiloStampa(stampante), modulo)
      .then((esito) => {
        if (!attivo || esito.stato === 'superata') return;
        // In caso d'errore resta visibile l'ultimo supporto valido, ma l'errore si segnala.
        if (esito.stato === 'errore') {
          useEsitoGeometria.getState().imposta('supporto', { avvisi: [], errore: esito.errore });
          useEsitoGeometria.getState().impostaDati({ volumeSupportoMm3: null, datiSupporto: null });
          return;
        }
        useEsitoGeometria
          .getState()
          .imposta('supporto', { avvisi: esito.risultato.avvisi, errore: null });
        const { parti, quotaParalumeMm, avvisi } = esito.risultato;
        useEsitoGeometria.getState().impostaDati(datiDaSupporto(esito.risultato));
        setStato({
          parti: parti.map((p) => ({
            tipo: p.tipo,
            geometria: creaGeometriaScena(p),
            quoteMm: p.quoteMontaggioMm,
          })),
          quotaParalumeMm,
          avvisi,
        });
      });
    return () => {
      attivo = false;
    };
  }, [lampada, paralume, stampante, modulo]);

  // Libera la memoria della GPU quando le parti vengono sostituite o l'anteprima si chiude.
  useEffect(() => () => stato.parti.forEach((p) => p.geometria.dispose()), [stato.parti]);
  return stato;
}
