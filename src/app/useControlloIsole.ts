import { useEffect } from 'react';
import { profiloStampa } from '../data/stampante.ts';
import { clienteGeometria } from '../geometry/cliente.ts';
import { moduloScelto } from '../render/luceLampadina.ts';
import { useEsitoGeometria } from '../store/esitoGeometria.ts';
import { useApp } from '../store/progetto.ts';

/**
 * Attesa dopo l'ultima modifica del paralume prima di cercare le isole sospese: mentre si
 * trascina uno slider il controllo (lento) non parte a ogni passo. Scelta dell'interfaccia.
 */
const ATTESA_MS = 600;

/**
 * Controllo delle isole sospese mentre si crea il modello, nel worker «controlli» a qualità
 * «anteprima» (l'export lo ripete a qualità «stampa» e blocca l'STL). Il risultato va in
 * `useEsitoGeometria().isole`, letto dagli avvisi dello step 2. Si monta una volta, nell'App.
 */
export function useControlloIsole(): void {
  const paralume = useApp((s) => s.progetto.paralume);
  const stampante = useApp((s) => s.progetto.export.stampante);
  const modulo = useApp((s) => moduloScelto(s.progetto.lampadina));

  useEffect(() => {
    let attivo = true;
    const timer = window.setTimeout(() => {
      void clienteGeometria('controlli')
        .genera(paralume, 'anteprima', {
          stampa: profiloStampa(stampante),
          controllaIsole: true,
          modulo,
        })
        .then((esito) => {
          if (!attivo || esito.stato === 'superata') return;
          useEsitoGeometria.getState().impostaDati({
            isole: esito.stato === 'pronto' ? esito.risultato.isoleSospese : null,
          });
        });
    }, ATTESA_MS);
    return () => {
      attivo = false;
      window.clearTimeout(timer);
    };
  }, [paralume, stampante, modulo]);
}
