import testi from '../i18n/testi.ts';
import { TEMPERATURA_AMBIENTE_C } from '../physics/constants.ts';
import type { Progetto } from '../store/schema.ts';
import type { RisultatiProgetto } from './calcolaRisultati.ts';

/**
 * Differenze tra due progetti (confronto A/B, compito 8.3a): parametri cambiati e risultati
 * affiancati con il loro «verso». Solo dati: i testi sono in it.json → `confronto`; la tabella dei
 * versi è motivata in docs/architettura.md («Confronto A/B»).
 */

const t = testi.confronto;

// ── Parametri ───────────────────────────────────────────────────────────────

/**
 * Campi confrontati come un tutto unico (una riga di «Cosa cambia»), nell'ordine del wizard. I
 * gruppi (parametri liberi, elenchi, colori, superfici) cambiano insieme: elencarne ogni foglia
 * renderebbe la lista illeggibile. Etichette in it.json → `confronto.campi`.
 */
export const CAMPI_PARAMETRI = Object.keys(t.campi) as (keyof typeof t.campi)[];

/**
 * Non entrano nel confronto: `meta` (id, nome, date, variante: diversi per forza) e le scelte di
 * visualizzazione dello step 6, che non cambiano i risultati (il confronto calcola sia la notte sia
 * il giorno, e la heatmap o il rendering sono solo modi di guardare la scena). `lampada.powerBank`
 * ricorda un power bank che la lampada non usa.
 */
const IGNORATI: ReadonlySet<string> = new Set([
  'versioneSchema',
  'meta',
  'lampada.powerBank',
  'simulazione.modalita',
  'simulazione.rendering',
  'simulazione.heatmap',
]);

/** Valore di un parametro, pronto da mostrare: le immagini e i modelli diventano un'impronta. */
export type ValoreParametro =
  | number
  | string
  | boolean
  | null
  | { tipo: 'immagine'; impronta: string }
  | { tipo: 'modello'; nomeFile: string; triangoli: number; impronta: string }
  | { tipo: 'elenco'; elementi: number; valore: unknown[] }
  | { tipo: 'gruppo'; valore: Record<string, unknown> };

export interface DifferenzaParametro {
  /** Percorso nel progetto, es. `paralume.altezzaMm`. */
  percorso: string;
  /** Sezione del wizard (`lampada`, `paralume`, …): per raggruppare. */
  sezione: string;
  /** Da it.json → `confronto.campi` (o il nome della sezione per un campo non elencato). */
  etichetta: string;
  /** Unità ricavata dal suffisso del nome (`Mm` → mm, `M` → m, `Deg` → °, …); null se nessuna. */
  unita: string | null;
  a: ValoreParametro;
  b: ValoreParametro;
}

/**
 * Impronta di un testo (cyrb53, 53 bit in esadecimale): le immagini incorporate si confrontano
 * con questa, così l'elenco non tiene in memoria né mostra megabyte di base64. Non serve a
 * proteggere niente: due immagini diverse con la stessa impronta sono praticamente impossibili.
 */
export function impronta(testo: string): string {
  let h1 = 0xdeadbeef;
  let h2 = 0x41c6ce57;
  for (let i = 0; i < testo.length; i++) {
    const c = testo.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 2654435761);
    h2 = Math.imul(h2 ^ c, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(16).padStart(14, '0');
}

const eOggetto = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

/** Campi che contengono dati incorporati (immagini, mesh in base64), a qualsiasi profondità. */
const DATI_INCORPORATI: ReadonlySet<string> = new Set(['immagineDataUrl', 'posizioni', 'indici']);

/** Copia con le immagini e le mesh incorporate sostituite dalla loro impronta. */
function normalizza(v: unknown, chiave = ''): unknown {
  if (typeof v === 'string' && DATI_INCORPORATI.has(chiave)) return `#${impronta(v)}`;
  if (Array.isArray(v)) return v.map((x) => normalizza(x));
  if (eOggetto(v))
    return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, normalizza(x, k)]));
  return v;
}

/** JSON con le chiavi in ordine: i parametri liberi possono avere le chiavi in ordine diverso. */
function stabile(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map(stabile).join(',')}]`;
  if (eOggetto(v)) {
    const chiavi = Object.keys(v)
      .filter((k) => v[k] !== undefined)
      .sort();
    return `{${chiavi.map((k) => `${JSON.stringify(k)}:${stabile(v[k])}`).join(',')}}`;
  }
  return JSON.stringify(v) ?? 'undefined';
}

function valoreParametro(v: unknown, chiave: string): ValoreParametro {
  if (v === undefined || v === null) return null;
  if (typeof v === 'string' && DATI_INCORPORATI.has(chiave))
    return { tipo: 'immagine', impronta: impronta(v) };
  if (typeof v === 'number' || typeof v === 'string' || typeof v === 'boolean') return v;
  if (chiave === 'modello' && eOggetto(v)) {
    return {
      tipo: 'modello',
      nomeFile: String(v['nomeFile']),
      triangoli: Number(v['triangoli']),
      impronta: impronta(stabile(normalizza(v))),
    };
  }
  if (Array.isArray(v))
    return { tipo: 'elenco', elementi: v.length, valore: v.map((x) => normalizza(x)) };
  return { tipo: 'gruppo', valore: normalizza(v) as Record<string, unknown> };
}

const UNITA: readonly [RegExp, string][] = [
  [/EuroKwh$/, '€/kWh'],
  [/EuroKg$/, '€/kg'],
  [/Percento$/, '%'],
  [/Mm$/, 'mm'],
  [/Deg$/, '°'],
  [/[a-z]M$/, 'm'],
  [/[a-z]K$/, 'K'],
  [/[a-z]G$/, 'g'],
];

function unitaDi(percorso: string): string | null {
  const nome = percorso.slice(percorso.lastIndexOf('.') + 1);
  return UNITA.find(([re]) => re.test(nome))?.[1] ?? null;
}

const ETICHETTE: Readonly<Record<string, string>> = t.campi;
const SEZIONI: Readonly<Record<string, string>> = t.sezioni;
const ELENCATI: ReadonlySet<string> = new Set(CAMPI_PARAMETRI);

/**
 * Campi diversi tra `a` e `b`, nell'ordine del progetto. Un campo elencato in
 * `CAMPI_PARAMETRI` è una riga sola; gli altri oggetti si aprono fino alle foglie. Un campo che lo
 * schema aggiungerà in futuro e che non è ancora elencato compare lo stesso, con il nome della
 * sezione come etichetta (un test controlla che oggi siano elencati tutti).
 */
export function differenzeParametri(a: Progetto, b: Progetto): DifferenzaParametro[] {
  const differenze: DifferenzaParametro[] = [];
  const visita = (va: unknown, vb: unknown, percorso: string) => {
    if (IGNORATI.has(percorso)) return;
    const chiave = percorso.slice(percorso.lastIndexOf('.') + 1);
    if (!ELENCATI.has(percorso) && eOggetto(va) && eOggetto(vb)) {
      const chiavi = [...new Set([...Object.keys(va), ...Object.keys(vb)])];
      for (const k of chiavi) visita(va[k], vb[k], percorso ? `${percorso}.${k}` : k);
      return;
    }
    if (stabile(normalizza(va, chiave)) === stabile(normalizza(vb, chiave))) return;
    const sezione = percorso.split('.')[0] ?? percorso;
    differenze.push({
      percorso,
      sezione,
      etichetta: ETICHETTE[percorso] ?? SEZIONI[sezione] ?? percorso,
      unita: unitaDi(percorso),
      a: valoreParametro(va, chiave),
      b: valoreParametro(vb, chiave),
    });
  };
  visita(a, b, '');
  return differenze;
}

/** Foglie (o campi elencati) di un progetto: per controllare che `CAMPI_PARAMETRI` li copra. */
export function percorsiParametri(p: Progetto): string[] {
  const percorsi: string[] = [];
  const visita = (v: unknown, percorso: string) => {
    if (IGNORATI.has(percorso)) return;
    if (!ELENCATI.has(percorso) && eOggetto(v)) {
      for (const [k, x] of Object.entries(v)) visita(x, percorso ? `${percorso}.${k}` : k);
      return;
    }
    percorsi.push(percorso);
  };
  visita(p, '');
  return percorsi;
}

// ── Risultati ───────────────────────────────────────────────────────────────

export type GruppoRisultati = keyof typeof t.gruppi;

/** Verso di B rispetto ad A (testi in it.json → `confronto.versi`). */
export type Verso = 'meglio' | 'peggio' | 'neutro' | 'praticamente_uguali' | 'non_confrontabile';

/** Come si legge una grandezza: più è meglio, meno è meglio, o solo diverso (gusto, uso). */
export type Preferenza = 'piu' | 'meno' | 'neutro';

/** Sotto questa differenza relativa due stime sono «praticamente uguali» (docs/architettura.md, «Confronto A/B»). */
export const SOGLIA_PRATICAMENTE_UGUALI = 0.05;

export type IdGrandezza = keyof typeof t.grandezze;

export interface DifferenzaRisultato {
  id: IdGrandezza;
  /** Per le righe per filamento (`costi.grammiFilamento`): il filamento; altrimenti null. */
  filamentId: string | null;
  gruppo: GruppoRisultati;
  /** Testo di it.json → `confronto.grandezze`, con i termini del glossario ([[id|testo]]). */
  etichetta: string;
  unita: string | null;
  /** Numero, oppure categoria (`stabile`, `sì`…, chiavi di `confronto.valoriCategorie`) o colore HEX. */
  a: number | string | null;
  b: number | string | null;
  /** b − a (stessa unità); null per le categorie o se manca un valore. */
  differenza: number | null;
  /** (b − a) / |a| × 100; null se a = 0 e b ≠ 0, per le categorie o se manca un valore. */
  percentuale: number | null;
  verso: Verso;
  /** Valori identici (per nascondere le righe uguali). */
  identici: boolean;
}

interface Grandezza {
  id: IdGrandezza;
  gruppo: GruppoRisultati;
  unita: string | null;
  preferenza: Preferenza;
  valore: (r: RisultatiProgetto) => number | null;
  /**
   * Per le scale con lo zero arbitrario (gradi Celsius): la percentuale si calcola sulla
   * distanza da questo valore. Per la parete, sull'aumento rispetto all'ambiente.
   */
  zero?: number;
}

interface Categoria {
  id: IdGrandezza;
  gruppo: GruppoRisultati;
  /** Valori dal migliore al peggiore; null = solo diverso (es. il colore). */
  ordine: readonly string[] | null;
  valore: (r: RisultatiProgetto) => string | null;
}

const luce = (r: RisultatiProgetto) => (r.paralume.luce.ok ? r.paralume.luce.paralume : null);
const notte = (r: RisultatiProgetto) => (r.notte.ok ? r.notte.riepilogo : null);
const giorno = (r: RisultatiProgetto) => (r.giorno.ok ? r.giorno : null);
const stabilita = (r: RisultatiProgetto) =>
  r.stabilita.stato === 'calcolato' ? r.stabilita : null;
const termico = (r: RisultatiProgetto) => (r.termico.ok ? r.termico.esito : null);
const filo = (r: RisultatiProgetto) => r.paralume.filamento;
const energia = (r: RisultatiProgetto) => r.paralume.energia;

/**
 * Le grandezze del confronto, in ordine di tabella. Il Duv non c'è: oscilla intorno a zero (la
 * percentuale non ha senso) e una soglia assoluta servirebbe con una fonte; il colore e la CCT
 * dicono già se la luce cambia tinta. La colonna `preferenza` è la «tabella dei
 * versi» di docs/architettura.md: cambiarla lì e qui insieme.
 */
export const GRANDEZZE: readonly Grandezza[] = [
  {
    id: 'paralume.lumenLampadina',
    gruppo: 'paralume',
    unita: 'lm',
    preferenza: 'neutro',
    valore: (r) => r.paralume.flussoEmessoLm,
  },
  {
    id: 'paralume.lumenUscita',
    gruppo: 'paralume',
    unita: 'lm',
    preferenza: 'piu',
    valore: (r) => luce(r)?.flussoUscitaLm ?? null,
  },
  {
    id: 'paralume.perdita',
    gruppo: 'paralume',
    unita: '%',
    preferenza: 'meno',
    valore: (r) => {
      const l = luce(r);
      return l ? l.perdita * 100 : null;
    },
  },
  {
    id: 'paralume.luminanzaMedia',
    gruppo: 'paralume',
    unita: 'cd/m²',
    preferenza: 'neutro',
    valore: (r) => luce(r)?.luminanzaMediaCdM2 ?? null,
  },
  {
    id: 'paralume.luminanzaMassima',
    gruppo: 'paralume',
    unita: 'cd/m²',
    preferenza: 'meno',
    valore: (r) => luce(r)?.luminanzaMassimaCdM2 ?? null,
  },
  {
    id: 'paralume.cct',
    gruppo: 'paralume',
    unita: 'K',
    preferenza: 'neutro',
    valore: (r) => luce(r)?.colore.temperatura.cctK ?? null,
  },
  {
    id: 'notte.pavimento',
    gruppo: 'notte',
    unita: 'lx',
    preferenza: 'piu',
    valore: (r) => notte(r)?.pavimento?.medioLux ?? null,
  },
  {
    id: 'notte.pianoLavoro',
    gruppo: 'notte',
    unita: 'lx',
    preferenza: 'piu',
    valore: (r) => notte(r)?.pianoLavoro?.medioLux ?? null,
  },
  {
    id: 'notte.uniformita',
    gruppo: 'notte',
    unita: null,
    preferenza: 'piu',
    valore: (r) => notte(r)?.pianoLavoro?.uniformita ?? null,
  },
  {
    id: 'notte.pareti',
    gruppo: 'notte',
    unita: 'lx',
    preferenza: 'piu',
    valore: (r) => notte(r)?.pareti?.medioLux ?? null,
  },
  {
    id: 'notte.persiAperture',
    gruppo: 'notte',
    unita: 'lm',
    preferenza: 'meno',
    valore: (r) => {
      const n = notte(r);
      return n ? n.lumenPersiFinestre + n.lumenPersiPorte : null;
    },
  },
  {
    id: 'giorno.pianoLavoro',
    gruppo: 'giorno',
    unita: 'lx',
    preferenza: 'piu',
    valore: (r) => giorno(r)?.riepilogo.pianoLavoro?.medioLux ?? null,
  },
  {
    id: 'giorno.pianoLavoroGiorno',
    gruppo: 'giorno',
    unita: 'lx',
    preferenza: 'piu',
    valore: (r) => giorno(r)?.separati.pianoLavoro?.giorno ?? null,
  },
  {
    id: 'giorno.fattoreLuceDiurna',
    gruppo: 'giorno',
    unita: '%',
    preferenza: 'piu',
    valore: (r) => giorno(r)?.fattoreLuceDiurna?.medio ?? null,
  },
  {
    id: 'stampa.pezzi',
    gruppo: 'stampa',
    unita: null,
    preferenza: 'meno',
    valore: (r) => r.stampa.pezzi,
  },
  {
    id: 'stampa.avvisi',
    gruppo: 'stampa',
    unita: null,
    preferenza: 'meno',
    valore: (r) => r.stampa.avvisi.length,
  },
  {
    id: 'stampa.sbalzi',
    gruppo: 'stampa',
    unita: 'mm²',
    preferenza: 'meno',
    valore: (r) => r.stampa.areaSbalziMm2,
  },
  {
    id: 'stampa.isole',
    gruppo: 'stampa',
    unita: null,
    preferenza: 'meno',
    valore: (r) => r.stampa.isoleSospese,
  },
  {
    id: 'stampa.angoloRibaltamento',
    gruppo: 'stampa',
    unita: '°',
    preferenza: 'piu',
    valore: (r) => stabilita(r)?.angoloGradi ?? null,
  },
  {
    id: 'stampa.massaTotale',
    gruppo: 'stampa',
    unita: 'g',
    preferenza: 'neutro',
    valore: (r) => stabilita(r)?.massaTotaleG ?? null,
  },
  {
    id: 'stampa.temperaturaParete',
    gruppo: 'stampa',
    unita: '°C',
    preferenza: 'meno',
    zero: TEMPERATURA_AMBIENTE_C,
    valore: (r) => termico(r)?.temperaturaPareteC ?? null,
  },
  {
    id: 'costi.grammiParalume',
    gruppo: 'costi',
    unita: 'g',
    preferenza: 'meno',
    valore: (r) => filo(r)?.grammiParalume ?? null,
  },
  {
    id: 'costi.grammiSupporto',
    gruppo: 'costi',
    unita: 'g',
    preferenza: 'meno',
    valore: (r) => filo(r)?.grammiSupportoMassimi ?? null,
  },
  {
    id: 'costi.costoParalume',
    gruppo: 'costi',
    unita: '€',
    preferenza: 'meno',
    valore: (r) => filo(r)?.costoParalumeEuro ?? null,
  },
  {
    id: 'costi.costoSupporto',
    gruppo: 'costi',
    unita: '€',
    preferenza: 'meno',
    valore: (r) => filo(r)?.costoSupportoMassimoEuro ?? null,
  },
  {
    id: 'costi.watt',
    gruppo: 'costi',
    unita: 'W',
    preferenza: 'meno',
    valore: (r) => energia(r)?.wattDichiarati ?? null,
  },
  {
    id: 'costi.kwhAnno',
    gruppo: 'costi',
    unita: 'kWh',
    preferenza: 'meno',
    valore: (r) => energia(r)?.kwhAnno ?? null,
  },
  {
    id: 'costi.costoEnergiaAnno',
    gruppo: 'costi',
    unita: '€',
    preferenza: 'meno',
    valore: (r) => energia(r)?.costoAnnoEuro ?? null,
  },
];

export const CATEGORIE: readonly Categoria[] = [
  {
    id: 'paralume.colore',
    gruppo: 'paralume',
    ordine: null,
    valore: (r) => luce(r)?.colore.schermo.hex ?? null,
  },
  {
    id: 'stampa.entraNelPiatto',
    gruppo: 'stampa',
    ordine: ['si', 'no'],
    valore: (r) =>
      r.stampa.entraNelPiatto === null ? null : r.stampa.entraNelPiatto ? 'si' : 'no',
  },
  {
    id: 'stampa.stabilita',
    gruppo: 'stampa',
    ordine: ['stabile', 'attenzione', 'problema'],
    valore: (r) => stabilita(r)?.livello ?? null,
  },
  // «sconosciuto» (Tg non dichiarata) non si confronta: fuori dall'ordine.
  {
    id: 'stampa.termico',
    gruppo: 'stampa',
    ordine: ['ok', 'attenzione', 'problema'],
    valore: (r) => termico(r)?.livello ?? null,
  },
];

/** Verso di un confronto numerico (B rispetto ad A). */
export function versoNumerico(
  a: number | null,
  b: number | null,
  preferenza: Preferenza,
  zero = 0,
): Pick<DifferenzaRisultato, 'differenza' | 'percentuale' | 'verso' | 'identici'> {
  if (a === null || b === null || !Number.isFinite(a) || !Number.isFinite(b))
    return { differenza: null, percentuale: null, verso: 'non_confrontabile', identici: a === b };
  const differenza = b - a;
  const base = Math.abs(a - zero);
  const percentuale = base > 0 ? (differenza / base) * 100 : differenza === 0 ? 0 : null;
  const identici = a === b;
  if (
    identici ||
    (percentuale !== null && Math.abs(percentuale) < SOGLIA_PRATICAMENTE_UGUALI * 100)
  )
    return { differenza, percentuale, verso: 'praticamente_uguali', identici };
  const verso =
    preferenza === 'neutro'
      ? 'neutro'
      : differenza > 0 === (preferenza === 'piu')
        ? 'meglio'
        : 'peggio';
  return { differenza, percentuale, verso, identici };
}

function versoCategoria(
  a: string | null,
  b: string | null,
  ordine: readonly string[] | null,
): Verso {
  if (a === null || b === null) return 'non_confrontabile';
  if (a === b) return 'praticamente_uguali';
  if (!ordine) return 'neutro';
  const [ia, ib] = [ordine.indexOf(a), ordine.indexOf(b)];
  if (ia < 0 || ib < 0) return 'non_confrontabile';
  return ib < ia ? 'meglio' : 'peggio';
}

/** Grammi per filamento (zone colore), per id: le righe si allineano sul filamento, non sull'ordine. */
function grammiPerFilamento(r: RisultatiProgetto): Map<string, number | null> {
  return new Map((r.paralume.filamento?.perFilamento ?? []).map((f) => [f.filamentId, f.grammi]));
}

/**
 * Tutte le grandezze di A e B affiancate, nell'ordine della tabella (gruppi: paralume, notte,
 * giorno, stampa, costi). Le righe senza valore né in A né in B non compaiono.
 */
export function differenzeRisultati(
  ra: RisultatiProgetto,
  rb: RisultatiProgetto,
): DifferenzaRisultato[] {
  const righe: DifferenzaRisultato[] = [];
  const etichetta = (id: IdGrandezza) => t.grandezze[id];
  for (const g of GRANDEZZE) {
    const [a, b] = [g.valore(ra), g.valore(rb)];
    if (a === null && b === null) continue;
    righe.push({
      id: g.id,
      filamentId: null,
      gruppo: g.gruppo,
      etichetta: etichetta(g.id),
      unita: g.unita,
      a,
      b,
      ...versoNumerico(a, b, g.preferenza, g.zero),
    });
    if (g.id === 'costi.grammiParalume') {
      const [fa, fb] = [grammiPerFilamento(ra), grammiPerFilamento(rb)];
      for (const id of new Set([...fa.keys(), ...fb.keys()])) {
        const [ga, gb] = [fa.get(id) ?? null, fb.get(id) ?? null];
        if (ga === null && gb === null) continue;
        righe.push({
          id: 'costi.grammiFilamento',
          filamentId: id,
          gruppo: 'costi',
          etichetta: etichetta('costi.grammiFilamento'),
          unita: 'g',
          a: ga,
          b: gb,
          ...versoNumerico(ga, gb, 'meno'),
        });
      }
    }
  }
  for (const c of CATEGORIE) {
    const [a, b] = [c.valore(ra), c.valore(rb)];
    if (a === null && b === null) continue;
    righe.push({
      id: c.id,
      filamentId: null,
      gruppo: c.gruppo,
      etichetta: etichetta(c.id),
      unita: null,
      a,
      b,
      differenza: null,
      percentuale: null,
      verso: versoCategoria(a, b, c.ordine),
      identici: a === b,
    });
  }
  const ordine = Object.keys(t.gruppi);
  // Ordine stabile: per gruppo, poi come nelle tabelle sopra.
  return righe
    .map((r, i) => ({ r, i }))
    .sort((x, y) => ordine.indexOf(x.r.gruppo) - ordine.indexOf(y.r.gruppo) || x.i - y.i)
    .map(({ r }) => r);
}
