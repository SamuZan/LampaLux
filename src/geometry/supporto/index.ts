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
import {
  contornoPulito,
  contornoStandard,
  corpoDritto,
  corpoPersonalizzato,
  type Corpo,
  type SolidoConTexture,
} from './corpo.ts';
import { femmina, maschio, type MisureGiunto } from './giunti.ts';
import { sedeParalume, vuotiInnesto } from './innesto.ts';
import { canaleCavo, vanoSabbia, vuotoSottoParalume } from './interno.ts';
import {
  BORDO_ZOCCOLO_MM,
  CAPPELLO_TUBO_MM,
  INNESTO_TUBO_MM,
  misureSupporto,
  PARETE_MINIMA_MM,
  type MisureSupporto,
} from './parametri.ts';
import {
  altezzaCanaleMm,
  altezzaEffettivaMm,
  baseConDiametro,
  correggiBase,
  direzioneUscita,
  innestoBase,
  postoVano,
  raggioCentro,
  type Innesto,
  type PostoVano,
} from './regoleBase.ts';
import { RIENTRO_COPERCHIO_MM } from './postoVano.ts';
import type { Tieni } from './tieni.ts';
import { vanoPowerBank, type VanoPowerBank } from './vanoPowerBank.ts';

/**
 * Parti della lampada oltre al paralume (compito 2.6b), in millimetri con z verso l'alto e
 * ognuna con la propria origine; `quoteMontaggioMm` dice dove va nella lampada montata.
 *
 * - **terra**: zoccolo ad anello sotto il paralume, con il bordo in cui il paralume si appoggia e
 *   l'uscita del cavo. Sotto la crociera resta lo spazio per il dado del tubetto e il cavo.
 * - **tavolo**: base con il foro per il tubetto M10×1, l'incasso per il dado e il canale del cavo
 *   sotto; il paralume appoggia sulla base.
 * - con il power bank, al posto del canale c'è il suo vano con la finestra di ricarica, chiuso sotto da
 *   `coperchio_batteria` (postoVano.ts, vanoPowerBank.ts).
 * - con la lampadina ricaricabile (`conCavo` false) il canale e l'uscita del cavo non ci sono; foro,
 *   tubetto e dado restano, perché reggono il portalampada.
 * - **piantana**: base con l'incastro, stelo a segmenti (filetto o baionetta) cavo per il cavo, con
 *   in cima il foro per il tubetto; oppure tubo commerciale con un adattatore in cima.
 * - **sospensione**: nessuna parte (il rosone non è previsto).
 * - con il kit LED piatto (`MODULO_LED`), per ogni tipo: `inserto_modulo` e, con il driver
 *   esterno, `coperchio_driver` (src/geometry/attaccoModulo.ts).
 * - con il diffusore attivo e la guida possibile, per ogni tipo: `diffusore`
 *   (src/geometry/diffusore.ts).
 *
 * Base e zoccolo sono fatti di tre cose separate: **corpo** (corpo.ts: contorno estruso, oppure
 * pianta × fianco disegnati dall'utente), **innesto** in cima (innesto.ts) e **interno**
 * (interno.ts: canale del cavo, sabbia, vuoto sotto il paralume). Le linee guida sono in
 * regoleBase.ts.
 *
 * La base standard si stampa capovolta: canale del cavo, incasso del dado e cavità della zavorra restano
 * aperti verso l'alto, senza ponti. I fori che finiscono dentro la base hanno il fondo a cono
 * (45°), che capovolto è un tetto stampabile.
 */

interface Pezzo {
  tipo: TipoParte;
  solido: Manifold;
  quote: number[];
  capovolta: boolean;
}

/** Corpo della base, personalizzato o standard, con l’eventuale texture sul fianco. */
type CreaCorpo = () => Corpo;

/**
 * Base da tavolo o da piantana, con in cima l'innesto (null = tubetto M10×1 e dado).
 */
function base(
  wasm: ManifoldToplevel,
  lampada: ParametriLampada,
  m: MisureSupporto,
  innesto: Innesto,
  segmenti: number,
  creaCorpo: CreaCorpo,
  posto: PostoVano | null,
  tieni: Tieni,
  senzaSabbia: () => void,
): { pezzi: Pezzo[]; altezza: number; sabbia: Manifold | null; powerBank: VanoPowerBank | null } {
  const { diametroMm, zavorra } = lampada.base;
  const uscitaDeg = uscitaCavo(lampada);
  const corpo = creaCorpo();
  const altezza = corpo.altezzaMm;
  const powerBank = posto && creaVano(wasm, lampada, posto, corpo, segmenti, tieni);
  const daTogliere = [
    ...(uscitaDeg === null ? [] : [canaleCavo(wasm, m.passacavo, diametroMm, uscitaDeg, tieni)]),
    ...vuotiInnesto(
      wasm,
      innesto,
      m,
      altezza,
      corpo.verso,
      segmenti,
      tieni,
      posto?.posizione === 'sotto' ? posto.misure.cima : 0,
    ),
  ];
  const pezzi: Pezzo[] = [];
  if (powerBank) {
    daTogliere.push(powerBank.daTogliere);
    pezzi.push(coperchioBatteria(powerBank));
  }
  let sabbia: Manifold | null = null;
  if (zavorra === 'cavita_sabbia') {
    const zone = {
      centroMm: raggioCentro(innesto, m),
      uscitaDeg,
      diametroMm,
      powerBank: powerBank?.impronta ?? null,
    };
    const vano = vanoSabbia(wasm, corpo, m, zone, segmenti, tieni);
    if (vano) {
      daTogliere.push(vano.vuoto);
      pezzi.push({
        tipo: 'coperchio_zavorra',
        solido: vano.coperchio,
        quote: [0],
        capovolta: false,
      });
      sabbia = vano.sabbia;
    } else senzaSabbia();
  }
  const solido = tieni(corpo.solido().subtract(tieni(wasm.Manifold.union(daTogliere))));
  pezzi.unshift({ tipo: 'base', solido, quote: [0], capovolta: corpo.verso === 'capovolta' });
  return { pezzi, altezza, sabbia, powerBank };
}

const creaVano = (
  wasm: ManifoldToplevel,
  lampada: ParametriLampada,
  posto: PostoVano,
  { altezzaMm, verso }: Corpo,
  segmenti: number,
  tieni: Tieni,
): VanoPowerBank =>
  vanoPowerBank(
    wasm,
    posto,
    { altezzaMm, verso, uscitaDeg: direzioneUscita(lampada) },
    segmenti,
    tieni,
  );

const coperchioBatteria = ({ coperchio }: VanoPowerBank): Pezzo => ({
  tipo: 'coperchio_batteria',
  solido: coperchio,
  quote: [RIENTRO_COPERCHIO_MM],
  capovolta: false,
});

/**
 * Direzione da cui esce il cavo di rete, in gradi antiorari visti dall'alto; null se nella base il suo
 * canale non c'è.
 */
const uscitaCavo = (lampada: ParametriLampada): number | null =>
  lampada.alimentazione.tipo === 'filo' ? direzioneUscita(lampada) : null;

/** Margine liscio attorno alla finestra di ricarica. */
const BORDO_FINESTRA_MM = 2;

/** Tratto del fianco che la texture lascia liscio per la finestra di ricarica; null senza. */
function zonaFinestra(
  lampada: ParametriLampada,
  posto: PostoVano | null,
  verso: Corpo['verso'],
): { gradi: number; semilarghezzaMm: number; altezzaMm: number } | null {
  if (!posto) return null;
  const { cima, finestra } = posto.misure;
  return {
    gradi: direzioneUscita(lampada),
    semilarghezzaMm: finestra / 2 + BORDO_FINESTRA_MM,
    // Stampata diritta, la finestra sale a punta.
    altezzaMm: cima + BORDO_FINESTRA_MM + (verso === 'diritta' ? finestra / 2 : 0),
  };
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

/** Contorno del fondo del paralume, in mm: lo segue lo zoccolo e lo usano le regole della base. */
export function fondoParalume(
  paralume: ParametriParalume,
  impostazioni: ImpostazioniQualita = QUALITA.anteprima,
): [number, number][] {
  const esterna = superficieEsterna(paralume, REGISTRI, impostazioni, new Set());
  return Array.from({ length: esterna.segmenti }, (_, j) => {
    const p = punto(esterna, 0, j);
    return [p.x, p.y];
  });
}

/** Parte sotto il paralume della lampada da terra: zoccolo ad anello, o corpo personalizzato. */
function zoccolo(
  wasm: ManifoldToplevel,
  lampada: ParametriLampada,
  paralume: ParametriParalume,
  contorno: CrossSection,
  m: MisureSupporto,
  segmenti: number,
  creaCorpo: CreaCorpo,
  posto: PostoVano | null,
  tieni: Tieni,
): { pezzi: Pezzo[]; quotaParalume: number; powerBank: VanoPowerBank | null } {
  const corpo = creaCorpo();
  const pieno = corpo.solido();
  const altezza = corpo.altezzaMm;
  let sede = tieni(contorno.offset(m.gioco, 'Round', 2, segmenti));
  let vuoto = tieni(contorno.offset(-paralume.parete.spessoreMm, 'Round', 2, segmenti));
  if (lampada.base.modo === 'personalizzata') {
    // Il fianco può stringersi sotto il paralume (quello standard no: il vuoto ci sta sempre).
    const limite = tieni(corpo.contornoTra(0, altezza).offset(-m.parete, 'Round', 2, segmenti));
    vuoto = contornoPulito(wasm, tieni(vuoto.intersect(limite)), tieni);
    sede = contornoPulito(wasm, sede, tieni);
  }
  const lunghezza = lampada.base.diametroMm + paralume.diametroMm;
  const uscitaDeg = uscitaCavo(lampada);
  const powerBank = posto && creaVano(wasm, lampada, posto, corpo, segmenti, tieni);
  const daTogliere = [
    sedeParalume(wasm, sede, altezza, tieni),
    vuotoSottoParalume(wasm, vuoto, altezza, tieni, posto?.misure.cima),
    ...(uscitaDeg === null ? [] : [canaleCavo(wasm, m.passacavo, lunghezza, uscitaDeg, tieni)]),
    ...(powerBank ? [powerBank.daTogliere] : []),
  ];
  const solido = tieni(pieno.subtract(tieni(wasm.Manifold.union(daTogliere))));
  return {
    pezzi: [
      { tipo: 'zoccolo', solido, quote: [0], capovolta: corpo.verso === 'capovolta' },
      ...(powerBank ? [coperchioBatteria(powerBank)] : []),
    ],
    quotaParalume: altezza - BORDO_ZOCCOLO_MM,
    powerBank,
  };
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
  scelta: ParametriLampada,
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
  // La base personalizzata si costruisce già dentro le linee guida; quella standard come è scelta.
  const personalizzata = scelta.base.modo === 'personalizzata' && scelta.tipo !== 'sospensione';
  const fondo = scelta.tipo === 'terra' ? fondoParalume(paralume, impostazioni) : null;
  const lampada = personalizzata
    ? correggiBase(scelta, {
        stampa,
        fondoParalume: fondo,
        stabilita: null,
        batteria: null,
        luce: null,
      })
    : scelta;
  const m = misureSupporto(lampada);
  const altezzaBase = altezzaEffettivaMm(lampada, m);
  if (lampada.tipo !== 'sospensione' && altezzaBase > scelta.base.altezzaMm)
    avvisi.add('base_alzata');
  const posto = postoVano(lampada, fondo, m);
  if (!posto && lampada.tipo !== 'sospensione' && lampada.alimentazione.tipo === 'power_bank')
    avvisi.add('power_bank_non_entra');
  const oggetti: { delete(): void }[] = [];
  const tieni: Tieni = (o) => {
    oggetti.push(o);
    return o;
  };
  const senzaSabbia = () => avvisi.add('sabbia_non_entra');
  let applicata: TextureApplicata | null = null;
  const uscitaDeg = uscitaCavo(lampada);
  /** Corpo con la texture sul fianco, prima di ogni sottrazione; null = nessuna texture. */
  const conTexture: SolidoConTexture = (contorno, fianco, verso) => {
    if (!texture) return null;
    const esito = estrudiConTexture(wasm, contorno, {
      texture,
      impostazioni: lampada.base.texture,
      fianco,
      capovolta: verso === 'capovolta',
      // Stesse misure di canaleCavo, punta del cielo compresa.
      uscitaCavo:
        uscitaDeg === null
          ? zonaFinestra(lampada, posto, verso)
          : {
              gradi: uscitaDeg,
              semilarghezzaMm: m.passacavo / 2,
              altezzaMm: altezzaCanaleMm(lampada, m),
            },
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
    let powerBank: VanoPowerBank | null = null;
    const contornoFondo = fondo && tieni(new wasm.CrossSection([fondo]));
    const creaCorpo: CreaCorpo = () => {
      if (personalizzata)
        return corpoPersonalizzato(
          wasm,
          lampada,
          contornoFondo,
          m,
          impostazioni,
          conTexture,
          tieni,
        );
      const contorno = contornoFondo
        ? tieni(contornoFondo.offset(m.gioco + m.parete, 'Round', 2, segmenti))
        : contornoStandard(wasm, lampada.base, segmenti, tieni);
      const verso = contornoFondo ? 'diritta' : 'capovolta';
      const dritto = {
        punti: [
          { z: 0, k: 1 },
          { z: altezzaBase, k: 1 },
        ],
        spigoli: false,
      };
      const solido = () =>
        conTexture(contorno, dritto, verso) ?? tieni(wasm.Manifold.extrude(contorno, altezzaBase));
      return corpoDritto(contorno, solido, altezzaBase, verso);
    };

    if (contornoFondo) {
      const z = zoccolo(
        wasm,
        lampada,
        paralume,
        contornoFondo,
        m,
        segmenti,
        creaCorpo,
        posto,
        tieni,
      );
      pezzi = z.pezzi;
      powerBank = z.powerBank;
      quotaParalume = z.quotaParalume;
    } else if (lampada.tipo === 'tavolo') {
      const b = base(wasm, lampada, m, null, segmenti, creaCorpo, posto, tieni, senzaSabbia);
      pezzi = b.pezzi;
      powerBank = b.powerBank;
      sabbia = b.sabbia;
      quotaParalume = b.altezza;
    } else if (lampada.tipo === 'piantana') {
      const { altezzaSteloMm } = lampada.piantana;
      const innesto = innestoBase(lampada, m);
      if (innesto && 'raggioTubo' in innesto) {
        const { raggioTubo } = innesto;
        const b = base(wasm, lampada, m, innesto, segmenti, creaCorpo, posto, tieni, senzaSabbia);
        sabbia = b.sabbia;
        powerBank = b.powerBank;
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
        if (!innesto) avvisi.add('stelo_troppo_sottile');
        const b = base(wasm, lampada, m, innesto, segmenti, creaCorpo, posto, tieni, senzaSabbia);
        pezzi = b.pezzi;
        powerBank = b.powerBank;
        sabbia = b.sabbia;
        if (innesto) {
          const { giunto } = innesto;
          pezzi.push(
            ...stelo(wasm, lampada, m, giunto, b.altezza, segmenti, tieni, stampa.volumeMm.z),
          );
        }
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
      diametroBaseMm: baseConDiametro(lampada) ? lampada.base.diametroMm : null,
      lunghezzaTuboMm: lunghezzaTubo,
      improntaMm: improntaAppoggio(parti),
      zavorra,
      powerBank: powerBank && { baricentroMm: powerBank.baricentroMm },
      texture: applicata,
      avvisi: [...avvisi],
      tempoMs: performance.now() - inizio,
    };
  } finally {
    for (const o of oggetti) o.delete();
  }
}
