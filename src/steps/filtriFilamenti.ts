import { LIMPIDEZZE, type Filamento } from '../data/filamenti.ts';
import type { DefinizioneFiltri, Scelte } from './filtriProgressivi.ts';

/** Filtri dell'elenco dei filamenti (step 4): produttore → tipo → limpidezza. */
export const ORDINE_FILTRI_FILAMENTI = ['brand', 'type', 'clarity'] as const;
export type CampoFiltroFilamento = (typeof ORDINE_FILTRI_FILAMENTI)[number];
export type FiltriFilamenti = Scelte<CampoFiltroFilamento>;

export const DEFINIZIONE_FILAMENTI: DefinizioneFiltri<Filamento, CampoFiltroFilamento> = {
  campi: ORDINE_FILTRI_FILAMENTI,
  valore: (f, campo) => f[campo],
  // Dal più opaco al più trasparente (ordine di LIMPIDEZZE), non in ordine alfabetico.
  ordine: { clarity: LIMPIDEZZE },
};

/** L'elenco «Filamenti trovati» compare quando è scelto il produttore (anche «Tutti»). */
export const elencoFilamentiVisibile = (f: FiltriFilamenti) => f.brand !== '';
