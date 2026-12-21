import type { ProfiloStampa } from '../../data/stampante.ts';
import { ingombroMigliore } from '../../geometry/stampabilita.ts';
import type { MeshIndicizzata } from '../../geometry/tipi.ts';
import { orientaGruppo } from '../pezzi.ts';
import type { Oggetto3mf, Volume3mf } from './nucleo.ts';
import { unisciMesh } from './xml.ts';

/**
 * Pezzi sui piatti: ogni pezzo si gira come va stampato (capovolto se serve, appoggiato su z = 0),
 * si ruota intorno a z come in src/geometry/stampabilita.ts (una parte lunga entra in diagonale) e
 * si centra; poi le copie si mettono in file sul piatto, con un nuovo piatto quando non c'è più
 * posto. Pezzi di gruppi diversi (per esempio un paralume in vase mode e la base) non finiscono
 * mai sullo stesso piatto, perché le impostazioni dello slicer valgono per tutto il piatto.
 */

/** Spazio tra due pezzi sul piatto (mm): scelta di progetto, un margine comodo per staccarli. */
export const DISTANZA_PEZZI_MM = 10;

export interface PezzoDaDisporre {
  nome: string;
  /** Volumi nelle coordinate del modello (non ancora girati). */
  volumi: Volume3mf[];
  capovolta: boolean;
  quantita: number;
  gruppo: string;
}

export interface PiattoDisposto {
  gruppo: string;
  oggetti: Oggetto3mf[];
  /** Un pezzo più grande del piatto: è da solo, e va diviso o stampato altrove. */
  fuoriMisura: boolean;
}

interface Preparato {
  indice: number;
  oggetto: Oggetto3mf;
  larghezza: number;
  profondita: number;
  gruppo: string;
}

function ruotaECentra(gruppo: MeshIndicizzata[], gradi: number): MeshIndicizzata[] {
  const a = (gradi * Math.PI) / 180;
  const c = Math.cos(a);
  const s = Math.sin(a);
  let xMin = Infinity;
  let xMax = -Infinity;
  let yMin = Infinity;
  let yMax = -Infinity;
  for (const { posizioni: p } of gruppo) {
    for (let k = 0; k < p.length; k += 3) {
      const x = p[k] ?? 0;
      const y = p[k + 1] ?? 0;
      p[k] = x * c - y * s;
      p[k + 1] = x * s + y * c;
      xMin = Math.min(xMin, p[k] ?? 0);
      xMax = Math.max(xMax, p[k] ?? 0);
      yMin = Math.min(yMin, p[k + 1] ?? 0);
      yMax = Math.max(yMax, p[k + 1] ?? 0);
    }
  }
  const cx = (xMin + xMax) / 2;
  const cy = (yMin + yMax) / 2;
  for (const { posizioni: p } of gruppo) {
    for (let k = 0; k < p.length; k += 3) {
      p[k] = (p[k] ?? 0) - cx;
      p[k + 1] = (p[k + 1] ?? 0) - cy;
    }
  }
  return gruppo;
}

function prepara(
  pezzo: PezzoDaDisporre,
  indice: number,
  volumeMm: ProfiloStampa['volumeMm'],
): Preparato {
  const girati = orientaGruppo(
    pezzo.volumi.map((v) => v.mesh),
    pezzo.capovolta,
  );
  const { rotazioneGradi, ingombroMm } = ingombroMigliore(
    unisciMesh(girati).posizioni,
    false,
    volumeMm,
  );
  const pronti = ruotaECentra(girati, rotazioneGradi);
  return {
    indice,
    oggetto: {
      nome: pezzo.nome,
      volumi: pezzo.volumi.map((v, k) => ({ ...v, mesh: pronti[k] as MeshIndicizzata })),
      copie: [],
    },
    larghezza: ingombroMm.x,
    profondita: ingombroMm.y,
    gruppo: pezzo.gruppo,
  };
}

interface Posto {
  pezzo: Preparato;
  x: number;
  y: number;
}

/** Copie in file (dalla più profonda), piatto dopo piatto. */
function riempi(copie: Preparato[], volumeMm: ProfiloStampa['volumeMm']): Posto[][] {
  const piatti: Posto[][] = [];
  const ordinate = [...copie].sort((a, b) => b.profondita - a.profondita);
  let attuale: Posto[] = [];
  let x = 0;
  let y = 0;
  let altezzaFila = 0;
  const chiudi = () => {
    if (attuale.length > 0) piatti.push(attuale);
    attuale = [];
    x = 0;
    y = 0;
    altezzaFila = 0;
  };
  for (const p of ordinate) {
    if (p.larghezza > volumeMm.x || p.profondita > volumeMm.y) {
      piatti.push([{ pezzo: p, x: 0, y: 0 }]);
      continue;
    }
    if (x > 0 && x + p.larghezza > volumeMm.x) {
      x = 0;
      y += altezzaFila + DISTANZA_PEZZI_MM;
      altezzaFila = 0;
    }
    if (y + p.profondita > volumeMm.y) chiudi();
    attuale.push({ pezzo: p, x: x + p.larghezza / 2, y: y + p.profondita / 2 });
    x += p.larghezza + DISTANZA_PEZZI_MM;
    altezzaFila = Math.max(altezzaFila, p.profondita);
  }
  chiudi();
  return piatti;
}

export function disponiSuPiatti(
  pezzi: readonly PezzoDaDisporre[],
  volumeMm: ProfiloStampa['volumeMm'],
): PiattoDisposto[] {
  const preparati = pezzi.map((p, i) => prepara(p, i, volumeMm));
  const gruppi = [...new Set(pezzi.map((p) => p.gruppo))];
  return gruppi.flatMap((gruppo) => {
    const copie = preparati
      .filter((p) => p.gruppo === gruppo)
      .flatMap((p) => Array.from({ length: pezzi[p.indice]?.quantita ?? 1 }, () => p));
    return riempi(copie, volumeMm).map((posti): PiattoDisposto => {
      // Tutta la disposizione al centro del piatto.
      const xMin = Math.min(...posti.map((q) => q.x - q.pezzo.larghezza / 2));
      const xMax = Math.max(...posti.map((q) => q.x + q.pezzo.larghezza / 2));
      const yMin = Math.min(...posti.map((q) => q.y - q.pezzo.profondita / 2));
      const yMax = Math.max(...posti.map((q) => q.y + q.pezzo.profondita / 2));
      const dx = volumeMm.x / 2 - (xMin + xMax) / 2;
      const dy = volumeMm.y / 2 - (yMin + yMax) / 2;
      const oggetti = new Map<number, Oggetto3mf>();
      for (const q of posti) {
        const o = oggetti.get(q.pezzo.indice) ?? { ...q.pezzo.oggetto, copie: [] };
        o.copie.push({ x: q.x + dx, y: q.y + dy });
        oggetti.set(q.pezzo.indice, o);
      }
      return {
        gruppo,
        oggetti: [...oggetti.values()],
        fuoriMisura: posti.some(
          (q) => q.pezzo.larghezza > volumeMm.x || q.pezzo.profondita > volumeMm.y,
        ),
      };
    });
  });
}
