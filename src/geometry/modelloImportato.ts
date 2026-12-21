import type { Manifold, ManifoldToplevel } from 'manifold-3d';
import { PROFILO_PREDEFINITO } from '../data/stampante.ts';
import { decodificaMesh } from '../import/stl.ts';
import { solidoDaMesh } from './solido.ts';
import { isoleSospese } from './isole.ts';
import { analizzaStampa, AREA_SBALZI_TOLLERATA_MM2 } from './stampabilita.ts';
import type {
  CodiceAvviso,
  MeshIndicizzata,
  OpzioniParalume,
  ParametriParalume,
  RisultatoGeometria,
} from './tipi.ts';

/**
 * Paralume da un modello STL importato (src/import/stl.ts): al posto della pipeline parametrica si
 * usa la mesh dell'utente, già centrata sull'asse con la base a z = 0. Si fanno gli stessi controlli
 * di stampabilità; non si aggiunge l'attacco e non si divide in pezzi, perché entrambi si basano
 * sulla superficie regolare del paralume generato, che un modello libero non ha.
 */

type Modello = NonNullable<ParametriParalume['modello']>;

/** Ultimo modello decodificato: mentre si muovono gli altri slider non si decodifica di nuovo. */
let ultimo: { posizioni: string; indici: string; mesh: MeshIndicizzata } | null = null;

function meshDel(modello: Modello): MeshIndicizzata {
  if (ultimo?.posizioni !== modello.posizioni || ultimo.indici !== modello.indici) {
    ultimo = {
      posizioni: modello.posizioni,
      indici: modello.indici,
      mesh: decodificaMesh(modello),
    };
  }
  return ultimo.mesh;
}

export function paralumeDaModello(
  wasm: ManifoldToplevel,
  parametri: ParametriParalume & { modello: Modello },
  opzioni: OpzioniParalume,
  inizio: number,
): RisultatoGeometria {
  const avvisi = new Set<CodiceAvviso>();
  if (parametri.attacco.integrato) avvisi.add('attacco_ignorato_modello');
  if (parametri.diffusore.attivo) avvisi.add('diffusore_senza_guida');
  let solido: Manifold | null = null;
  try {
    // Copia: il risultato si trasferisce al thread principale e la mesh in memoria deve restare.
    const mesh = meshDel(parametri.modello);
    solido = solidoDaMesh(wasm, mesh);
    const finale = {
      posizioni: Float32Array.from(mesh.posizioni),
      indici: Uint32Array.from(mesh.indici),
    };
    const profilo = opzioni.stampa ?? PROFILO_PREDEFINITO;
    const stampa = analizzaStampa(finale, false, profilo);
    if (stampa.areaSbalziMm2 > AREA_SBALZI_TOLLERATA_MM2) avvisi.add('sbalzi');
    const isole = opzioni.controllaIsole ? isoleSospese(solido, false, profilo) : null;
    if (isole && isole.numero > 0) avvisi.add('isole_sospese');
    if (!stampa.entraNelPiatto) avvisi.add('modello_non_entra');
    return {
      ...finale,
      volumeMm3: solido.volume(),
      pareteFisica: null,
      pareteDiffusore: null,
      superficieMm2: solido.surfaceArea(),
      genus: solido.genus(),
      numeroFori: 0,
      stampa,
      isoleSospese: isole,
      capovolta: false,
      divisione: null,
      pezzi: [],
      volumiZona: [],
      avvisi: [...avvisi],
      tempoMs: performance.now() - inizio,
    };
  } finally {
    solido?.delete();
  }
}
