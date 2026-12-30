import { SBALZO_MASSIMO_GRADI, type ProfiloStampa } from '../../data/stampante.ts';
import type { Alimentazione, BasePersonalizzata } from '../../store/schema.ts';
import { risolviParametri } from '../parametri.ts';
import { pendenzeEstreme, puntiOrdinati, raggioSpline } from '../profili/spline.ts';
import { SEZIONI } from '../sezioni/index.ts';
import { livelloStabilita, SOGLIA_ATTENZIONE_GRADI, type Punto2 } from '../stabilita.ts';
import { ingombroMigliore } from '../stampabilita.ts';
import { LIMITI_TEXTURE } from '../texture/rilievo.ts';
import type { ParametriLampada, PuntoControllo } from '../tipi.ts';
import { FONDO_MM, misureGiunto, type MisureGiunto } from './giunti.ts';
import {
  BORDO_ZOCCOLO_MM,
  misureSupporto,
  PARETE_MINIMA_MM,
  type MisureSupporto,
} from './parametri.ts';
import {
  ingombroVano,
  misureVano,
  posizioneVano,
  type MisureVano,
  type Vincolo,
} from './postoVano.ts';

/**
 * Linee guida della base (compito 14.1): l'unico elenco, per geometria, interfaccia e test.
 * Funzioni pure, senza React e senza manifold. Spiegazione in docs/architettura.md, «Regole della
 * base».
 *
 * - `corretta`: il valore è fuori dal limite e la geometria deve riportarlo dentro.
 * - `attenzione`: decide l'utente; la `correzione`, se c'è, è solo una proposta.
 *
 * Le correzioni del fianco possono solo **allargarlo**: così non assottigliano una parete, non
 * tolgono appoggio a terra e una regola non disfa il lavoro di un'altra.
 */

export const REGOLE_BASE = [
  'altezza',
  'pareti',
  'piano',
  'sbalzi',
  'cavo',
  'sabbia',
  'piatto',
  'stabilita',
  'batteria',
  'luce',
] as const;
export type IdRegolaBase = (typeof REGOLE_BASE)[number];

/** Le regole con esito `corretta`: le applica `correggiBase`. Le altre danno solo un'attenzione. */
const REGOLE_AUTOMATICHE: readonly IdRegolaBase[] = [
  'altezza',
  'pareti',
  'piano',
  'sbalzi',
  'cavo',
  'sabbia',
];

/** Da passare a `aggiornaSezione('lampada', correzione)`: gli oggetti annidati sono interi. */
export type CorrezioneBase = Partial<ParametriLampada>;

export interface EsitoRegola {
  id: IdRegolaBase;
  esito: 'ok' | 'corretta' | 'attenzione';
  /** In mm, gradi o, per `luce`, tipo di alimentazione; null se non c'è niente da misurare. */
  valore: number | Alimentazione['tipo'] | null;
  limite: number | Alimentazione['tipo'] | null;
  correzione: CorrezioneBase | null;
}

/** Ciò che le regole non possono ricavare dalla lampada; null = non (ancora) calcolato. */
export interface ContestoBase {
  stampa: ProfiloStampa;
  /** Contorno del fondo del paralume (`fondoParalume`): serve solo alla lampada da terra. */
  fondoParalume: readonly Punto2[] | null;
  /** Da `calcolaStabilita` (src/steps/stabilitaProgetto.ts). */
  stabilita: { angoloGradi: number; diametroMinimoMm?: number | null | undefined } | null;
  /**
   * Lampadina ricaricabile: apertura per la mano, misurata e necessaria. Con il power bank non
   * serve: il posto per il vano lo calcola la regola (`postoVano`).
   */
  batteria: { valoreMm: number; limiteMm: number; diametroMinimoMm?: number | null } | null;
  /**
   * false se la geometria non ha trovato posto per la cavità della sabbia (avviso `sabbia_non_entra`).
   * Senza, la regola fa una stima sul punto più lontano dal centro, larga con le piante a punte.
   */
  sabbiaFatta?: boolean;
  /** Alimentazioni con cui la luce scelta funziona, dalla preferita. */
  luce: { alimentazioni: readonly Alimentazione['tipo'][] } | null;
}

const TOLLERANZA = 1e-6;

// ── Innesto e altezza minima ────────────────────────────────────────────────

/** Cosa regge la base in cima: stelo stampato, tubo commerciale, oppure (null) tubetto e dado. */
export type Innesto = { giunto: MisureGiunto } | { raggioTubo: number } | null;

const raggioForoCavo = (m: MisureSupporto) => m.passacavo / 2 + m.gioco / 2;

/** Innesto della piantana; null anche se lo stelo è troppo sottile per l'incastro. */
export function innestoBase(lampada: ParametriLampada, m: MisureSupporto): Innesto {
  if (lampada.tipo !== 'piantana') return null;
  const { stelo, diametroSteloMm } = lampada.piantana;
  const raggio = diametroSteloMm / 2;
  if (stelo === 'tubo_commerciale') return { raggioTubo: raggio + m.gioco };
  const tipo = stelo === 'segmenti_filetto' ? 'filetto' : 'baionetta';
  const giunto = misureGiunto(tipo, raggio, raggioForoCavo(m), m);
  return giunto && { giunto };
}

/** Raggio di ciò che occupa il centro: incastro dello stelo, tubo, oppure incasso del dado. */
export function raggioCentro(innesto: Innesto, m: MisureSupporto): number {
  if (!innesto) return m.incasso.diametro / 2;
  return 'giunto' in innesto ? innesto.giunto.raggioFemmina : innesto.raggioTubo;
}

/** La sabbia sta solo nelle basi: lo zoccolo della lampada da terra è un anello. */
const conSabbia = (l: ParametriLampada) =>
  l.base.zavorra === 'cavita_sabbia' && (l.tipo === 'tavolo' || l.tipo === 'piantana');

/** true se sotto c'è un vano largo (sabbia o power bank): la base si stampa solo capovolta. */
export const conCavita = (l: ParametriLampada) =>
  conSabbia(l) || l.alimentazione.tipo === 'power_bank';

/**
 * false solo con la lampadina ricaricabile: niente canale né uscita nel fianco. Il power bank ha
 * ancora un cavo, verso la luce.
 */
export const conCavo = (l: ParametriLampada) => l.alimentazione.tipo !== 'lampadina_ricaricabile';

/**
 * Altezza del canale del cavo di rete, punta del cielo compresa (interno.ts); 0 se non c'è. Il
 * cavetto del power bank ha il suo passaggio (vanoPowerBank.ts).
 */
export const altezzaCanaleMm = (l: ParametriLampada, m: MisureSupporto) =>
  l.alimentazione.tipo === 'filo' ? 1.5 * m.passacavo : 0;

/**
 * Quota del soffitto dell'incasso del dado. Se la base si stampa diritta il soffitto è un cono a 45°
 * che stringe fino al foro del tubetto; capovolta è piatto.
 */
export const cimaIncassoMm = (m: MisureSupporto, verso: VersoStampa) =>
  m.incasso.profondita +
  (verso === 'diritta' ? Math.max(0, m.incasso.diametro / 2 - m.raggioRaccordo) : 0);

/** Pieno che resta sopra l'incasso del dado e il canale: lì si avvita il tubetto. */
const PIENO_SOPRA_DADO_MM = 3;

/**
 * Altezza minima di base o zoccolo: innesto, canale del cavo, sabbia e power bank. Un power bank che non
 * entra in pianta non conta: il vano non si fa.
 */
export function altezzaMinimaMm(
  lampada: ParametriLampada,
  m: MisureSupporto = misureSupporto(lampada),
): number {
  const vano = misureVano(lampada, m);
  if (!vano) return minimaCon(lampada, m, null);
  // Nella lampada da terra il vano sta sotto il paralume: l'altezza non dipende dalla pianta.
  if (lampada.tipo === 'terra') return minimaCon(lampada, m, { posizione: 'sotto', vano });
  const posto = postoVano(lampada, null, m);
  return minimaCon(lampada, m, posto && { posizione: posto.posizione, vano });
}

function minimaCon(
  lampada: ParametriLampada,
  m: MisureSupporto,
  conVano: { posizione: PosizioneVano; vano: MisureVano } | null,
): number {
  const sottoInnesto = conVano?.posizione === 'sotto' ? conVano.vano : null;
  let canale = altezzaCanaleMm(lampada, m);
  if (sottoInnesto) canale = sottoInnesto.cima + sottoInnesto.cavetto;
  else if (conVano) canale = conVano.vano.spina.altezza;
  let minima: number;
  if (lampada.tipo === 'terra') {
    // Senza canale resta comunque lo spazio per il dado sotto la crociera.
    minima = sottoInnesto
      ? sottoInnesto.cima + m.incasso.profondita + BORDO_ZOCCOLO_MM
      : (canale || m.incasso.profondita) + BORDO_ZOCCOLO_MM + PARETE_MINIMA_MM;
  } else {
    const innesto = innestoBase(lampada, m);
    const cono = raggioCentro(innesto, m) - raggioForoCavo(m);
    if (innesto && 'giunto' in innesto)
      minima = canale + m.incastro + FONDO_MM + cono + PARETE_MINIMA_MM;
    else if (innesto) minima = canale + m.incastro + cono + PARETE_MINIMA_MM;
    else minima = altezzaConDado(m, 'capovolta', canale, sottoInnesto?.cima);
    if (conSabbia(lampada)) minima = Math.max(minima, m.parete + 5);
  }
  if (conVano?.posizione === 'accanto')
    minima = Math.max(minima, conVano.vano.cima + conVano.vano.soffitto);
  // Con il dado, una base che si può stampare solo diritta ha bisogno anche del soffitto a cono.
  if (lampada.base.modo === 'personalizzata' && conDado(lampada, m)) {
    const altezzaMm = Math.max(lampada.base.altezzaMm, Math.ceil(minima));
    const { fianco } = lampada.base.personalizzata;
    const raggioMm = lampada.base.diametroMm / 2;
    if (versoDiStampa(fianco, altezzaMm, raggioMm, versiPossibili(lampada)) === 'diritta')
      minima = Math.max(minima, altezzaConDado(m, 'diritta', canale));
  }
  return minima;
}

/** `fondoMm` = quota da cui parte l'incasso: sopra il vano del power bank, se sta sotto. */
const altezzaConDado = (m: MisureSupporto, verso: VersoStampa, canaleMm: number, fondoMm = 0) =>
  Math.max(fondoMm + cimaIncassoMm(m, verso), canaleMm) + PIENO_SOPRA_DADO_MM;

/** true se in cima ci sono tubetto e dado (tavolo, o piantana con lo stelo troppo sottile). */
const conDado = (lampada: ParametriLampada, m: MisureSupporto) =>
  lampada.tipo !== 'terra' && !innestoBase(lampada, m);

/** Altezza usata dalla geometria: quella scelta, o la minima arrotondata per eccesso al mm. */
export function altezzaEffettivaMm(lampada: ParametriLampada, m?: MisureSupporto): number {
  const minima = altezzaMinimaMm(lampada, m);
  const { altezzaMm } = lampada.base;
  return altezzaMm < minima ? Math.ceil(minima) : altezzaMm;
}

// ── Fianco e verso di stampa ────────────────────────────────────────────────

export type Fianco = BasePersonalizzata['fianco'];
export type VersoStampa = 'diritta' | 'capovolta';

const FIANCO_DRITTO: Fianco = {
  punti: [
    { h: 0, r: 1 },
    { h: 1, r: 1 },
  ],
  raccordo: 'spigolo',
};

/** Punti ordinati, dal piano d'appoggio (h = 0) alla cima (h = 1); meno di due = fianco dritto. */
export function puntiFianco(punti: readonly PuntoControllo[]): PuntoControllo[] {
  if (new Set(punti.map((p) => p.h)).size < 2) return [...FIANCO_DRITTO.punti];
  const ordinati = puntiOrdinati(punti);
  return ordinati.map((p, i) =>
    i === 0 ? { ...p, h: 0 } : i === ordinati.length - 1 ? { ...p, h: 1 } : p,
  );
}

/** Raggio relativo del fianco all'altezza h (0–1). */
export function raggioFianco(fianco: Fianco, quota: number): number {
  const h = Math.min(Math.max(quota, 0), 1);
  const punti = puntiFianco(fianco.punti);
  if (fianco.raccordo === 'curva') return raggioSpline(h, punti);
  const k = Math.max(
    1,
    punti.findIndex((p) => p.h >= h),
  );
  const [a, b] = [punti[k - 1] as PuntoControllo, punti[k] as PuntoControllo];
  return a.r + ((b.r - a.r) * (h - a.h)) / (b.h - a.h);
}

/** Tratti di curva tra due punti del fianco, anche quando sono vicini. */
const TRATTI_MINIMI_CURVA = 4;

/**
 * Quote relative (0–1) degli anelli: tutti i punti del fianco, perché gli spigoli restino vivi, e con
 * la curva anche le quote in mezzo. Il passo conta lungo il fianco, non solo in altezza: dove la
 * curva è quasi piatta gli anelli si infittiscono.
 */
export function quoteFianco(
  fianco: Fianco,
  altezzaMm: number,
  raggioMm: number,
  passoMm: number,
): number[] {
  const punti = puntiFianco(fianco.punti);
  if (fianco.raccordo === 'spigolo') return punti.map((p) => p.h);
  return [
    0,
    ...punti.slice(1).flatMap((b, k) => {
      const a = punti[k] ?? b;
      const lunghezza = Math.hypot((b.h - a.h) * altezzaMm, (b.r - a.r) * raggioMm);
      const tratti =
        a.r === b.r ? 1 : Math.max(TRATTI_MINIMI_CURVA, Math.ceil(lunghezza / passoMm));
      return Array.from({ length: tratti }, (_, i) =>
        i === tratti - 1 ? b.h : a.h + ((b.h - a.h) * (i + 1)) / tratti,
      );
    }),
  ];
}

/** Per ogni tratto, quanto cresce al massimo il raggio (dr/dh) salendo nel verso di stampa. */
function crescite(punti: PuntoControllo[], raccordo: Fianco['raccordo'], verso: VersoStampa) {
  const estremi =
    raccordo === 'curva'
      ? pendenzeEstreme(punti)
      : punti.slice(1).map((b, k) => {
          const a = punti[k] as PuntoControllo;
          const d = (b.r - a.r) / (b.h - a.h);
          return { min: d, max: d };
        });
  return estremi.map(({ min, max }) => (verso === 'diritta' ? max : -min));
}

/** dr/dh che corrisponde all'inclinazione massima senza supporti. */
const crescitaMassima = (altezzaMm: number, raggioMm: number) =>
  (Math.tan((SBALZO_MASSIMO_GRADI * Math.PI) / 180) * altezzaMm) / raggioMm;

/** Sbalzo più forte del fianco in un verso, in gradi dalla verticale (0 = nessuno). */
export function sbalzoFiancoGradi(
  fianco: Fianco,
  altezzaMm: number,
  raggioMm: number,
  verso: VersoStampa,
): number {
  const massima = Math.max(0, ...crescite(puntiFianco(fianco.punti), fianco.raccordo, verso));
  return (Math.atan((massima * raggioMm) / altezzaMm) * 180) / Math.PI;
}

/**
 * Versi in cui la base si può stampare per via di ciò che ha dentro, dal preferito. Con un vano largo
 * solo capovolta: il suo soffitto sarebbe un ponte. La lampada da terra solo diritta: il gradino su
 * cui poggia il paralume, capovolto, sarebbe uno sbalzo tutto intorno.
 */
export function versiPossibili(lampada: ParametriLampada): readonly VersoStampa[] {
  if (lampada.tipo === 'terra') return ['diritta'];
  return conCavita(lampada) ? ['capovolta'] : ['capovolta', 'diritta'];
}

/**
 * Verso in cui il fianco si stampa senza supporti; null se nessuno va bene. Diritta: il raggio non
 * cresce verso l'alto più di 45°; capovolta: verso il basso. Vince il primo di `versi`
 * (`versiPossibili`) che va bene. `raggioMm` è quello del punto più lontano dal centro: negli altri punti
 * lo sbalzo è uguale o minore.
 */
export function versoDiStampa(
  fianco: Fianco,
  altezzaMm: number,
  raggioMm: number,
  versi: readonly VersoStampa[],
): VersoStampa | null {
  const adatto = versi.find(
    (v) => sbalzoFiancoGradi(fianco, altezzaMm, raggioMm, v) <= SBALZO_MASSIMO_GRADI + TOLLERANZA,
  );
  return adatto ?? null;
}

/** Allarga i punti finché nessun tratto cresce più di `limite`, nel verso dato. */
function limitaVerso(
  punti: PuntoControllo[],
  raccordo: Fianco['raccordo'],
  limite: number,
  verso: VersoStampa,
): PuntoControllo[] {
  // Con la curva un tratto può essere più ripido della corda (al massimo 3 volte, per costruzione
  // della spline monotona): dove serve il limite della corda si stringe un po' alla volta.
  const limiti = punti.slice(1).map(() => limite);
  for (;;) {
    const nuovi = punti.map((p) => ({ ...p }));
    const n = nuovi.length;
    for (let i = 1; i < n; i++) {
      const [da, a, tratto] =
        verso === 'capovolta' ? [i - 1, i, i - 1] : [n - i, n - 1 - i, n - 1 - i];
      const [pDa, pA] = [nuovi[da] as PuntoControllo, nuovi[a] as PuntoControllo];
      pA.r = Math.max(pA.r, pDa.r - (limiti[tratto] ?? limite) * Math.abs(pDa.h - pA.h));
    }
    let stretti = false;
    crescite(nuovi, raccordo, verso).forEach((c, k) => {
      const attuale = limiti[k] ?? limite;
      if (c <= limite * (1 + TOLLERANZA / 100) || attuale <= limite / 3) return;
      limiti[k] = Math.max(attuale * 0.95, limite / 3);
      stretti = true;
    });
    if (!stretti) return nuovi;
  }
}

/**
 * Fianco stampabile più vicino a quello dato: lo stesso oggetto se va già bene, altrimenti con i
 * punti allargati quanto basta, nel verso che ne sposta meno il punto più spostato.
 */
export function limitaFianco(
  fianco: Fianco,
  altezzaMm: number,
  raggioMm: number,
  versi: readonly VersoStampa[],
): Fianco {
  if (versoDiStampa(fianco, altezzaMm, raggioMm, versi)) return fianco;
  const punti = puntiFianco(fianco.punti);
  const limite = crescitaMassima(altezzaMm, raggioMm);
  const candidati = versi.map((verso) => {
    const nuovi = limitaVerso(punti, fianco.raccordo, limite, verso);
    const spostamento = Math.max(...nuovi.map((p, i) => p.r - (punti[i]?.r ?? 0)));
    return { nuovi, spostamento };
  });
  const migliore = candidati.reduce((a, b) => (b.spostamento < a.spostamento ? b : a));
  return { ...fianco, punti: migliore.nuovi };
}

// ── Pianta ──────────────────────────────────────────────────────────────────

const PUNTI_PIANTA = 360;
const DIREZIONI_MARGINE = 24;
/** Distanza massima tra due punti di un contorno da racchiudere. */
const PASSO_CONTORNO_MM = 2;

/** Contorno allargato di `margineMm`, come nuvola di punti (non ordinata). */
function allargaContorno(contorno: readonly Punto2[], margineMm: number): Punto2[] {
  return contorno.flatMap((a, i): Punto2[] => {
    const b = contorno[(i + 1) % contorno.length] ?? a;
    const passi = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / PASSO_CONTORNO_MM));
    return Array.from({ length: passi }, (_, k): Punto2 => {
      const t = k / passi;
      return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
    }).flatMap((p): Punto2[] =>
      margineMm <= 0
        ? [p]
        : Array.from({ length: DIREZIONI_MARGINE }, (_, k): Punto2 => {
            const angolo = (2 * Math.PI * k) / DIREZIONI_MARGINE;
            return [p[0] + margineMm * Math.cos(angolo), p[1] + margineMm * Math.sin(angolo)];
          }),
    );
  });
}

/** Bordo di un disco centrato. */
const disco = (raggioMm: number): Punto2[] =>
  Array.from({ length: 2 * PUNTI_PIANTA }, (_, i): Punto2 => {
    const angolo = (Math.PI * i) / PUNTI_PIANTA;
    return [raggioMm * Math.cos(angolo), raggioMm * Math.sin(angolo)];
  });

const raggioMassimo = (punti: readonly Punto2[]) =>
  Math.max(0, ...punti.map((p) => Math.hypot(p[0], p[1])));

/** Distanza dal centro al punto più vicino di un contorno. */
function apotemaMm(contorno: readonly Punto2[]): number {
  return contorno.reduce((minima, a, i) => {
    const b = contorno[(i + 1) % contorno.length] ?? a;
    const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
    const l2 = dx * dx + dy * dy;
    const t = l2 > 0 ? Math.min(1, Math.max(0, -(a[0] * dx + a[1] * dy) / l2)) : 0;
    return Math.min(minima, Math.hypot(a[0] + t * dx, a[1] + t * dy));
  }, Infinity);
}

/** Contorno di una pianta personalizzata con misura massima 1 (raggio), antiorario. */
export function contornoPianta(
  { tipo, parametri, proporzione, rotazioneDeg }: BasePersonalizzata['pianta'],
  puntiMinimi: number,
): { sezione: readonly Punto2[]; contorno: Punto2[] } {
  const definizione = SEZIONI[tipo];
  if (!definizione) throw new Error(`Sezione sconosciuta: ${tipo}`);
  const valori = risolviParametri(definizione.parametri, parametri);
  // Multiplo degli spigoli: ogni vertice cade su un punto.
  const spigoli = definizione.spigoli?.(valori) ?? 1;
  const sezione = definizione
    .punti(Math.ceil(puntiMinimi / spigoli) * spigoli, valori)
    .map((p): Punto2 => [p.x, p.y]);
  const rotazione = (rotazioneDeg * Math.PI) / 180;
  const [c, s] = [Math.cos(rotazione), Math.sin(rotazione)];
  const contorno = sezione.map(([x, y]): Punto2 => {
    const yp = y * proporzione;
    return [x * c - yp * s, x * s + yp * c];
  });
  return { sezione, contorno };
}

/** Forma della base: `raggioMm` × fianco dà la grandezza della pianta a ogni quota. */
interface Sagoma {
  raggioMm: number;
  /** true se `raggioMm` viene da `diametroMm` (non se la pianta segue il paralume). */
  daDiametro: boolean;
  fianco: Fianco;
  /** Contorno con `raggioMm` = 1. */
  contorno: readonly Punto2[];
  /** Raggio che la pianta deve avere per racchiudere questi punti (mm). */
  perRacchiudere(punti: readonly Punto2[]): number;
  /** Lo stesso per un disco al centro. */
  perDisco(raggioMm: number): number;
}

const QUADRATO: readonly Punto2[] = [
  [1, 1],
  [-1, 1],
  [-1, -1],
  [1, -1],
];

/**
 * Pianta che si usa davvero: `segue_paralume` vale solo per la lampada da terra; con gli altri tipi
 * diventa un cerchio, senza toccare la scelta salvata.
 */
export function piantaEffettiva(lampada: ParametriLampada): BasePersonalizzata['pianta'] {
  const { pianta } = lampada.base.personalizzata;
  return pianta.tipo === 'segue_paralume' && lampada.tipo !== 'terra'
    ? { ...pianta, tipo: 'cerchio', parametri: {} }
    : pianta;
}

/** true se la base si allarga con `diametroMm` (non lo zoccolo che segue il fondo del paralume). */
export const baseConDiametro = (l: ParametriLampada): boolean =>
  l.tipo === 'tavolo' ||
  l.tipo === 'piantana' ||
  (l.tipo === 'terra' &&
    l.base.modo === 'personalizzata' &&
    l.base.personalizzata.pianta.tipo !== 'segue_paralume');

/** Raggio con cui moltiplicare la forma di lato unitario perché tocchi il punto più esigente. */
function scalaPer(
  sezione: readonly Punto2[],
  proporzione: number,
  rotazioneRad: number,
  punti: readonly Punto2[],
): number {
  const [c, s] = [Math.cos(rotazioneRad), Math.sin(rotazioneRad)];
  const n = sezione.length;
  let massima = 0;
  for (const [px, py] of punti) {
    // Nel sistema della sezione (non girata né schiacciata) il punto i sta all'angolo 2πi/n.
    const x = px * c + py * s;
    const y = (py * c - px * s) / proporzione;
    const giro = Math.atan2(y, x) / (2 * Math.PI);
    const i = Math.floor((giro < 0 ? giro + 1 : giro) * n) % n;
    const [a, b] = [sezione[i] as Punto2, sezione[(i + 1) % n] as Punto2];
    const [ex, ey] = [b[0] - a[0], b[1] - a[1]];
    massima = Math.max(massima, (x * ey - y * ex) / (a[0] * ey - a[1] * ex));
  }
  return massima;
}

/** null se la pianta segue il paralume e il suo fondo non è noto. */
function sagomaBase(
  lampada: ParametriLampada,
  fondo: ContestoBase['fondoParalume'],
  m: MisureSupporto,
): Sagoma | null {
  const { base } = lampada;
  const personalizzata = base.modo === 'personalizzata';
  const pianta = piantaEffettiva(lampada);
  const fianco = personalizzata ? base.personalizzata.fianco : FIANCO_DRITTO;

  if (!baseConDiametro(lampada)) {
    if (!fondo) return null;
    // Lo zoccolo: fondo del paralume più gioco e parete.
    const margine = m.gioco + m.parete;
    const raggioMm = raggioMassimo(fondo) + margine;
    const apotema = apotemaMm(fondo) + margine;
    return {
      raggioMm,
      daDiametro: false,
      fianco,
      contorno: allargaContorno(fondo, margine).map(([x, y]): Punto2 => [
        x / raggioMm,
        y / raggioMm,
      ]),
      // I punti sono sempre quelli del fondo con un margine: basta guardare il più lontano.
      perRacchiudere: raggioMassimo,
      perDisco: (raggio) => (raggioMm * raggio) / apotema,
    };
  }

  const raggioMm = base.diametroMm / 2;
  let sezione: readonly Punto2[];
  let proporzione = 1;
  let rotazione = 0;
  let contorno: readonly Punto2[];
  if (personalizzata) {
    ({ sezione, contorno } = contornoPianta(pianta, PUNTI_PIANTA));
    proporzione = pianta.proporzione;
    rotazione = (pianta.rotazioneDeg * Math.PI) / 180;
  } else if (base.forma === 'quadrata') {
    // Quattro vertici a 45°: il lato, non la diagonale, misura `diametroMm`.
    sezione = QUADRATO.map(([x, y]): Punto2 => [(x + y) / Math.SQRT2, (y - x) / Math.SQRT2]);
    rotazione = Math.PI / 4;
    contorno = QUADRATO;
  } else {
    sezione = Array.from({ length: PUNTI_PIANTA }, (_, i): Punto2 => {
      const angolo = (2 * Math.PI * i) / PUNTI_PIANTA;
      return [Math.cos(angolo), Math.sin(angolo)];
    });
    contorno = sezione;
  }
  return {
    raggioMm,
    daDiametro: true,
    fianco,
    contorno,
    perRacchiudere: (punti) => scalaPer(sezione, proporzione, rotazione, punti),
    perDisco: (raggio) => scalaPer(sezione, proporzione, rotazione, disco(raggio)),
  };
}

// ── Posto del power bank (compito 14.4c) ────────────────────────────────────

/** Accanto al centro, oppure sotto l'innesto (nella lampada da terra: sotto il paralume). */
export type PosizioneVano = 'accanto' | 'sotto';

export interface PostoVano {
  posizione: PosizioneVano;
  /** Distanza dal centro del lato verso la finestra, nella direzione `uscitaDeg`. */
  finestraMm: number;
  misure: MisureVano;
}

/** Direzione dell'uscita del cavo o della finestra di ricarica; nella base standard +x. */
export const direzioneUscita = ({ base }: ParametriLampada): number =>
  base.modo === 'personalizzata' ? base.personalizzata.uscitaCavoDeg : 0;

/**
 * Dove sta il vano del power bank: prima accanto al centro, poi sotto l'innesto con la base più alta;
 * null se non entra (o se manca il fondo del paralume, per la lampada da terra). Tutto il coperchio sta
 * a una parete dal contorno più stretto che il fianco ha a quell'altezza.
 */
export function postoVano(
  lampada: ParametriLampada,
  fondoParalume: readonly Punto2[] | null,
  m: MisureSupporto = misureSupporto(lampada),
): PostoVano | null {
  const misure = misureVano(lampada, m);
  if (!misure || lampada.tipo === 'sospensione') return null;
  const sagoma = sagomaBase(lampada, fondoParalume, m);
  if (!sagoma) return null;
  const terra = lampada.tipo === 'terra';
  const direzione = direzioneUscita(lampada);
  const riquadri = ingombroVano(misure);
  const { lunghezza } = misure;
  const centro = raggioCentro(innestoBase(lampada, m), m);
  const limiti = {
    // Tra centro e vano una parete e la discesa del cavetto.
    accanto: [centro + m.parete + misure.cavetto + lunghezza, Infinity],
    // Il vano copre tutto il centro, così al dado si arriva.
    sotto: terra
      ? [-Infinity, Infinity]
      : [Math.min(centro, lunghezza / 2), Math.max(lunghezza - centro, lunghezza / 2)],
  } as const;
  for (const posizione of terra ? (['sotto'] as const) : (['accanto', 'sotto'] as const)) {
    const minima = minimaCon(lampada, m, { posizione, vano: misure });
    const altezzaMm = Math.max(lampada.base.altezzaMm, Math.ceil(minima));
    // Nella lampada da terra sopra il vano non c'è soffitto.
    const cima = misure.cima + (terra ? 0 : misure.soffitto);
    const k = raggioMinimoTra(sagoma.fianco, 0, cima / altezzaMm);
    const vincoli: Vincolo[] = [];
    if (terra && fondoParalume)
      // Il vano è aperto anche sopra: fuori dal paralume si vedrebbe.
      vincoli.push({ contorno: fondoParalume, margine: 0, riquadri: riquadri.slice(0, 1) });
    if (sagoma.daDiametro) {
      const r = sagoma.raggioMm * k;
      const contorno = sagoma.contorno.map(([x, y]): Punto2 => [x * r, y * r]);
      vincoli.push({ contorno, margine: m.parete, riquadri });
    } else if (fondoParalume) {
      // Lo zoccolo è il fondo del paralume allargato: la parete è già compresa, se il fianco non stringe.
      const contorno = fondoParalume.map(([x, y]): Punto2 => [x * k, y * k]);
      const margine = Math.max(0, m.parete - k * (m.gioco + m.parete));
      vincoli.push({ contorno, margine, riquadri });
    }
    const lontano = raggioMassimo(vincoli.flatMap((v) => v.contorno));
    const [min, max] = limiti[posizione];
    const finestraMm = posizioneVano(
      vincoli,
      direzione,
      Math.max(min, -lontano),
      Math.min(max, lontano),
    );
    if (finestraMm !== null) return { posizione, finestraMm, misure };
  }
  return null;
}

/** Più grande intero provato per far entrare il vano: oltre, la proposta non avrebbe senso. */
const MASSIMO_PER_VANO_MM = 1000;

/** Il più piccolo valore intero in (`da`, `MASSIMO_PER_VANO_MM`] per cui il vano entra, se c'è. */
function minimoPerVano(da: number, entra: (valore: number) => boolean): number | null {
  let [basso, alto] = [Math.floor(da), MASSIMO_PER_VANO_MM];
  if (basso >= alto || !entra(alto)) return null;
  while (alto - basso > 1) {
    const medio = Math.floor((basso + alto) / 2);
    if (entra(medio)) alto = medio;
    else basso = medio;
  }
  return alto;
}

/** Raggio relativo più piccolo tra due quote relative (tra due punti il fianco è monotono). */
export function raggioMinimoTra(fianco: Fianco, da: number, a: number): number {
  const interni = puntiFianco(fianco.punti).filter((p) => p.h > da && p.h < a);
  return Math.min(raggioFianco(fianco, da), raggioFianco(fianco, a), ...interni.map((p) => p.r));
}

/**
 * Porta il fianco ad almeno `serveMm` di raggio tra due quote relative, allargando i punti e, se
 * non basta il raggio pieno, anche il diametro.
 */
function allarga(
  lampada: ParametriLampada,
  sagoma: Sagoma,
  serveMm: number,
  da: number,
  a: number,
): CorrezioneBase {
  const { base } = lampada;
  const diametroMm =
    sagoma.daDiametro && serveMm > sagoma.raggioMm
      ? Math.ceil(2 * serveMm - TOLLERANZA)
      : base.diametroMm;
  if (base.modo === 'standard') return { base: { ...base, diametroMm } };
  const raggioMm = sagoma.daDiametro ? diametroMm / 2 : sagoma.raggioMm;
  const minimo = Math.min(1, serveMm / raggioMm);
  const punti = puntiFianco(base.personalizzata.fianco.punti);
  // Compresi i punti subito fuori: il fianco tra due punti sta tra i loro raggi.
  const basso = punti.filter((p) => p.h <= da).at(-1)?.h ?? 0;
  const alto = punti.find((p) => p.h >= a)?.h ?? 1;
  const allargati = punti.map((p) =>
    p.h >= basso && p.h <= alto ? { ...p, r: Math.max(p.r, minimo) } : p,
  );
  return {
    base: {
      ...base,
      diametroMm,
      personalizzata: {
        ...base.personalizzata,
        fianco: { ...base.personalizzata.fianco, punti: allargati },
      },
    },
  };
}

// ── Regole ──────────────────────────────────────────────────────────────────

interface Caso {
  lampada: ParametriLampada;
  contesto: ContestoBase;
  m: MisureSupporto;
  altezzaMm: number;
  sagoma: Sagoma | null;
}

type Regola = (caso: Caso) => Omit<EsitoRegola, 'id'> | null;

const ok = (valore: EsitoRegola['valore'], limite: EsitoRegola['limite']) =>
  ({ esito: 'ok', valore, limite, correzione: null }) as const;

const altezza: Regola = ({ lampada, m, altezzaMm }) => {
  const { base } = lampada;
  const limite = altezzaMinimaMm(lampada, m);
  if (base.altezzaMm >= limite) return ok(base.altezzaMm, limite);
  return {
    esito: 'corretta',
    valore: base.altezzaMm,
    limite,
    correzione: { base: { ...base, altezzaMm } },
  };
};

/** Vuoto al centro tra due quote: raggio della pianta che lo racchiude, senza e con la parete. */
interface Vuoto {
  daMm: number;
  aMm: number;
  senzaParete: number;
  conParete: number;
}

/**
 * Spazio sotto la crociera della lampada da terra, per il dado del tubetto e il cavo: largo quanto
 * l'incasso della base da tavolo, ma non più del fondo del paralume.
 */
const raggioSottoCrociera = (fondo: readonly Punto2[], m: MisureSupporto) =>
  Math.min(m.incasso.diametro / 2, apotemaMm(fondo));

/** Quota da cui parte l'incasso del dado: il soffitto del vano del power bank, se gli sta sopra. */
const fondoIncassoMm = (lampada: ParametriLampada, m: MisureSupporto): number => {
  const posto = postoVano(lampada, null, m);
  return posto?.posizione === 'sotto' ? posto.misure.cima : 0;
};

/** Vuoti al centro della base. La sabbia non c'è: la geometria la tiene a una parete dal fianco. */
function vuoti({ lampada, contesto, m, altezzaMm, sagoma }: Caso): Vuoto[] {
  if (!sagoma) return [];
  if (lampada.tipo === 'terra') {
    const fondo = contesto.fondoParalume;
    if (!fondo) return [];
    const sottoCrociera = raggioSottoCrociera(fondo, m);
    return [
      {
        daMm: altezzaMm - BORDO_ZOCCOLO_MM,
        aMm: altezzaMm,
        senzaParete: sagoma.perRacchiudere(allargaContorno(fondo, m.gioco)),
        conParete: sagoma.perRacchiudere(allargaContorno(fondo, m.gioco + PARETE_MINIMA_MM)),
      },
      // Il vuoto sotto la crociera sta a `m.parete` dal fianco (interno.ts): con il fianco stretto si
      // restringe, e qui si controlla che non scenda sotto lo spazio che serve.
      {
        daMm: 0,
        aMm: altezzaMm,
        senzaParete: sagoma.perDisco(sottoCrociera + m.parete - PARETE_MINIMA_MM),
        conParete: sagoma.perDisco(sottoCrociera + m.parete),
      },
    ];
  }
  const innesto = innestoBase(lampada, m);
  const centro = raggioCentro(innesto, m);
  const verso =
    versoDiStampa(sagoma.fianco, altezzaMm, sagoma.raggioMm, versiPossibili(lampada)) ??
    'capovolta';
  const foro = innesto ? raggioForoCavo(m) : m.raggioRaccordo;
  const tondo = (raggio: number, daMm: number, aMm: number): Vuoto => ({
    daMm,
    aMm,
    senzaParete: sagoma.perDisco(raggio),
    conParete: sagoma.perDisco(raggio + PARETE_MINIMA_MM),
  });
  return [
    tondo(foro, 0, altezzaMm),
    innesto
      ? // Con il fondo a cono, contato largo quanto l'incastro: prudente.
        tondo(centro, altezzaMm - m.incastro - FONDO_MM - Math.max(centro - foro, 0), altezzaMm)
      : // Con il soffitto a cono, contato largo quanto l'incasso: prudente.
        tondo(centro, 0, fondoIncassoMm(lampada, m) + cimaIncassoMm(m, verso)),
  ];
}

/** Quote relative di un vuoto con una parete sopra e sotto, dove il fianco inclinato gli passa vicino. */
const fasciaVuoto = ({ daMm, aMm }: Vuoto, altezzaMm: number) => ({
  da: Math.max(0, (daMm - PARETE_MINIMA_MM) / altezzaMm),
  a: Math.min(1, (aMm + PARETE_MINIMA_MM) / altezzaMm),
});

const pareti: Regola = (caso) => {
  const { lampada, altezzaMm, sagoma } = caso;
  if (!sagoma) return null;
  const misurati = vuoti(caso).map((v) => {
    const { da, a } = fasciaVuoto(v, altezzaMm);
    const raggio = raggioMinimoTra(sagoma.fianco, da, a) * sagoma.raggioMm;
    const parete = (PARETE_MINIMA_MM * (raggio - v.senzaParete)) / (v.conParete - v.senzaParete);
    return { da, a, parete, serve: v.conParete };
  });
  const peggiore = misurati.reduce<(typeof misurati)[number] | null>(
    (p, v) => (p && p.parete <= v.parete ? p : v),
    null,
  );
  if (!peggiore) return null;
  const { parete, serve, da, a } = peggiore;
  if (parete >= PARETE_MINIMA_MM - TOLLERANZA) return ok(parete, PARETE_MINIMA_MM);
  return {
    esito: 'corretta',
    valore: parete,
    limite: PARETE_MINIMA_MM,
    correzione: allarga(lampada, sagoma, serve, da, a),
  };
};

/** Larghezza massima della faccia in cima e quella che serve all'innesto. */
const piano: Regola = ({ lampada, contesto, m, sagoma }) => {
  if (!sagoma) return null;
  let serve: number;
  if (lampada.tipo === 'terra') {
    if (!contesto.fondoParalume) return null;
    serve = sagoma.perRacchiudere(allargaContorno(contesto.fondoParalume, m.gioco + m.parete));
  } else {
    serve = sagoma.perDisco(raggioCentro(innestoBase(lampada, m), m) + PARETE_MINIMA_MM);
  }
  const valore = 2 * sagoma.raggioMm * raggioFianco(sagoma.fianco, 1);
  const limite = 2 * serve;
  if (valore >= limite - TOLLERANZA) return ok(valore, limite);
  return {
    esito: 'corretta',
    valore,
    limite,
    correzione: allarga(lampada, sagoma, serve, 1, 1),
  };
};

const sbalzi: Regola = ({ lampada, altezzaMm, sagoma }) => {
  if (!sagoma) return null;
  const { fianco, raggioMm } = sagoma;
  const versi = versiPossibili(lampada);
  const valore = Math.min(...versi.map((v) => sbalzoFiancoGradi(fianco, altezzaMm, raggioMm, v)));
  if (versoDiStampa(fianco, altezzaMm, raggioMm, versi)) return ok(valore, SBALZO_MASSIMO_GRADI);
  const { base } = lampada;
  return {
    esito: 'corretta',
    valore,
    limite: SBALZO_MASSIMO_GRADI,
    correzione: {
      base: {
        ...base,
        personalizzata: {
          ...base.personalizzata,
          fianco: limitaFianco(fianco, altezzaMm, raggioMm, versi),
        },
      },
    },
  };
};

/**
 * Se tra il centro e il fianco più stretto non resta posto (`valore`, in mm) la cavità della sabbia
 * non si fa.
 */
const postoSabbia = (
  { lampada, contesto, m, altezzaMm }: Caso,
  sagoma: Sagoma,
): Omit<EsitoRegola, 'id'> => {
  const stretto =
    raggioMinimoTra(sagoma.fianco, 0, Math.max(0, 1 - m.parete / altezzaMm)) * sagoma.raggioMm;
  const occupato = raggioCentro(innestoBase(lampada, m), m) + 2 * m.parete;
  const valore = stretto * raggioMassimo(sagoma.contorno) - occupato;
  if (valore > 0 && contesto.sabbiaFatta !== false) return ok(valore, 0);
  return {
    esito: 'corretta',
    valore: Math.min(valore, 0),
    limite: 0,
    correzione: { base: { ...lampada.base, zavorra: 'nessuna' } },
  };
};

/** Il canale va sempre dal centro al bordo e la sabbia gli sta intorno. */
const cavo: Regola = (caso) => {
  const { lampada, sagoma } = caso;
  if (lampada.alimentazione.tipo !== 'filo' || !sagoma) return null;
  return conSabbia(lampada) ? postoSabbia(caso, sagoma) : ok(null, null);
};

/** Lo stesso controllo della sabbia quando il cavo di rete, e quindi la regola `cavo`, non c'è. */
const sabbia: Regola = (caso) => {
  const { lampada, sagoma } = caso;
  if (lampada.alimentazione.tipo === 'filo' || !sagoma || !conSabbia(lampada)) return null;
  return postoSabbia(caso, sagoma);
};

/** Misura della base sul piatto (rilievo della texture compreso) nel lato che sta più stretto. */
function misuraSulPiatto({ lampada, contesto, altezzaMm, sagoma }: Caso) {
  if (!sagoma) return null;
  const { texture } = lampada.base;
  const rilievo =
    texture.sorgente.tipo === 'nessuna'
      ? 0
      : Math.min(texture.profonditaMm, LIMITI_TEXTURE.profonditaMm.max);
  const raggio = Math.max(...puntiFianco(sagoma.fianco.punti).map((p) => p.r)) * sagoma.raggioMm;
  const contorno = sagoma.contorno.map(([x, y]): Punto2 => [x * raggio, y * raggio]);
  const posizioni = Float32Array.from(
    allargaContorno(contorno, rilievo).flatMap(([x, y]) => [x, y, 0, x, y, altezzaMm]),
  );
  const { volumeMm } = contesto.stampa;
  const { ingombroMm, entraNelPiatto } = ingombroMigliore(posizioni, false, volumeMm);
  const lato = (['x', 'y', 'z'] as const).reduce((a, b) =>
    ingombroMm[b] / volumeMm[b] > ingombroMm[a] / volumeMm[a] ? b : a,
  );
  return { entra: entraNelPiatto, lato, valore: ingombroMm[lato], limite: volumeMm[lato] };
}

const piatto: Regola = (caso) => {
  const misura = misuraSulPiatto(caso);
  if (!misura) return null;
  const { entra, valore, limite, lato } = misura;
  if (entra) return ok(valore, limite);
  return {
    esito: 'attenzione',
    valore,
    limite,
    correzione: lato !== 'z' && caso.sagoma?.daDiametro ? riduci(caso) : null,
  };
};

/** Diametro più grande che entra nel piatto; null se poi non ci sta l'innesto. */
function riduci(caso: Caso): CorrezioneBase | null {
  const { lampada, contesto } = caso;
  let { diametroMm } = lampada.base;
  for (;;) {
    const ridotto = preparaCaso({ ...lampada, base: { ...lampada.base, diametroMm } }, contesto);
    const misura = misuraSulPiatto(ridotto);
    if (!misura) return null;
    if (misura.entra) {
      const regge = [pareti, piano].every((r) => (r(ridotto)?.esito ?? 'ok') === 'ok');
      return regge ? { base: ridotto.lampada.base } : null;
    }
    diametroMm = Math.min(diametroMm - 1, Math.floor((diametroMm * misura.limite) / misura.valore));
    if (diametroMm <= 0) return null;
  }
}

/** Solo un diametro più grande di quello attuale è una correzione. */
const conDiametro = (
  { base }: ParametriLampada,
  diametroMm: number | null | undefined,
): CorrezioneBase | null =>
  diametroMm && diametroMm > base.diametroMm ? { base: { ...base, diametroMm } } : null;

const stabilita: Regola = ({ lampada, contesto }) => {
  if (!contesto.stabilita) return null;
  const { angoloGradi, diametroMinimoMm } = contesto.stabilita;
  if (livelloStabilita(angoloGradi) === 'stabile') return ok(angoloGradi, SOGLIA_ATTENZIONE_GRADI);
  return {
    esito: 'attenzione',
    valore: angoloGradi,
    limite: SOGLIA_ATTENZIONE_GRADI,
    correzione: conDiametro(lampada, diametroMinimoMm),
  };
};

/**
 * Posto per il vano del power bank: misura attuale e misura che basterebbe, della base o, se la lampada
 * da terra non si risolve allargandola, del fondo del paralume.
 */
const posto: Regola = ({ lampada, contesto, sagoma }) => {
  const { fondoParalume: fondo } = contesto;
  if (!sagoma) return null;
  const { base } = lampada;
  const entra = (diametroMm: number, fondoParalume = fondo) => {
    const scelta = { ...lampada, base: { ...base, diametroMm } };
    // Conta la base come verrà costruita: le correzioni del fianco spostano un po' anche la curva.
    const costruita =
      base.modo === 'personalizzata'
        ? correggiBase(scelta, { ...contesto, fondoParalume })
        : scelta;
    return postoVano(costruita, fondoParalume) !== null;
  };
  if (entra(base.diametroMm)) return ok(null, null);
  if (sagoma.daDiametro) {
    const limite = minimoPerVano(base.diametroMm, (d) => entra(d));
    if (limite !== null || !fondo)
      return {
        esito: 'attenzione',
        valore: base.diametroMm,
        limite,
        correzione: conDiametro(lampada, limite),
      };
  }
  if (!fondo) return null;
  const valore = 2 * raggioMassimo(fondo);
  const limite = minimoPerVano(valore, (d) =>
    entra(
      2 * MASSIMO_PER_VANO_MM,
      fondo.map(([x, y]): Punto2 => [(x * d) / valore, (y * d) / valore]),
    ),
  );
  return { esito: 'attenzione', valore, limite, correzione: null };
};

const batteria: Regola = (caso) => {
  const { lampada, contesto } = caso;
  if (lampada.alimentazione.tipo === 'power_bank') return posto(caso);
  if (lampada.alimentazione.tipo === 'filo' || !contesto.batteria) return null;
  const { valoreMm, limiteMm, diametroMinimoMm } = contesto.batteria;
  if (valoreMm >= limiteMm) return ok(valoreMm, limiteMm);
  return {
    esito: 'attenzione',
    valore: valoreMm,
    limite: limiteMm,
    correzione: conDiametro(lampada, diametroMinimoMm),
  };
};

const luce: Regola = ({ lampada, contesto }) => {
  if (!contesto.luce) return null;
  const { alimentazioni } = contesto.luce;
  const { tipo } = lampada.alimentazione;
  if (alimentazioni.includes(tipo)) return ok(tipo, tipo);
  // Il power bank non si propone da solo: servono le sue misure.
  const adatta = alimentazioni.find((a) => a !== 'power_bank');
  return {
    esito: 'attenzione',
    valore: tipo,
    limite: alimentazioni[0] ?? null,
    correzione: adatta ? { alimentazione: { tipo: adatta } } : null,
  };
};

const REGOLE: Readonly<Record<IdRegolaBase, Regola>> = {
  altezza,
  pareti,
  piano,
  sbalzi,
  cavo,
  sabbia,
  piatto,
  stabilita,
  batteria,
  luce,
};

function preparaCaso(lampada: ParametriLampada, contesto: ContestoBase): Caso {
  const m = misureSupporto(lampada);
  return {
    lampada,
    contesto,
    m,
    // Le altre regole guardano la base già alzata, come farà la geometria.
    altezzaMm: altezzaEffettivaMm(lampada, m),
    sagoma: sagomaBase(lampada, contesto.fondoParalume, m),
  };
}

/**
 * Le regole della base, in ordine. Mancano quelle che non si applicano (per esempio `cavo` senza
 * cavo, tutte con la sospensione) e quelle per cui il contesto non ha ancora i dati.
 */
export function controllaBase(lampada: ParametriLampada, contesto: ContestoBase): EsitoRegola[] {
  return applicaRegole(REGOLE_BASE, lampada, contesto);
}

function applicaRegole(
  regole: readonly IdRegolaBase[],
  lampada: ParametriLampada,
  contesto: ContestoBase,
): EsitoRegola[] {
  if (lampada.tipo === 'sospensione') return [];
  const caso = preparaCaso(lampada, contesto);
  return regole.flatMap((id) => {
    const esito = REGOLE[id](caso);
    return esito ? [{ id, ...esito }] : [];
  });
}

// ── Ciò che sta dentro, per l'editor del fianco (compito 14.3) ──────────────

export interface IngombroInterno {
  tipo: 'innesto' | 'sede' | 'vuoto' | 'canale' | 'sabbia' | 'vano';
  daMm: number;
  aMm: number;
  /** Distanze dall'asse. */
  daRaggioMm: number;
  aRaggioMm: number;
}

export interface InternoBase {
  /** Altezza costruita (`altezzaEffettivaMm`). */
  altezzaMm: number;
  /** Distanza dall'asse che corrisponde a r = 1. */
  raggioMm: number;
  ingombri: IngombroInterno[];
  /** Tra le quote relative `da` e `a` il fianco non può stare sotto `r`: regole `pareti` e `piano`. */
  minimi: { da: number; a: number; r: number }[];
  /** Tratto in cui il canale del cavo resta aperto sopra, perché il fianco è più basso; 0 = nessuno. */
  solcoMm: number;
}

/**
 * Sezione schematica della base lungo l'uscita del cavo, dalla lampada scelta. null senza base o se la
 * pianta segue un paralume di cui non si conosce il fondo.
 */
export function internoBase(lampada: ParametriLampada, contesto: ContestoBase): InternoBase | null {
  if (lampada.tipo === 'sospensione') return null;
  const caso = preparaCaso(lampada, contesto);
  const { m, altezzaMm, sagoma } = caso;
  if (!sagoma) return null;
  const { raggioMm, fianco } = sagoma;
  const raggioTra = (daMm: number, aMm: number) =>
    raggioMinimoTra(fianco, daMm / altezzaMm, aMm / altezzaMm) * raggioMm;

  const vano = postoVano(lampada, contesto.fondoParalume, m);
  const ingombri: IngombroInterno[] = [];
  const aggiungi = (
    tipo: IngombroInterno['tipo'],
    [daMm, aMm]: [number, number],
    [daRaggioMm, aRaggioMm]: [number, number],
  ) => {
    if (aMm > daMm && aRaggioMm > daRaggioMm)
      ingombri.push({ tipo, daMm, aMm, daRaggioMm, aRaggioMm });
  };
  if (lampada.tipo === 'terra') {
    const fondo = raggioMassimo(contesto.fondoParalume ?? []);
    const sede = altezzaMm - BORDO_ZOCCOLO_MM;
    const vuoto = Math.min(raggioTra(0, altezzaMm) - m.parete, fondo - PARETE_MINIMA_MM);
    aggiungi('vuoto', [0, sede], [0, vuoto]);
    aggiungi('sede', [sede, altezzaMm], [0, fondo && fondo + m.gioco]);
  } else {
    const innesto = innestoBase(lampada, m);
    const centro = raggioCentro(innesto, m);
    const foro = innesto ? raggioForoCavo(m) : m.raggioRaccordo;
    const incasso = (vano?.posizione === 'sotto' ? vano.misure.cima : 0) + m.incasso.profondita;
    const quote: [number, number] = innesto ? [altezzaMm - m.incastro, altezzaMm] : [0, incasso];
    aggiungi('innesto', [0, altezzaMm], [0, foro]);
    aggiungi('innesto', quote, [0, centro]);
    if (conSabbia(lampada)) {
      const soffitto = altezzaMm - m.parete;
      const dentro = raggioTra(0, soffitto) - m.parete;
      aggiungi('sabbia', [0, soffitto], [centro + m.parete, dentro]);
    }
  }
  if (vano) {
    const { finestraMm, misure } = vano;
    aggiungi(
      'vano',
      [misure.fondo, misure.cima],
      [Math.max(0, finestraMm - misure.lunghezza), finestraMm],
    );
  }
  const cielo = altezzaCanaleMm(lampada, m);
  const bordo =
    raggioMm *
    Math.max(
      ...quoteFianco(fianco, altezzaMm, raggioMm, 1)
        .filter((h) => h * altezzaMm <= cielo)
        .map((h) => raggioFianco(fianco, h)),
    );
  aggiungi('canale', [0, cielo], [0, bordo]);

  const minimi = vuoti(caso).map((v) => ({
    ...fasciaVuoto(v, altezzaMm),
    r: v.conParete / raggioMm,
  }));
  const cima = piano(caso)?.limite;
  if (typeof cima === 'number') minimi.push({ da: 1, a: 1, r: cima / 2 / raggioMm });
  return {
    altezzaMm,
    raggioMm,
    ingombri,
    minimi,
    solcoMm: conCavo(lampada)
      ? Math.max(0, bordo - raggioFianco(fianco, cielo / altezzaMm) * raggioMm)
      : 0,
  };
}

/** Limite di sicurezza: ogni passo può solo allargare o alzare, quindi ne bastano pochi. */
const PASSI_MASSIMI = 100;

/**
 * Lampada con tutte le correzioni automatiche applicate, una alla volta: una correzione può far
 * scattare un'altra regola. Le regole di sola attenzione non cambiano niente.
 */
export function correggiBase(lampada: ParametriLampada, contesto: ContestoBase): ParametriLampada {
  let attuale = lampada;
  for (let i = 0; i < PASSI_MASSIMI; i++) {
    const fuori = applicaRegole(REGOLE_AUTOMATICHE, attuale, contesto).find(
      (r) => r.esito === 'corretta',
    );
    if (!fuori?.correzione) break;
    attuale = { ...attuale, ...fuori.correzione };
  }
  return attuale;
}
