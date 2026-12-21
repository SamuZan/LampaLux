import { getPosition, getTimes } from 'suncalc';
import {
  ESTINZIONE_SOLE_SERENO,
  ILLUMINAMENTO_SOLARE_COSTANTE_LX,
  MASSA_ARIA_KASTEN_YOUNG,
} from './constants.ts';
import type { Cielo } from './cielo.ts';
import type { Vec3 } from './distribuzione.ts';
import { trasmissioneVetro, type TipoVetro } from './vetro.ts';

/**
 * Sole nella stanza (compito 6.1a): posizione del sole con suncalc, direzione nel sistema della
 * stanza, illuminamento diretto con cielo sereno e luce diretta che entra da finestre e porte.
 * Spiegazione: docs/fisica.md, «Sole». Funzioni pure.
 *
 * Sistema della stanza (m, come src/physics/illuminamento.ts): origine nell'angolo
 * frontale-sinistro del pavimento, x verso la parete destra, y verso la posteriore, z in alto. La
 * parete frontale guarda verso l'esterno (−y) con l'azimut `orientamentoNordDeg`.
 */

const RAD = Math.PI / 180;

export interface PosizioneSole {
  /** Altezza sull'orizzonte (gradi), con la rifrazione dell'atmosfera; negativa di notte. */
  altezzaDeg: number;
  /** Azimut dal nord in senso orario (gradi): 90 = est, 180 = sud. */
  azimutDeg: number;
}

export type { Cielo } from './cielo.ts';

/** Posizione del sole in un istante (UTC dentro `Date`) a latitudine e longitudine date (gradi). */
export function posizioneSole(
  istante: Date,
  latitudine: number,
  longitudine: number,
): PosizioneSole {
  const { altitude, azimuth } = getPosition(istante, latitudine, longitudine);
  return { altezzaDeg: altitude, azimutDeg: azimuth };
}

/**
 * Scarto del fuso orario in un istante, in minuti, con il segno di `Date.getTimezoneOffset`
 * (UTC − ora locale: −60 per l'ora solare di Roma, −120 per l'ora legale).
 */
export type ScartoFuso = (istante: Date) => number;

/** Il fuso del dispositivo. */
export const fusoDispositivo: ScartoFuso = (istante) => istante.getTimezoneOffset();

/**
 * Come si legge un'ora d'orologio nel fuso: `normale`; `inesistente` se in quel giorno l'orologio la
 * salta (inizio dell'ora legale: in Italia il 29/03/2026 dalle 2:00 si passa alle 3:00); `doppia`
 * se l'orologio la segna due volte (fine dell'ora legale: il 25/10/2026 dalle 3:00 si torna alle
 * 2:00).
 */
export type TipoOraLocale = 'normale' | 'inesistente' | 'doppia';

const MINUTO_MS = 60000;

/**
 * Istante della data (AAAA-MM-GG) e dell'ora d'orologio (minuti dalla mezzanotte) nel fuso
 * `scarto` (predefinito: il **fuso del dispositivo**; il progetto non conosce il fuso del luogo, e
 * per una stanza in un altro fuso l'ora va letta come ora del dispositivo). Al cambio dell'ora:
 * - ora **inesistente**: l'istante del salto (tutte le ore saltate danno lo stesso istante, così
 *   l'animazione dell'ora non torna mai indietro e non ripete un'ora già vista);
 * - ora **doppia**: la prima volta, ancora con l'ora legale.
 */
export function oraLocale(
  dataIso: string,
  minutiDelGiorno: number,
  scarto: ScartoFuso = fusoDispositivo,
): { istante: Date; tipo: TipoOraLocale } {
  const [anno, mese, giorno] = dataIso.split('-').map(Number);
  if (!anno || !mese || !giorno) throw new RangeError(`Data non valida: ${dataIso}`);
  // L'ora d'orologio letta come se fosse UTC; l'istante vero è questo più lo scarto del fuso.
  const ingenuo = Date.UTC(anno, mese - 1, giorno, 0, minutiDelGiorno);
  // Gli scarti possibili: quelli di mezza giornata prima e dopo (i cambi d'ora sono rari).
  const scarti = [...new Set([-12, 12].map((h) => scarto(new Date(ingenuo + h * 3600000))))];
  const validi = scarti
    .map((s) => ingenuo + s * MINUTO_MS)
    .filter((t) => scarto(new Date(t)) * MINUTO_MS === t - ingenuo)
    .sort((a, b) => a - b);
  const primo = validi[0];
  if (primo !== undefined) {
    return { istante: new Date(primo), tipo: validi.length > 1 ? 'doppia' : 'normale' };
  }
  // Ora saltata: l'istante del salto è tra i due candidati; si cerca al minuto.
  const [a, b] = scarti.map((s) => ingenuo + s * MINUTO_MS).sort((x, y) => x - y);
  let prima = a ?? ingenuo;
  let dopo = b ?? ingenuo;
  const scartoPrima = scarto(new Date(prima));
  while (dopo - prima > MINUTO_MS) {
    const mezzo = prima + Math.floor((dopo - prima) / 2 / MINUTO_MS) * MINUTO_MS;
    if (scarto(new Date(mezzo)) === scartoPrima) prima = mezzo;
    else dopo = mezzo;
  }
  return { istante: new Date(dopo), tipo: 'inesistente' };
}

/** Istante di un'ora d'orologio (vedi `oraLocale`, che dice anche se l'ora è saltata o doppia). */
export function istanteLocale(
  dataIso: string,
  minutiDelGiorno: number,
  scarto: ScartoFuso = fusoDispositivo,
): Date {
  return oraLocale(dataIso, minutiDelGiorno, scarto).istante;
}

/**
 * Versore verso il sole nel sistema della stanza. Vista dall'alto un azimut più grande è più in
 * senso orario; l'azimut della parete frontale corrisponde a −y (come `direzioneAzimut` in
 * src/render/stanza.ts, che orienta la bussola dello step 5).
 */
export function direzioneSoleStanza(sole: PosizioneSole, orientamentoNordDeg: number): Vec3 {
  const a = (orientamentoNordDeg - sole.azimutDeg) * RAD;
  const h = sole.altezzaDeg * RAD;
  return [Math.sin(a) * Math.cos(h), -Math.cos(a) * Math.cos(h), Math.sin(h)];
}

/** Massa d'aria relativa (Kasten e Young, 1989) per un sole all'altezza data; ∞ sotto l'orizzonte. */
export function massaAria(altezzaDeg: number): number {
  const z = 90 - altezzaDeg;
  if (z > 90) return Infinity;
  const { a, bDeg, c } = MASSA_ARIA_KASTEN_YOUNG;
  return 1 / (Math.cos(z * RAD) + a * (bDeg - z) ** -c);
}

/**
 * Illuminamento del sole su una superficie perpendicolare ai raggi (lx): con cielo sereno
 * E = E0 · e^(−K0·m) (Nurick, 2014); con cielo coperto il sole non si vede e la luce diretta è
 * nulla (la luce del cielo è in src/physics/cielo.ts). Zero con il sole sotto l'orizzonte.
 */
export function illuminamentoSoleNormale(altezzaDeg: number, cielo: Cielo): number {
  if (cielo === 'coperto' || altezzaDeg <= 0) return 0;
  return (
    ILLUMINAMENTO_SOLARE_COSTANTE_LX * Math.exp(-ESTINZIONE_SOLE_SERENO * massaAria(altezzaDeg))
  );
}

export type PareteStanza = 'frontale' | 'destra' | 'posteriore' | 'sinistra';

/**
 * Parte di un'apertura da cui il sole può passare, in coordinate **assolute** come le aperture di
 * illuminamento.ts (u = x per frontale e posteriore, u = y per sinistra e destra; z in alto): la
 * parte non coperta da tenda o tapparella. `vetro` = 'nessuno' per i vani liberi (porte aperte).
 */
export interface AperturaSole {
  id: string;
  parete: PareteStanza;
  u0M: number;
  u1M: number;
  z0M: number;
  z1M: number;
  vetro: TipoVetro;
}

/** Normale verso l'esterno di ogni parete. */
export const NORMALE_ESTERNA: Readonly<Record<PareteStanza, Vec3>> = {
  frontale: [0, -1, 0],
  posteriore: [0, 1, 0],
  sinistra: [-1, 0, 0],
  destra: [1, 0, 0],
};

/** Apertura con la frazione di luce del sole che la attraversa adesso. */
export interface PassaggioSole extends AperturaSole {
  /** Trasmissione del vetro all'angolo del sole; 0 se il sole è dall'altra parte della parete. */
  trasmissione: number;
  /** Coseno dell'angolo tra i raggi e la normale della parete. */
  cosIncidenza: number;
}

const dot = (p: Vec3, q: Vec3) => p[0] * q[0] + p[1] * q[1] + p[2] * q[2];

/** Per ogni apertura, quanta luce del sole (direzione `d` verso il sole) passa adesso. */
export function passaggiSole(aperture: readonly AperturaSole[], d: Vec3): PassaggioSole[] {
  return aperture.map((a) => {
    const cos = dot(NORMALE_ESTERNA[a.parete], d);
    return {
      ...a,
      cosIncidenza: Math.max(0, cos),
      trasmissione: cos > 0 && d[2] > 0 ? trasmissioneVetro(a.vetro, cos) : 0,
    };
  });
}

export interface MisureScatola {
  larghezzaM: number;
  profonditaM: number;
  altezzaM: number;
}

/**
 * Dove esce dalla stanza il raggio che parte da `p` verso il sole: parete (o soffitto) e
 * coordinate assolute (u, z) del punto d'uscita. null se il punto è fuori dalla stanza.
 */
export function uscitaVersoSole(
  p: Vec3,
  d: Vec3,
  m: MisureScatola,
): { parete: PareteStanza | 'soffitto'; u: number; z: number } | null {
  const eps = 1e-9;
  const fuori =
    p[0] < -eps ||
    p[0] > m.larghezzaM + eps ||
    p[1] < -eps ||
    p[1] > m.profonditaM + eps ||
    p[2] < -eps ||
    p[2] > m.altezzaM + eps;
  if (fuori) return null;
  const uscita: { t: number; parete: PareteStanza | 'soffitto' } = {
    t: Infinity,
    parete: 'soffitto',
  };
  const prova = (ti: number, quale: PareteStanza | 'soffitto') => {
    if (ti < uscita.t) {
      uscita.t = ti;
      uscita.parete = quale;
    }
  };
  if (d[0] > 0) prova((m.larghezzaM - p[0]) / d[0], 'destra');
  else if (d[0] < 0) prova(-p[0] / d[0], 'sinistra');
  if (d[1] > 0) prova((m.profonditaM - p[1]) / d[1], 'posteriore');
  else if (d[1] < 0) prova(-p[1] / d[1], 'frontale');
  if (d[2] > 0) prova((m.altezzaM - p[2]) / d[2], 'soffitto');
  const { t, parete } = uscita;
  if (!Number.isFinite(t)) return null;
  const q: Vec3 = [p[0] + t * d[0], p[1] + t * d[1], p[2] + t * d[2]];
  const lungoX = parete === 'frontale' || parete === 'posteriore';
  return { parete, u: lungoX ? q[0] : q[1], z: q[2] };
}

/**
 * Trasmissione del sole lungo il raggio da `p` verso il sole: quella dell'apertura da cui il raggio
 * esce, 0 se esce da una parete piena o dal soffitto. Arredi e lampada non sono considerati.
 */
export function trasmissioneVersoSole(
  p: Vec3,
  d: Vec3,
  passaggi: readonly PassaggioSole[],
  m: MisureScatola,
): number {
  if (d[2] <= 0) return 0;
  const uscita = uscitaVersoSole(p, d, m);
  if (!uscita || uscita.parete === 'soffitto') return 0;
  const a = passaggi.find(
    (x) =>
      x.parete === uscita.parete &&
      uscita.u >= x.u0M &&
      uscita.u <= x.u1M &&
      uscita.z >= x.z0M &&
      uscita.z <= x.z1M,
  );
  return a?.trasmissione ?? 0;
}

/**
 * Illuminamento diretto del sole (lx) nel punto `p` di una superficie con normale `n` (verso la
 * stanza): En · T · cos θ, con En l'illuminamento normale e T la trasmissione dell'apertura da cui
 * passa il raggio.
 */
export function luxSoleDiretto(
  p: Vec3,
  n: Vec3,
  d: Vec3,
  illuminamentoNormaleLx: number,
  passaggi: readonly PassaggioSole[],
  m: MisureScatola,
): number {
  const cos = dot(n, d);
  if (cos <= 0 || illuminamentoNormaleLx <= 0) return 0;
  return illuminamentoNormaleLx * cos * trasmissioneVersoSole(p, d, passaggi, m);
}

/** Lumen del sole che entrano da ogni apertura: En · T · area · cos θ. */
export function lumenSoleEntranti(
  passaggi: readonly PassaggioSole[],
  illuminamentoNormaleLx: number,
): number {
  return passaggi.reduce(
    (s, a) =>
      s +
      illuminamentoNormaleLx *
        a.trasmissione *
        a.cosIncidenza *
        Math.max(0, a.u1M - a.u0M) *
        Math.max(0, a.z1M - a.z0M),
    0,
  );
}

/**
 * Ora d'orologio (minuti dalla mezzanotte, nel fuso `scarto`) di un istante del giorno `dataIso`;
 * null se nel fuso cade in un altro giorno. È l'ora segnata dall'orologio anche nei giorni del
 * cambio dell'ora (non i minuti passati dalla mezzanotte).
 */
function minutiNelGiorno(istante: Date | null, dataIso: string, scarto: ScartoFuso): number | null {
  if (!istante || Number.isNaN(istante.getTime())) return null;
  const orologio = new Date(istante.getTime() - scarto(istante) * MINUTO_MS);
  const giorno = orologio.toISOString().slice(0, 10);
  if (giorno !== dataIso) return null;
  return Math.round(
    orologio.getUTCHours() * 60 + orologio.getUTCMinutes() + orologio.getUTCSeconds() / 60,
  );
}

/**
 * Alba e tramonto (minuti dalla mezzanotte, fuso del dispositivo, come `istanteLocale`) con
 * suncalc: il bordo superiore del sole all'orizzonte, rifrazione compresa. null se quel giorno il
 * sole non sorge o non tramonta (vicino ai poli) o se l'evento cade in un altro giorno del fuso.
 */
export function albaTramonto(
  dataIso: string,
  latitudine: number,
  longitudine: number,
  scarto: ScartoFuso = fusoDispositivo,
): { alba: number | null; tramonto: number | null } {
  const { sunrise, sunset } = getTimes(
    istanteLocale(dataIso, 12 * 60, scarto),
    latitudine,
    longitudine,
  );
  return {
    alba: minutiNelGiorno(sunrise, dataIso, scarto),
    tramonto: minutiNelGiorno(sunset, dataIso, scarto),
  };
}

/** Intervallo di minuti del giorno [da, a): `a` è il primo minuto campionato senza sole. */
export interface IntervalloMinuti {
  daMinuti: number;
  aMinuti: number;
}

/**
 * Quando il sole diretto raggiunge il punto `p` della stanza (per esempio il centro del paralume)
 * nel giorno `dataIso`, con cielo sereno: un campione ogni `passoMinuti`, e il punto è al sole se il
 * raggio verso il sole esce da un'apertura (`trasmissioneVersoSole` > 0). Arredi e paralume stesso
 * non fanno ombra. Ogni intervallo è preciso quanto il passo.
 */
export function intervalliSoleSuPunto(
  dataIso: string,
  latitudine: number,
  longitudine: number,
  orientamentoNordDeg: number,
  aperture: readonly AperturaSole[],
  misure: MisureScatola,
  p: Vec3,
  passoMinuti = 5,
): IntervalloMinuti[] {
  if (!(passoMinuti > 0)) throw new RangeError(`Passo non valido: ${passoMinuti}`);
  const intervalli: IntervalloMinuti[] = [];
  let inizio: number | null = null;
  for (let m = 0; m < 1440; m += passoMinuti) {
    const sole = posizioneSole(istanteLocale(dataIso, m), latitudine, longitudine);
    let alSole = false;
    if (sole.altezzaDeg > 0) {
      const d = direzioneSoleStanza(sole, orientamentoNordDeg);
      alSole = trasmissioneVersoSole(p, d, passaggiSole(aperture, d), misure) > 0;
    }
    if (alSole && inizio === null) inizio = m;
    if (!alSole && inizio !== null) {
      intervalli.push({ daMinuti: inizio, aMinuti: m });
      inizio = null;
    }
  }
  if (inizio !== null) intervalli.push({ daMinuti: inizio, aMinuti: 1440 });
  return intervalli;
}
