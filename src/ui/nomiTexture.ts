import testi from '../i18n/testi.ts';
import type { SorgenteTexture } from '../store/schema.ts';

/** Nomi delle texture da mostrare: catalogo e motivi per id, immagini proprie con il loro nome. */

const CATALOGO: Readonly<Record<string, string | undefined>> = testi.texture.nomi;
const MOTIVI: Readonly<Record<string, string | undefined>> = testi.texture.motivi;

export function nomeTexture(s: SorgenteTexture): string {
  if (s.tipo === 'nessuna') return testi.passoTipo.texture.nessuna;
  if (s.tipo === 'immagine') return s.nome;
  return (s.tipo === 'motivo' ? MOTIVI : CATALOGO)[s.id] ?? s.id;
}
