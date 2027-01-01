import { SISTEMA_MANUALE, type Famiglia3mf } from '../data/multimateriale.ts';
import testi from './testi.ts';

const t = testi.esportazione3mf;

/** Nome della famiglia di slicer nella lingua scelta. */
export function nomeFamiglia(id: Famiglia3mf): string {
  return t.famiglie[id];
}

/** Nome del sistema nella lingua scelta: quelli con hardware hanno un nome proprio, uguale ovunque. */
export function nomeSistema(sistema: { id: string; marca: string | null; nome: string }): string {
  if (sistema.id === SISTEMA_MANUALE) return t.cambioManuale;
  return [sistema.marca, sistema.nome].filter(Boolean).join(' ');
}
