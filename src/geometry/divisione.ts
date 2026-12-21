import type { Manifold, ManifoldToplevel } from 'manifold-3d';
import type { ProfiloStampa } from '../data/stampante.ts';
import { chiudiParete } from './mesh.ts';
import { solidoDaMesh } from './solido.ts';
import { superficieInterna } from './spessore.ts';
import { analizzaStampa, ingombroMigliore } from './stampabilita.ts';
import { tagliaInZone } from './zone.ts';
import { punto, type Griglia } from './superficie.ts';
import type { AnalisiStampa, ParametriParalume, PezzoParalume, SchemaDivisione } from './tipi.ts';

/**
 * Divisione del paralume che non entra nel piatto (compito 2.6c).
 *
 * - **Fasce** orizzontali se è troppo alto: ognuna, con la sua linguetta, sta nell'altezza utile.
 * - **Settori** verticali (tagli passanti per l'asse) se è troppo largo: 2, 3, 4, 6 o 8.
 *
 * Giunzioni: una **linguetta** sottile che segue la parete dall'interno (tra la superficie interna
 * spostata del gioco e quella spostata di gioco + spessore), attaccata a un pezzo e larga
 * `SOVRAPPOSIZIONE_MM` oltre il taglio: il pezzo vicino ci si appoggia sopra e si incolla. Nei tagli
 * orizzontali la linguetta sporge verso l'alto nell'orientamento di stampa, quindi è una parete
 * verticale senza sbalzi.
 */

export const SOVRAPPOSIZIONE_MM = 10;
/** Spessore della linguetta: tre linee dell'ugello. */
const spessoreLinguettaMm = (stampa: ProfiloStampa) => 3 * stampa.ugelloMm;
const GIOCO_LINGUETTA_MM = 0.2;
const SETTORI_POSSIBILI = [1, 2, 3, 4, 6, 8];

/** Altezza utile di una fascia: la linguetta sporge sopra il taglio. */
function bandeNecessarie(altezzaMm: number, z: number): number {
  if (altezzaMm <= z) return 1;
  return Math.ceil(altezzaMm / (z - SOVRAPPOSIZIONE_MM - 1));
}

/** Punti della superficie esterna tra due angoli (radianti, da 0 a 2π). */
function puntiNelSettore(esterna: Griglia, da: number, a: number): Float32Array {
  const scelti: number[] = [0, 0, 0];
  for (let i = 0; i < esterna.anelli; i++) {
    for (let j = 0; j < esterna.segmenti; j++) {
      const p = punto(esterna, i, j);
      let angolo = Math.atan2(p.y, p.x);
      if (angolo < 0) angolo += 2 * Math.PI;
      if (angolo >= da - 1e-9 && angolo <= a + 1e-9) scelti.push(p.x, p.y, 0);
    }
  }
  return Float32Array.from(scelti);
}

/**
 * Quante fasce e quanti settori servono. Per la larghezza si guarda l'ingombro dei punti esterni
 * di un settore (più la linguetta): è una stima, l'analisi vera si fa sui pezzi tagliati.
 * null se il paralume entra intero.
 */
export function schemaDivisione(
  parametri: ParametriParalume,
  esterna: Griglia,
  intero: AnalisiStampa,
  stampa: ProfiloStampa,
): SchemaDivisione | null {
  if (intero.entraNelPiatto) return null;
  const bande = bandeNecessarie(parametri.altezzaMm, stampa.volumeMm.z);
  let settori = SETTORI_POSSIBILI[SETTORI_POSSIBILI.length - 1] ?? 8;
  for (const k of SETTORI_POSSIBILI) {
    const ampiezza = (2 * Math.PI) / k;
    const extra = k > 1 ? ampiezza / 3 : 0;
    const entra = Array.from({ length: k }, (_, j) => j).every(
      (j) =>
        ingombroMigliore(
          puntiNelSettore(esterna, j * ampiezza, (j + 1) * ampiezza + extra),
          false,
          stampa.volumeMm,
        ).entraNelPiatto,
    );
    if (entra) {
      settori = k;
      break;
    }
  }
  return { bande, settori };
}

/** Prisma a spicchio tra due angoli (radianti), più alto del paralume. */
function spicchio(
  wasm: ManifoldToplevel,
  da: number,
  a: number,
  raggio: number,
  altezza: number,
  tieni: (m: Manifold) => Manifold,
): Manifold {
  const punti: [number, number][] = [[0, 0]];
  const passi = Math.max(2, Math.ceil((a - da) / (Math.PI / 18)));
  for (let k = 0; k <= passi; k++) {
    const angolo = da + ((a - da) * k) / passi;
    punti.push([raggio * Math.cos(angolo), raggio * Math.sin(angolo)]);
  }
  return tieni(tieni(wasm.Manifold.extrude([punti], altezza + 2)).translate([0, 0, -1]));
}

function fetta(
  wasm: ManifoldToplevel,
  da: number,
  a: number,
  raggio: number,
  tieni: (m: Manifold) => Manifold,
): Manifold {
  return tieni(
    tieni(wasm.Manifold.cube([4 * raggio, 4 * raggio, a - da])).translate([
      -2 * raggio,
      -2 * raggio,
      da,
    ]),
  );
}

/**
 * Taglia il solido secondo lo schema (e ogni pezzo alle quote delle zone colore, se ci sono). `capovolta`: il paralume si stampa a testa in giù (attacco in
 * alto), quindi la linguetta dei tagli orizzontali va sul pezzo superiore e sporge verso il basso.
 */
export function dividiParalume(
  wasm: ManifoldToplevel,
  solido: Manifold,
  parametri: ParametriParalume,
  esterna: Griglia,
  schema: SchemaDivisione,
  capovolta: boolean,
  oggetti: Manifold[],
  stampa: ProfiloStampa,
  /** Quote delle zone colore (mm): ogni pezzo si taglia anche in un volume per tratto. */
  confiniZoneMm: readonly number[] = [],
): { pezzi: PezzoParalume[]; conGiunzioni: boolean } {
  const tieni = (m: Manifold) => {
    oggetti.push(m);
    return m;
  };
  const { altezzaMm, diametroMm, parete } = parametri;
  const raggio = diametroMm;

  // Guscio delle linguette, dentro la parete. Se la forma è troppo stretta per ricavarlo, i pezzi
  // si generano lo stesso, da incollare di testa.
  let guscio: Manifold | null;
  try {
    const spessore = parete.spessoreMm + (parete.rilievo.attivo ? parete.rilievo.profonditaMm : 0);
    const nessunAvviso = new Set<never>();
    const fuori = superficieInterna(esterna, spessore + GIOCO_LINGUETTA_MM, nessunAvviso);
    const dentro = superficieInterna(
      esterna,
      spessore + GIOCO_LINGUETTA_MM + spessoreLinguettaMm(stampa),
      nessunAvviso,
    );
    guscio = tieni(solidoDaMesh(wasm, chiudiParete(fuori, dentro)));
  } catch {
    guscio = null;
  }

  const ampiezza = (2 * Math.PI) / schema.settori;
  // Larghezza angolare della linguetta verticale, misurata sul raggio interno più piccolo.
  let raggioMinimo = Infinity;
  for (const p of esterna.punti) raggioMinimo = Math.min(raggioMinimo, Math.hypot(p.x, p.y));
  const angoloLinguetta = Math.min(
    ampiezza / 3,
    SOVRAPPOSIZIONE_MM / Math.max(raggioMinimo - parete.spessoreMm, 1),
  );
  const altezzaFascia = altezzaMm / schema.bande;

  const pezzi: PezzoParalume[] = [];
  for (let i = 0; i < schema.bande; i++) {
    const z0 = i === 0 ? -1 : i * altezzaFascia;
    const z1 = i === schema.bande - 1 ? altezzaMm + 1 : (i + 1) * altezzaFascia;
    for (let j = 0; j < schema.settori; j++) {
      const a0 = j * ampiezza;
      const a1 = (j + 1) * ampiezza;
      let regione = fetta(wasm, z0, z1, raggio, tieni);
      if (schema.settori > 1) {
        regione = tieni(regione.intersect(spicchio(wasm, a0, a1, raggio, altezzaMm, tieni)));
      }
      let pezzo = tieni(solido.intersect(regione));

      if (guscio) {
        const linguette: Manifold[] = [];
        // Taglio orizzontale sopra (stampa normale) o sotto (stampa capovolta).
        const taglio = capovolta ? (i > 0 ? z0 : null) : i < schema.bande - 1 ? z1 : null;
        if (taglio !== null) {
          const zona = capovolta
            ? fetta(wasm, taglio - SOVRAPPOSIZIONE_MM, taglio, raggio, tieni)
            : fetta(wasm, taglio, taglio + SOVRAPPOSIZIONE_MM, raggio, tieni);
          let l = tieni(guscio.intersect(zona));
          if (schema.settori > 1) {
            l = tieni(l.intersect(spicchio(wasm, a0, a1, raggio, altezzaMm, tieni)));
          }
          linguette.push(l);
        }
        // Taglio verticale alla fine del settore: la linguetta entra nel settore successivo.
        if (schema.settori > 1) {
          const zona = tieni(
            fetta(wasm, z0, z1, raggio, tieni).intersect(
              spicchio(wasm, a1, a1 + angoloLinguetta, raggio, altezzaMm, tieni),
            ),
          );
          linguette.push(tieni(guscio.intersect(zona)));
        }
        if (linguette.length > 0) pezzo = tieni(pezzo.add(tieni(wasm.Manifold.union(linguette))));
      }

      const mesh = pezzo.getMesh();
      const finale = {
        posizioni: Float32Array.from(mesh.vertProperties),
        indici: Uint32Array.from(mesh.triVerts),
      };
      pezzi.push({
        ...finale,
        banda: i,
        settore: j,
        volumeMm3: pezzo.volume(),
        stampa: analizzaStampa(finale, capovolta, stampa),
        volumiZona: confiniZoneMm.length > 0 ? tagliaInZone(pezzo, confiniZoneMm, tieni) : [],
      });
    }
  }
  return { pezzi, conGiunzioni: guscio !== null };
}
