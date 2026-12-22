import type { CrossSection, Manifold, ManifoldToplevel } from 'manifold-3d';
import type { ModuloLed } from '../../data/schemaLampadina.ts';
import { PROFILO_PREDEFINITO, type ProfiloStampa } from '../../data/stampante.ts';
import { pianoCrociera } from '../attacco.ts';
import {
  altezzaCoperchio,
  quotaInserto,
  raggioVano,
  solidoCoperchioDriver,
  solidoInserto,
} from '../attaccoModulo.ts';
import { avvisiStampaDiffusore, solidoDiffusore } from '../diffusore.ts';
import { PASSO_TEXTURE, QUALITA, REGISTRI } from '../pipeline.ts';
import { improntaAppoggio, proprietaSolido, type Punto3 } from '../stabilita.ts';
import { analizzaStampa, AREA_SBALZI_TOLLERATA_MM2 } from '../stampabilita.ts';
import { punto, superficieEsterna } from '../superficie.ts';
import { estrudiConTexture } from '../texture/rilievo.ts';
import type { TextureRisolta } from '../texture/sorgente.ts';
import type {
  CodiceAvviso,
  ImpostazioniQualita,
  ParametriLampada,
  ParametriParalume,
  ParteSupporto,
  Qualita,
  RisultatoSupporto,
  TextureApplicata,
  TipoParte,
} from '../tipi.ts';
import { femmina, maschio, misureGiunto, type MisureGiunto } from './giunti.ts';
import {
  BORDO_ZOCCOLO_MM,
  CAPPELLO_TUBO_MM,
  INNESTO_TUBO_MM,
  misureSupporto,
  PARETE_MINIMA_MM,
  type MisureSupporto,
} from './parametri.ts';

/**
 * Parti della lampada oltre al paralume (compito 2.6b), in millimetri con z verso l'alto e
 * ognuna con la propria origine; `quoteMontaggioMm` dice dove va nella lampada montata.
 *
 * - **terra**: zoccolo ad anello sotto il paralume, con il bordo in cui il paralume si appoggia e
 *   l'uscita del cavo. Sotto la crociera resta lo spazio per il dado del tubetto e il cavo.
 * - **tavolo**: base con il foro per il tubetto M10×1, l'incasso per il dado e il canale del cavo
 *   sotto; il paralume appoggia sulla base.
 * - **piantana**: base con l'incastro, stelo a segmenti (filetto o baionetta) cavo per il cavo, con
 *   in cima il foro per il tubetto; oppure tubo commerciale con un adattatore in cima.
 * - **sospensione**: nessuna parte (il rosone non è previsto).
 * - con il kit LED piatto (`MODULO_LED`), per ogni tipo: `inserto_modulo` e, con il driver
 *   esterno, `coperchio_driver` (src/geometry/attaccoModulo.ts).
 * - con il diffusore attivo e la guida possibile, per ogni tipo: `diffusore`
 *   (src/geometry/diffusore.ts).
 *
 * La base si stampa capovolta: canale del cavo, incasso del dado e cavità della zavorra restano
 * aperti verso l'alto, senza ponti. I fori che finiscono dentro la base hanno il fondo a cono
 * (45°), che capovolto è un tetto stampabile.
 */

/** Registra un oggetto WASM da liberare alla fine (il garbage collector non lo fa). */
type Tieni = <T extends { delete(): void }>(oggetto: T) => T;

interface Pezzo {
  tipo: TipoParte;
  solido: Manifold;
  quote: number[];
  capovolta: boolean;
}

/** Solido pieno dal contorno: è qui che il fianco riceve la texture, prima di ogni sottrazione. */
type Estrudi = (contorno: CrossSection, altezza: number, capovolta: boolean) => Manifold;

/** Cono a 45° che stringe dal raggio `da` al raggio `a` scendendo, con la cima a quota `z`. */
function fondoACono(
  wasm: ManifoldToplevel,
  da: number,
  a: number,
  z: number,
  segmenti: number,
  tieni: Tieni,
): Manifold {
  const altezza = Math.max(da - a, 0.01);
  return tieni(
    tieni(wasm.Manifold.cylinder(altezza, a, da, segmenti)).translate([0, 0, z - altezza]),
  );
}

/** Canale del cavo sotto la base: dal centro verso +x, aperto sotto, con il cielo a punta (45°). */
function canaleCavo(
  wasm: ManifoldToplevel,
  diametro: number,
  lunghezza: number,
  tieni: Tieni,
): Manifold {
  const r = diametro / 2;
  // Sezione nel piano (x = quota, y = laterale), estrusa lungo z e girata lungo +x.
  const sezione: [number, number][] = [
    [-1, -r],
    [diametro, -r],
    [diametro + r, 0],
    [diametro, r],
    [-1, r],
  ];
  return tieni(
    tieni(tieni(wasm.Manifold.extrude([sezione], lunghezza)).rotate([0, -90, 0])).rotate([
      0, 0, 180,
    ]),
  );
}

function contornoBase(
  wasm: ManifoldToplevel,
  lampada: ParametriLampada,
  segmenti: number,
  tieni: Tieni,
): CrossSection {
  const { forma, diametroMm } = lampada.base;
  return tieni(
    forma === 'quadrata'
      ? wasm.CrossSection.square([diametroMm, diametroMm], true)
      : wasm.CrossSection.circle(diametroMm / 2, segmenti),
  );
}

/**
 * Base da tavolo o da piantana. `giunto` = incastro dello stelo stampato; `raggioTubo` = foro per
 * il tubo commerciale; nessuno dei due = base da tavolo con il tubetto M10×1.
 */
function base(
  wasm: ManifoldToplevel,
  lampada: ParametriLampada,
  m: MisureSupporto,
  innesto: { giunto: MisureGiunto } | { raggioTubo: number } | null,
  segmenti: number,
  estrudi: Estrudi,
  tieni: Tieni,
  avvisi: Set<CodiceAvviso>,
): { pezzi: Pezzo[]; altezza: number; sabbia: Manifold | null } {
  const raggioCavo = m.passacavo / 2;
  const raggioForo = raggioCavo + m.gioco / 2;
  // Cosa occupa il centro, dall'alto: incastro dello stelo, tubo, oppure tubetto e dado.
  let raggioCentro: number;
  let altezzaMinima: number;
  if (innesto && 'giunto' in innesto) {
    raggioCentro = innesto.giunto.raggioFemmina;
    altezzaMinima =
      1.5 * m.passacavo + m.incastro + 0.5 + (raggioCentro - raggioForo) + PARETE_MINIMA_MM;
  } else if (innesto) {
    raggioCentro = innesto.raggioTubo;
    altezzaMinima = 1.5 * m.passacavo + m.incastro + (raggioCentro - raggioForo) + PARETE_MINIMA_MM;
  } else {
    raggioCentro = m.incasso.diametro / 2;
    altezzaMinima = Math.max(m.incasso.profondita, 1.5 * m.passacavo) + 3;
  }
  if (lampada.base.zavorra === 'cavita_sabbia') {
    altezzaMinima = Math.max(altezzaMinima, m.parete + 5);
  }
  let altezza = lampada.base.altezzaMm;
  if (altezza < altezzaMinima) {
    altezza = Math.ceil(altezzaMinima);
    avvisi.add('base_alzata');
  }

  const contorno = contornoBase(wasm, lampada, segmenti, tieni);
  const daTogliere: Manifold[] = [];
  // Canale del cavo, dal centro al bordo.
  daTogliere.push(canaleCavo(wasm, m.passacavo, lampada.base.diametroMm, tieni));
  if (innesto && 'giunto' in innesto) {
    const cima = tieni(
      femmina(wasm, innesto.giunto, m, segmenti, tieni).translate([0, 0, altezza]),
    );
    const fondo = altezza - m.incastro - 0.5;
    daTogliere.push(cima, fondoACono(wasm, raggioCentro, raggioForo, fondo, segmenti, tieni));
    daTogliere.push(
      tieni(
        tieni(wasm.Manifold.cylinder(fondo + 1, raggioForo, raggioForo, segmenti)).translate([
          0, 0, -1,
        ]),
      ),
    );
  } else if (innesto) {
    const fondo = altezza - m.incastro;
    daTogliere.push(
      tieni(
        tieni(
          wasm.Manifold.cylinder(m.incastro + 1, raggioCentro, raggioCentro, segmenti),
        ).translate([0, 0, fondo]),
      ),
      fondoACono(wasm, raggioCentro, raggioForo, fondo, segmenti, tieni),
      tieni(
        tieni(wasm.Manifold.cylinder(fondo + 1, raggioForo, raggioForo, segmenti)).translate([
          0, 0, -1,
        ]),
      ),
    );
  } else {
    const r = m.raggioRaccordo;
    daTogliere.push(
      tieni(tieni(wasm.Manifold.cylinder(altezza + 2, r, r, segmenti)).translate([0, 0, -1])),
      tieni(
        tieni(
          wasm.Manifold.cylinder(m.incasso.profondita + 1, raggioCentro, raggioCentro, segmenti),
        ).translate([0, 0, -1]),
      ),
    );
  }

  const pezzi: Pezzo[] = [];
  let sabbia: Manifold | null = null;
  if (lampada.base.zavorra === 'cavita_sabbia') {
    // Cavità aperta sotto: lontana dal centro e dal canale del cavo, chiusa poi dal coperchio.
    const larghezzaCanale = m.passacavo + 2 * m.parete;
    const fascia = tieni(
      tieni(wasm.CrossSection.square([lampada.base.diametroMm, larghezzaCanale])).translate([
        0,
        -larghezzaCanale / 2,
      ]),
    );
    const centro = tieni(wasm.CrossSection.circle(raggioCentro + m.parete, segmenti));
    const interno = tieni(contorno.offset(-m.parete, 'Round', 2, segmenti));
    const pianta = tieni(tieni(interno.subtract(centro)).subtract(fascia));
    if (pianta.area() > 0) {
      const altezzaCavita = altezza - m.parete;
      daTogliere.push(
        tieni(tieni(wasm.Manifold.extrude(pianta, altezzaCavita + 1)).translate([0, 0, -1])),
      );
      const coperchio = tieni(
        wasm.Manifold.extrude(tieni(pianta.offset(-m.gioco, 'Round', 2, segmenti)), 2),
      );
      pezzi.push({ tipo: 'coperchio_zavorra', solido: coperchio, quote: [0], capovolta: false });
      // La sabbia riempie la cavità sopra il coperchio, fino al cielo della cavità.
      sabbia = tieni(tieni(wasm.Manifold.extrude(pianta, altezzaCavita - 2)).translate([0, 0, 2]));
    }
  }

  const pieno = estrudi(contorno, altezza, true);
  const solido = tieni(pieno.subtract(tieni(wasm.Manifold.union(daTogliere))));
  pezzi.unshift({ tipo: 'base', solido, quote: [0], capovolta: true });
  return { pezzi, altezza, sabbia };
}

/** Segmenti dello stelo stampato, dal basso: tutti uguali tranne l'ultimo, con il tubetto in cima. */
function stelo(
  wasm: ManifoldToplevel,
  lampada: ParametriLampada,
  m: MisureSupporto,
  g: MisureGiunto,
  quotaBase: number,
  segmenti: number,
  tieni: Tieni,
  altezzaStampaMm: number,
): Pezzo[] {
  const { altezzaSteloMm, diametroSteloMm } = lampada.piantana;
  const raggio = diametroSteloMm / 2;
  const raggioForo = m.passacavo / 2 + m.gioco / 2;
  // Ogni segmento, maschio compreso, deve stare in altezza nel volume di stampa.
  const massimo = altezzaStampaMm - m.incastro - 1;
  const numero = Math.max(1, Math.ceil(altezzaSteloMm / massimo));
  const lunghezza = altezzaSteloMm / numero;

  const crea = (alto: boolean) => {
    // Corpo con lo smusso a 45° in basso, dove si allarga dal maschio al diametro dello stelo.
    const smusso = raggio - g.raggioMaschio;
    const corpo = tieni(
      wasm.Manifold.revolve(
        [
          [
            [0, 0],
            [g.raggioMaschio, 0],
            [raggio, smusso],
            [raggio, lunghezza],
            [0, lunghezza],
          ],
        ],
        segmenti,
      ),
    );
    const daTogliere = [
      tieni(
        tieni(
          wasm.Manifold.cylinder(lunghezza + m.incastro + 2, raggioForo, raggioForo, segmenti),
        ).translate([0, 0, -m.incastro - 1]),
      ),
    ];
    if (alto) {
      const r = m.raggioRaccordo;
      daTogliere.push(
        tieni(tieni(wasm.Manifold.cylinder(16, r, r, segmenti)).translate([0, 0, lunghezza - 15])),
      );
    } else {
      daTogliere.push(tieni(femmina(wasm, g, m, segmenti, tieni).translate([0, 0, lunghezza])));
    }
    const pieno = tieni(corpo.add(maschio(wasm, g, m, segmenti, tieni)));
    return tieni(pieno.subtract(tieni(wasm.Manifold.union(daTogliere))));
  };

  const quote = Array.from({ length: numero }, (_, i) => quotaBase + i * lunghezza);
  const pezzi: Pezzo[] = [];
  if (numero > 1) {
    pezzi.push({
      tipo: 'segmento_stelo',
      solido: crea(false),
      quote: quote.slice(0, -1),
      capovolta: false,
    });
  }
  pezzi.push({
    tipo: 'segmento_stelo_alto',
    solido: crea(true),
    quote: quote.slice(-1),
    capovolta: false,
  });
  return pezzi;
}

/** Adattatore in cima al tubo commerciale: si infila sul tubo e regge il tubetto M10×1. */
function adattatoreTubo(
  wasm: ManifoldToplevel,
  m: MisureSupporto,
  raggioTubo: number,
  segmenti: number,
  tieni: Tieni,
): Manifold {
  const esterno = raggioTubo + PARETE_MINIMA_MM * 1.5;
  const altezza = INNESTO_TUBO_MM + CAPPELLO_TUBO_MM;
  const pieno = tieni(wasm.Manifold.cylinder(altezza, esterno, esterno, segmenti));
  const innesto = tieni(
    tieni(wasm.Manifold.cylinder(INNESTO_TUBO_MM + 1, raggioTubo, raggioTubo, segmenti)).translate([
      0, 0, -1,
    ]),
  );
  const r = m.raggioRaccordo;
  const foro = tieni(
    tieni(wasm.Manifold.cylinder(altezza + 2, r, r, segmenti)).translate([0, 0, -1]),
  );
  return tieni(pieno.subtract(tieni(innesto.add(foro))));
}

/** Zoccolo per la lampada da terra: segue il contorno del fondo del paralume. */
function zoccolo(
  wasm: ManifoldToplevel,
  lampada: ParametriLampada,
  paralume: ParametriParalume,
  m: MisureSupporto,
  impostazioni: ImpostazioniQualita,
  estrudi: Estrudi,
  tieni: Tieni,
  avvisi: Set<CodiceAvviso>,
): { pezzo: Pezzo; quotaParalume: number } {
  const esterna = superficieEsterna(paralume, REGISTRI, impostazioni, new Set());
  const fondo: [number, number][] = [];
  for (let j = 0; j < esterna.segmenti; j++) {
    const p = punto(esterna, 0, j);
    fondo.push([p.x, p.y]);
  }
  const contorno = tieni(new wasm.CrossSection([fondo]));
  const segmenti = impostazioni.segmenti;
  const altezzaMinima = m.passacavo * 1.5 + BORDO_ZOCCOLO_MM + PARETE_MINIMA_MM;
  let altezza = lampada.base.altezzaMm;
  if (altezza < altezzaMinima) {
    altezza = Math.ceil(altezzaMinima);
    avvisi.add('base_alzata');
  }
  const bordo = altezza - BORDO_ZOCCOLO_MM;
  const esterno = estrudi(
    tieni(contorno.offset(m.gioco + m.parete, 'Round', 2, segmenti)),
    altezza,
    false,
  );
  const sede = tieni(
    tieni(
      wasm.Manifold.extrude(
        tieni(contorno.offset(m.gioco, 'Round', 2, segmenti)),
        BORDO_ZOCCOLO_MM + 1,
      ),
    ).translate([0, 0, bordo]),
  );
  // Sotto il paralume: vuoto, il bordo del paralume poggia sull'anello rimasto.
  const vuoto = tieni(
    tieni(
      wasm.Manifold.extrude(
        tieni(contorno.offset(-paralume.parete.spessoreMm, 'Round', 2, segmenti)),
        altezza + 2,
      ),
    ).translate([0, 0, -1]),
  );
  const uscita = canaleCavo(
    wasm,
    m.passacavo,
    lampada.base.diametroMm + paralume.diametroMm,
    tieni,
  );
  const solido = tieni(esterno.subtract(tieni(wasm.Manifold.union([sede, vuoto, uscita]))));
  return { pezzo: { tipo: 'zoccolo', solido, quote: [0], capovolta: false }, quotaParalume: bordo };
}

/**
 * Inserto del kit LED e coperchio del vano del driver, montati contro l'anello d'appoggio del
 * paralume dal lato interno. Le quote sono rispetto al fondo del paralume. Niente parti se
 * l'anello non c'è (vase mode, modello importato, kit mancante o che non entra: l'avviso lo dà
 * il paralume).
 */
function partiModulo(
  wasm: ManifoldToplevel,
  paralume: ParametriParalume,
  modulo: ModuloLed | null,
  impostazioni: ImpostazioniQualita,
  tieni: Tieni,
  avvisi: Set<CodiceAvviso>,
): Pezzo[] {
  const { attacco } = paralume;
  if (attacco.tipo !== 'MODULO_LED' || !attacco.integrato) return [];
  if (paralume.parete.modalita === 'vase_mode' || paralume.modello) return [];
  const esterna = superficieEsterna(paralume, REGISTRI, impostazioni, new Set());
  const piano = pianoCrociera(paralume, esterna, new Set(), modulo);
  const m = piano?.inserto;
  if (!piano || !m) return [];
  if (raggioVano(m) > m.raggioTasca) avvisi.add('vano_driver_non_entra');

  // L'inserto tocca l'anello con la faccia che sta da quel lato.
  const zInserto = quotaInserto(piano.posizione, piano.spessoreMm, paralume.altezzaMm, m);
  // Luce verso il basso: si monta capovolto rispetto al verso di stampa (retro sul piatto).
  const capovolta = m.luce === 'basso';
  const monta = (solido: Manifold, altezza: number) =>
    capovolta ? tieni(tieni(solido.rotate([180, 0, 0])).translate([0, 0, altezza])) : solido;

  const pezzi: Pezzo[] = [
    {
      tipo: 'inserto_modulo',
      solido: monta(solidoInserto(wasm, m, impostazioni.segmenti, tieni), m.altezza),
      quote: [zInserto],
      capovolta,
    },
  ];
  const coperchio = solidoCoperchioDriver(wasm, m, tieni);
  if (coperchio) {
    // Sul retro dell'inserto: sotto con la luce in alto, sopra con la luce in basso.
    const h = altezzaCoperchio(m);
    const zCoperchio = capovolta ? zInserto + m.altezza : zInserto - h;
    // Con la luce verso l'interno il retro guarda fuori: il coperchio passa dal foro dell'anello
    // ed esce dal paralume (su tavolo, terra o piantana può toccare la base).
    if (zCoperchio < 0 || zCoperchio + h > paralume.altezzaMm) avvisi.add('coperchio_sporge');
    pezzi.push({
      tipo: 'coperchio_driver',
      solido: monta(coperchio, h),
      quote: [zCoperchio],
      capovolta,
    });
  }
  return pezzi;
}

/**
 * Diffusore incastrato nella guida dell'attacco, nel verso in cui è montato; quota rispetto al
 * fondo del paralume. Niente parte se la guida non c'è (l'avviso lo dà il paralume).
 */
function parteDiffusore(
  wasm: ManifoldToplevel,
  paralume: ParametriParalume,
  modulo: ModuloLed | null,
  impostazioni: ImpostazioniQualita,
  stampa: ProfiloStampa,
  tieni: Tieni,
  avvisi: Set<CodiceAvviso>,
): Pezzo[] {
  if (!paralume.diffusore.attivo) return [];
  if (paralume.parete.modalita === 'vase_mode' || paralume.modello) return [];
  const esterna = superficieEsterna(paralume, REGISTRI, impostazioni, new Set());
  const guida = pianoCrociera(paralume, esterna, new Set(), modulo)?.guida;
  if (!guida) return [];
  const m = guida.misure;
  avvisiStampaDiffusore(m, stampa, avvisi);
  const solido = solidoDiffusore(wasm, m, impostazioni.segmenti, tieni);
  const disco = m.chiusura === 'disco';
  if (paralume.attacco.posizione === 'basso') {
    // Il disco piatto si stampa sul piatto, il resto con il bordo sul piatto.
    return [{ tipo: 'diffusore', solido, quote: [guida.bordo], capovolta: disco }];
  }
  // Attacco in alto: il diffusore pende dalla guida, con la chiusura in basso.
  const appeso = tieni(tieni(solido.rotate([180, 0, 0])).translate([0, 0, m.altezza]));
  return [
    {
      tipo: 'diffusore',
      solido: appeso,
      quote: [paralume.altezzaMm - guida.bordo - m.altezza],
      capovolta: !disco,
    },
  ];
}

export function generaSupporto(
  wasm: ManifoldToplevel,
  lampada: ParametriLampada,
  paralume: ParametriParalume,
  qualita: Qualita | ImpostazioniQualita = 'anteprima',
  stampa: ProfiloStampa = PROFILO_PREDEFINITO,
  modulo: ModuloLed | null = null,
  texture: TextureRisolta | null = null,
): RisultatoSupporto {
  const inizio = performance.now();
  const impostazioni = typeof qualita === 'string' ? QUALITA[qualita] : qualita;
  const segmenti = impostazioni.segmenti;
  const avvisi = new Set<CodiceAvviso>();
  const m = misureSupporto(lampada);
  const oggetti: { delete(): void }[] = [];
  const tieni: Tieni = (o) => {
    oggetti.push(o);
    return o;
  };
  let applicata: TextureApplicata | null = null;
  const estrudi: Estrudi = (contorno, altezza, capovolta) => {
    if (!texture) return tieni(wasm.Manifold.extrude(contorno, altezza));
    const esito = estrudiConTexture(wasm, contorno, altezza, {
      texture,
      impostazioni: lampada.base.texture,
      capovolta,
      // Stesse misure di canaleCavo, punta del cielo compresa.
      uscitaCavo: { semilarghezzaMm: m.passacavo / 2, altezzaMm: 1.5 * m.passacavo },
      passo: impostazioni.texture ?? PASSO_TEXTURE.anteprima,
      passoStampa: PASSO_TEXTURE.stampa,
    });
    applicata = esito.applicata;
    if (esito.pocoDefinita) avvisi.add('texture_poco_definita');
    return tieni(esito.solido);
  };

  try {
    let pezzi: Pezzo[] = [];
    let quotaParalume = 0;
    let lunghezzaTubo: number | null = null;
    let sabbia: Manifold | null = null;

    if (lampada.tipo === 'terra') {
      const z = zoccolo(wasm, lampada, paralume, m, impostazioni, estrudi, tieni, avvisi);
      pezzi = [z.pezzo];
      quotaParalume = z.quotaParalume;
    } else if (lampada.tipo === 'tavolo') {
      const b = base(wasm, lampada, m, null, segmenti, estrudi, tieni, avvisi);
      pezzi = b.pezzi;
      sabbia = b.sabbia;
      quotaParalume = b.altezza;
    } else if (lampada.tipo === 'piantana') {
      const { stelo: tipoStelo, diametroSteloMm, altezzaSteloMm } = lampada.piantana;
      const raggioStelo = diametroSteloMm / 2;
      if (tipoStelo === 'tubo_commerciale') {
        const raggioTubo = raggioStelo + m.gioco;
        const b = base(wasm, lampada, m, { raggioTubo }, segmenti, estrudi, tieni, avvisi);
        sabbia = b.sabbia;
        pezzi = [
          ...b.pezzi,
          {
            tipo: 'adattatore_tubo',
            solido: adattatoreTubo(wasm, m, raggioTubo, segmenti, tieni),
            quote: [b.altezza + altezzaSteloMm - INNESTO_TUBO_MM - CAPPELLO_TUBO_MM],
            capovolta: true,
          },
        ];
        quotaParalume = b.altezza + altezzaSteloMm;
        lunghezzaTubo = altezzaSteloMm - CAPPELLO_TUBO_MM + m.incastro;
      } else {
        const tipoGiunto = tipoStelo === 'segmenti_filetto' ? 'filetto' : 'baionetta';
        const g = misureGiunto(tipoGiunto, raggioStelo, m.passacavo / 2 + m.gioco / 2, m);
        if (!g) avvisi.add('stelo_troppo_sottile');
        const b = base(
          wasm,
          lampada,
          m,
          g ? { giunto: g } : null,
          segmenti,
          estrudi,
          tieni,
          avvisi,
        );
        pezzi = b.pezzi;
        sabbia = b.sabbia;
        if (g)
          pezzi.push(...stelo(wasm, lampada, m, g, b.altezza, segmenti, tieni, stampa.volumeMm.z));
        quotaParalume = b.altezza + altezzaSteloMm;
      }
    } else {
      quotaParalume = lampada.sospensione.lunghezzaCavoMm;
    }
    const accessori = [
      ...partiModulo(wasm, paralume, modulo, impostazioni, tieni, avvisi),
      ...parteDiffusore(wasm, paralume, modulo, impostazioni, stampa, tieni, avvisi),
    ];
    for (const pezzo of accessori) {
      pezzi.push({ ...pezzo, quote: pezzo.quote.map((z) => quotaParalume + z) });
    }

    const parti: ParteSupporto[] = pezzi.map(({ tipo, solido, quote, capovolta }) => {
      const mesh = solido.getMesh();
      const finale = {
        posizioni: Float32Array.from(mesh.vertProperties),
        indici: Uint32Array.from(mesh.triVerts),
      };
      const analisi = analizzaStampa(finale, capovolta, stampa);
      if (!analisi.entraNelPiatto) avvisi.add('non_entra_nel_piatto');
      if (analisi.areaSbalziMm2 > AREA_SBALZI_TOLLERATA_MM2) avvisi.add('sbalzi');
      return {
        tipo,
        ...finale,
        quoteMontaggioMm: quote,
        capovolta,
        volumeMm3: solido.volume(),
        baricentroMm: proprietaSolido(finale.posizioni, finale.indici).baricentroMm,
        genus: solido.genus(),
        stampa: analisi,
      };
    });
    let zavorra: RisultatoSupporto['zavorra'] = null;
    if (sabbia) {
      const mesh = sabbia.getMesh();
      const { baricentroMm }: { baricentroMm: Punto3 } = proprietaSolido(
        mesh.vertProperties,
        mesh.triVerts,
      );
      zavorra = { volumeMm3: sabbia.volume(), baricentroMm };
    }
    return {
      parti,
      quotaParalumeMm: quotaParalume,
      lunghezzaTuboMm: lunghezzaTubo,
      improntaMm: improntaAppoggio(parti),
      zavorra,
      texture: applicata,
      avvisi: [...avvisi],
      tempoMs: performance.now() - inizio,
    };
  } finally {
    for (const o of oggetti) o.delete();
  }
}
