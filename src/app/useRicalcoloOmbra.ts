import { useEffect, useMemo } from 'react';
import { clienteGeometria } from '../geometry/cliente.ts';
import { lampadinaScelta } from '../render/luceLampadina.ts';
import { improntaOmbra, ingressoOmbra, scenaOmbra } from '../steps/ombraProgetto.ts';
import { useEsitoGeometria } from '../store/esitoGeometria.ts';
import { useOmbra } from '../store/ombra.ts';
import { useApp } from '../store/progetto.ts';
import { dopoIlGesto } from './fineGesto.ts';

/** Progetto e impronta dell'ultimo ingresso calcolato (fuori dal progetto, solo in memoria). */
let ultima: string | null = null;

/**
 * «Ricrea un'ombra» (compito 8.5b): quando cambia l'ingresso della maschera (immagine, parete,
 * rettangolo, soglia, costole, ponti, forma del paralume, posizione e rotazione della lampada,
 * quota del paralume, lampadina) la ricalcola nel worker «ombra» alla fine del gesto e la scrive in
 * `pattern.immagineDataUrl`. Si monta una volta, nell'App: la lampada si sposta anche nello step 5.
 * Si scrive solo se la maschera è diversa: aprire un progetto la ricalcola senza modificarlo.
 */
export function useRicalcoloOmbra(): void {
  const idProgetto = useApp((s) => s.progetto.meta.id);
  const paralume = useApp((s) => s.progetto.paralume);
  const stanza = useApp((s) => s.progetto.stanza);
  const lampada = useApp((s) => s.progetto.lampada);
  const statoLampadina = useApp((s) => s.progetto.lampadina);
  const quota = useEsitoGeometria((s) => s.datiSupporto?.quotaParalumeMm ?? null);
  const attivo = paralume.pattern.ombra !== null;

  const ingresso = useMemo(() => {
    if (!attivo) return null;
    const scena = scenaOmbra({ stanza, lampada, paralume }, quota, lampadinaScelta(statoLampadina));
    return ingressoOmbra(paralume, scena);
  }, [attivo, stanza, lampada, paralume, quota, statoLampadina]);
  const chiave = useMemo(
    () => (ingresso ? `${idProgetto}:${improntaOmbra(ingresso)}` : null),
    [ingresso, idProgetto],
  );

  // Un altro progetto: il risultato del precedente non vale più.
  useEffect(() => {
    if (useOmbra.getState().idProgetto !== idProgetto) {
      useOmbra.setState({ idProgetto, stato: 'fermo', risultato: null });
    }
  }, [idProgetto]);

  useEffect(() => {
    const dati = ingresso;
    if (!chiave || !dati) return;
    // Già calcolata e già scritta nel pattern (lo è di nuovo dopo aver tolto e rimesso l'ombra).
    const precedente = useOmbra.getState().risultato;
    const scritta = useApp.getState().progetto.paralume.pattern.immagineDataUrl;
    if (chiave === ultima && precedente && scritta === precedente.immagineDataUrl) return;
    let valido = true;
    const annulla = dopoIlGesto(() => {
      useOmbra.setState({ idProgetto, stato: 'in_corso' });
      void clienteGeometria('ombra')
        .ricreaOmbra(dati.paralume, dati.scena, dati.ombra)
        .then((esito) => {
          if (!valido || esito.stato === 'superata') return;
          if (esito.stato === 'errore') {
            console.error("Maschera dell'ombra non calcolata:", esito.dettagli);
            useOmbra.setState({ idProgetto, stato: 'errore', risultato: null });
            return;
          }
          ultima = chiave;
          useOmbra.setState({ idProgetto, stato: 'pronto', risultato: esito.risultato });
          const { progetto, aggiornaSezione } = useApp.getState();
          const { pattern } = progetto.paralume;
          if (progetto.meta.id !== idProgetto || !pattern.ombra) return;
          if (pattern.immagineDataUrl === esito.risultato.immagineDataUrl) return;
          aggiornaSezione('paralume', {
            pattern: { ...pattern, immagineDataUrl: esito.risultato.immagineDataUrl },
          });
        });
    });
    return () => {
      valido = false;
      annulla();
    };
  }, [ingresso, chiave, idProgetto]);
}
