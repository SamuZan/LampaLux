import type { Manifold, ManifoldToplevel } from 'manifold-3d';
import { verificaVarieta } from './mesh.ts';
import { ErroreGeometria, type MeshIndicizzata } from './tipi.ts';

/**
 * Solido manifold-3d da una mesh chiusa costruita da noi. Prima il controllo topologico
 * indipendente, poi lo stato di manifold-3d: una mesh non valida è un errore bloccante.
 */
export function solidoDaMesh(wasm: ManifoldToplevel, mesh: MeshIndicizzata): Manifold {
  const verifica = verificaVarieta(mesh);
  if (!verifica.manifold) {
    throw new ErroreGeometria(
      'mesh_non_manifold',
      `${verifica.spigoliProblematici} spigoli non chiusi`,
    );
  }
  return manifoldDaMesh(wasm, mesh);
}

/**
 * Come `solidoDaMesh`, con il solo controllo di manifold-3d (che rifiuta le mesh non chiuse): per
 * mesh da centinaia di migliaia di triangoli, dove quello indipendente costerebbe secondi.
 */
export function manifoldDaMesh(wasm: ManifoldToplevel, mesh: MeshIndicizzata): Manifold {
  const solido = new wasm.Manifold(
    new wasm.Mesh({ numProp: 3, vertProperties: mesh.posizioni, triVerts: mesh.indici }),
  );
  const stato = solido.status();
  if (stato !== 'NoError') {
    solido.delete();
    throw new ErroreGeometria('mesh_non_manifold', stato);
  }
  return solido;
}
