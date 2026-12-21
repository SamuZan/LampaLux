import type { Lampadina } from '../data/schemaLampadina.ts';
import type { DatiParalume } from '../store/esitoGeometria.ts';
import { ClienteUltimaRichiesta } from '../render/clienteWorker.ts';
import type { ProgettoLuce, RisultatoLuce } from './risultatiProgetto.ts';

/**
 * Luce del paralume del pannello dei risultati (`calcolaLuce`) nel Web Worker
 * luceParalume.worker.ts (compito 7.7): nel thread principale bloccava l'interfaccia fino a 174 ms
 * con la CPU rallentata 4× (R5). Un calcolo alla volta, vince l'ultima richiesta.
 */

export interface IngressoLuceParalume {
  progetto: ProgettoLuce;
  lampadina: Lampadina | null;
  dati: DatiParalume | null;
}

let cliente: ClienteUltimaRichiesta<IngressoLuceParalume, RisultatoLuce> | null = null;

/** Il worker parte alla prima richiesta e resta attivo. */
export function clienteLuceParalume(): ClienteUltimaRichiesta<IngressoLuceParalume, RisultatoLuce> {
  cliente ??= new ClienteUltimaRichiesta(
    new Worker(new URL('./luceParalume.worker.ts', import.meta.url), {
      type: 'module',
      name: 'luce-paralume',
    }),
  );
  return cliente;
}
