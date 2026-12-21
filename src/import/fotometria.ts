import { z } from 'zod';

/**
 * Distribuzione fotometrica importata da un file IES (LM-63) o EULUMDAT (.ldt), in un modello
 * comune ai due formati: sistema di piani C (fotometria di tipo C), intensità in candele
 * assolute. Formati e convenzioni: docs/database.md, sezione «File fotometrici».
 *
 * - `gammaDeg`: angoli verticali γ, 0° = verso il basso (nadir), 180° = verso l'alto.
 * - `pianiCDeg`: angoli dei piani C memorizzati, crescenti; quali piani servono dipende dalla
 *   `simmetria`, gli altri si ricavano per riflessione (vedi `intensita`).
 * - `candela[i][j]`: intensità (cd) nel piano `pianiCDeg[i]` all'angolo `gammaDeg[j]`.
 */

export const SIMMETRIE = ['rotazionale', 'quadranti', 'c0_c180', 'c90_c270', 'nessuna'] as const;
export type Simmetria = (typeof SIMMETRIE)[number];

/** Primo e ultimo piano C memorizzati per ogni simmetria (null = un solo piano, qualsiasi). */
const PIANI_ATTESI: Record<Simmetria, readonly [number, number] | null> = {
  rotazionale: null,
  quadranti: [0, 90],
  c0_c180: [0, 180],
  c90_c270: [90, 270],
  nessuna: [0, 360],
};

/** Elemento a un indice che il chiamante sa valido (0 se non lo fosse, mai undefined). */
export const val = (valori: readonly number[], i: number): number => valori[i] ?? 0;

const crescenti = (valori: readonly number[]) =>
  valori.every((v, i) => i === 0 || v > val(valori, i - 1));

export const fotometriaSchema = z
  .object({
    formato: z.enum(['ies', 'ldt']),
    produttore: z.string().nullable(),
    apparecchio: z.string().nullable(),
    lampada: z.string().nullable(),
    simmetria: z.enum(SIMMETRIE),
    pianiCDeg: z.array(z.number().min(0).max(360)).min(1),
    gammaDeg: z.array(z.number().min(0).max(180)).min(2),
    candela: z.array(z.array(z.number().min(0))),
    /** Flusso nominale delle lampade dichiarato nel file (lm); null in fotometria assoluta. */
    flussoLampadeLm: z.number().positive().nullable(),
    /** Potenza assorbita dichiarata (W); null se il file non la dà. */
    potenzaW: z.number().positive().nullable(),
  })
  .superRefine((f, ctx) => {
    const errore = (path: string, message: string) =>
      ctx.addIssue({ code: 'custom', path: [path], message });
    if (!crescenti(f.gammaDeg)) errore('gammaDeg', 'Angoli γ non crescenti');
    if (!crescenti(f.pianiCDeg)) errore('pianiCDeg', 'Piani C non crescenti');
    const attesi = PIANI_ATTESI[f.simmetria];
    const primo = val(f.pianiCDeg, 0);
    const ultimo = val(f.pianiCDeg, f.pianiCDeg.length - 1);
    if (attesi === null) {
      if (f.pianiCDeg.length !== 1) errore('pianiCDeg', 'Simmetria rotazionale: un solo piano');
    } else if (f.simmetria === 'nessuna') {
      if (primo !== 0 || ultimo <= 180) errore('pianiCDeg', 'Piani da 0° fino a oltre 180°');
    } else if (primo !== attesi[0] || ultimo !== attesi[1]) {
      errore('pianiCDeg', `Simmetria ${f.simmetria}: piani da ${attesi[0]}° a ${attesi[1]}°`);
    }
    if (
      f.candela.length !== f.pianiCDeg.length ||
      f.candela.some((riga) => riga.length !== f.gammaDeg.length)
    ) {
      errore('candela', 'Una riga di intensità per piano, un valore per angolo γ');
    }
  });

export type Fotometria = z.infer<typeof fotometriaSchema>;

// ── Esito della lettura (stesso schema di src/store/fileProgetto.ts) ─────────────────────────

/** Errori che impediscono l'import. I testi per l'utente sono in it.json, `fotometria.errori`. */
export type ErroreFotometria =
  | 'file_troppo_grande'
  | 'formato_sconosciuto'
  | 'dati_incompleti'
  | 'numero_non_valido'
  | 'tipo_non_supportato'
  | 'angoli_non_validi'
  | 'dati_non_validi';

/** Situazioni che non bloccano l'import ma vanno mostrate. Testi in it.json, `fotometria.avvisi`. */
export type AvvisoFotometria =
  | 'tilt_esterno_ignorato'
  | 'valori_negativi_azzerati'
  | 'fattore_conversione_ignorato'
  | 'piu_set_lampade'
  | 'flusso_diverso';

export type EsitoFotometria =
  | { ok: true; fotometria: Fotometria; avvisi: AvvisoFotometria[] }
  | { ok: false; errore: ErroreFotometria; dettagli: string[] };

/** Errore interno dei lettori, trasformato in esito da `esitoDa`. */
export class ErroreLettura extends Error {
  constructor(
    readonly codice: ErroreFotometria,
    readonly dettagli: string[] = [],
  ) {
    super(`${codice}: ${dettagli.join('; ')}`);
  }
}

/** Scarto oltre il quale il flusso calcolato dalle intensità non torna con quello dichiarato. */
const TOLLERANZA_FLUSSO = 0.1;

/**
 * Valida la distribuzione letta e la impacchetta nell'esito, azzerando eventuali valori negativi.
 * Se il file dichiara il flusso dell'apparecchio (`flussoAttesoLm`), lo confronta con quello
 * calcolato: uno scarto grande indica un file incoerente o letto male.
 */
export function esitoDa(
  lettura: () => {
    fotometria: Fotometria;
    avvisi: AvvisoFotometria[];
    flussoAttesoLm?: number;
  },
): EsitoFotometria {
  let letta;
  try {
    letta = lettura();
  } catch (errore) {
    if (errore instanceof ErroreLettura) {
      return { ok: false, errore: errore.codice, dettagli: errore.dettagli };
    }
    throw errore;
  }
  const avvisi = [...letta.avvisi];
  // Le misure rumorose possono dare valori appena sotto zero: un'intensità negativa non esiste.
  if (letta.fotometria.candela.some((riga) => riga.some((v) => v < 0))) {
    avvisi.push('valori_negativi_azzerati');
  }
  const candela = letta.fotometria.candela.map((riga) => riga.map((v) => Math.max(0, v)));
  const esito = fotometriaSchema.safeParse({ ...letta.fotometria, candela });
  if (!esito.success) {
    const dettagli = esito.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`);
    return { ok: false, errore: 'dati_non_validi', dettagli };
  }
  const atteso = letta.flussoAttesoLm;
  if (atteso !== undefined && atteso > 0) {
    const scarto = Math.abs(flussoLm(esito.data) - atteso) / atteso;
    if (scarto > TOLLERANZA_FLUSSO) avvisi.push('flusso_diverso');
  }
  return { ok: true, fotometria: esito.data, avvisi };
}

// ── Interpolazione ───────────────────────────────────────────────────────────────────────────

/** Porta un angolo C qualsiasi nell'intervallo di piani memorizzato, usando la simmetria. */
function ripiegaC(simmetria: Simmetria, cDeg: number): number {
  let c = ((cDeg % 360) + 360) % 360;
  switch (simmetria) {
    case 'rotazionale':
      return 0;
    case 'quadranti':
      if (c > 180) c = 360 - c;
      return c > 90 ? 180 - c : c;
    case 'c0_c180':
      return c > 180 ? 360 - c : c;
    case 'c90_c270':
      // Riflessione rispetto al piano C90–C270: C → 180° − C.
      if (c < 90) return 180 - c;
      return c > 270 ? 540 - c : c;
    case 'nessuna':
      return c;
  }
}

/** Indice i tale che valori[i] ≤ x ≤ valori[i+1] (valori crescenti, x già nell'intervallo). */
function intervallo(valori: readonly number[], x: number): number {
  let basso = 0;
  let alto = valori.length - 1;
  while (alto - basso > 1) {
    const medio = (basso + alto) >> 1;
    if (val(valori, medio) <= x) basso = medio;
    else alto = medio;
  }
  return basso;
}

/** Interpolazione lineare lungo γ in un piano; 0 fuori dagli angoli misurati. */
function lungoGamma(f: Fotometria, piano: number, gammaDeg: number): number {
  const g = f.gammaDeg;
  const riga = f.candela[piano] ?? [];
  if (gammaDeg < val(g, 0) || gammaDeg > val(g, g.length - 1)) return 0;
  const j = intervallo(g, gammaDeg);
  if (j === g.length - 1) return val(riga, j);
  const t = (gammaDeg - val(g, j)) / (val(g, j + 1) - val(g, j));
  return val(riga, j) + t * (val(riga, j + 1) - val(riga, j));
}

/**
 * Intensità (cd) nella direzione (C, γ), con interpolazione bilineare come IESLoader di three.js.
 * Senza simmetria, tra l'ultimo piano memorizzato e 360° si interpola verso il piano C0.
 */
export function intensita(f: Fotometria, cDeg: number, gammaDeg: number): number {
  const c = ripiegaC(f.simmetria, cDeg);
  const piani = f.pianiCDeg;
  if (piani.length === 1) return lungoGamma(f, 0, gammaDeg);
  const ultimo = piani.length - 1;
  if (c >= val(piani, ultimo)) {
    // Solo senza simmetria (o per arrotondamenti al bordo): chiude il giro verso C0 = C360.
    if (c === val(piani, ultimo) || f.simmetria !== 'nessuna')
      return lungoGamma(f, ultimo, gammaDeg);
    const t = (c - val(piani, ultimo)) / (360 - val(piani, ultimo));
    const a = lungoGamma(f, ultimo, gammaDeg);
    return a + t * (lungoGamma(f, 0, gammaDeg) - a);
  }
  const i = intervallo(piani, Math.max(c, val(piani, 0)));
  const t = (c - val(piani, i)) / (val(piani, i + 1) - val(piani, i));
  const a = lungoGamma(f, i, gammaDeg);
  return a + t * (lungoGamma(f, i + 1, gammaDeg) - a);
}

// ── Grandezze ricavate ───────────────────────────────────────────────────────────────────────

const PASSO_GAMMA = 0.5;
const PASSO_C = 1;
const RAD = Math.PI / 180;

/** Profilo medio sui piani C, campionato ogni PASSO_GAMMA gradi da 0° a 180°. */
function profiloMedio(f: Fotometria): number[] {
  const nC = f.simmetria === 'rotazionale' ? 1 : 360 / PASSO_C;
  const profilo: number[] = [];
  for (let k = 0; k <= 180 / PASSO_GAMMA; k++) {
    let somma = 0;
    for (let i = 0; i < nC; i++) somma += intensita(f, (i + 0.5) * PASSO_C, k * PASSO_GAMMA);
    profilo.push(somma / nC);
  }
  return profilo;
}

/**
 * Flusso luminoso totale (lm): Φ = ∫∫ I(C, γ) sin γ dγ dC, integrato a fasce di γ (angolo solido
 * esatto della fascia, intensità al centro) sul profilo medio.
 */
export function flussoLm(f: Fotometria): number {
  return flussoDaProfilo(profiloMedio(f));
}

function flussoDaProfilo(profilo: readonly number[]): number {
  let flusso = 0;
  for (let k = 0; k < profilo.length - 1; k++) {
    const medio = (val(profilo, k) + val(profilo, k + 1)) / 2;
    const fascia = Math.cos(k * PASSO_GAMMA * RAD) - Math.cos((k + 1) * PASSO_GAMMA * RAD);
    flusso += medio * 2 * Math.PI * fascia;
  }
  return flusso;
}

export interface RiassuntoFotometria {
  flussoLm: number;
  intensitaMaxCd: number;
  /**
   * Angolo del fascio (°): ampiezza entro cui il profilo medio resta sopra il 50% dell'intensità
   * verso il basso. null se la luce non ha il massimo verso il basso (lampadine non direzionali).
   */
  angoloFascioDeg: number | null;
}

export function riassunto(f: Fotometria): RiassuntoFotometria {
  const profilo = profiloMedio(f);
  const massimo = Math.max(...f.candela.flat());
  const asse = val(profilo, 0);
  let angoloFascioDeg: number | null = null;
  if (asse > 0 && asse >= 0.9 * Math.max(...profilo)) {
    const k = profilo.findIndex((v) => v < asse / 2);
    if (k > 0 && k * PASSO_GAMMA <= 90) {
      // Interpolazione lineare tra l'ultimo campione sopra metà e il primo sotto.
      const sopra = val(profilo, k - 1);
      const sotto = val(profilo, k);
      const gamma = (k - 1 + (sopra - asse / 2) / (sopra - sotto)) * PASSO_GAMMA;
      angoloFascioDeg = Math.round(2 * gamma * 10) / 10;
    }
  }
  return { flussoLm: flussoDaProfilo(profilo), intensitaMaxCd: massimo, angoloFascioDeg };
}
