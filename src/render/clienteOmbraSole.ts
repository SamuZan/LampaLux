import type { Vec3 } from '../physics/distribuzione.ts';
import { filtroRgbMappa } from '../physics/gobo.ts';
import { mappaOmbraSole, type MappaOmbraSole } from '../physics/ombraSole.ts';
import { N_CAMPIONI } from '../physics/spettro.ts';
import { pareteLuce, type MotivoSenzaLuce, type ProgettoLuce } from '../steps/risultatiProgetto.ts';
import type { DatiParalume } from '../store/esitoGeometria.ts';
import { ClienteUltimaRichiesta } from './clienteWorker.ts';

/**
 * Ombra del paralume al sole (compito 6.1a, src/physics/ombraSole.ts) calcolata nel Web Worker
 * ombraSole.worker.ts: si ricalcola a ogni cambio della direzione del sole (ora, data) e la parete
 * può avere decine di migliaia di triangoli.
 */

export interface IngressoOmbraSole {
  progetto: Pick<ProgettoLuce, 'materiale' | 'modelloImportato'>;
  dati: DatiParalume | null;
  /** Versore verso il sole nel sistema del paralume (z in alto, senza la rotazione della lampada). */
  versoSole: Vec3;
  /** Quota della sorgente dal fondo del paralume (`quotaSorgenteMm`): l'origine dell'ombra. */
  sorgenteMm: number;
  lato: number;
}

export type OmbraSole =
  | {
      ok: true;
      mappa: Omit<MappaOmbraSole, 'bande'>;
      /** Filtro RGB lineare per texel, 0–255 (RGBA, A = 255), riga per riga. */
      rgba: Uint8Array;
    }
  | { ok: false; motivo: MotivoSenzaLuce };

/** Spettro uniforme (illuminante «E»): il filtro dice solo come il paralume tinge la luce. */
const SPETTRO_UNIFORME = new Array<number>(N_CAMPIONI).fill(1);

/** Il calcolo che fa il worker (funzione pura: la usano anche i test). */
export function calcolaOmbraSole({
  progetto,
  dati,
  versoSole,
  sorgenteMm,
  lato,
}: IngressoOmbraSole): OmbraSole {
  const parete = pareteLuce(progetto, dati);
  if (!parete.ok) return parete;
  const { bande, ...mappa } = mappaOmbraSole(
    parete.triangoli,
    parete.materiali,
    versoSole,
    [0, 0, sorgenteMm],
    lato,
  );
  const filtro = filtroRgbMappa({ lato, bande }, SPETTRO_UNIFORME);
  const rgba = new Uint8Array(filtro.length);
  for (let i = 0; i < filtro.length; i++) {
    rgba[i] = Math.round(Math.min(1, Math.max(0, filtro[i] ?? 0)) * 255);
  }
  return { ok: true, mappa, rgba };
}

let cliente: ClienteUltimaRichiesta<IngressoOmbraSole, OmbraSole> | null = null;

/** Il worker parte alla prima richiesta e resta attivo. */
export function clienteOmbraSole(): ClienteUltimaRichiesta<IngressoOmbraSole, OmbraSole> {
  cliente ??= new ClienteUltimaRichiesta(
    new Worker(new URL('./ombraSole.worker.ts', import.meta.url), {
      type: 'module',
      name: 'ombra-sole',
    }),
  );
  return cliente;
}
