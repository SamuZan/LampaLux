import { baseConDiametro } from '../geometry/supporto/regoleBase.ts';
import { ALTEZZE_OCCHI } from '../data/circadiano.ts';
import { luminanzaZenitCdM2 } from '../physics/cielo.ts';
import type { Vec3 } from '../physics/distribuzione.ts';
import type { MappaTrasmissione } from '../physics/gobo.ts';
import type {
  AperturaStanza,
  CieloAdesso,
  IngombroLampada,
  IngressoGiorno,
  IngressoIlluminamento,
} from '../physics/illuminamento.ts';
import type { TipoApertura } from '../physics/riepilogoLux.ts';
import type { Bande } from '../physics/spettro.ts';
import {
  direzioneSoleStanza,
  illuminamentoSoleNormale,
  istanteLocale,
  posizioneSole,
  type AperturaSole,
  type Cielo,
  type PosizioneSole,
} from '../physics/sole.ts';
import { riflessioneVetro } from '../physics/vetro.ts';
import type { Progetto } from '../store/schema.ts';
import type { MisureLampada } from './misureLampada.ts';
import {
  limitaApertura,
  parteLiberaOscurante,
  sistemaParete,
  type Apertura,
  type MisureStanza,
  type Rettangolo,
  type Stanza,
} from './stanza.ts';

/**
 * Dal progetto all'ingresso del calcolo dei lux (src/physics/illuminamento.ts, compito 5.3c).
 * Funzioni pure: le usa `useIlluminamentoStanza.ts`.
 */

/** Distanza minima del centro della lampadina da pavimento e soffitto (m), per restare dentro. */
const MARGINE_SORGENTE_M = 0.01;

/**
 * Finestre e porte aperte nelle coordinate **assolute** del calcolo (u = x per le pareti frontale
 * e posteriore, u = y per sinistra e destra), dopo averle riportate dentro la parete come nella
 * scena. Le porte chiuse sono parete. Il vetro rimanda nella stanza la sua riflettanza per la luce
 * diffusa (src/physics/vetro.ts); senza vetro (o porta aperta) tutta la luce esce. Tende e
 * tapparelle non sono considerate: manca un dato con fonte sulla loro riflettanza.
 */
export function apertureIlluminamento(
  aperture: Stanza['aperture'],
  misure: MisureStanza,
): AperturaStanza[] {
  return aperture
    .filter((a) => a.tipo === 'finestra' || a.aperta)
    .map((grezza) => {
      const a = limitaApertura(grezza, misure);
      const vetro = a.tipo === 'porta' ? 'nessuno' : a.vetro;
      return {
        id: a.id,
        parete: a.parete,
        ...rettangoloAssoluto(a, { u0: 0, u1: a.larghezzaM, v0: 0, v1: a.altezzaM }, misure),
        riflettanza: riflessioneVetro(vetro).diffusa,
      };
    });
}

/**
 * Rettangolo `r` in coordinate dell'apertura (u dal suo bordo sinistro visto dall'interno, v dal
 * fondo) portato nelle coordinate assolute del calcolo.
 */
function rettangoloAssoluto(
  a: Apertura,
  r: Rettangolo,
  misure: MisureStanza,
): { u0M: number; u1M: number; z0M: number; z1M: number } {
  const s = sistemaParete(a.parete, misure.larghezzaM, misure.profonditaM);
  const asse = a.parete === 'frontale' || a.parete === 'posteriore' ? 0 : 1;
  const inizio = s.origine[asse] + s.direzione[asse] * (a.posizioneM + r.u0);
  const fine = s.origine[asse] + s.direzione[asse] * (a.posizioneM + r.u1);
  return {
    u0M: Math.min(inizio, fine),
    u1M: Math.max(inizio, fine),
    z0M: a.altezzaDalPavimentoM + r.v0,
    z1M: a.altezzaDalPavimentoM + r.v1,
  };
}

/**
 * Aperture da cui può entrare il sole (compito 6.1a), in coordinate assolute: finestre (con il
 * loro vetro), porte aperte (vano libero) e porte chiuse con il vetro. Solo la parte non coperta
 * da tenda o tapparella: l'oscurante chiuso si considera opaco (manca un dato con fonte sulla
 * trasmissione dei tessuti). Le porte chiuse senza vetro sono parete.
 */
export function apertureSole(aperture: Stanza['aperture'], misure: MisureStanza): AperturaSole[] {
  return aperture.flatMap((grezza) => {
    const a = limitaApertura(grezza, misure);
    const portaAperta = a.tipo === 'porta' && a.aperta;
    if (a.tipo === 'porta' && !a.aperta && a.vetro === 'nessuno') return [];
    const libera = portaAperta
      ? { u0: 0, u1: a.larghezzaM, v0: 0, v1: a.altezzaM }
      : parteLiberaOscurante(a);
    if (!libera) return [];
    return [
      {
        id: a.id,
        parete: a.parete,
        ...rettangoloAssoluto(a, libera, misure),
        vetro: portaAperta ? 'nessuno' : a.vetro,
      },
    ];
  });
}

/** Tipo (finestra o porta) di ogni apertura, per `riepilogoIlluminamento`. */
export function tipiAperture(aperture: Stanza['aperture']): Record<string, TipoApertura> {
  return Object.fromEntries(aperture.map((a) => [a.id, a.tipo]));
}

/**
 * Volumi occupati dalla lampada (cilindri verticali), per escludere dal calcolo dei lux i punti
 * del pavimento e del piano di lavoro che stanno sotto il suo corpo (src/physics/illuminamento.ts,
 * `ingombri`). `posizione` è quella di `posizioneLampada` (zM = quota d'appoggio, o del rosone per
 * le sospensioni), `misure` quelle di `misureLampada`. La base, se c'è, è un cilindro a sé (tondo
 * anche se la pianta è un'altra: prudente); per le
 * lampade da terra il paralume arriva fino al pavimento (zoccolo compreso); lo stelo, più sottile
 * del passo della griglia, non conta.
 */
export function ingombriLampada(
  lampada: Progetto['lampada'],
  posizione: { xM: number; yM: number; zM: number },
  misure: MisureLampada,
): IngombroLampada[] {
  const { xM, yM, zM } = posizione;
  const fondoParalume = zM + misure.quota;
  const cima = fondoParalume + misure.altezza;
  const ingombri: IngombroLampada[] = [];
  if (baseConDiametro(lampada)) {
    const altezzaBase = lampada.base.altezzaMm / 1000;
    ingombri.push({
      xM,
      yM,
      raggioM: lampada.base.diametroMm / 2000,
      z0M: zM,
      z1M: zM + altezzaBase,
    });
  }
  const z0M = lampada.tipo === 'terra' ? Math.min(zM, fondoParalume) : fondoParalume;
  ingombri.push({ xM, yM, raggioM: misure.raggio, z0M, z1M: cima });
  return ingombri;
}

export interface SorgenteProgetto {
  /** Centro della lampadina nella stanza (m), come la luce puntiforme della scena. */
  centroM: Vec3;
  flussoLm: number;
  mappa: MappaTrasmissione;
  quoteBande: Bande;
}

/**
 * Cielo e sole adesso per il calcolo dei lux (compito 6.1b): direzione del sole nella stanza,
 * luminanza del cielo allo zenit e illuminamento del sole. Di notte luminanza e sole valgono zero.
 */
export function cieloAdesso(
  posizione: PosizioneSole,
  orientamentoNordDeg: number,
  cielo: Cielo,
): CieloAdesso {
  return {
    cielo,
    direzioneSole: direzioneSoleStanza(posizione, orientamentoNordDeg),
    luminanzaZenitCdM2: luminanzaZenitCdM2(cielo, posizione.altezzaDeg),
    illuminamentoSoleNormaleLx: illuminamentoSoleNormale(posizione.altezzaDeg, cielo),
  };
}

/**
 * Luce del giorno del progetto (compito 6.1b): null in modalità «notte». Senza latitudine e
 * longitudine il sole non si conosce: `adesso` = null e si calcola solo il fattore di luce diurna.
 */
export function ingressoGiorno(
  stanza: Stanza,
  simulazione: Pick<Progetto['simulazione'], 'modalita' | 'data' | 'minutiDelGiorno' | 'cielo'>,
): IngressoGiorno | null {
  if (simulazione.modalita !== 'giorno') return null;
  const misure = {
    larghezzaM: stanza.larghezzaM,
    profonditaM: stanza.profonditaM,
    altezzaM: stanza.altezzaM,
  };
  const aperture = apertureSole(stanza.aperture, misure);
  const { latitudine, longitudine, orientamentoNordDeg } = stanza.geo;
  if (latitudine === null || longitudine === null) return { aperture, adesso: null };
  const posizione = posizioneSole(
    istanteLocale(simulazione.data, simulazione.minutiDelGiorno),
    latitudine,
    longitudine,
  );
  return { aperture, adesso: cieloAdesso(posizione, orientamentoNordDeg, simulazione.cielo) };
}

/**
 * Ingresso completo del calcolo; il centro della lampadina è tenuto dentro la stanza. `sorgente`
 * null = lampada che non illumina (di giorno, spenta o senza lampadina); `giorno` da
 * `ingressoGiorno`.
 */
export function ingressoIlluminamento(
  stanza: Stanza,
  altezzaPianoLavoroM: number,
  sorgente: SorgenteProgetto | null,
  ingombri: readonly IngombroLampada[] = [],
  giorno: IngressoGiorno | null = null,
): IngressoIlluminamento {
  const misure = {
    larghezzaM: stanza.larghezzaM,
    profonditaM: stanza.profonditaM,
    altezzaM: stanza.altezzaM,
  };
  const dentro = (v: number, max: number) =>
    Math.min(Math.max(v, MARGINE_SORGENTE_M), max - MARGINE_SORGENTE_M);
  return {
    misure,
    riflettanze: {
      pareti: stanza.superfici.pareti.riflettanza,
      soffitto: stanza.superfici.soffitto.riflettanza,
      pavimento: stanza.superfici.pavimento.riflettanza,
    },
    aperture: apertureIlluminamento(stanza.aperture, misure),
    sorgente: sorgente && {
      posizioneM: [
        dentro(sorgente.centroM[0], misure.larghezzaM),
        dentro(sorgente.centroM[1], misure.profonditaM),
        dentro(sorgente.centroM[2], misure.altezzaM),
      ],
      rotazioneDeg: stanza.lampada.rotazioneDeg,
      flussoLm: sorgente.flussoLm,
      mappa: sorgente.mappa,
      quoteBande: sorgente.quoteBande,
    },
    giorno,
    altezzaPianoLavoroM: Math.min(
      Math.max(altezzaPianoLavoroM, 0),
      misure.altezzaM - MARGINE_SORGENTE_M,
    ),
    ingombri,
    altezzeOcchiM: ALTEZZE_OCCHI.map((a) => a.altezzaM),
  };
}
