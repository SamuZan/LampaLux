import {
  coloreSchermo,
  cromaticita,
  quotaLumenPerBanda,
  temperaturaColore,
  xyzDaSpettro,
  type ColoreSchermo,
  type TemperaturaColore,
  type Xyz,
} from './colore.ts';
import type { Distribuzione, Vec3 } from './distribuzione.ts';
import {
  bilancioParete,
  bilancioPareteDiffusa,
  frazioneNonDiffusa,
  type BilancioParete,
} from './parete.ts';
import { bersagli, cross, dot, primoColpito, sub } from './raggi.ts';
import { filtraPerBande, N_BANDE, type Bande, type Spettro } from './spettro.ts';

/**
 * Bilancio della luce del paralume: fori, trasmissione della parete, rimbalzi interni (cavità
 * integrante), colore e luminanza della superficie. Spiegazione: docs/fisica.md, «Fori»,
 * «Rimbalzi interni», «Risultati».
 *
 * Il paralume si descrive con una superficie a triangoli vista dalla lampadina (una sola
 * superficie per la parete, per esempio quella interna, con il suo spessore: non la mesh chiusa
 * con faccia interna ed esterna). Le direzioni non coperte da nessun triangolo, come le bocche in
 * alto e in basso, lasciano uscire la luce senza ostacoli, come i triangoli `aperto`.
 *
 * Le bocche si riconoscono dai bordi liberi della superficie (spigoli usati da un solo triangolo):
 * ogni anello di bordi è una bocca, con l'area del poligono che chiude. Per questo i triangoli
 * devono essere orientati in modo coerente e condividere i vertici (stesse coordinate).
 */

export interface MaterialeParete {
  indiceRifrazione: number;
  /** Attenuazione per banda (1/mm), da TD o calibrazione. */
  alphaPerMm: Bande;
  /**
   * Riflettanza di uno strato infinitamente spesso (R∞) per banda: quanta luce il materiale rimanda
   * indietro diffondendola (parete.ts, Kubelka-Munk). Tutta zero per un materiale che non diffonde.
   */
  riflettanzaInfinita: Bande;
}

export interface TriangoloParalume {
  a: Vec3;
  b: Vec3;
  c: Vec3;
  /** true per un foro o un'apertura: la luce passa senza attenuazione. */
  aperto: boolean;
  spessoreMm: number;
  /** Indice in `materiali` (le fasce AMS possono avere materiali diversi). */
  materiale: number;
}

export interface SorgenteParalume {
  /** Flusso emesso dalla lampadina con le regolazioni attuali (lm). */
  flussoLm: number;
  /** Spettro relativo della luce (src/physics/colore.ts, `spettroLampadina`). */
  spettro: Spettro;
  /** Centro della lampadina (mm, coordinate del paralume). */
  posizioneMm: Vec3;
  distribuzione: Distribuzione;
}

export interface RisultatoParalume {
  flussoIngressoLm: number;
  /** Flusso che esce dal paralume (lm), mai più di quello in ingresso. */
  flussoUscitaLm: number;
  /** Frazione persa (0–1). */
  perdita: number;
  ripartizioneLm: {
    /** Uscita senza ostacoli da fori e aperture al primo passaggio. */
    diretta: number;
    /** Uscita attraverso la parete al primo passaggio. */
    trasmessa: number;
    /** Uscita dopo uno o più rimbalzi interni (da aperture o attraverso la parete). */
    daRimbalzi: number;
    /** Assorbita in tutto (paralume più diffusore). */
    assorbita: number;
    /** Assorbita dalla parete del paralume (crociera compresa). */
    assorbitaParalume: number;
    /** Assorbita dal diffusore (0 senza diffusore). */
    assorbitaDiffusore: number;
  };
  /** Frazione dell'angolo solido, vista dalla lampadina, non coperta dalla parete (0–1). */
  frazioneAngoloSolidoAperta: number;
  /**
   * Frazione della superficie della cavità occupata da fori e bocche (0–1): la probabilità che la
   * luce diffusa trovi un'apertura a ogni rimbalzo.
   */
  frazioneAperturaCavita: number;
  /** Frazione del flusso della lampadina che esce subito dalle aperture (dipende dal fascio). */
  frazioneFlussoAperta: number;
  /** Fattore di uscita per banda (flusso uscito / flusso entrato nella banda). */
  fattorePerBanda: Bande;
  /** Spettro relativo della luce uscita (lampadina filtrata da `fattorePerBanda`). */
  spettroUscita: Spettro;
  colore: {
    xyz: Xyz;
    cromaticita: { x: number; y: number };
    temperatura: TemperaturaColore;
    schermo: ColoreSchermo;
  };
  /**
   * Luminanza media (cd/m²) della superficie esterna della parete, trattata come lambertiana:
   * L = flusso trasmesso / (π · area). I fori non contano: lì si vede la lampadina.
   */
  luminanzaMediaCdM2: number;
  /** Luminanza del triangolo più luminoso (cd/m²). */
  luminanzaMassimaCdM2: number;
  /** Diffusore (secondo strato, compito 9.2b); null senza. */
  diffusore: {
    /**
     * Luminanza media (cd/m²) della faccia esterna, lambertiana: luce trasmessa verso il paralume
     * più quella della cavità esterna che rimanda. È ciò che si vede dai fori al posto della
     * lampadina (abbagliamento).
     */
    luminanzaMediaCdM2: number;
    /** Quota d'area delle bocche del diffusore sulla sua cavità (0 se chiuso da ogni lato). */
    frazioneAperturaInterna: number;
    /**
     * Parte della luce trasmessa dal diffusore al primo passaggio che non è stata diffusa (0–1): con
     * un diffusore trasparente dai fori si vede ancora la lampadina.
     */
    quotaNonDiffusa: number;
  } | null;
  /**
   * Dati della cavità per la mappa del gobo (gobo.ts), come frazioni del flusso entrato in ogni banda.
   */
  cavita: {
    /** Riscalatura dei pesi quando la parete si sovrappone a se stessa (1 se non succede). */
    scalaPeso: number;
    /** Luce diffusa che colpisce la parete, sommata su tutti i rimbalzi. */
    suParetePerBanda: Bande;
    /** Luce dei rimbalzi che esce da fori e bocche. */
    uscitaAperturePerBanda: Bande;
    /**
     * Parte della luce diffusa della cavità esterna che arriva dal diffusore (0–1; 0 senza): per
     * quella luce la sorgente è la superficie del diffusore (penombra del gobo).
     */
    daDiffusorePerBanda: Bande;
  };
}

const len = (p: Vec3) => Math.hypot(p[0], p[1], p[2]);

/**
 * Angolo solido (sr) di un triangolo visto dall'origine, formula di Van Oosterom e Strackee:
 * tan(Ω/2) = |a·(b×c)| / (|a||b||c| + (a·b)|c| + (a·c)|b| + (b·c)|a|).
 */
export function angoloSolidoTriangolo(a: Vec3, b: Vec3, c: Vec3): number {
  const la = len(a);
  const lb = len(b);
  const lc = len(c);
  const numeratore = Math.abs(dot(a, cross(b, c)));
  const denominatore = la * lb * lc + dot(a, b) * lc + dot(a, c) * lb + dot(b, c) * la;
  return 2 * Math.atan2(numeratore, denominatore);
}

/** Area (mm²) di un triangolo. */
export const areaTriangolo = (t: TriangoloParalume) => len(cross(sub(t.b, t.a), sub(t.c, t.a))) / 2;

interface Elemento {
  /** Frazione del flusso della lampadina che arriva sul triangolo. */
  peso: number;
  /** Angolo solido (sr). */
  omega: number;
  angoloRad: number;
  areaMm2: number;
  /** Direzione (unitaria) e distanza (mm) del baricentro dalla lampadina. */
  direzione: Vec3;
  distanza: number;
  triangolo: TriangoloParalume;
}

/** Peso, angolo solido e angolo d'incidenza di ogni triangolo visto dalla lampadina. */
function elementi(sorgente: SorgenteParalume, triangoli: readonly TriangoloParalume[]): Elemento[] {
  const o = sorgente.posizioneMm;
  return triangoli.map((t) => {
    const a = sub(t.a, o);
    const b = sub(t.b, o);
    const c = sub(t.c, o);
    const omega = angoloSolidoTriangolo(a, b, c);
    const centro: Vec3 = [
      (a[0] + b[0] + c[0]) / 3,
      (a[1] + b[1] + c[1]) / 3,
      (a[2] + b[2] + c[2]) / 3,
    ];
    const distanza = len(centro);
    const dir: Vec3 = [centro[0] / distanza, centro[1] / distanza, centro[2] / distanza];
    const normale = cross(sub(b, a), sub(c, a));
    const lNormale = len(normale);
    const cosIncidenza = lNormale > 0 ? Math.abs(dot(dir, normale)) / lNormale : 1;
    return {
      peso: sorgente.distribuzione(dir) * omega,
      omega,
      angoloRad: Math.acos(Math.min(1, cosIncidenza)),
      areaMm2: lNormale / 2,
      direzione: dir,
      distanza,
      triangolo: t,
    };
  });
}

/**
 * Frazione dei fori: quanta parte della luce esce senza toccare la parete. Restituisce la frazione
 * dell'angolo solido aperta (geometrica) e quella del flusso (pesata con la distribuzione).
 */
export function frazioneAperta(
  sorgente: SorgenteParalume,
  triangoli: readonly TriangoloParalume[],
): { angoloSolido: number; flusso: number } {
  const parete = elementi(sorgente, triangoli).filter((e) => !e.triangolo.aperto);
  const { omega, peso } = coperture(parete);
  return { angoloSolido: 1 - omega, flusso: 1 - peso };
}

/**
 * Parte coperta dalla parete, come frazione dell'angolo solido (omega / 4π) e del flusso (peso).
 * Se i triangoli si sovrappongono nella vista dalla lampadina (pieghe, nervature) la somma può
 * superare 1: in quel caso si riscala a 1, perché ogni raggio colpisce la parete una volta sola.
 */
function coperture(parete: readonly Elemento[]) {
  const omega = parete.reduce((s, e) => s + e.omega, 0) / (4 * Math.PI);
  const peso = parete.reduce((s, e) => s + e.peso, 0);
  return { omega: Math.min(1, omega), peso: Math.min(1, peso), scalaPeso: peso > 1 ? 1 / peso : 1 };
}

/** Chiave di un vertice: coordinate arrotondate a 0,1 µm, per riconoscere i vertici in comune. */
const chiaveVertice = (p: Vec3) => p.map((c) => Math.round(c * 1e4)).join(',');

/**
 * Area totale (mm²) delle bocche: gli anelli di spigoli usati da un solo triangolo. Per ogni anello
 * l'area vettoriale ½ Σ p × q sugli spigoli orientati p → q (non dipende dall'ordine degli spigoli
 * né dall'origine); il suo modulo è l'area della bocca, esatta se l'anello è piano.
 */
export function areaBocche(triangoli: readonly TriangoloParalume[]): number {
  const spigoli = new Map<string, { p: Vec3; q: Vec3; volte: number }>();
  for (const t of triangoli) {
    for (const [p, q] of [
      [t.a, t.b],
      [t.b, t.c],
      [t.c, t.a],
    ] as const) {
      const kp = chiaveVertice(p);
      const kq = chiaveVertice(q);
      const chiave = kp < kq ? `${kp}|${kq}` : `${kq}|${kp}`;
      const s = spigoli.get(chiave);
      if (s) s.volte++;
      else spigoli.set(chiave, { p, q, volte: 1 });
    }
  }
  // Anelli: componenti connesse dei bordi liberi (union-find sui vertici).
  const padre = new Map<string, string>();
  const radice = (k: string): string => {
    let r = k;
    while (padre.get(r) !== r) r = padre.get(r) ?? r;
    padre.set(k, r);
    return r;
  };
  const bordi = [...spigoli.values()].filter((s) => s.volte === 1);
  for (const { p, q } of bordi) {
    const kp = chiaveVertice(p);
    const kq = chiaveVertice(q);
    if (!padre.has(kp)) padre.set(kp, kp);
    if (!padre.has(kq)) padre.set(kq, kq);
    padre.set(radice(kp), radice(kq));
  }
  const vettori = new Map<string, [number, number, number]>();
  for (const { p, q } of bordi) {
    const r = radice(chiaveVertice(p));
    const v = vettori.get(r) ?? [0, 0, 0];
    const c = cross(p, q);
    vettori.set(r, [v[0] + c[0] / 2, v[1] + c[1] / 2, v[2] + c[2] / 2]);
  }
  return [...vettori.values()].reduce((s, v) => s + len(v), 0);
}

const VUOTO_BANDE: Bande = new Array<number>(N_BANDE).fill(0);

/** Dove il raggio dalla lampadina a un triangolo del paralume attraversa il diffusore. */
interface Attraversamento {
  triangolo: TriangoloParalume;
  angoloRad: number;
}

/**
 * Per ogni triangolo pieno del paralume: il triangolo del diffusore che il raggio dalla lampadina
 * al suo baricentro incontra prima (con l'angolo d'incidenza), o null se la luce diretta ci arriva
 * senza attraversare il diffusore.
 */
function dietroAlDiffusore(
  sorgente: SorgenteParalume,
  parete: readonly Elemento[],
  diffusore: readonly TriangoloParalume[],
): (Attraversamento | null)[] {
  const strato = bersagli(sorgente.posizioneMm, diffusore);
  return parete.map((e) => {
    const colpito = primoColpito(strato, e.direzione, true);
    if (!colpito || colpito.distanza >= e.distanza * (1 - 1e-9)) return null;
    const cos = Math.abs(dot(e.direzione, colpito.bersaglio.normale));
    return { triangolo: colpito.bersaglio.triangolo, angoloRad: Math.acos(Math.min(1, cos)) };
  });
}

/** Area (mm²) dei triangoli `aperto` più le bocche: le aperture di una superficie. */
const areaAperture = (triangoli: readonly TriangoloParalume[]) =>
  triangoli.reduce((s, t) => s + (t.aperto ? areaTriangolo(t) : 0), 0) + areaBocche(triangoli);

/**
 * Bilancio completo del paralume, con o senza il **diffusore** (secondo strato tra lampadina e
 * paralume, compito 9.2b). Per ogni banda del materiale:
 * 1. luce diretta: la frazione di flusso che non incontra nessuna parete esce subito;
 * 2. primo impatto: su ogni triangolo colpito direttamente dalla lampadina (diffusore, oppure
 *    paralume dove il diffusore non lo copre), all'angolo di incidenza vero, una parte
 *    attraversa (Fresnel e Kubelka-Munk, parete.ts), una parte torna indietro, il resto è
 *    assorbito;
 * 3. cavità integrante: la luce tornata indietro diventa diffusa e uniforme. A ogni rimbalzo una
 *    frazione fₐ trova un'apertura: come nella sfera integratrice (sourceId: goebel-1967-sfera),
 *    fₐ è la quota d'area delle aperture (fori e bocche) sulla superficie della cavità. Il resto
 *    colpisce la parete (trasmissione e riflessione per luce diffusa, media sull'area).
 *    Senza diffusore: uscita = riflessa · (fₐ + (1 − fₐ)·T_d) / (1 − (1 − fₐ)·ρ_d).
 *
 * Con il diffusore le cavità sono due, accoppiate: quella **interna** (dentro il diffusore, con le
 * sue bocche) e quella **esterna** (tra diffusore e paralume, che contiene la faccia esterna del
 * diffusore e le sue bocche). La luce trasmessa dal diffusore, al primo passaggio o dopo i
 * rimbalzi, è diffusa (come quella trasmessa dal paralume, docs/fisica.md sezione 3) ed entra nella
 * cavità esterna; quella che dalla cavità esterna colpisce il diffusore in parte lo riattraversa.
 * Le due serie geometriche diventano un sistema lineare 2 × 2 (docs/fisica.md, sezione 18).
 */
export function simulaParalume(
  sorgente: SorgenteParalume,
  triangoli: readonly TriangoloParalume[],
  materiali: readonly MaterialeParete[],
  diffusore: readonly TriangoloParalume[] = [],
): RisultatoParalume {
  const flussoIngressoLm = Math.max(0, sorgente.flussoLm);
  const quote = flussoIngressoLm > 0 ? quotaLumenPerBanda(sorgente.spettro) : VUOTO_BANDE;
  const parete = elementi(sorgente, triangoli).filter((e) => !e.triangolo.aperto);
  const strato = elementi(sorgente, diffusore).filter((e) => !e.triangolo.aperto);
  const conDiffusore = strato.length > 0;
  const dietro = conDiffusore
    ? dietroAlDiffusore(sorgente, parete, diffusore)
    : new Array<Attraversamento | null>(parete.length).fill(null);
  const { omega, peso, scalaPeso } = coperture([...strato, ...parete.filter((_, i) => !dietro[i])]);
  const pesoDiretto = 1 - peso;

  // Quote d'area della cavità esterna (fₐ aperture del paralume, parete, diffusore e sue bocche)
  // e della cavità interna (bocche del diffusore).
  const areaParete = parete.reduce((s, e) => s + e.areaMm2, 0);
  const areaDiffusore = strato.reduce((s, e) => s + e.areaMm2, 0);
  const areaApertureParalume = areaAperture(triangoli);
  const areaBoccheDiffusore = conDiffusore ? areaAperture(diffusore) : 0;
  const areaCavita = areaParete + areaApertureParalume + areaDiffusore + areaBoccheDiffusore;
  const quota = (a: number) => (areaCavita > 0 ? a / areaCavita : 0);
  const fApertura = areaCavita > 0 ? areaApertureParalume / areaCavita : 1;
  const fParete = quota(areaParete);
  const fDiffusore = quota(areaDiffusore);
  const fBoccheDiffusore = quota(areaBoccheDiffusore);
  const areaInterna = areaDiffusore + areaBoccheDiffusore;
  const fAperturaInterna = areaInterna > 0 ? areaBoccheDiffusore / areaInterna : 1;

  const materialeDi = (e: Elemento): MaterialeParete => {
    const m = materiali[e.triangolo.materiale];
    if (!m) throw new RangeError(`Materiale ${e.triangolo.materiale} inesistente`);
    return m;
  };
  // Il bilancio per luce diffusa costa 90 valutazioni: si calcola una volta per materiale,
  // spessore e banda.
  const cacheDiffusa = new Map<string, BilancioParete>();
  const diffusa = (e: Elemento, banda: number) => {
    const chiave = `${e.triangolo.materiale}|${e.triangolo.spessoreMm}|${banda}`;
    let b = cacheDiffusa.get(chiave);
    if (!b) {
      const m = materialeDi(e);
      b = bilancioPareteDiffusa(
        m.indiceRifrazione,
        m.alphaPerMm[banda] ?? 0,
        e.triangolo.spessoreMm,
        m.riflettanzaInfinita[banda] ?? 0,
      );
      cacheDiffusa.set(chiave, b);
    }
    return b;
  };

  const materialeTriangolo = (t: TriangoloParalume): MaterialeParete => {
    const m = materiali[t.materiale];
    if (!m) throw new RangeError(`Materiale ${t.materiale} inesistente`);
    return m;
  };

  /**
   * Primo impatto della luce della lampadina e bilancio diffuso medio sull'area di una superficie,
   * nella banda. `quota(i)` moltiplica il peso del triangolo i (0 dove la luce diretta non
   * arriva, la trasmissione non diffusa del diffusore dove lo attraversa). Con `nonDiffusa` si
   * somma anche la luce trasmessa che conserva la direzione (`frazioneNonDiffusa`).
   */
  const impatti = (
    lista: readonly Elemento[],
    banda: number,
    quota: (i: number) => number,
    nonDiffusa = false,
  ) => {
    let t1 = 0;
    let r1 = 0;
    let tDiretta = 0;
    let colpita = 0;
    let tD = 0;
    let rD = 0;
    let area = 0;
    const perTriangolo = lista.map((e, i) => {
      const m = materialeDi(e);
      const parametri = [
        m.indiceRifrazione,
        m.alphaPerMm[banda] ?? 0,
        e.triangolo.spessoreMm,
        e.angoloRad,
        m.riflettanzaInfinita[banda] ?? 0,
      ] as const;
      const b = bilancioParete(...parametri);
      const w = e.peso * scalaPeso * quota(i);
      colpita += w;
      t1 += w * b.trasmessa;
      r1 += w * b.riflessa;
      if (nonDiffusa) tDiretta += w * b.trasmessa * frazioneNonDiffusa(...parametri);
      const d = diffusa(e, banda);
      tD += e.areaMm2 * d.trasmessa;
      rD += e.areaMm2 * d.riflessa;
      area += e.areaMm2;
      return { w, t: b.trasmessa, tD: d.trasmessa };
    });
    if (area > 0) {
      tD /= area;
      rD /= area;
    }
    return { t1, r1, tDiretta, colpita, tD, rD, perTriangolo };
  };

  /** Trasmissione non diffusa del diffusore dove il raggio verso il triangolo lo attraversa. */
  const filtroDiffusore = (a: Attraversamento, banda: number) => {
    const m = materialeTriangolo(a.triangolo);
    const parametri = [
      m.indiceRifrazione,
      m.alphaPerMm[banda] ?? 0,
      a.triangolo.spessoreMm,
      a.angoloRad,
      m.riflettanzaInfinita[banda] ?? 0,
    ] as const;
    return bilancioParete(...parametri).trasmessa * frazioneNonDiffusa(...parametri);
  };

  const fattorePerBanda: number[] = [];
  const suParetePerBanda: number[] = [];
  const uscitaAperturePerBanda: number[] = [];
  const daDiffusorePerBanda: number[] = [];
  const trasmessoPerTriangolo = new Array<number>(parete.length).fill(0);
  let diretta = 0;
  let trasmessa = 0;
  let daRimbalzi = 0;
  let assorbitaParalume = 0;
  let assorbitaDiffusore = 0;
  let uscenteDiffusore = 0;
  let trasmessaDiffusore = 0;
  let nonDiffusaDiffusore = 0;

  for (let banda = 0; banda < N_BANDE; banda++) {
    const flussoBanda = flussoIngressoLm * (quote[banda] ?? 0);
    // Diffusore: la luce trasmessa si divide in diffusa (entra nella cavità esterna) e non
    // diffusa (prosegue dritta verso il paralume, o esce da un'apertura del paralume).
    const d = impatti(strato, banda, () => 1, true);
    const filtri = dietro.map((a) => (a ? filtroDiffusore(a, banda) : 1));
    let raggiunta = 0;
    parete.forEach((e, i) => {
      if (dietro[i]) raggiunta += e.peso * scalaPeso * (filtri[i] ?? 0);
    });
    // I due conteggi (sui triangoli del diffusore e su quelli del paralume) differiscono di poco:
    // il paralume non riceve mai più luce non diffusa di quanta il diffusore ne lascia passare.
    const scalaDiretta = raggiunta > d.tDiretta && raggiunta > 0 ? d.tDiretta / raggiunta : 1;
    const p = impatti(parete, banda, (i) => (dietro[i] ? (filtri[i] ?? 0) * scalaDiretta : 1));
    const direttaOltre = Math.max(0, d.tDiretta - raggiunta * scalaDiretta);
    const t1Diffusa = d.t1 - d.tDiretta;

    // Luce diffusa lanciata nella cavità interna (X) ed esterna (Y), sommata su tutti i rimbalzi:
    //   X = r₁D + X·(1 − fₐᵢ)·ρ_dD + Y·(f_D·T_dD + f_bD)
    //   Y = t₁D(diffusa) + r₁P + X·(fₐᵢ + (1 − fₐᵢ)·T_dD) + Y·(f_P·ρ_dP + f_D·ρ_dD)
    // Senza diffusore X = 0 e Y = r₁P / (1 − f_P·ρ_dP): la formula di sempre.
    const a11 = 1 - (1 - fAperturaInterna) * d.rD;
    const a12 = fDiffusore * d.tD + fBoccheDiffusore;
    const a21 = fAperturaInterna + (1 - fAperturaInterna) * d.tD;
    const a22 = 1 - (fParete * p.rD + fDiffusore * d.rD);
    const y = (t1Diffusa + p.r1 + (a21 * d.r1) / a11) / Math.max(1e-12, a22 - (a21 * a12) / a11);
    const x = (d.r1 + a12 * y) / a11;

    const suParete = y * fParete;
    const uscitaAperture = y * fApertura;
    const uscitaRimbalzi = uscitaAperture + suParete * p.tD;
    fattorePerBanda.push(pesoDiretto + direttaOltre + p.t1 + uscitaRimbalzi);
    suParetePerBanda.push(suParete);
    uscitaAperturePerBanda.push(uscitaAperture);
    const dalDiffusore = t1Diffusa + a21 * x;
    daDiffusorePerBanda.push(dalDiffusore + p.r1 > 0 ? dalDiffusore / (dalDiffusore + p.r1) : 0);
    diretta += flussoBanda * (pesoDiretto + direttaOltre);
    trasmessa += flussoBanda * p.t1;
    daRimbalzi += flussoBanda * uscitaRimbalzi;
    assorbitaParalume += flussoBanda * (p.colpita - p.t1 - p.r1 + suParete * (1 - p.tD - p.rD));
    const assorbitaD = 1 - d.tD - d.rD;
    assorbitaDiffusore +=
      flussoBanda *
      (d.colpita -
        d.t1 -
        d.r1 +
        x * (1 - fAperturaInterna) * assorbitaD +
        y * fDiffusore * assorbitaD);
    // Faccia esterna del diffusore: luce diffusa trasmessa verso fuori più quella della cavità
    // esterna che rimanda. La parte non diffusa è la lampadina vista attraverso il diffusore.
    uscenteDiffusore +=
      flussoBanda * (t1Diffusa + x * (1 - fAperturaInterna) * d.tD + y * fDiffusore * d.rD);
    trasmessaDiffusore += flussoBanda * d.t1;
    nonDiffusaDiffusore += flussoBanda * d.tDiretta;
    p.perTriangolo.forEach((q, i) => {
      const area = parete[i]?.areaMm2 ?? 0;
      const quotaArea = areaParete > 0 ? area / areaParete : 0;
      trasmessoPerTriangolo[i] =
        (trasmessoPerTriangolo[i] ?? 0) + flussoBanda * (q.w * q.t + suParete * quotaArea * q.tD);
    });
  }

  const flussoUscitaLm = diretta + trasmessa + daRimbalzi;
  const spettroUscita = filtraPerBande(sorgente.spettro, fattorePerBanda);
  const xyz = xyzDaSpettro(spettroUscita);
  const MM2_IN_M2 = 1e-6;
  const luminanze = trasmessoPerTriangolo.map((f, i) => {
    const area = (parete[i]?.areaMm2 ?? 0) * MM2_IN_M2;
    return area > 0 ? f / (Math.PI * area) : 0;
  });
  const trasmessoParete = trasmessoPerTriangolo.reduce((s, f) => s + f, 0);

  return {
    flussoIngressoLm,
    flussoUscitaLm,
    perdita: flussoIngressoLm > 0 ? 1 - flussoUscitaLm / flussoIngressoLm : 0,
    ripartizioneLm: {
      diretta,
      trasmessa,
      daRimbalzi,
      assorbita: Math.max(0, flussoIngressoLm - flussoUscitaLm),
      assorbitaParalume: Math.max(0, assorbitaParalume),
      assorbitaDiffusore: Math.max(0, assorbitaDiffusore),
    },
    frazioneAngoloSolidoAperta: 1 - omega,
    frazioneAperturaCavita: fApertura,
    frazioneFlussoAperta: pesoDiretto,
    fattorePerBanda,
    spettroUscita,
    colore: {
      xyz,
      cromaticita: cromaticita(xyz),
      temperatura: temperaturaColore(xyz),
      schermo: coloreSchermo(xyz),
    },
    luminanzaMediaCdM2: areaParete > 0 ? trasmessoParete / (Math.PI * areaParete * MM2_IN_M2) : 0,
    // reduce e non Math.max(...): le mesh possono avere centinaia di migliaia di triangoli.
    luminanzaMassimaCdM2: luminanze.reduce((m, l) => Math.max(m, l), 0),
    diffusore: conDiffusore
      ? {
          luminanzaMediaCdM2: uscenteDiffusore / (Math.PI * areaDiffusore * MM2_IN_M2),
          frazioneAperturaInterna: fAperturaInterna,
          quotaNonDiffusa: trasmessaDiffusore > 0 ? nonDiffusaDiffusore / trasmessaDiffusore : 0,
        }
      : null,
    cavita: { scalaPeso, suParetePerBanda, uscitaAperturePerBanda, daDiffusorePerBanda },
  };
}
