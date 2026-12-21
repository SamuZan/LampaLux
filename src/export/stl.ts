import type { MeshIndicizzata } from '../geometry/tipi.ts';

/**
 * Export STL binario (formato standard: intestazione di 80 byte, numero di triangoli, poi per ogni
 * triangolo normale + 3 vertici in float32 e 2 byte di attributi). Unità: millimetri, asse z verso
 * l'alto, come si aspettano Bambu Studio e gli altri slicer.
 */

const INTESTAZIONE = 80;
const PER_TRIANGOLO = 50;

export function meshInStlBinario(mesh: MeshIndicizzata, descrizione = 'Lampalux'): ArrayBuffer {
  const { posizioni: p, indici } = mesh;
  const triangoli = indici.length / 3;
  const buffer = new ArrayBuffer(INTESTAZIONE + 4 + triangoli * PER_TRIANGOLO);
  const vista = new DataView(buffer);

  // Intestazione: solo ASCII (alcuni programmi trattano «solid» all'inizio come STL testuale).
  const testo = `Lampalux STL binario - ${descrizione}`
    .replace(/[^\x20-\x7e]/g, '?')
    .slice(0, INTESTAZIONE);
  for (let i = 0; i < testo.length; i++) vista.setUint8(i, testo.charCodeAt(i));
  vista.setUint32(INTESTAZIONE, triangoli, true);

  let o = INTESTAZIONE + 4;
  const v = (indice: number) => {
    const k = indice * 3;
    return [p[k] ?? 0, p[k + 1] ?? 0, p[k + 2] ?? 0] as const;
  };
  for (let t = 0; t < triangoli; t++) {
    const a = v(indici[t * 3] ?? 0);
    const b = v(indici[t * 3 + 1] ?? 0);
    const c = v(indici[t * 3 + 2] ?? 0);
    // Normale dal prodotto vettoriale (b − a) × (c − a), normalizzata.
    const ux = b[0] - a[0],
      uy = b[1] - a[1],
      uz = b[2] - a[2];
    const wx = c[0] - a[0],
      wy = c[1] - a[1],
      wz = c[2] - a[2];
    let nx = uy * wz - uz * wy;
    let ny = uz * wx - ux * wz;
    let nz = ux * wy - uy * wx;
    const lunghezza = Math.hypot(nx, ny, nz) || 1;
    nx /= lunghezza;
    ny /= lunghezza;
    nz /= lunghezza;
    for (const valore of [nx, ny, nz, ...a, ...b, ...c]) {
      vista.setFloat32(o, valore, true);
      o += 4;
    }
    vista.setUint16(o, 0, true);
    o += 2;
  }
  return buffer;
}
