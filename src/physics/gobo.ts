import { convertRgbToLrgb, convertXyz65ToRgb } from 'culori/fn';
import { xyzDaSpettro } from './colore.ts';
import type { Vec3 } from './distribuzione.ts';
import {
  simulaParalume,
  type MaterialeParete,
  type SorgenteParalume,
  type TriangoloParalume,
} from './paralume.ts';
import { bilancioParete, bilancioPareteDiffusa, frazioneNonDiffusa } from './parete.ts';
import { bersagli, dot, normalizza, primoColpito, type Bersaglio } from './raggi.ts';
import { filtraPerBande, N_BANDE, type Spettro } from './spettro.ts';

/**
 * Cubemap di trasmissione del paralume vista dal centro della lampadina, usata come «gobo» della
 * luce puntiforme della stanza (src/render/shaders/gobo.glsl). Spiegazione: docs/fisica.md,
 * «Gobo: cubemap di trasmissione».
 *
 * Ogni texel vale, per ogni banda del materiale, l'intensità che esce dal paralume in quella
 * direzione divisa per l'intensità di una lampadina isotropa con lo stesso flusso (Φ / 4π):
 * 1 ovunque per una lampadina isotropa senza paralume, 4π·D(d) per una lampadina nuda con la
 * distribuzione D. Così la mappa contiene anche il fascio della lampadina, e la luce della scena
 * può essere una luce puntiforme isotropa moltiplicata per la mappa.
 *
 * Direzioni nel sistema del paralume (mm, z verso l'alto). Facce e coordinate dei texel seguono la
 * convenzione delle cubemap di WebGL (+X, −X, +Y, −Y, +Z, −Z; riga 0 = t più piccolo), così lo
 * shader legge la mappa con la direzione così com'è.
 */

export const N_FACCE = 6;

export interface MappaTrasmissione {
  /** Texel per lato di ogni faccia. */
  lato: number;
  /**
   * Intensità relativa per banda, faccia per faccia, riga per riga: indice
   * ((faccia · lato + riga) · lato + colonna) · N_BANDE + banda.
   */
  bande: Float32Array;
  /** Penombra della luce diffusa con il diffusore (compito 9.2b); assente o null senza. */
  penombra?: PenombraGobo | null;
}

/** Direzione (non normalizzata) dalle coordinate sc, tc ∈ [−1, 1] di una faccia (convenzione WebGL). */
function direzioneFaccia(faccia: number, sc: number, tc: number): Vec3 {
  switch (faccia) {
    case 0:
      return [1, -tc, -sc];
    case 1:
      return [-1, -tc, sc];
    case 2:
      return [sc, 1, tc];
    case 3:
      return [sc, -1, -tc];
    case 4:
      return [sc, -tc, 1];
    default:
      return [-sc, -tc, -1];
  }
}

/** Direzione (unitaria) del centro del texel (colonna, riga) della faccia. */
export function direzioneTexel(faccia: number, colonna: number, riga: number, lato: number): Vec3 {
  const sc = ((colonna + 0.5) / lato) * 2 - 1;
  const tc = ((riga + 0.5) / lato) * 2 - 1;
  return normalizza(direzioneFaccia(faccia, sc, tc));
}

/** Texel che contiene la direzione: la stessa scelta che fa la GPU leggendo la cubemap. */
export function texelDaDirezione(
  [x, y, z]: Vec3,
  lato: number,
): { faccia: number; colonna: number; riga: number } {
  const ax = Math.abs(x);
  const ay = Math.abs(y);
  const az = Math.abs(z);
  let faccia: number;
  let sc: number;
  let tc: number;
  let ma: number;
  if (ax >= ay && ax >= az) {
    faccia = x >= 0 ? 0 : 1;
    ma = ax;
    sc = x >= 0 ? -z : z;
    tc = -y;
  } else if (ay >= az) {
    faccia = y >= 0 ? 2 : 3;
    ma = ay;
    sc = x;
    tc = y >= 0 ? z : -z;
  } else {
    faccia = z >= 0 ? 4 : 5;
    ma = az;
    sc = z >= 0 ? x : -x;
    tc = -y;
  }
  const indice = (c: number) =>
    Math.min(lato - 1, Math.max(0, Math.floor(((c / ma + 1) / 2) * lato)));
  return { faccia, colonna: indice(sc), riga: indice(tc) };
}

/**
 * Angolo solido esatto (sr) del texel: integrale di dω = ds dt / (1 + s² + t²)^(3/2) sul quadrato,
 * con la primitiva atan2(s·t, √(s² + t² + 1)). La somma su tutta la cubemap è 4π.
 */
export function angoloSolidoTexel(colonna: number, riga: number, lato: number): number {
  const f = (s: number, t: number) => Math.atan2(s * t, Math.sqrt(s * s + t * t + 1));
  const s0 = (colonna / lato) * 2 - 1;
  const s1 = ((colonna + 1) / lato) * 2 - 1;
  const t0 = (riga / lato) * 2 - 1;
  const t1 = ((riga + 1) / lato) * 2 - 1;
  return f(s1, t1) - f(s0, t1) - f(s1, t0) + f(s0, t0);
}

/** Griglia grossolana di celle (cubemap più piccola) con i triangoli che potrebbero cadervi. */
const LATO_CELLE = 8;

const angolo = (cos: number) => Math.acos(Math.max(-1, Math.min(1, cos)));

/**
 * Un triangolo va in una cella se i due coni (cella e triangolo) si toccano: angolo tra i centri
 * ≤ somma dei raggi angolari.
 */
function indiceCelle(bersagliParete: readonly Bersaglio[]): Bersaglio[][] {
  const raggi = bersagliParete.map((t) => angolo(t.cosRaggio));
  const raggioMassimo = raggi.reduce((m, r) => Math.max(m, r), 0);
  const celle: Bersaglio[][] = [];
  for (let f = 0; f < N_FACCE; f++) {
    for (let r = 0; r < LATO_CELLE; r++) {
      for (let c = 0; c < LATO_CELLE; c++) {
        const centro = direzioneTexel(f, c, r, LATO_CELLE);
        // Raggio angolare della cella: l'angolo più grande tra il centro e i quattro spigoli.
        const spigoli = [0, 1].flatMap((i) =>
          [0, 1].map((j) =>
            normalizza(
              direzioneFaccia(f, ((c + i) / LATO_CELLE) * 2 - 1, ((r + j) / LATO_CELLE) * 2 - 1),
            ),
          ),
        );
        const raggioCella = angolo(Math.min(...spigoli.map((s) => dot(centro, s))));
        // Primo filtro con il triangolo più grande (un solo coseno per cella), poi quello esatto.
        const sogliaLarga =
          raggioCella + raggioMassimo >= Math.PI ? -1 : Math.cos(raggioCella + raggioMassimo);
        const lista: Bersaglio[] = [];
        bersagliParete.forEach((t, k) => {
          const cos = dot(centro, t.centro);
          if (cos < sogliaLarga - 1e-9) return;
          if (angolo(cos) <= raggioCella + (raggi[k] ?? 0) + 1e-9) lista.push(t);
        });
        celle.push(lista);
      }
    }
  }
  return celle;
}

/**
 * Larghezza della penombra su una parete (triangoli simili): una sorgente di diametro d vista dal
 * bordo di un foro a distanza Lp proietta il bordo sfumato su una fascia d · (Lw − Lp) / Lp, con Lw
 * la distanza della parete lungo lo stesso raggio. La usano «ricrea l'ombra» (compito 8.5a, con il
 * diametro della lampadina o del kit LED) e il gobo con il diffusore (compito 9.2b).
 */
export function larghezzaPenombraMm(
  diametroSorgenteMm: number,
  distanzaPareteMm: number,
  distanzaParalumeMm: number,
): number {
  return (diametroSorgenteMm * (distanzaPareteMm - distanzaParalumeMm)) / distanzaParalumeMm;
}

/**
 * Ampiezza angolare (rad) della penombra lontano dal paralume: la sorgente di diametro d vista dal
 * bordo di un foro a distanza Lp, 2·atan(d / 2Lp). È `larghezzaPenombraMm` per ogni millimetro
 * oltre il foro (Lw = Lp + 1), portata in angolo: non dipende da dove sta la parete della stanza.
 */
export function angoloPenombra(diametroSorgenteMm: number, distanzaParalumeMm: number): number {
  const perMm = larghezzaPenombraMm(diametroSorgenteMm, distanzaParalumeMm + 1, distanzaParalumeMm);
  return 2 * Math.atan(perMm / 2);
}

/** Diametro (mm) del diffusore attorno alla lampadina: il doppio della distanza orizzontale massima. */
function diametroOrizzontale(o: Vec3, triangoli: readonly TriangoloParalume[]): number {
  let r = 0;
  for (const t of triangoli) {
    if (t.aperto) continue;
    for (const v of [t.a, t.b, t.c]) r = Math.max(r, Math.hypot(v[0] - o[0], v[1] - o[1]));
  }
  return 2 * r;
}

/** Anelli di campioni della sfocatura: raggi in unità di σ (fino a 2,5σ), 6k campioni sull'anello k. */
const ANELLI_SFOCATURA = 6;

/**
 * Sfocatura gaussiana di deviazione standard `sigma` (rad) della mappa sulla sfera, banda per banda.
 * Per non perdere i fori piccoli tra un campione e l'altro si legge un livello ridotto della mappa
 * (ogni texel è la media dei quattro sotto, pesata con l'angolo solido) con i texel larghi circa
 * σ/2, su anelli di campioni attorno alla direzione del texel. Alla fine ogni banda si riscala
 * perché l'integrale sulla sfera resti quello di prima: la sfocatura sposta la luce, non la crea.
 */
function sfocaSfera(valori: Float64Array, lato: number, sigma: number): Float64Array {
  const nTexel = N_FACCE * lato * lato;
  const pesi = new Float64Array(nTexel);
  for (let f = 0; f < N_FACCE; f++)
    for (let r = 0; r < lato; r++)
      for (let c = 0; c < lato; c++)
        pesi[(f * lato + r) * lato + c] = angoloSolidoTexel(c, r, lato);

  // Livelli ridotti finché il texel è più stretto di σ/2.
  let livello = { lato, valori, pesi };
  while (livello.lato % 2 === 0 && (Math.PI / 2 / livello.lato) * 2 <= sigma / 2) {
    const l = livello.lato / 2;
    const v = new Float64Array(N_FACCE * l * l * N_BANDE);
    const w = new Float64Array(N_FACCE * l * l);
    for (let f = 0; f < N_FACCE; f++) {
      for (let r = 0; r < l; r++) {
        for (let c = 0; c < l; c++) {
          const k = (f * l + r) * l + c;
          for (const [dr, dc] of [
            [0, 0],
            [0, 1],
            [1, 0],
            [1, 1],
          ] as const) {
            const kk = (f * livello.lato + 2 * r + dr) * livello.lato + 2 * c + dc;
            const wk = livello.pesi[kk] ?? 0;
            w[k] = (w[k] ?? 0) + wk;
            for (let b = 0; b < N_BANDE; b++)
              v[k * N_BANDE + b] =
                (v[k * N_BANDE + b] ?? 0) + wk * (livello.valori[kk * N_BANDE + b] ?? 0);
          }
          for (let b = 0; b < N_BANDE; b++)
            v[k * N_BANDE + b] = (v[k * N_BANDE + b] ?? 0) / (w[k] ?? 1);
        }
      }
    }
    livello = { lato: l, valori: v, pesi: w };
  }

  // Campioni: raggio (rad), angolo sull'anello e peso gaussiano (il centro rappresenta un'area
  // circa 3/4 di quella di un campione sugli anelli).
  const campioni: { r: number; phi: number; peso: number }[] = [];
  for (let k = 0; k < ANELLI_SFOCATURA; k++) {
    const r = (k * sigma) / 2;
    const n = Math.max(1, 6 * k);
    for (let j = 0; j < n; j++) {
      campioni.push({
        r,
        phi: (2 * Math.PI * (j + (k % 2) / 2)) / n,
        peso: Math.exp(-(r * r) / (2 * sigma * sigma)) * (k === 0 ? 0.75 : 1),
      });
    }
  }

  const fuori = new Float64Array(nTexel * N_BANDE);
  for (let f = 0; f < N_FACCE; f++) {
    for (let r = 0; r < lato; r++) {
      for (let c = 0; c < lato; c++) {
        const k = (f * lato + r) * lato + c;
        const d = direzioneTexel(f, c, r, lato);
        // Base tangente: u ⟂ d, v = d × u.
        const ausilio: Vec3 = Math.abs(d[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0];
        const u = normalizza([
          ausilio[1] * d[2] - ausilio[2] * d[1],
          ausilio[2] * d[0] - ausilio[0] * d[2],
          ausilio[0] * d[1] - ausilio[1] * d[0],
        ]);
        const v: Vec3 = [
          d[1] * u[2] - d[2] * u[1],
          d[2] * u[0] - d[0] * u[2],
          d[0] * u[1] - d[1] * u[0],
        ];
        let somma = 0;
        for (const s of campioni) {
          const cr = Math.cos(s.r);
          const sr = Math.sin(s.r);
          const cp = Math.cos(s.phi);
          const sp = Math.sin(s.phi);
          const q: Vec3 = [
            cr * d[0] + sr * (cp * u[0] + sp * v[0]),
            cr * d[1] + sr * (cp * u[1] + sp * v[1]),
            cr * d[2] + sr * (cp * u[2] + sp * v[2]),
          ];
          const t = texelDaDirezione(q, livello.lato);
          const kk = (t.faccia * livello.lato + t.riga) * livello.lato + t.colonna;
          for (let b = 0; b < N_BANDE; b++)
            fuori[k * N_BANDE + b] =
              (fuori[k * N_BANDE + b] ?? 0) + s.peso * (livello.valori[kk * N_BANDE + b] ?? 0);
          somma += s.peso;
        }
        for (let b = 0; b < N_BANDE; b++)
          fuori[k * N_BANDE + b] = (fuori[k * N_BANDE + b] ?? 0) / somma;
      }
    }
  }

  // Stesso integrale sulla sfera, banda per banda.
  for (let b = 0; b < N_BANDE; b++) {
    let prima = 0;
    let dopo = 0;
    for (let k = 0; k < nTexel; k++) {
      prima += (pesi[k] ?? 0) * (valori[k * N_BANDE + b] ?? 0);
      dopo += (pesi[k] ?? 0) * (fuori[k * N_BANDE + b] ?? 0);
    }
    if (dopo > 0)
      for (let k = 0; k < nTexel; k++)
        fuori[k * N_BANDE + b] = (fuori[k * N_BANDE + b] ?? 0) * (prima / dopo);
  }
  return fuori;
}

/** Ampiezza della penombra del gobo con il diffusore: vedi `mappaTrasmissione`. */
export interface PenombraGobo {
  /** Diametro della sorgente estesa (il diffusore, mm). */
  diametroMm: number;
  /** Distanza mediana lampadina–paralume sui texel che colpiscono la parete (mm). */
  distanzaParalumeMm: number;
  /** Ampiezza angolare della penombra (rad), `angoloPenombra`. */
  angoloRad: number;
}

/**
 * Mappa di trasmissione del paralume. Per ogni texel, con d la sua direzione e G l'intensità
 * relativa (vedi in cima al file):
 *
 * - **apertura** (nessun triangolo pieno sulla strada): G = 4π·D(d), luce diretta senza ostacoli,
 *   più la luce dei rimbalzi che esce da fori e bocche, distribuita uniformemente sull'angolo solido
 *   delle aperture;
 * - **parete**: G = 4π·D(d)·T(θ) del primo passaggio, all'angolo d'incidenza vero sul triangolo
 *   (parete.ts), più la luce dei rimbalzi che attraversa la parete. Quest'ultima si distribuisce su
 *   tutte le direzioni della parete in proporzione alla trasmissione diffusa del triangolo colpito
 *   (fasce AMS più scure brillano meno).
 *
 * Con il **diffusore** (compito 9.2b) la luce diretta della lampadina passa intera solo dalle sue
 * bocche; attraverso la parete del diffusore prosegue dritta solo la parte non diffusa, il resto
 * arriva al paralume come luce diffusa (`simulaParalume` con il secondo strato). Per quella luce
 * la sorgente è la superficie del diffusore, non un punto: la sua parte della mappa (la quota dei
 * rimbalzi che viene dal diffusore) si sfoca con l'ampiezza della penombra
 * `angoloPenombra(diametro del diffusore, distanza mediana lampadina–paralume)`, la stessa regola
 * dei triangoli simili di «ricrea l'ombra» (sfocatura gaussiana con la varianza di una rampa larga
 * quanto la penombra, come `sfoca` in src/geometry/ombraInversa.ts). Restano nitide la luce diretta dalle bocche del diffusore e la
 * parte che lo attraversa senza essere diffusa (`frazioneNonDiffusa`: tutta per un materiale
 * trasparente, quasi niente per un PLA bianco).
 *
 * I totali dei rimbalzi vengono da `simulaParalume` (paralume.ts): la media della mappa sulla sfera,
 * pesata con l'angolo solido, è il fattore di uscita del paralume (a meno della discretizzazione
 * della luce diretta).
 */
export function mappaTrasmissione(
  sorgente: SorgenteParalume,
  triangoli: readonly TriangoloParalume[],
  materiali: readonly MaterialeParete[],
  lato: number,
  diffusore: readonly TriangoloParalume[] = [],
): MappaTrasmissione {
  if (!Number.isInteger(lato) || lato < 1) throw new RangeError(`Lato non valido: ${lato}`);
  const quattroPi = 4 * Math.PI;
  const bilancio = simulaParalume({ ...sorgente, flussoLm: 1 }, triangoli, materiali, diffusore);
  const { scalaPeso, suParetePerBanda, uscitaAperturePerBanda, daDiffusorePerBanda } =
    bilancio.cavita;
  const parete = bersagli(sorgente.posizioneMm, triangoli);
  const celle = indiceCelle(parete);
  const strato = bersagli(sorgente.posizioneMm, diffusore);
  const celleStrato = strato.length > 0 ? indiceCelle(strato) : null;
  const materialeDi = (t: TriangoloParalume): MaterialeParete => {
    const m = materiali[t.materiale];
    if (!m) throw new RangeError(`Materiale ${t.materiale} inesistente`);
    return m;
  };

  // Trasmissione per luce diffusa di ogni triangolo (per banda) e sua media sull'area della parete.
  const tDiffusa = new Map<Bersaglio, number[]>();
  const cache = new Map<string, number[]>();
  const mediaArea = new Array<number>(N_BANDE).fill(0);
  let areaParete = 0;
  for (const t of parete) {
    const m = materialeDi(t.triangolo);
    const chiave = `${t.triangolo.materiale}|${t.triangolo.spessoreMm}`;
    let td = cache.get(chiave);
    if (!td) {
      td = Array.from(
        { length: N_BANDE },
        (_, b) =>
          bilancioPareteDiffusa(
            m.indiceRifrazione,
            m.alphaPerMm[b] ?? 0,
            t.triangolo.spessoreMm,
            m.riflettanzaInfinita[b] ?? 0,
          ).trasmessa,
      );
      cache.set(chiave, td);
    }
    tDiffusa.set(t, td);
    areaParete += t.areaMm2;
    td.forEach((v, b) => (mediaArea[b] = (mediaArea[b] ?? 0) + v * t.areaMm2));
  }

  const nTexel = N_FACCE * lato * lato;
  const bande = new Float32Array(nTexel * N_BANDE);
  const colpiti: (Bersaglio | null)[] = new Array<Bersaglio | null>(nTexel).fill(null);
  const distanze: number[] = [];
  // Somme sulle direzioni: angolo solido delle aperture e ∫ T_d dω sulla parete, per banda.
  let omegaAperture = 0;
  const pesoParete = new Array<number>(N_BANDE).fill(0);

  for (let f = 0; f < N_FACCE; f++) {
    for (let r = 0; r < lato; r++) {
      for (let c = 0; c < lato; c++) {
        const k = (f * lato + r) * lato + c;
        const d = direzioneTexel(f, c, r, lato);
        const cella =
          (f * LATO_CELLE + Math.floor((r * LATO_CELLE) / lato)) * LATO_CELLE +
          Math.floor((c * LATO_CELLE) / lato);
        const colpito = primoColpito(celle[cella] ?? [], d);
        const t = colpito?.bersaglio ?? null;
        // Il diffusore copre la direzione se lo si incontra prima del paralume.
        const sulDiffusore = celleStrato ? primoColpito(celleStrato[cella] ?? [], d) : null;
        const coperta =
          sulDiffusore !== null && (!colpito || sulDiffusore.distanza < colpito.distanza);
        const w = angoloSolidoTexel(c, r, lato);
        colpiti[k] = t;
        const intensita = quattroPi * sorgente.distribuzione(d);
        // Attraverso il diffusore passa dritta solo la luce trasmessa senza essere diffusa.
        const filtro = new Array<number>(N_BANDE).fill(1);
        if (coperta && sulDiffusore) {
          const td = sulDiffusore.bersaglio;
          const md = materialeDi(td.triangolo);
          const angoloD = Math.acos(Math.min(1, Math.abs(dot(d, td.normale))));
          for (let b = 0; b < N_BANDE; b++) {
            const parametri = [
              md.indiceRifrazione,
              md.alphaPerMm[b] ?? 0,
              td.triangolo.spessoreMm,
              angoloD,
              md.riflettanzaInfinita[b] ?? 0,
            ] as const;
            filtro[b] = bilancioParete(...parametri).trasmessa * frazioneNonDiffusa(...parametri);
          }
        }
        if (!t) {
          omegaAperture += w;
          for (let b = 0; b < N_BANDE; b++) bande[k * N_BANDE + b] = intensita * (filtro[b] ?? 0);
          continue;
        }
        distanze.push(colpito?.distanza ?? 0);
        const m = materialeDi(t.triangolo);
        const angolo = Math.acos(Math.min(1, Math.abs(dot(d, t.normale))));
        const td = tDiffusa.get(t) ?? [];
        for (let b = 0; b < N_BANDE; b++) {
          const primo =
            (filtro[b] ?? 0) > 0
              ? bilancioParete(
                  m.indiceRifrazione,
                  m.alphaPerMm[b] ?? 0,
                  t.triangolo.spessoreMm,
                  angolo,
                  m.riflettanzaInfinita[b] ?? 0,
                ).trasmessa
              : 0;
          bande[k * N_BANDE + b] = intensita * (filtro[b] ?? 0) * scalaPeso * primo;
          pesoParete[b] = (pesoParete[b] ?? 0) + w * (td[b] ?? 0);
        }
      }
    }
  }

  // Luce dei rimbalzi: si aggiunge con le somme sull'angolo solido, così l'energia torna esatta.
  const rimbalzi = new Float64Array(nTexel * N_BANDE);
  for (let k = 0; k < nTexel; k++) {
    const t = colpiti[k];
    for (let b = 0; b < N_BANDE; b++) {
      let extra = 0;
      if (!t) {
        if (omegaAperture > 0)
          extra = (quattroPi * (uscitaAperturePerBanda[b] ?? 0)) / omegaAperture;
      } else {
        const peso = pesoParete[b] ?? 0;
        const totale =
          (suParetePerBanda[b] ?? 0) * (areaParete > 0 ? (mediaArea[b] ?? 0) / areaParete : 0);
        if (peso > 0) extra = (quattroPi * totale * (tDiffusa.get(t)?.[b] ?? 0)) / peso;
      }
      rimbalzi[k * N_BANDE + b] = extra;
    }
  }

  const penombra = celleStrato ? penombraGobo(sorgente.posizioneMm, diffusore, distanze) : null;
  // Varianza di una rampa larga quanto la penombra (come `sfoca` di «ricrea l'ombra»): σ = β/√12.
  const sigma = penombra ? penombra.angoloRad / Math.sqrt(12) : 0;
  // Si sfoca solo la parte dei rimbalzi che viene dal diffusore; quella rimandata dal paralume
  // resta come senza diffusore.
  const sfocata = sigma > Math.PI / 2 / lato / 2 ? sfocaSfera(rimbalzi, lato, sigma) : rimbalzi;
  for (let i = 0; i < bande.length; i++) {
    const q = daDiffusorePerBanda[i % N_BANDE] ?? 0;
    bande[i] = (bande[i] ?? 0) + q * (sfocata[i] ?? 0) + (1 - q) * (rimbalzi[i] ?? 0);
  }
  return { lato, bande, penombra };
}

/** Penombra del gobo con il diffusore: diametro del diffusore e distanza mediana dal paralume. */
function penombraGobo(
  o: Vec3,
  diffusore: readonly TriangoloParalume[],
  distanze: number[],
): PenombraGobo | null {
  if (distanze.length === 0) return null;
  const ordinate = [...distanze].sort((x, y) => x - y);
  const meta = Math.floor(ordinate.length / 2);
  const distanzaParalumeMm =
    ordinate.length % 2 === 1
      ? (ordinate[meta] ?? 0)
      : ((ordinate[meta - 1] ?? 0) + (ordinate[meta] ?? 0)) / 2;
  if (!(distanzaParalumeMm > 0)) return null;
  const diametroMm = diametroOrizzontale(o, diffusore);
  return {
    diametroMm,
    distanzaParalumeMm,
    angoloRad: angoloPenombra(diametroMm, distanzaParalumeMm),
  };
}

/** Sotto questa frazione del canale più forte un canale della lampadina si considera spento. */
const CANALE_SPENTO = 1e-4;

/**
 * Filtro colorato della mappa, per lo shader: per ogni texel e ogni canale (RGB lineari, primarie
 * sRGB, bianco D65) il rapporto tra la luce uscita dal paralume in quella direzione e la luce di
 * una lampadina isotropa nuda con lo stesso spettro e lo stesso flusso. La luce della scena
 * conserva il colore della lampadina e viene moltiplicata per questo filtro: senza paralume
 * (lampadina isotropa) il filtro vale 1 in ogni canale.
 *
 * Un canale che la lampadina quasi non emette (sotto `CANALE_SPENTO` del più forte, per esempio il
 * blu di un LED rosso) prende il rapporto delle luminanze Y: moltiplica comunque una luce nulla.
 * I canali negativi (colori fuori dalla gamma sRGB) vanno a 0.
 *
 * Restituisce 4 valori per texel (RGBA, A = 1), nell'ordine dei texel della mappa.
 */
export function filtroRgbMappa(mappa: MappaTrasmissione, spettro: Spettro): Float32Array {
  // La conversione XYZ → RGB lineare è lineare: basta convertire il contributo di ogni banda.
  const xyzBande = Array.from({ length: N_BANDE }, (_, b) =>
    xyzDaSpettro(
      filtraPerBande(
        spettro,
        Array.from({ length: N_BANDE }, (_, i) => (i === b ? 1 : 0)),
      ),
    ),
  );
  const rgbBande = xyzBande.map((xyz) => {
    const l = convertRgbToLrgb(convertXyz65ToRgb({ x: xyz.X, y: xyz.Y, z: xyz.Z }));
    return [l.r, l.g, l.b] as const;
  });
  const somma = (valori: readonly number[]) => valori.reduce((s, v) => s + v, 0);
  const nuda = [0, 1, 2].map((c) => Math.max(0, somma(rgbBande.map((v) => v[c] ?? 0))));
  const yNuda = somma(xyzBande.map((x) => x.Y));
  const massimo = Math.max(...nuda);
  const nTexel = mappa.bande.length / N_BANDE;
  const rgba = new Float32Array(nTexel * 4);
  for (let k = 0; k < nTexel; k++) {
    const rgb = [0, 0, 0];
    let y = 0;
    for (let b = 0; b < N_BANDE; b++) {
      const v = mappa.bande[k * N_BANDE + b] ?? 0;
      const base = rgbBande[b] ?? [0, 0, 0];
      for (let c = 0; c < 3; c++) rgb[c] = (rgb[c] ?? 0) + v * (base[c] ?? 0);
      y += v * (xyzBande[b]?.Y ?? 0);
    }
    const rapportoY = yNuda > 0 ? y / yNuda : 0;
    for (let c = 0; c < 3; c++) {
      const n = nuda[c] ?? 0;
      rgba[k * 4 + c] =
        n > CANALE_SPENTO * massimo ? Math.max(0, (rgb[c] ?? 0) / n) : Math.max(0, rapportoY);
    }
    rgba[k * 4 + 3] = 1;
  }
  return rgba;
}

/** Media della mappa sulla sfera (pesata con l'angolo solido), per banda: il fattore di uscita. */
export function mediaSfera(mappa: MappaTrasmissione): number[] {
  const { lato, bande } = mappa;
  const media = new Array<number>(N_BANDE).fill(0);
  for (let f = 0; f < N_FACCE; f++) {
    for (let r = 0; r < lato; r++) {
      for (let c = 0; c < lato; c++) {
        const k = (f * lato + r) * lato + c;
        const w = angoloSolidoTexel(c, r, lato) / (4 * Math.PI);
        for (let b = 0; b < N_BANDE; b++)
          media[b] = (media[b] ?? 0) + w * (bande[k * N_BANDE + b] ?? 0);
      }
    }
  }
  return media;
}
