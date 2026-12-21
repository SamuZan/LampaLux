import Module, { type ManifoldToplevel } from 'manifold-3d';
import urlWasm from 'manifold-3d/manifold.wasm?url';

/**
 * Carica manifold-3d nel browser (dentro il Web Worker), una sola volta. L'indirizzo del file
 * .wasm lo fornisce Vite, così funziona sia con `npm run dev` sia nella build.
 * Nei test in Node si usa invece Module() direttamente (vedi tests/geometria.test.ts).
 */
let caricamento: Promise<ManifoldToplevel> | null = null;

export function caricaManifold(): Promise<ManifoldToplevel> {
  caricamento ??= Module({ locateFile: () => urlWasm }).then((wasm) => {
    wasm.setup();
    return wasm;
  });
  return caricamento;
}
