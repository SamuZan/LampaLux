import { DIAMETRO_TUBETTO_MM } from '../data/attacchi.ts';
import type { Lampadina } from '../data/schemaLampadina.ts';
import {
  corpoPortalampada,
  mozzoPortalampada,
  parametriAttacco,
  quotaSorgenteMm,
  sorgenteModulo,
  spostamentoLampadinaMm,
  type ParalumeLampadina,
} from './attacco.ts';
import { risolviParametri } from './parametri.ts';
import { misureSupporto } from './supporto/parametri.ts';
import { altezzaCanaleMm, conCavo, direzioneUscita } from './supporto/regoleBase.ts';
import type {
  MeshIndicizzata,
  ParametriLampada,
  ParametriParalume,
  PareteFisica,
  RisultatoSupporto,
} from './tipi.ts';

/**
 * Spazio da lasciare libero intorno alla luce: l'ingombro della lampadina scelta (o della colonna
 * con la striscia LED) più la distanza minima dello step 2 (`attacco.distanzaMinimaMm`). Stessa
 * regola del diffusore (`distanzaLampadinaDiffusore`): cilindro sull'asse, dove lo tiene il
 * portalampada (`quotaSorgenteMm`). Il kit
 * LED piatto è già dentro l'inserto: conta solo lo spazio davanti alla faccia che emette.
 * Millimetri, coordinate del paralume (z dal fondo).
 */
export interface SpazioLibero {
  /** Cilindro della sorgente. */
  raggio: number;
  da: number;
  a: number;
  minimoMm: number;
  /** null: tutto intorno; altrimenti solo sopra (1) o sotto (−1), davanti al kit LED. */
  verso: 1 | -1 | null;
}

/** null se la lampadina non dichiara le misure: non si inventano. */
export function spazioLibero(
  paralume: ParalumeLampadina,
  lampadina: Pick<Lampadina, 'base' | 'sizeMm' | 'modulo'>,
): SpazioLibero | null {
  const { attacco, altezzaMm } = paralume;
  const minimoMm = attacco.distanzaMinimaMm;
  if (lampadina.modulo) {
    const { quotaMm, verso, diametroMm } = sorgenteModulo(paralume, lampadina.modulo);
    const raggio = diametroMm / 2;
    return { raggio, da: quotaMm, a: quotaMm, minimoMm, verso: verso === 'alto' ? 1 : -1 };
  }
  if (attacco.tipo === 'LED_STRIP') {
    const v = risolviParametri(parametriAttacco(attacco.tipo), attacco.parametri);
    const spessore = Math.min(v['spessoreCrocieraMm'] ?? 4, altezzaMm);
    const cima = spessore + Math.min(v['altezzaColonnaMm'] ?? 120, altezzaMm - spessore);
    const [da, a] =
      attacco.posizione === 'basso' ? [spessore, cima] : [altezzaMm - cima, altezzaMm - spessore];
    return { raggio: (v['diametroColonnaMm'] ?? 30) / 2, da, a, minimoMm, verso: null };
  }
  const misure = lampadina.sizeMm;
  if (lampadina.base === 'LED_STRIP' || !misure || misure.h === null) return null;
  const centro = quotaSorgenteMm(paralume, lampadina);
  return {
    raggio: misure.d / 2,
    da: centro - misure.h / 2,
    a: centro + misure.h / 2,
    minimoMm,
    verso: null,
  };
}

/** Passi per ogni quarto di giro degli spigoli arrotondati. */
const PASSI_SPIGOLO = 8;

/** Mezza sezione [raggio, quota] del volume da lasciare libero, dal basso, da girare sull'asse. */
export function profiloSpazio(s: SpazioLibero): [number, number][] {
  if (s.verso !== null) {
    const [da, a] = s.verso === 1 ? [s.a, s.a + s.minimoMm] : [s.da - s.minimoMm, s.da];
    return [
      [0, da],
      [s.raggio, da],
      [s.raggio, a],
      [0, a],
    ];
  }
  const spigolo = (centro: number, inizio: number): [number, number][] =>
    Array.from({ length: PASSI_SPIGOLO + 1 }, (_, i) => {
      const angolo = inizio + (i / PASSI_SPIGOLO) * (Math.PI / 2);
      return [s.raggio + s.minimoMm * Math.cos(angolo), centro + s.minimoMm * Math.sin(angolo)] as [
        number,
        number,
      ];
    });
  return [
    [0, s.da - s.minimoMm],
    ...spigolo(s.da, -Math.PI / 2),
    ...spigolo(s.a, 0),
    [0, s.a + s.minimoMm],
  ];
}

type Vertice = readonly [number, number, number];
type Triangolo = readonly [Vertice, Vertice, Vertice];

const quadrato = (p: Vertice, q: Vertice) =>
  (p[0] - q[0]) ** 2 + (p[1] - q[1]) ** 2 + (p[2] - q[2]) ** 2;

interface OpzioniDistanza {
  /**
   * Salta i triangoli orizzontali: la crociera dell'attacco, che deve toccare il portalampada.
   */
  senzaPiani?: boolean;
  /** Conta solo la fascia di quote della sorgente e oltre, dal lato opposto a questo. */
  escludi?: 'sotto' | 'sopra' | null;
}

/** Sotto questa misura (mm) un pezzo di triangolo a cavallo di un limite non si divide più. */
const PEZZO_MINIMO_MM = 0.5;
/** Errore accettato sulla distanza (mm). */
const ERRORE_MM = 0.01;

/**
 * Distanza minima tra la sorgente e una superficie (mm). Su un triangolo la distanza da un cilindro è
 * una funzione convessa: la tangente nel centro dice quanto può scendere, e il triangolo si divide a
 * metà solo se può ancora contenere un punto più vicino di quelli già trovati.
 */
function distanzaTriangoli(
  s: SpazioLibero,
  quanti: number,
  vertice: (triangolo: number, k: number) => Vertice,
  conta: (triangolo: number) => boolean,
  { senzaPiani = false, escludi = null }: OpzioniDistanza,
): number {
  const { verso } = s;
  /** Distanza di un punto; Infinity se non conta. */
  const valuta = ([x, y, z]: Vertice): number => {
    if ((escludi === 'sotto' && z < s.da) || (escludi === 'sopra' && z > s.a)) return Infinity;
    const r = Math.hypot(x, y);
    if (verso === null)
      return Math.hypot(Math.max(0, r - s.raggio), Math.max(0, s.da - z, z - s.a));
    const davanti = (z - s.a) * verso;
    return r > s.raggio || davanti < 0 ? Infinity : davanti;
  };
  /** Il pezzo può contenere un punto a meno di `limite`? */
  const promette = (pezzo: Triangolo, [x, y, z]: Vertice, portata: number, limite: number) => {
    if (escludi === 'sotto' && z + portata < s.da) return false;
    if (escludi === 'sopra' && z - portata > s.a) return false;
    const r = Math.hypot(x, y);
    if (verso !== null) {
      if (r - portata > s.raggio) return false;
      const davanti = pezzo.map((v) => (v[2] - s.a) * verso);
      return Math.max(...davanti) >= 0 && Math.min(...davanti) < limite;
    }
    const fuori = Math.max(0, r - s.raggio);
    const alto = z > s.a ? z - s.a : z < s.da ? z - s.da : 0;
    const f = Math.hypot(fuori, alto);
    if (f - portata >= limite) return false;
    if (f === 0) return true;
    const g = fuori / f / (r || 1);
    const discesa = Math.min(
      ...pezzo.map((v) => g * x * (v[0] - x) + g * y * (v[1] - y) + (alto / f) * (v[2] - z)),
    );
    return f + discesa < limite;
  };

  let minima = Infinity;
  for (let t = 0; t < quanti; t++) {
    if (!conta(t)) continue;
    const intero: Triangolo = [vertice(t, 0), vertice(t, 1), vertice(t, 2)];
    const z0 = intero[0][2];
    if (senzaPiani && Math.abs(intero[1][2] - z0) < 1e-6 && Math.abs(intero[2][2] - z0) < 1e-6)
      continue;
    const pila: Triangolo[] = [intero];
    for (let pezzo = pila.pop(); pezzo; pezzo = pila.pop()) {
      const [a, b, c] = pezzo;
      const centro: Vertice = [
        (a[0] + b[0] + c[0]) / 3,
        (a[1] + b[1] + c[1]) / 3,
        (a[2] + b[2] + c[2]) / 3,
      ];
      minima = Math.min(minima, valuta(a), valuta(b), valuta(c), valuta(centro));
      if (minima <= ERRORE_MM) return 0;
      const portata = Math.sqrt(
        Math.max(quadrato(a, centro), quadrato(b, centro), quadrato(c, centro)),
      );
      if (portata <= PEZZO_MINIMO_MM && (escludi || verso !== null)) continue;
      if (portata <= ERRORE_MM || !promette(pezzo, centro, portata, minima - ERRORE_MM)) continue;
      // Si taglia il lato più lungo.
      const lati = [quadrato(a, b), quadrato(b, c), quadrato(c, a)] as const;
      const [p, q, o] =
        lati[0] >= lati[1] && lati[0] >= lati[2]
          ? [a, b, c]
          : lati[1] >= lati[2]
            ? [b, c, a]
            : [c, a, b];
      const m: Vertice = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2, (p[2] + q[2]) / 2];
      pila.push([p, m, o], [m, q, o]);
    }
  }
  return minima;
}

/** Distanza minima (mm) tra la sorgente e una parete generata; i fori non contano. */
export function distanzaParete(
  s: SpazioLibero,
  { posizioni: p, aperti }: PareteFisica,
  senzaPiani: boolean,
): number {
  return distanzaTriangoli(
    s,
    aperti.length,
    (t, k) => {
      const i = t * 9 + k * 3;
      return [p[i] ?? 0, p[i + 1] ?? 0, p[i + 2] ?? 0];
    },
    (t) => !aperti[t],
    { senzaPiani },
  );
}

/**
 * Distanza minima (mm) tra la sorgente e un modello importato. Non si sa quale parte regge la
 * lampadina: si lascia fuori ciò che sta oltre il suo attacco.
 */
export function distanzaModello(
  s: SpazioLibero,
  { posizioni: p, indici }: MeshIndicizzata,
  attacco: 'alto' | 'basso',
): number {
  return distanzaTriangoli(
    s,
    indici.length / 3,
    (t, k) => {
      const i = (indici[t * 3 + k] ?? 0) * 3;
      return [p[i] ?? 0, p[i + 1] ?? 0, p[i + 2] ?? 0];
    },
    () => true,
    { escludi: attacco === 'basso' ? 'sotto' : 'sopra' },
  );
}

/**
 * Spazi già occupati dal resto della lampada: misure del progetto e, per E27 ed E14, di un
 * portalampada tipico (src/data/attacchi.json). Degli altri si mostra il posto, largo quanto il
 * mozzo, dalla crociera alla lampadina.
 */
export type Occupato =
  | { tipo: 'portalampada' | 'cavo'; forma: 'cilindro'; raggio: number; da: number; a: number }
  | {
      tipo: 'cavo' | 'power_bank';
      forma: 'scatola';
      centro: Vertice;
      /** Lungo l'uscita, di lato, in altezza. */
      misure: Vertice;
      /** Cilindro coricato lungo l'uscita, invece della scatola (cavo fuori dalla base). */
      tondo?: true;
      gradi: number;
    };

export interface PostoPortalampada {
  /** Portalampada (di misura nota) con il tubetto che lo regge, oppure solo il suo posto. */
  parti: Extract<Occupato, { forma: 'cilindro' }>[];
  /** Con il portalampada, la lampadina non entra nel paralume (o arriva alla crociera). */
  senzaPosto: boolean;
  /** Se non entra: di quanto alzare almeno il paralume (mm); null se non si può dire. */
  alzaMm: number | null;
  /** Di quanto il portalampada allontana la lampadina dal centro, via dalla crociera (mm). */
  spostaMm: number;
}

/**
 * Portalampada tra la crociera e la lampadina (coordinate del paralume); null se la crociera non
 * c'è. Con il raccordo M10×1 il portalampada sta sopra la crociera e l'attacco della lampadina gli
 * entra dentro; con la ghiera attraversa la crociera, e se ne mostra solo il posto.
 */
export function postoPortalampada(
  paralume: ParametriParalume,
  s: SpazioLibero,
): PostoPortalampada | null {
  const m = mozzoPortalampada(paralume);
  if (!m) return null;
  const { attacco, altezzaMm } = paralume;
  const basso = attacco.posizione === 'basso';
  /** Cilindro tra due distanze dalla faccia della crociera, verso la lampadina. */
  const cilindro = (raggio: number, da: number, a: number) => ({
    tipo: 'portalampada' as const,
    forma: 'cilindro' as const,
    raggio,
    da: basso ? m.spessore + da : altezzaMm - m.spessore - a,
    a: basso ? m.spessore + a : altezzaMm - m.spessore - da,
  });
  const piede = (basso ? s.da : altezzaMm - s.a) - m.spessore;
  const corpo = corpoPortalampada(attacco);
  if (!corpo) {
    const senzaPosto = piede <= 0;
    const parti = senzaPosto ? [] : [cilindro(m.raggio, 0, piede)];
    return { parti, senzaPosto, alzaMm: null, spostaMm: 0 };
  }
  const altezza = corpo.altezzeMm.reduce((somma, h) => somma + h, 0);
  const spostaMm = Math.abs(spostamentoLampadinaMm(paralume, s.a - s.da));
  // Lampadina appoggiata al portalampada, e questo alla crociera: quanto spunta dal paralume.
  const fuori = m.spessore + altezza - corpo.innestoMm + (s.a - s.da) - altezzaMm;
  if (fuori > 0) return { parti: [], senzaPosto: true, alzaMm: Math.ceil(fuori), spostaMm };
  const base = Math.max(0, piede + corpo.innestoMm - altezza);
  const parti = [cilindro(corpo.diametroMm / 2, base, base + altezza)];
  if (base > 0) parti.push(cilindro(DIAMETRO_TUBETTO_MM / 2, 0, base));
  return { parti, senzaPosto: false, alzaMm: null, spostaMm };
}

/** Le superfici calcolate del paralume che servono per la misura. */
export interface SuperficiParalume {
  pareteFisica: PareteFisica | null;
  pareteDiffusore?: PareteFisica | null;
  modello?: MeshIndicizzata;
}

export interface MisuraSpazio {
  spazio: SpazioLibero;
  /** Ciò che sta più vicino alla lampadina e a che distanza (mm); null se non si può misurare. */
  vicino: { cosa: 'parete' | 'diffusore'; distanzaMm: number } | null;
  /** Con il portalampada la lampadina non entra nel paralume. */
  senzaPosto: boolean;
  /** Di quanto alzare il paralume perché ci stia (mm); null se non si sa. */
  alzaMm: number | null;
  /** Il portalampada sposta la lampadina dal centro (mm) verso l'alto (1) o il basso (−1). */
  sposta: { mm: number; verso: 1 | -1 } | null;
  occupato: boolean;
  /** Portalampada, nelle coordinate del paralume. */
  nelParalume: Occupato[];
}

/** Quanto spazio resta intorno a una lampadina in questo paralume; null senza le sue misure. */
export function misuraSpazio(
  paralume: ParametriParalume,
  superfici: SuperficiParalume | null,
  lampadina: Parameters<typeof spazioLibero>[1],
): MisuraSpazio | null {
  const spazio = spazioLibero(paralume, lampadina);
  if (!spazio) return null;
  const { posizione } = paralume.attacco;
  const { pareteFisica, pareteDiffusore, modello } = superfici ?? {};
  const parete = pareteFisica
    ? distanzaParete(spazio, pareteFisica, true)
    : modello
      ? distanzaModello(spazio, modello, posizione)
      : Infinity;
  const diffusore = pareteDiffusore ? distanzaParete(spazio, pareteDiffusore, false) : Infinity;
  const distanzaMm = Math.min(parete, diffusore);
  const posto = postoPortalampada(paralume, spazio);
  const senzaPosto = posto?.senzaPosto ?? false;
  return {
    spazio,
    vicino: Number.isFinite(distanzaMm)
      ? { cosa: diffusore < parete ? 'diffusore' : 'parete', distanzaMm }
      : null,
    senzaPosto,
    alzaMm: posto?.alzaMm ?? null,
    sposta:
      posto && !senzaPosto && posto.spostaMm >= 1
        ? { mm: posto.spostaMm, verso: posizione === 'basso' ? 1 : -1 }
        : null,
    occupato: senzaPosto || distanzaMm < spazio.minimoMm - 0.05,
    nelParalume: posto?.parti ?? [],
  };
}

/** Diametro esterno massimo del cavo H03VV-F 2 × 0,75 mm² (fonte nexans-h03vv-f-2x075). */
const DIAMETRO_CAVO_MM = 6.3;
/** Pezzo di cavo disegnato fuori dalla base: fa vedere da che lato esce. Scelta di disegno. */
const CAVO_FUORI_MM = 50;

/** Cavo e power bank di una lampada appoggiata (coordinate della lampada, z dal piano). */
export function occupatoDallaBase(
  lampada: ParametriLampada,
  supporto: Pick<RisultatoSupporto, 'quotaParalumeMm' | 'improntaMm' | 'powerBank'>,
): Occupato[] {
  if (lampada.tipo === 'sospensione') return [];
  const occupato: Occupato[] = [];
  const { passacavo } = misureSupporto(lampada);
  const gradi = direzioneUscita(lampada);
  if (conCavo(lampada))
    occupato.push({
      tipo: 'cavo',
      forma: 'cilindro',
      raggio: passacavo / 2,
      da: 0,
      a: supporto.quotaParalumeMm,
    });
  if (lampada.alimentazione.tipo === 'filo') {
    const a = (gradi * Math.PI) / 180;
    const [c, s] = [Math.cos(a), Math.sin(a)];
    const lungo = Math.max(0, ...supporto.improntaMm.map(([x, y]) => x * c + y * s));
    const alto = altezzaCanaleMm(lampada, misureSupporto(lampada));
    occupato.push({
      tipo: 'cavo',
      forma: 'scatola',
      centro: [(c * lungo) / 2, (s * lungo) / 2, alto / 2],
      misure: [lungo, passacavo, alto],
      gradi,
    });
    const diametro = Math.min(DIAMETRO_CAVO_MM, passacavo);
    const meta = lungo + CAVO_FUORI_MM / 2;
    occupato.push({
      tipo: 'cavo',
      forma: 'scatola',
      centro: [c * meta, s * meta, diametro / 2],
      misure: [CAVO_FUORI_MM, diametro, diametro],
      tondo: true,
      gradi,
    });
  }
  if (lampada.alimentazione.tipo === 'power_bank' && supporto.powerBank) {
    const { l, w, h } = lampada.alimentazione.misureMm;
    occupato.push({
      tipo: 'power_bank',
      forma: 'scatola',
      centro: supporto.powerBank.baricentroMm,
      misure: [Math.max(l, w), Math.min(l, w), h],
      gradi,
    });
  }
  return occupato;
}
