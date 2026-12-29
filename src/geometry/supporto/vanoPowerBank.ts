import type { CrossSection, Manifold, ManifoldToplevel } from 'manifold-3d';
import type { Punto3 } from '../stabilita.ts';
import { PARETE_MINIMA_MM, type MisureSupporto } from './parametri.ts';
import {
  ingombroVano,
  LINGUETTA,
  POSTO_LINGUETTE,
  RIENTRO_COPERCHIO_MM,
  SPESSORE_COPERCHIO_BATTERIA_MM,
} from './postoVano.ts';
import type { PostoVano, VersoStampa } from './regoleBase.ts';
import type { Tieni } from './tieni.ts';

/**
 * Solidi del vano del power bank (compito 14.4c), nel sistema della base.
 *
 * Il coperchio è lo stesso nei due versi di stampa della base: linguette a punta e orecchio della vite
 * a cono, con le loro sedi, non hanno mai facce oltre 45°. La vite (testa svasata, filetto per plastica)
 * morde direttamente nel foro pilota.
 */

/** Oltre qualunque base: il taglio della finestra esce sempre dal fianco. */
const LONTANO_MM = 2000;
/** Quanto la vite entra nella base, se l'altezza basta. */
const PRESA_VITE_MM = 9;
/** Foro pilota e passante rispetto al diametro della vite. Scelte di progetto, da provare stampando. */
const raggioPilota = (vite: number) => (0.8 * vite) / 2;
const raggioPassante = (vite: number) => vite / 2 + 0.2;
/** Feritoie per l'aria nel coperchio: larghezza, passo e bordo pieno. */
const FERITOIE = { larghezza: 3, passo: 9, bordo: 8, costola: 4 };

export interface VanoPowerBank {
  daTogliere: Manifold;
  /** Origine sulla sua faccia bassa; montato a quota `RIENTRO_COPERCHIO_MM`. */
  coperchio: Manifold;
  /** Zona occupata in pianta, finestra e passaggio del cavetto compresi: la sabbia ne sta fuori. */
  impronta: CrossSection;
  baricentroMm: Punto3;
}

export function vanoPowerBank(
  wasm: ManifoldToplevel,
  { posizione, finestraMm: x1, misure: v }: PostoVano,
  m: MisureSupporto,
  { altezzaMm, verso, uscitaDeg }: { altezzaMm: number; verso: VersoStampa; uscitaDeg: number },
  segmenti: number,
  tieni: Tieni,
): VanoPowerBank {
  const x0 = x1 - v.lunghezza;
  const meta = v.larghezza / 2;
  const centro = (x0 + x1) / 2;
  const aperto = verso === 'diritta';
  const scatola = (
    [xa, xb]: readonly [number, number],
    [ya, yb]: readonly [number, number],
    [za, zb]: readonly [number, number],
  ) => tieni(tieni(wasm.Manifold.cube([xb - xa, yb - ya, zb - za])).translate([xa, ya, za]));
  /** Profilo (y, z) lungo x. */
  const lungoX = (profilo: [number, number][], xa: number, xb: number) =>
    tieni(
      tieni(tieni(wasm.Manifold.extrude([profilo], xb - xa)).rotate([90, 0, 90])).translate([
        xa,
        0,
        0,
      ]),
    );
  const gira = <T extends Manifold>(s: T) =>
    uscitaDeg === 0 ? s : tieni(s.rotate([0, 0, uscitaDeg]));

  // Quote dal piano d'appoggio.
  const zLinguetta = RIENTRO_COPERCHIO_MM + LINGUETTA.quota;
  const linguette = (bordoY: number, punta: number, larghezza: number) =>
    [-POSTO_LINGUETTE, POSTO_LINGUETTE].map((f) =>
      lungoX(
        [
          [bordoY + 1, zLinguetta - punta - 1],
          [bordoY + 1, zLinguetta + punta + 1],
          [bordoY - punta, zLinguetta],
        ],
        centro + f * v.lunghezza - larghezza / 2,
        centro + f * v.lunghezza + larghezza / 2,
      ),
    );

  /** Orecchio (o la sua sede): cilindro che sopra si stringe a 45°, allungato fino al vano. */
  const yVite = meta + v.orecchio;
  const zCono = RIENTRO_COPERCHIO_MM + 1.9;
  const orecchio = (raggio: number, da: number, a: number) => {
    const pezzo = (y: number) => [
      tieni(
        tieni(wasm.Manifold.cylinder(zCono - da, raggio, raggio, segmenti)).translate([
          centro,
          y,
          da,
        ]),
      ),
      tieni(
        tieni(wasm.Manifold.cylinder(a - zCono, raggio, raggio - (a - zCono), segmenti)).translate([
          centro,
          y,
          zCono,
        ]),
      ),
    ];
    return tieni(wasm.Manifold.hull([...pezzo(yVite), ...pezzo(meta - v.orecchio - 2)]));
  };
  const foroVite = (raggio: number, da: number, a: number) =>
    tieni(
      tieni(wasm.Manifold.cylinder(a - da, raggio, raggio, segmenti)).translate([
        centro,
        yVite,
        da,
      ]),
    );

  // ── Vuoti nella base ──
  const mezzaFinestra = v.finestra / 2;
  const pilota = raggioPilota(v.vite);
  const sedeOrecchio = v.orecchio + m.gioco;
  // Nella lampada da terra sopra il vano c'è già lo spazio aperto sotto il paralume.
  const tetto = aperto ? altezzaMm + 1 : v.cima;
  const cimaPilota = Math.min(
    v.fondo + PRESA_VITE_MM,
    (aperto ? v.cima : altezzaMm) - PARETE_MINIMA_MM,
  );
  const vuoti = [
    scatola([x0, x1], [-meta, meta], [-1, tetto]),
    aperto
      ? // Diritta: il bordo alto sale a 45°; se arriva in cima, chiude il paralume che ci poggia sopra.
        lungoX(
          [
            [-mezzaFinestra, v.fondo],
            [mezzaFinestra, v.fondo],
            [mezzaFinestra, v.cima],
            [0, v.cima + mezzaFinestra],
            [-mezzaFinestra, v.cima],
          ],
          x1 - 1,
          LONTANO_MM,
        )
      : // Capovolta: il bordo alto è il fondo di un incavo, e sotto non resta niente a fare da ponte.
        scatola([x1 - 1, LONTANO_MM], [-mezzaFinestra, mezzaFinestra], [-1, v.cima]),
    ...linguette(-meta, LINGUETTA.sporgenza + m.gioco, LINGUETTA.larghezza + 1),
    orecchio(sedeOrecchio, -1, zCono + sedeOrecchio - pilota),
    foroVite(pilota, 0, cimaPilota),
  ];
  const zone = ingombroVano(v, m.gioco).map((r): [[number, number], [number, number]] => [
    [x1 + r.x[0], x1 + r.x[1]],
    [r.y[0], r.y[1]],
  ]);
  zone.push([
    [x1 - 1, LONTANO_MM],
    [-mezzaFinestra, mezzaFinestra],
  ]);
  if (!aperto) {
    // Il cavetto parte dalle prese, sulla finestra, e torna al centro in un solco del soffitto.
    const solco: [number, number] = [-v.cavetto / 2, v.cavetto / 2];
    const cimaSolco = v.cima + v.cavetto;
    if (posizione === 'sotto') vuoti.push(scatola([0, x1], solco, [v.cima - 1, cimaSolco]));
    else {
      const spina: [number, number] = [-v.spina.larghezza / 2, v.spina.larghezza / 2];
      vuoti.push(
        scatola([x0 - v.cavetto, x1], solco, [v.cima - 1, cimaSolco]),
        // Discesa accanto al power bank, poi il passaggio aperto sotto fino al centro.
        scatola([x0 - v.cavetto, x0 + 1], spina, [-1, cimaSolco]),
        scatola([0, x0 - v.cavetto + 1], spina, [-1, v.spina.altezza]),
      );
      zone.push([[0, x0 + 1], spina]);
    }
  }

  // ── Coperchio ──
  const cimaCoperchio = RIENTRO_COPERCHIO_MM + SPESSORE_COPERCHIO_BATTERIA_MM;
  const g = m.gioco;
  const pieno = tieni(
    wasm.Manifold.union([
      scatola([x0 + g, x1 - g], [-meta + g, meta - g], [RIENTRO_COPERCHIO_MM, cimaCoperchio]),
      tieni(
        tieni(
          wasm.Manifold.union(linguette(-meta + g, LINGUETTA.sporgenza, LINGUETTA.larghezza)),
        ).intersect(scatola([x0, x1], [-meta - 10, 0], [RIENTRO_COPERCHIO_MM, cimaCoperchio])),
      ),
      orecchio(v.orecchio, RIENTRO_COPERCHIO_MM, cimaCoperchio),
    ]),
  );
  const passante = raggioPassante(v.vite);
  const fori = [
    foroVite(passante, 0, cimaCoperchio + 1),
    // Testa svasata a 45°, larga il doppio della vite.
    tieni(
      tieni(wasm.Manifold.cylinder(v.vite - passante, v.vite, passante, segmenti)).translate([
        centro,
        yVite,
        RIENTRO_COPERCHIO_MM,
      ]),
    ),
  ];
  const { larghezza, passo, bordo, costola } = FERITOIE;
  const lungo = meta - bordo - costola / 2;
  const quante = Math.floor((v.lunghezza - 2 * bordo - larghezza) / passo) + 1;
  if (lungo > larghezza)
    for (let i = 0; i < quante; i++) {
      const x = centro + (i - (quante - 1) / 2) * passo;
      for (const y of [costola / 2, -costola / 2 - lungo])
        fori.push(
          scatola([x - larghezza / 2, x + larghezza / 2], [y, y + lungo], [0, cimaCoperchio + 1]),
        );
    }
  const coperchio = tieni(
    tieni(pieno.subtract(tieni(wasm.Manifold.union(fori)))).translate([
      0,
      0,
      -RIENTRO_COPERCHIO_MM,
    ]),
  );

  const impronta = tieni(
    wasm.CrossSection.union(
      zone.map(([x, y]) =>
        tieni(tieni(wasm.CrossSection.square([x[1] - x[0], y[1] - y[0]])).translate([x[0], y[0]])),
      ),
    ),
  );
  const a = (uscitaDeg * Math.PI) / 180;
  return {
    daTogliere: gira(tieni(wasm.Manifold.union(vuoti))),
    coperchio: gira(coperchio),
    impronta: uscitaDeg === 0 ? impronta : tieni(impronta.rotate(uscitaDeg)),
    baricentroMm: [centro * Math.cos(a), centro * Math.sin(a), (v.fondo + v.cima) / 2],
  };
}
