import { FILAMENTI, type Filamento } from '../data/filamenti.ts';
import { materialeScelto } from '../steps/termicoProgetto.ts';
import type { Progetto } from '../store/schema.ts';

/** Colore del paralume finché non c'è un filamento scelto (carta avorio, neutro). */
export const COLORE_PARALUME_PREDEFINITO = '#f4efe6';

/** Una fascia colorata del paralume, in frazioni dell'altezza dal basso. */
export interface FasciaColore {
  da: number;
  a: number;
  hex: string;
}

/** Colore di un filamento per id: database o materiale calibrato; il predefinito se manca. */
function hexFilamento(
  id: string | null,
  materiale: Progetto['materiale'],
  database: readonly Filamento[],
): string {
  const scelto = materialeScelto({ ...materiale, filamentId: id }, database);
  if (!scelto) return COLORE_PARALUME_PREDEFINITO;
  return scelto.tipo === 'database' ? scelto.filamento.hex : scelto.materiale.hex;
}

/** Colore del diffusore (compito 9.2c): il suo filamento o, se non è scelto, quello del paralume. */
export function hexDiffusore(
  materiale: Progetto['materiale'],
  diffusore: Progetto['paralume']['diffusore'],
  database: readonly Filamento[] = FILAMENTI,
): string {
  return hexFilamento(diffusore.filamentoId ?? materiale.filamentId, materiale, database);
}

/**
 * Fasce colorate del paralume dal basso: una per zona colore (compito 7.1b), oppure una sola con
 * il filamento principale (o il colore predefinito, se non è scelto).
 */
export function fasceParalume(
  materiale: Progetto['materiale'],
  database: readonly Filamento[] = FILAMENTI,
): FasciaColore[] {
  if (materiale.zone.length < 2)
    return [{ da: 0, a: 1, hex: hexFilamento(materiale.filamentId, materiale, database) }];
  return materiale.zone.map((z) => ({
    da: z.da,
    a: z.a,
    hex: hexFilamento(z.filamentId, materiale, database),
  }));
}

const canali = (hex: string): [number, number, number] => {
  const n = Number.parseInt(hex.slice(1, 7), 16);
  return Number.isFinite(n) ? [(n >> 16) & 255, (n >> 8) & 255, n & 255] : [244, 239, 230];
};

/**
 * Pixel RGBA (sRGB) di una texture alta `righe` e larga 1, con la riga 0 in basso: la fascia di ogni
 * riga è quella che contiene il centro della riga. Diventa `map` ed `emissiveMap` del paralume, con
 * la coordinata v = quota relativa (uvAltezza), così il colore delle zone vale acceso e spento.
 */
export function pixelFasce(fasce: readonly FasciaColore[], righe = 256): Uint8Array {
  const pixel = new Uint8Array(righe * 4);
  for (let r = 0; r < righe; r++) {
    const z = (r + 0.5) / righe;
    const fascia = fasce.find((f) => z >= f.da && z < f.a) ?? fasce[fasce.length - 1];
    const [rosso, verde, blu] = canali(fascia?.hex ?? COLORE_PARALUME_PREDEFINITO);
    pixel.set([rosso, verde, blu, 255], r * 4);
  }
  return pixel;
}

/**
 * Coordinate uv per la texture a fasce: u = 0, v = quota relativa del vertice tra il più basso e il
 * più alto (posizioni della scena: y verso l'alto).
 */
export function uvAltezza(posizioni: ArrayLike<number>): Float32Array {
  const n = Math.floor(posizioni.length / 3);
  let yMin = Infinity;
  let yMax = -Infinity;
  for (let k = 0; k < n; k++) {
    const y = posizioni[k * 3 + 1] ?? 0;
    yMin = Math.min(yMin, y);
    yMax = Math.max(yMax, y);
  }
  const altezza = yMax - yMin;
  const uv = new Float32Array(n * 2);
  for (let k = 0; k < n; k++)
    uv[k * 2 + 1] = altezza > 0 ? ((posizioni[k * 3 + 1] ?? 0) - yMin) / altezza : 0;
  return uv;
}

/**
 * Un colore solo per il paralume (riflessi nei vetri): il filamento principale, o con le zone la
 * media dei loro colori pesata sull'altezza delle fasce.
 */
export function coloreParalume(
  materiale: Progetto['materiale'],
  database: readonly Filamento[] = FILAMENTI,
): string {
  const fasce = fasceParalume(materiale, database);
  if (fasce.length === 1) return fasce[0]?.hex ?? COLORE_PARALUME_PREDEFINITO;
  const media = [0, 1, 2].map((c) =>
    Math.round(fasce.reduce((s, f) => s + (canali(f.hex)[c] ?? 0) * (f.a - f.da), 0)),
  );
  return `#${media
    .map((x) => x.toString(16).padStart(2, '0'))
    .join('')
    .toUpperCase()}`;
}
