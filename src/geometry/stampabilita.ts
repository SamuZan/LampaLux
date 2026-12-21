import { SBALZO_MASSIMO_GRADI, type ProfiloStampa } from '../data/stampante.ts';
import type { AnalisiStampa, MeshIndicizzata } from './tipi.ts';

/**
 * Controlli di stampabilità sulla stampante di riferimento (Bambu Lab A1, src/data/stampante.json).
 * Funzioni pure sulle mesh: girano nel worker e nei test.
 *
 * - Ingombro: la parte, nell'orientamento di stampa, deve entrare nel volume del piatto. Intorno
 *   all'asse verticale si prova a ruotarla (ogni 5°), perché una parte lunga può entrare in
 *   diagonale.
 * - Sbalzi: superfici rivolte verso il basso più inclinate di 45° dalla verticale, escluse quelle
 *   appoggiate sul piatto. Senza supporti vengono male.
 */

/**
 * Sotto quest'area (circa 7 × 7 mm) gli sbalzi sono piccoli ponti, come il fondo delle
 * scanalature della baionetta, che la stampante fa senza supporti. Soglia di progetto.
 */
export const AREA_SBALZI_TOLLERATA_MM2 = 50;
/** Spessore minimo di una parete: due linee dell'ugello. */
export const pareteMinimaMm = (stampa: ProfiloStampa) => 2 * stampa.ugelloMm;

const PASSO_ROTAZIONE_GRADI = 5;
/** Margine numerico sull'angolo, perché uno smusso a 45° esatti non conti come sbalzo. */
const TOLLERANZA_ANGOLO = 1e-3;

/** Quota z nell'orientamento di stampa: capovolta = girata di 180° intorno all'asse x. */
function zStampa(posizioni: Float32Array, k: number, capovolta: boolean): number {
  const z = posizioni[k * 3 + 2] ?? 0;
  return capovolta ? -z : z;
}

export function ingombroMigliore(
  posizioni: Float32Array,
  capovolta: boolean,
  volumeMm: ProfiloStampa['volumeMm'],
): Pick<AnalisiStampa, 'ingombroMm' | 'rotazioneGradi' | 'entraNelPiatto'> {
  const n = posizioni.length / 3;
  let zMin = Infinity;
  let zMax = -Infinity;
  for (let k = 0; k < n; k++) {
    const z = zStampa(posizioni, k, capovolta);
    zMin = Math.min(zMin, z);
    zMax = Math.max(zMax, z);
  }
  let migliore = { x: Infinity, y: Infinity, gradi: 0, entra: false };
  for (let gradi = 0; gradi < 90; gradi += PASSO_ROTAZIONE_GRADI) {
    const a = (gradi * Math.PI) / 180;
    const c = Math.cos(a);
    const s = Math.sin(a);
    let xMin = Infinity;
    let xMax = -Infinity;
    let yMin = Infinity;
    let yMax = -Infinity;
    for (let k = 0; k < n; k++) {
      const x = posizioni[k * 3] ?? 0;
      // Capovolgendo intorno a x la y cambia segno: per l'ingombro non conta.
      const y = posizioni[k * 3 + 1] ?? 0;
      const xr = x * c - y * s;
      const yr = x * s + y * c;
      xMin = Math.min(xMin, xr);
      xMax = Math.max(xMax, xr);
      yMin = Math.min(yMin, yr);
      yMax = Math.max(yMax, yr);
    }
    const dx = xMax - xMin;
    const dy = yMax - yMin;
    const entra = dx <= volumeMm.x && dy <= volumeMm.y;
    // Preferisce una rotazione che entra; a parità, la più compatta.
    const meglio =
      (entra && !migliore.entra) ||
      (entra === migliore.entra && Math.max(dx, dy) < Math.max(migliore.x, migliore.y));
    if (meglio) migliore = { x: dx, y: dy, gradi, entra };
  }
  const z = zMax - zMin;
  return {
    ingombroMm: { x: migliore.x, y: migliore.y, z },
    rotazioneGradi: migliore.gradi,
    entraNelPiatto: migliore.entra && z <= volumeMm.z,
  };
}

export function areaSbalzi(mesh: MeshIndicizzata, capovolta: boolean): number {
  const { posizioni, indici } = mesh;
  let zMin = Infinity;
  for (let k = 0; k < posizioni.length / 3; k++) {
    zMin = Math.min(zMin, zStampa(posizioni, k, capovolta));
  }
  // Una faccia è a sbalzo se la normale scende sotto l'orizzontale di più di (90° − limite).
  const soglia = -Math.cos((SBALZO_MASSIMO_GRADI * Math.PI) / 180) - TOLLERANZA_ANGOLO;
  const segno = capovolta ? -1 : 1;
  let area = 0;
  for (let t = 0; t < indici.length; t += 3) {
    const [a, b, c] = [indici[t] ?? 0, indici[t + 1] ?? 0, indici[t + 2] ?? 0];
    const za = zStampa(posizioni, a, capovolta);
    const zb = zStampa(posizioni, b, capovolta);
    const zc = zStampa(posizioni, c, capovolta);
    // Appoggiata sul piatto: non è uno sbalzo.
    if (Math.max(za, zb, zc) <= zMin + 0.01) continue;
    const ax = posizioni[a * 3] ?? 0;
    const ay = posizioni[a * 3 + 1] ?? 0;
    const az = posizioni[a * 3 + 2] ?? 0;
    const ux = (posizioni[b * 3] ?? 0) - ax;
    const uy = (posizioni[b * 3 + 1] ?? 0) - ay;
    const uz = (posizioni[b * 3 + 2] ?? 0) - az;
    const vx = (posizioni[c * 3] ?? 0) - ax;
    const vy = (posizioni[c * 3 + 1] ?? 0) - ay;
    const vz = (posizioni[c * 3 + 2] ?? 0) - az;
    const nx = uy * vz - uz * vy;
    const ny = uz * vx - ux * vz;
    const nz = (ux * vy - uy * vx) * segno;
    const doppiaArea = Math.hypot(nx, ny, nz);
    if (doppiaArea === 0) continue;
    if (nz / doppiaArea < soglia) area += doppiaArea / 2;
  }
  return area;
}

export function analizzaStampa(
  mesh: MeshIndicizzata,
  capovolta: boolean,
  stampa: ProfiloStampa,
): AnalisiStampa {
  return {
    ...ingombroMigliore(mesh.posizioni, capovolta, stampa.volumeMm),
    areaSbalziMm2: areaSbalzi(mesh, capovolta),
  };
}
