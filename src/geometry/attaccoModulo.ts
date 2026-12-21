import type { Manifold, ManifoldToplevel } from 'manifold-3d';
import type { ModuloLed } from '../data/schemaLampadina.ts';
import { LARGHEZZA_LINEA_MM } from './pattern/comune.ts';
import type { DefinizioneParametro, ParametriParalume, ValoriParametri } from './tipi.ts';
import { SCALA_PIENA } from './supporto/giunti.ts';

/**
 * Inserto per il kit LED piatto (`MODULO_LED`, compito 9.1b).
 *
 * Il paralume riceve al posto della crociera un **anello d'appoggio** (src/geometry/attacco.ts,
 * stesse razze della crociera) con il foro grande quanto la tasca del disco. L'inserto è una parte
 * a sé (`inserto_modulo`), appoggiata all'anello dal lato interno del paralume e fermata con il
 * tubetto M10×1 come la crociera, oppure incollata. Così si stampa sempre senza supporti, in
 * qualunque verso emetta il disco: una piastra con qualcosa su entrambe le facce, unita alla
 * parete, avrebbe per forza un ponte largo quanto il disco.
 *
 * Inserto, nel verso di stampa (retro sul piatto, z verso la faccia che emette):
 * - **piastra** (z da 0 a `spessorePiastra`) con il foro del cavo al centro (tubetto M10×1),
 *   le feritoie dell'aerazione (settori tra le razze, fuori dall'impronta del vano del driver) e
 *   il fissaggio: fori per le viti con svasatura facoltativa sul retro (cono a 45°), sede della
 *   piastrina d'acciaio sulla faccia del disco, oppure niente (clip, adesivo);
 * - **tasca**: parete intorno al disco, alta quanto lo spessore del disco; con le clip, in cima,
 *   tre alette con il sotto a 45° che scattano sul bordo del disco.
 *
 * Driver esterno: **coperchio a tazza** (`coperchio_driver`), stampato con il fondo sul piatto e
 * incollato sul retro dell'inserto intorno al foro del cavo; il vano resta chiuso (le feritoie non
 * ci entrano) e il fondo ha il foro d'uscita del cavo verso il passacavo.
 *
 * Tutte le misure del disco, del fissaggio e del driver vengono dalla lampadina scelta; i parametri
 * servono solo dove la scheda non le dichiara (`null` nello schema) e per le misure di progetto.
 */

/** Alette per le clip: sporgenza sul disco, altezza sopra il disco, larghezza lungo il bordo. */
const ALETTA = { sporgenza: 1, altezza: 2, larghezza: 8 };
const ALETTE = 3;
/** Corona piena sotto il bordo del disco, tra le feritoie e la parete della tasca. */
const APPOGGIO_DISCO_MM = 3;
/** Materiale minimo intorno a fori e sedi: tre linee, come per i fori del pattern. */
const MARGINE_MM = 3 * LARGHEZZA_LINEA_MM;
/** Fondo minimo sotto la sede della piastrina: quattro linee. */
const FONDO_SEDE_MM = 4 * LARGHEZZA_LINEA_MM;

/** Parametri dell'inserto (etichette e aiuto in it.json → geometria.parametri). */
export const PARAMETRI_INSERTO: DefinizioneParametro[] = [
  { chiave: 'spessoreInsertoMm', predefinito: 3, min: 2, max: 10, passo: 0.5, unita: 'mm' },
  {
    chiave: 'pareteTascaMm',
    predefinito: 2,
    min: MARGINE_MM,
    max: 10,
    passo: 0.2,
    unita: 'mm',
  },
  { chiave: 'spazioAriaMm', predefinito: 5, min: 2, max: 30, passo: 1, unita: 'mm' },
  { chiave: 'numeroViti', predefinito: 3, min: 1, max: 8, passo: 1, unita: 'numero' },
  { chiave: 'interasseVitiMm', predefinito: 60, min: 10, max: 250, passo: 0.5, unita: 'mm' },
  { chiave: 'diametroViteMm', predefinito: 3.5, min: 2, max: 8, passo: 0.1, unita: 'mm' },
  { chiave: 'svasaturaMm', predefinito: 0, min: 0, max: 16, passo: 0.5, unita: 'mm' },
  { chiave: 'diametroPiastrinaMm', predefinito: 40, min: 10, max: 150, passo: 1, unita: 'mm' },
  { chiave: 'spessorePiastrinaMm', predefinito: 1.5, min: 0.5, max: 6, passo: 0.1, unita: 'mm' },
  { chiave: 'pareteVanoMm', predefinito: 1.6, min: 1.2, max: 5, passo: 0.2, unita: 'mm' },
];

/**
 * Parametri che servono davvero con questo kit: quelli del fissaggio scelto non dichiarati dalla
 * scheda, la parete del vano solo con il driver esterno. Senza kit, tutti.
 */
export function parametriInsertoPer(modulo: ModuloLed | null): DefinizioneParametro[] {
  if (!modulo) return PARAMETRI_INSERTO;
  const f = modulo.fissaggio;
  const servono = new Set(['spessoreInsertoMm', 'pareteTascaMm', 'spazioAriaMm']);
  if (f.tipo === 'viti') {
    if (f.fori === null) servono.add('numeroViti');
    if (f.interasseMm === null) servono.add('interasseVitiMm');
    if (f.diametroForoMm === null) servono.add('diametroViteMm');
    servono.add('svasaturaMm');
  }
  if (f.tipo === 'magneti') {
    servono.add('diametroPiastrinaMm');
    servono.add('spessorePiastrinaMm');
  }
  if (modulo.driver.tipo === 'esterno') servono.add('pareteVanoMm');
  return PARAMETRI_INSERTO.filter((p) => servono.has(p.chiave));
}

type Attacco = ParametriParalume['attacco'];
export type VersoLuce = 'basso' | 'alto';

/** Verso in cui emette il disco: quello scelto, altrimenti verso l'interno del paralume. */
export function versoLuce(attacco: Attacco): VersoLuce {
  return attacco.luce ?? (attacco.posizione === 'basso' ? 'alto' : 'basso');
}

export type FissaggioInserto =
  | {
      tipo: 'viti';
      numero: number;
      /** Raggio del cerchio dei fori (metà interasse). */
      raggioCerchio: number;
      raggioForo: number;
      /** Raggio della svasatura sul retro; 0 = nessuna. */
      raggioSvasatura: number;
    }
  | { tipo: 'magneti'; raggioSede: number; profonditaSede: number }
  | { tipo: 'clip' }
  | { tipo: 'adesivo' };

/** Misure dell'inserto e del vano, tutte in mm. */
export interface MisureInserto {
  luce: VersoLuce;
  gioco: number;
  /** Raggio della tasca: disco + gioco. È anche il raggio del foro dell'anello d'appoggio. */
  raggioTasca: number;
  /** Raggio esterno dell'inserto: tasca + parete. */
  raggioInserto: number;
  profonditaTasca: number;
  spessorePiastra: number;
  /** Altezza totale (piastra, tasca e alette). */
  altezza: number;
  /** Foro del cavo, per il tubetto M10×1. */
  raggioCavo: number;
  /** Razze tra le feritoie; 0 = piastra piena. */
  razze: number;
  larghezzaRazza: number;
  raggioMozzo: number;
  fissaggio: FissaggioInserto;
  /** Interno del vano del driver (gioco compreso) e sua parete; null con il driver integrato. */
  vano: { l: number; w: number; h: number; parete: number } | null;
  /** Spazio d'aria consigliato tra inserto e paralume, con l'aerazione. */
  spazioAria: number;
}

/**
 * Misure dell'inserto dal kit scelto e dai parametri dell'attacco (`valori` già risolti con
 * `parametriAttacco('MODULO_LED')`, cioè anello d'appoggio + inserto). `diametroTubettoMm` viene
 * da src/data/attacchi.json.
 */
export function misureInserto(
  attacco: Attacco,
  modulo: ModuloLed,
  valori: ValoriParametri,
  diametroTubettoMm: number,
): MisureInserto {
  const v = valori;
  const gioco = v['giocoMm'] ?? LARGHEZZA_LINEA_MM;
  const raggioTasca = modulo.discoMm.d / 2 + gioco;
  const raggioInserto = raggioTasca + (v['pareteTascaMm'] ?? 2);
  const raggioCavo = (diametroTubettoMm + gioco) / 2;
  const f = modulo.fissaggio;

  let spessorePiastra = v['spessoreInsertoMm'] ?? 3;
  let raggioMozzo = raggioCavo + 2 * MARGINE_MM;
  let fissaggio: FissaggioInserto;
  if (f.tipo === 'viti') {
    const raggioForo = (f.diametroForoMm ?? v['diametroViteMm'] ?? 3.5) / 2;
    // La svasatura (cono a 90°, come le teste delle viti) lascia almeno due linee di piastra.
    const svasatura = (v['svasaturaMm'] ?? 0) / 2;
    const raggioSvasatura =
      svasatura > raggioForo
        ? Math.min(svasatura, raggioForo + spessorePiastra - 2 * LARGHEZZA_LINEA_MM)
        : 0;
    const ingombro = Math.max(raggioForo, raggioSvasatura) + MARGINE_MM;
    // L'interasse della scheda si usa com'è; quello del parametro resta dentro la tasca.
    const raggioCerchio =
      f.interasseMm !== null
        ? f.interasseMm / 2
        : Math.min((v['interasseVitiMm'] ?? 60) / 2, raggioTasca - ingombro);
    fissaggio = {
      tipo: 'viti',
      numero: f.fori ?? Math.round(v['numeroViti'] ?? 3),
      raggioCerchio,
      raggioForo,
      raggioSvasatura,
    };
  } else if (f.tipo === 'magneti') {
    const profonditaSede = v['spessorePiastrinaMm'] ?? 1.5;
    const raggioSede = Math.min(
      (v['diametroPiastrinaMm'] ?? 40) / 2 + gioco,
      raggioTasca - APPOGGIO_DISCO_MM,
    );
    spessorePiastra = Math.max(spessorePiastra, profonditaSede + FONDO_SEDE_MM);
    raggioMozzo = Math.max(raggioMozzo, raggioSede + MARGINE_MM);
    fissaggio = { tipo: 'magneti', raggioSede, profonditaSede };
  } else {
    fissaggio = { tipo: f.tipo };
  }

  // Feritoie: tra le razze, come la crociera; con le viti una razza per vite, così ogni foro
  // cade sul pieno. L'adesivo vuole un piano liscio: niente feritoie.
  let razze = 0;
  if (attacco.aerazione && f.tipo !== 'adesivo') {
    razze = fissaggio.tipo === 'viti' ? Math.max(2, fissaggio.numero) : Math.round(v['razze'] ?? 3);
  }

  const profonditaTasca = modulo.discoMm.spessore;
  const d = modulo.driver;
  return {
    luce: versoLuce(attacco),
    gioco,
    raggioTasca,
    raggioInserto,
    profonditaTasca,
    spessorePiastra,
    altezza: spessorePiastra + profonditaTasca + (f.tipo === 'clip' ? ALETTA.altezza : 0),
    raggioCavo,
    razze,
    larghezzaRazza: v['larghezzaRazzaMm'] ?? 8,
    raggioMozzo,
    fissaggio,
    vano:
      d.tipo === 'esterno'
        ? {
            l: d.dimensioniMm.l + 2 * gioco,
            w: d.dimensioniMm.w + 2 * gioco,
            h: d.dimensioniMm.h + gioco,
            parete: v['pareteVanoMm'] ?? 1.6,
          }
        : null,
    spazioAria: v['spazioAriaMm'] ?? 5,
  };
}

/** Metà diagonale dell'impronta esterna del vano: deve stare dentro la tasca (dietro il disco). */
export function raggioVano(m: MisureInserto): number {
  if (!m.vano) return 0;
  return Math.hypot(m.vano.l / 2 + m.vano.parete, m.vano.w / 2 + m.vano.parete);
}

type Tieni = <T extends { delete(): void }>(oggetto: T) => T;

/** Settori tra le razze, dal mozzo alla corona d'appoggio, da togliere dalla piastra. */
function feritoie(
  wasm: ManifoldToplevel,
  m: MisureInserto,
  segmenti: number,
  tieni: Tieni,
): Manifold | null {
  const fuori = m.raggioTasca - APPOGGIO_DISCO_MM;
  if (m.razze === 0 || fuori - m.raggioMozzo < MARGINE_MM) return null;
  const h = m.spessorePiastra + 2;
  const corona = tieni(
    tieni(
      tieni(wasm.Manifold.cylinder(h, fuori, fuori, segmenti)).subtract(
        tieni(wasm.Manifold.cylinder(h, m.raggioMozzo, m.raggioMozzo, segmenti)),
      ),
    ).translate([0, 0, -1]),
  );
  const pieni: Manifold[] = [];
  for (let k = 0; k < m.razze; k++) {
    pieni.push(
      tieni(
        tieni(
          tieni(wasm.Manifold.cube([fuori + 1, m.larghezzaRazza, h + 2])).translate([
            0,
            -m.larghezzaRazza / 2,
            -2,
          ]),
        ).rotate([0, 0, (360 * k) / m.razze]),
      ),
    );
  }
  // Il vano del driver resta chiuso: niente feritoie sotto la sua impronta (con un margine).
  if (m.vano) {
    const l = m.vano.l + 2 * (m.vano.parete + MARGINE_MM);
    const w = m.vano.w + 2 * (m.vano.parete + MARGINE_MM);
    pieni.push(tieni(tieni(wasm.Manifold.cube([l, w, h + 2], true)).translate([0, 0, h / 2 - 1])));
  }
  // Intorno a ogni vite resta il pieno.
  if (m.fissaggio.tipo === 'viti') {
    const f = m.fissaggio;
    const r = Math.max(f.raggioForo, f.raggioSvasatura) + MARGINE_MM;
    for (const [x, y] of posizioniViti(f)) {
      pieni.push(tieni(tieni(wasm.Manifold.cylinder(h + 2, r, r, 24)).translate([x, y, -2])));
    }
  }
  return tieni(corona.subtract(tieni(wasm.Manifold.union(pieni))));
}

/** Centri dei fori delle viti: sul cerchio dei fori, il primo sull'asse x. */
export function posizioniViti(f: Extract<FissaggioInserto, { tipo: 'viti' }>): [number, number][] {
  const punti: [number, number][] = [];
  for (let k = 0; k < f.numero; k++) {
    const a = (2 * Math.PI * k) / f.numero;
    punti.push([f.raggioCerchio * Math.cos(a), f.raggioCerchio * Math.sin(a)]);
  }
  return punti;
}

/** Aletta per le clip all'angolo `gradi`: il sotto passa per lo spigolo del disco a 45°. */
function aletta(wasm: ManifoldToplevel, m: MisureInserto, gradi: number, tieni: Tieni): Manifold {
  const r = m.raggioTasca;
  const g = m.gioco;
  const zDisco = m.spessorePiastra + m.profonditaTasca;
  const s = ALETTA.sporgenza;
  // Profilo nel piano (raggio, quota), in senso antiorario; dentro la parete per 0,5 mm così si
  // unisce bene.
  const profilo: [number, number][] = [
    [r + 0.5, zDisco - g - 0.5],
    [r + 0.5, m.altezza],
    [r - s, m.altezza],
    [r - s, zDisco + s - g],
  ];
  return tieni(
    tieni(
      tieni(wasm.Manifold.extrude([profilo], ALETTA.larghezza, 0, 0, SCALA_PIENA, true)).rotate([
        90, 0, 0,
      ]),
    ).rotate([0, 0, gradi]),
  );
}

/**
 * Solido dell'inserto nel verso di stampa: retro a z = 0, faccia del disco in alto. Ogni oggetto
 * WASM creato passa da `tieni`, che lo registra per liberarlo.
 */
export function solidoInserto(
  wasm: ManifoldToplevel,
  m: MisureInserto,
  segmenti: number,
  tieni: Tieni,
): Manifold {
  const R = m.raggioInserto;
  let solido = tieni(
    tieni(wasm.Manifold.cylinder(m.altezza, R, R, segmenti)).subtract(
      tieni(
        tieni(wasm.Manifold.cylinder(m.altezza, m.raggioTasca, m.raggioTasca, segmenti)).translate([
          0,
          0,
          m.spessorePiastra,
        ]),
      ),
    ),
  );

  if (m.fissaggio.tipo === 'clip') {
    const alette = [];
    for (let k = 0; k < ALETTE; k++) alette.push(aletta(wasm, m, (360 * k) / ALETTE, tieni));
    solido = tieni(solido.add(tieni(wasm.Manifold.union(alette))));
  }

  const vuoti: Manifold[] = [
    tieni(
      tieni(
        wasm.Manifold.cylinder(m.spessorePiastra + 2, m.raggioCavo, m.raggioCavo, 32),
      ).translate([0, 0, -1]),
    ),
  ];
  const f = m.fissaggio;
  if (f.tipo === 'viti') {
    for (const [x, y] of posizioniViti(f)) {
      vuoti.push(
        tieni(
          tieni(
            wasm.Manifold.cylinder(m.spessorePiastra + 2, f.raggioForo, f.raggioForo, 24),
          ).translate([x, y, -1]),
        ),
      );
      if (f.raggioSvasatura > 0) {
        // Cono a 45° aperto sul retro (sul piatto): non è uno sbalzo.
        const h = f.raggioSvasatura - f.raggioForo + 1;
        vuoti.push(
          tieni(
            tieni(wasm.Manifold.cylinder(h, f.raggioSvasatura + 1, f.raggioForo, 24)).translate([
              x,
              y,
              -1,
            ]),
          ),
        );
      }
    }
  } else if (f.tipo === 'magneti') {
    vuoti.push(
      tieni(
        tieni(
          wasm.Manifold.cylinder(f.profonditaSede + 1, f.raggioSede, f.raggioSede, segmenti),
        ).translate([0, 0, m.spessorePiastra - f.profonditaSede]),
      ),
    );
  }
  const aria = feritoie(wasm, m, segmenti, tieni);
  if (aria) vuoti.push(aria);
  return tieni(solido.subtract(tieni(wasm.Manifold.union(vuoti))));
}

/**
 * Coperchio a tazza del vano del driver nel verso di stampa: fondo a z = 0 con il foro d'uscita
 * del cavo, bordo aperto in alto che si incolla sul retro dell'inserto. null senza driver esterno.
 */
export function solidoCoperchioDriver(
  wasm: ManifoldToplevel,
  m: MisureInserto,
  tieni: Tieni,
): Manifold | null {
  if (!m.vano) return null;
  const { l, w, h, parete } = m.vano;
  const fuori = tieni(wasm.Manifold.cube([l + 2 * parete, w + 2 * parete, h + parete]));
  const dentro = tieni(
    tieni(wasm.Manifold.cube([l, w, h + 1])).translate([parete, parete, parete]),
  );
  const foro = tieni(
    tieni(wasm.Manifold.cylinder(parete + 2, m.raggioCavo, m.raggioCavo, 32)).translate([
      l / 2 + parete,
      w / 2 + parete,
      -1,
    ]),
  );
  return tieni(
    tieni(fuori.subtract(tieni(wasm.Manifold.union([dentro, foro])))).translate([
      -(l / 2 + parete),
      -(w / 2 + parete),
      0,
    ]),
  );
}

/**
 * Quota del fondo dell'inserto nel paralume montato (mm dal fondo del paralume): tocca l'anello
 * d'appoggio (spesso `spessoreAnelloMm`) dal lato interno.
 */
export function quotaInserto(
  posizione: Attacco['posizione'],
  spessoreAnelloMm: number,
  altezzaParalumeMm: number,
  m: MisureInserto,
): number {
  return posizione === 'basso'
    ? spessoreAnelloMm
    : altezzaParalumeMm - spessoreAnelloMm - m.altezza;
}

/**
 * Quota della faccia del disco che emette, nel paralume montato (compito 9.1c). Nel verso di
 * stampa la faccia sta a `spessorePiastra + profonditaTasca` dal retro; con la luce verso il basso
 * l'inserto si monta capovolto.
 */
export function quotaFacciaDisco(zInserto: number, m: MisureInserto): number {
  const faccia = m.spessorePiastra + m.profonditaTasca;
  return zInserto + (m.luce === 'basso' ? m.altezza - faccia : faccia);
}

/** Altezza del coperchio del driver (fondo + vano). */
export function altezzaCoperchio(m: MisureInserto): number {
  return m.vano ? m.vano.h + m.vano.parete : 0;
}
