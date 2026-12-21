import type { Manifold, ManifoldToplevel } from 'manifold-3d';
import { PARETE_MINIMA_MM, type MisureSupporto } from './parametri.ts';

/**
 * Incastri tra i segmenti dello stelo e tra stelo e base.
 *
 * Il maschio sta in fondo al segmento (da z = −incastro a 0), la femmina in cima al pezzo sotto
 * (aperta verso l'alto): stampando in verticale nessuno dei due ha sbalzi.
 *
 * - Filetto: sezione con un dente che gira intorno all'asse, estrusa con una torsione di 360° per
 *   ogni passo: ne esce un'elica a un principio con fianchi a circa 50° dall'orizzontale.
 * - Baionetta: perno liscio con due denti (sotto smussati a 45°) che entrano in due scanalature
 *   verticali e girano di 30° in fondo.
 */

export type TipoGiunto = 'filetto' | 'baionetta';

/** Dente della baionetta: sporgenza radiale, altezza, larghezza, distanza dalla punta del perno. */
const DENTE = { radiale: 1.5, altezza: 3, larghezza: 4, dallaPunta: 2 };
/** Lunghezza minima del maschio della baionetta: punta, dente e un po' di perno sopra. */
export const INCASTRO_MINIMO_BAIONETTA_MM = DENTE.dallaPunta + DENTE.altezza + 2;
/** Quanto sporgono i denti della baionetta oltre il perno. */
export const SPORGENZA_DENTE_MM = DENTE.radiale;
const ROTAZIONE_BAIONETTA_GRADI = 30;
const PUNTI_ELICA_MASSIMI = 64;
/**
 * Scala della faccia in cima per `Manifold.extrude`: va data come coppia. Un numero solo
 * (es. `1`) manifold-3d lo legge come [1, 0] e il prisma diventa un cuneo.
 */
export const SCALA_PIENA: [number, number] = [1, 1];
/** Spazio in più in fondo alla femmina, perché il maschio arrivi in battuta. */
export const FONDO_MM = 0.5;

export interface MisureGiunto {
  tipo: TipoGiunto;
  /** Raggio esterno del maschio (filetto: cresta; baionetta: perno). */
  raggioMaschio: number;
  /** Raggio pieno del maschio (filetto: fondo del filetto). */
  raggioNucleo: number;
  /** Raggio massimo del foro della femmina, gioco compreso: serve per lo smusso della base. */
  raggioFemmina: number;
}

/**
 * Misure dell'incastro per uno stelo di raggio `raggioStelo` con il foro passacavo `raggioForo`.
 * null se lo stelo è troppo sottile: resterebbero pareti più sottili di quattro linee.
 */
export function misureGiunto(
  tipo: TipoGiunto,
  raggioStelo: number,
  raggioForo: number,
  m: MisureSupporto,
): MisureGiunto | null {
  const sporgenza = tipo === 'baionetta' ? DENTE.radiale : 0;
  const raggioMaschio = raggioStelo - PARETE_MINIMA_MM - m.gioco - sporgenza;
  const raggioNucleo = tipo === 'filetto' ? raggioMaschio - m.profonditaFiletto : raggioMaschio;
  if (raggioNucleo - raggioForo < PARETE_MINIMA_MM) return null;
  return {
    tipo,
    raggioMaschio,
    raggioNucleo,
    raggioFemmina: raggioMaschio + sporgenza + m.gioco,
  };
}

/**
 * Baionetta su un perno (o un tubo) di raggio esterno `raggioMaschio`: i denti sporgono verso
 * l'esterno. Serve anche al diffusore (src/geometry/diffusore.ts), dove il maschio è il bordo del
 * cilindro cavo.
 */
export function misureBaionetta(raggioMaschio: number, gioco: number): MisureGiunto {
  return {
    tipo: 'baionetta',
    raggioMaschio,
    raggioNucleo: raggioMaschio,
    raggioFemmina: raggioMaschio + DENTE.radiale + gioco,
  };
}

type Tieni = <T extends { delete(): void }>(oggetto: T) => T;

/** Elica del filetto da z = 0 a `altezza`, con `extra` mm in più sul raggio (il gioco). */
function elica(
  wasm: ManifoldToplevel,
  g: MisureGiunto,
  m: MisureSupporto,
  altezza: number,
  extra: number,
  segmenti: number,
  tieni: Tieni,
): Manifold {
  // Punti per giro: abbastanza per un'elica liscia, non di più (il filetto è piccolo).
  const n = Math.min(segmenti, PUNTI_ELICA_MASSIMI);
  const punti: [number, number][] = [];
  for (let k = 0; k < n; k++) {
    const t = k / n;
    const r = g.raggioNucleo + extra + m.profonditaFiletto * (1 - Math.abs(2 * t - 1));
    const angolo = 2 * Math.PI * t;
    punti.push([r * Math.cos(angolo), r * Math.sin(angolo)]);
  }
  // Una divisione ogni punto della sezione: con passi di torsione più lunghi i triangoli tra
  // due sezioni si inclinano e compaiono falsi sbalzi.
  const divisioni = Math.ceil((altezza / m.passo) * n);
  return tieni(wasm.Manifold.extrude([punti], altezza, divisioni, (360 * altezza) / m.passo));
}

/** Dente della baionetta all'angolo `gradi`, con la base a quota `z`. */
function dente(
  wasm: ManifoldToplevel,
  raggio: number,
  gradi: number,
  z: number,
  tieni: Tieni,
): Manifold {
  // Profilo nel piano (raggio, quota): sotto sale a 45°, così si stampa senza supporti.
  const profilo: [number, number][] = [
    [raggio - 0.5, 0],
    [raggio + DENTE.radiale, DENTE.radiale + 0.5],
    [raggio + DENTE.radiale, DENTE.altezza],
    [raggio - 0.5, DENTE.altezza],
  ];
  return tieni(
    tieni(
      tieni(
        tieni(wasm.Manifold.extrude([profilo], DENTE.larghezza, 0, 0, SCALA_PIENA, true)).rotate([
          90, 0, 0,
        ]),
      ).rotate([0, 0, gradi]),
    ).translate([0, 0, z]),
  );
}

/** Maschio da z = −incastro a z = 0. */
export function maschio(
  wasm: ManifoldToplevel,
  g: MisureGiunto,
  m: MisureSupporto,
  segmenti: number,
  tieni: Tieni,
): Manifold {
  if (g.tipo === 'filetto') {
    const l = m.incastro;
    return tieni(elica(wasm, g, m, l, 0, segmenti, tieni).translate([0, 0, -l]));
  }
  return maschioBaionetta(wasm, g, m.incastro, segmenti, tieni);
}

/** Maschio della baionetta (perno pieno con due denti) da z = −`l` a z = 0. */
export function maschioBaionetta(
  wasm: ManifoldToplevel,
  g: MisureGiunto,
  l: number,
  segmenti: number,
  tieni: Tieni,
): Manifold {
  const perno = tieni(
    tieni(wasm.Manifold.cylinder(l, g.raggioMaschio, g.raggioMaschio, segmenti)).translate([
      0,
      0,
      -l,
    ]),
  );
  const z = -l + DENTE.dallaPunta;
  return tieni(
    wasm.Manifold.union([
      perno,
      dente(wasm, g.raggioMaschio, 0, z, tieni),
      dente(wasm, g.raggioMaschio, 180, z, tieni),
    ]),
  );
}

/**
 * Volume da togliere per la femmina, con l'imbocco a z = 0 (sporge di 1 mm sopra) e il fondo a
 * z = −(incastro + fondo).
 */
export function femmina(
  wasm: ManifoldToplevel,
  g: MisureGiunto,
  m: MisureSupporto,
  segmenti: number,
  tieni: Tieni,
): Manifold {
  if (g.tipo === 'filetto') {
    const profondita = m.incastro + FONDO_MM;
    return tieni(
      elica(wasm, g, m, profondita + 1, m.gioco, segmenti, tieni).translate([0, 0, -profondita]),
    );
  }
  return femminaBaionetta(wasm, g, m.incastro, m.gioco, segmenti, tieni);
}

/**
 * Femmina della baionetta per un maschio lungo `incastro`: imbocco a z = 0 (sporge di 1 mm sopra),
 * fondo a z = −(incastro + `FONDO_MM`).
 *
 * `tettoInclinato`: il tetto del giro sale a 45° verso l'esterno invece di essere piatto. Serve
 * quando il giro è lungo (diffusore, raggio grande): il tetto piatto sarebbe uno sbalzo largo
 * quanto il dente per tutto l'arco. Il dente tocca il tetto sul bordo interno, con il gioco.
 * Sopra l'imbocco servono `INCASTRO_MINIMO_BAIONETTA_MM` + la sporgenza del dente.
 */
export function femminaBaionetta(
  wasm: ManifoldToplevel,
  g: MisureGiunto,
  incastro: number,
  gioco: number,
  segmenti: number,
  tieni: Tieni,
  tettoInclinato = false,
): Manifold {
  const m = { incastro, gioco };
  const profondita = incastro + FONDO_MM;
  const r = g.raggioMaschio + m.gioco;
  const parti = [
    tieni(
      tieni(wasm.Manifold.cylinder(profondita + 1, r, r, segmenti)).translate([0, 0, -profondita]),
    ),
  ];
  // Quota del dente con il perno in battuta.
  const zDente = -m.incastro + DENTE.dallaPunta - m.gioco;
  const larghezza = DENTE.larghezza + 2 * m.gioco;
  const fuori = g.raggioMaschio + DENTE.radiale + m.gioco;
  for (const base of [0, 180]) {
    // Scanalatura verticale dall'imbocco al dente…
    parti.push(
      tieni(
        tieni(
          tieni(wasm.Manifold.cube([fuori, larghezza, -zDente + 1])).translate([
            0,
            -larghezza / 2,
            zDente,
          ]),
        ).rotate([0, 0, base]),
      ),
    );
    // …e in fondo il giro di 30°, fatto di tratti sovrapposti: sul raggio esterno due tratti vicini
    // distano al massimo mezza larghezza (almeno uno ogni 5°, come per lo stelo).
    const passi = Math.max(
      ROTAZIONE_BAIONETTA_GRADI / 5,
      Math.ceil((((ROTAZIONE_BAIONETTA_GRADI * Math.PI) / 180) * fuori) / (larghezza / 2)),
    );
    const tetto = zDente + DENTE.altezza + 2 * m.gioco;
    for (let k = 0; k <= passi; k++) {
      const gradi = (ROTAZIONE_BAIONETTA_GRADI * k) / passi;
      const tratto = tettoInclinato
        ? tieni(
            tieni(
              wasm.Manifold.extrude(
                [
                  [
                    [0, zDente],
                    [fuori, zDente],
                    [fuori, tetto + (fuori - r)],
                    [r, tetto],
                    [0, tetto],
                  ],
                ],
                larghezza,
                0,
                0,
                SCALA_PIENA,
                true,
              ),
            ).rotate([90, 0, 0]),
          )
        : tieni(
            tieni(wasm.Manifold.cube([fuori, larghezza, tetto - zDente])).translate([
              0,
              -larghezza / 2,
              zDente,
            ]),
          );
      parti.push(tieni(tratto.rotate([0, 0, base + gradi])));
    }
  }
  return tieni(wasm.Manifold.union(parti));
}
