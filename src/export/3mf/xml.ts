import type { MeshIndicizzata } from '../../geometry/tipi.ts';

/** Piccoli aiuti per scrivere XML a mano (nessuna dipendenza): testo, numeri, mesh. */

const ENTITA: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&apos;',
};

/** Testo sicuro dentro un attributo o un elemento. */
export function esc(testo: string): string {
  return testo.replace(/[&<>"']/g, (c) => ENTITA[c] ?? c);
}

/** Numero senza esponente e senza zeri inutili (al decimo di micron). */
export function num(v: number): string {
  const testo = (Math.round(v * 1e4) / 1e4).toFixed(4).replace(/\.?0+$/, '');
  return testo === '-0' ? '0' : testo;
}

/** Attributi `chiave="valore"` (i valori sono già stringhe o numeri da formattare). */
export function attributi(valori: Record<string, string | number>): string {
  return Object.entries(valori)
    .map(([k, v]) => ` ${k}="${typeof v === 'number' ? num(v) : esc(v)}"`)
    .join('');
}

export const INTESTAZIONE_XML = '<?xml version="1.0" encoding="UTF-8"?>\n';

/** `<mesh>` del 3MF Core: vertici e triangoli (indici da 0, in senso antiorario visti da fuori). */
export function meshXml(mesh: MeshIndicizzata): string {
  const righe: string[] = ['<mesh>', '<vertices>'];
  const p = mesh.posizioni;
  for (let k = 0; k < p.length; k += 3) {
    righe.push(
      `<vertex x="${num(p[k] ?? 0)}" y="${num(p[k + 1] ?? 0)}" z="${num(p[k + 2] ?? 0)}"/>`,
    );
  }
  righe.push('</vertices>', '<triangles>');
  const t = mesh.indici;
  for (let k = 0; k < t.length; k += 3) {
    righe.push(`<triangle v1="${t[k] ?? 0}" v2="${t[k + 1] ?? 0}" v3="${t[k + 2] ?? 0}"/>`);
  }
  righe.push('</triangles>', '</mesh>');
  return righe.join('\n');
}

/** Più mesh in una sola (i triangoli in fila, nell'ordine dato). */
export function unisciMesh(mesh: readonly MeshIndicizzata[]): MeshIndicizzata {
  const vertici = mesh.reduce((s, m) => s + m.posizioni.length, 0);
  const triangoli = mesh.reduce((s, m) => s + m.indici.length, 0);
  const posizioni = new Float32Array(vertici);
  const indici = new Uint32Array(triangoli);
  let v = 0;
  let t = 0;
  for (const m of mesh) {
    posizioni.set(m.posizioni, v);
    const base = v / 3;
    for (let k = 0; k < m.indici.length; k++) indici[t + k] = (m.indici[k] ?? 0) + base;
    v += m.posizioni.length;
    t += m.indici.length;
  }
  return { posizioni, indici };
}
