import { registroFontiSchema, type Fonte } from './fonti.ts';
import registro from './sources.json';

/**
 * Registro delle fonti validato, per l'interfaccia (SourceLink, pagina Fonti).
 * Leggero di proposito: non importa i database di lampadine e filamenti.
 */
export const FONTI: readonly Fonte[] = registroFontiSchema.parse(registro).fonti;

const perId = new Map(FONTI.map((fonte) => [fonte.id, fonte]));

export function fontePerId(id: string): Fonte | undefined {
  return perId.get(id);
}
