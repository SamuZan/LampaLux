import { useEffect, useMemo, useState } from 'react';
import { useIngressoLuce } from '../render/useMappaParalume.ts';
import { clienteLuceParalume, type IngressoLuceParalume } from './clienteLuceParalume.ts';
import type { RisultatoLuce } from './risultatiProgetto.ts';

export interface StatoLuceParalume {
  /** null finché il primo calcolo non è pronto. */
  luce: RisultatoLuce | null;
  /** true mentre il worker calcola: intanto resta il risultato precedente. */
  inCorso: boolean;
}

/**
 * Luce in uscita dal paralume per il pannello dei risultati, calcolata nel Web Worker (compito
 * 7.7). Dipende solo dalla lampadina, dal materiale e dalla parete: cambiare l'ora, i costi o la
 * stanza non la ricalcola.
 */
export function useLuceParalume(): StatoLuceParalume {
  const { progetto, lampadina, dati, motivo } = useIngressoLuce();
  // `per` è l'ingresso del calcolo: se non è quello attuale, il worker sta ancora lavorando.
  const [calcolata, setCalcolata] = useState<{
    luce: RisultatoLuce;
    per: IngressoLuceParalume;
  } | null>(null);
  const ingresso = useMemo(
    (): IngressoLuceParalume => ({ progetto, lampadina, dati }),
    [progetto, lampadina, dati],
  );

  useEffect(() => {
    if (motivo) return;
    let valido = true;
    void clienteLuceParalume()
      .calcola(ingresso)
      .then((esito) => {
        if (!valido || esito.stato === 'superata') return;
        if (esito.stato === 'pronto') setCalcolata({ luce: esito.risultato, per: ingresso });
        else {
          console.error('Luce del paralume non calcolata:', esito.dettagli);
          setCalcolata({ luce: { ok: false, motivo: 'geometria' }, per: ingresso });
        }
      });
    return () => {
      valido = false;
    };
  }, [motivo, ingresso]);

  return useMemo((): StatoLuceParalume => {
    if (motivo) return { luce: { ok: false, motivo }, inCorso: false };
    return { luce: calcolata?.luce ?? null, inCorso: calcolata?.per !== ingresso };
  }, [motivo, calcolata, ingresso]);
}
