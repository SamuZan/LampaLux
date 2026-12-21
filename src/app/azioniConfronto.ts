import { create } from 'zustand';
import { INDIRIZZI } from './rotte.ts';

/**
 * Ingressi al confronto A/B dal wizard (menu Progetto e «Torna al confronto»). Lo store del
 * confronto (src/store/confronto.ts) porta con sé la fisica e i suoi Web Worker: si carica con
 * `import()` solo quando serve, così non entra nel chunk principale.
 */

const storeConfronto = () => import('../store/confronto.ts');

/** «Duplica come variante B»: crea B e apre la vista del confronto. */
export async function duplicaEConfronta(): Promise<void> {
  const { duplicaComeVarianteB } = await storeConfronto();
  await duplicaComeVarianteB();
  window.location.hash = INDIRIZZI.confronto;
}

/** «Confronta…» → progetto scelto: apre la vista (che mostra l'errore, se B non si apre). */
export async function confrontaCon(idB: string): Promise<void> {
  const { apriConfronto } = await storeConfronto();
  window.location.hash = INDIRIZZI.confronto;
  await apriConfronto(idB);
}

/**
 * «Modifica B»: B è aperto nel wizard (dopo `scambia`) e il confronto aspetta di riprenderlo.
 * `idB` è il progetto in modifica: l'avviso «Torna al confronto» compare solo finché è quello
 * aperto (aprendo un altro progetto sparisce).
 */
export const useModificaB = create<{ idB: string | null }>()(() => ({ idB: null }));

export function iniziaModificaB(idB: string): void {
  useModificaB.setState({ idB });
  window.location.hash = INDIRIZZI.app;
}

/** «Torna al confronto»: A torna aperto, B (appena modificato) si ricalcola nella vista. */
export async function tornaAlConfronto(): Promise<boolean> {
  const { scambia } = await storeConfronto();
  const ok = await scambia();
  useModificaB.setState({ idB: null });
  window.location.hash = INDIRIZZI.confronto;
  return ok;
}

export function dimenticaModificaB(): void {
  useModificaB.setState({ idB: null });
}
