import { z } from 'zod';
import { normalizzaPerRicerca } from '../i18n/formatta.ts';

/**
 * Registro unico delle fonti dei dati (src/data/sources.json) e controlli sul collegamento
 * dati ↔ fonti, come da docs/SPECIFICA.md, sezione "Fonti dei dati".
 *
 * Le funzioni sono pure: le usano tests/fonti.test.ts e, in futuro, la pagina Fonti.
 */

export const TIPI_FONTE = [
  'scheda_tecnica_produttore',
  'documentazione_produttore',
  'database_community',
  'norma_o_standard',
  'pubblicazione_scientifica',
  'tabella_ufficiale',
  'misura_utente',
  'stima_interna',
] as const;

/** Tipi di fonte che bastano da soli a rendere una voce `verified: true`. */
export const TIPI_FONTE_PRIMARIA: readonly TipoFonte[] = [
  'scheda_tecnica_produttore',
  'documentazione_produttore',
  'tabella_ufficiale',
];

/** Raggruppamento della pagina Fonti (SPECIFICA, punto 3). */
export const CATEGORIE_FONTE = [
  'lampadine',
  'filamenti',
  'fisica_colore',
  'sole_cielo',
  'stanza_luce',
  'misure_utente',
  'componenti_stampa',
] as const;

export type TipoFonte = (typeof TIPI_FONTE)[number];

const dataIso = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Data attesa nel formato AAAA-MM-GG')
  .refine((testo) => !Number.isNaN(Date.parse(testo)), 'Data inesistente');

export const fonteSchema = z.object({
  id: z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, 'Id in kebab-case'),
  categoria: z.enum(CATEGORIE_FONTE),
  titolo: z.string().min(1),
  editore: z.string().min(1),
  url: z.url({ protocol: /^https?$/ }),
  tipo: z.enum(TIPI_FONTE),
  consultatoIl: dataIso,
  licenzaOTermini: z.string().min(1),
  datiUsati: z.string().min(1),
  affidabilita: z.enum(['alta', 'media', 'bassa']),
  /** Per `stima_interna` qui va spiegato il metodo. */
  note: z.string(),
});

export const registroFontiSchema = z.object({ fonti: z.array(fonteSchema) });

export type Fonte = z.infer<typeof fonteSchema>;

/** Una voce di dati che cita delle fonti (lampadina, filamento, preset, costante…). */
export interface VoceConFonti {
  /** Dove si trova, per i messaggi d'errore (file e id). */
  origine: string;
  sourceIds: string[];
  verified?: boolean;
  checkedOn?: string;
}

/**
 * Trova in un file JSON tutti gli oggetti con il campo `sourceIds`, a qualsiasi profondità
 * (i database possono essere un array di voci o un oggetto con un elenco).
 */
export function raccogliVoci(dati: unknown, file: string): VoceConFonti[] {
  const voci: VoceConFonti[] = [];
  const visita = (valore: unknown, percorso: string) => {
    if (Array.isArray(valore)) {
      valore.forEach((elemento, indice) => visita(elemento, `${percorso}[${indice}]`));
      return;
    }
    if (typeof valore !== 'object' || valore === null) return;
    const oggetto = valore as Record<string, unknown>;
    if ('sourceIds' in oggetto) {
      const id = typeof oggetto['id'] === 'string' ? oggetto['id'] : percorso;
      const sourceIds = Array.isArray(oggetto['sourceIds'])
        ? oggetto['sourceIds'].filter((s): s is string => typeof s === 'string')
        : [];
      voci.push({
        origine: `${file} → ${id}`,
        sourceIds,
        verified: typeof oggetto['verified'] === 'boolean' ? oggetto['verified'] : undefined,
        checkedOn: typeof oggetto['checkedOn'] === 'string' ? oggetto['checkedOn'] : undefined,
      });
    }
    for (const [chiave, figlio] of Object.entries(oggetto)) visita(figlio, `${percorso}.${chiave}`);
  };
  visita(dati, '');
  return voci;
}

/**
 * Riferimenti alle fonti scritti nel codice (es. costanti in src/physics/constants.ts):
 * `// sourceId: cie-v-lambda` oppure `sourceId: 'cie-v-lambda'`.
 */
export function raccogliVociDaCodice(testo: string, file: string): VoceConFonti[] {
  return [...testo.matchAll(/sourceId\s*:\s*['"]?([a-z0-9]+(?:-[a-z0-9]+)*)/g)].map(
    ([, id], indice) => ({
      origine: `${file} (riferimento ${indice + 1})`,
      sourceIds: [id ?? ''],
    }),
  );
}

export interface EsitoControlloFonti {
  errori: string[];
  avvisi: string[];
  /** Quante voci usano ciascuna fonte. */
  utilizzi: Map<string, number>;
}

export function controllaFonti(
  fonti: readonly Fonte[],
  voci: readonly VoceConFonti[],
  oggi: string,
): EsitoControlloFonti {
  const errori: string[] = [];
  const avvisi: string[] = [];
  const perId = new Map<string, Fonte>();

  for (const fonte of fonti) {
    if (perId.has(fonte.id)) errori.push(`Fonte duplicata: ${fonte.id}`);
    perId.set(fonte.id, fonte);
    if (fonte.consultatoIl > oggi) {
      errori.push(`Fonte ${fonte.id}: consultatoIl ${fonte.consultatoIl} è nel futuro`);
    }
  }

  const utilizzi = new Map(fonti.map((fonte) => [fonte.id, 0]));
  for (const voce of voci) {
    if (voce.sourceIds.length === 0) errori.push(`${voce.origine}: sourceIds vuoto`);
    for (const id of voce.sourceIds) {
      if (!perId.has(id))
        errori.push(`${voce.origine}: la fonte "${id}" non esiste in sources.json`);
      else utilizzi.set(id, (utilizzi.get(id) ?? 0) + 1);
    }
    if (voce.verified) {
      const primaria = voce.sourceIds.some((id) => {
        const tipo = perId.get(id)?.tipo;
        return tipo !== undefined && TIPI_FONTE_PRIMARIA.includes(tipo);
      });
      if (!primaria) {
        errori.push(
          `${voce.origine}: verified=true richiede almeno una fonte di tipo ${TIPI_FONTE_PRIMARIA.join(', ')}`,
        );
      }
    }
    if (voce.checkedOn !== undefined && !/^\d{4}-\d{2}-\d{2}$/.test(voce.checkedOn)) {
      errori.push(`${voce.origine}: checkedOn "${voce.checkedOn}" non è nel formato AAAA-MM-GG`);
    }
  }

  for (const [id, conteggio] of utilizzi) {
    if (conteggio === 0) avvisi.push(`La fonte "${id}" non è usata da nessuna voce`);
  }
  return { errori, avvisi, utilizzi };
}

// ── Funzioni per la pagina Fonti ────────────────────────────────────────────

export type CategoriaFonte = (typeof CATEGORIE_FONTE)[number];
export type Affidabilita = Fonte['affidabilita'];

export interface FiltroFonti {
  testo: string;
  categoria: CategoriaFonte | 'tutte';
  affidabilita: Affidabilita | 'tutte';
}

/** Fonti che contengono il testo (in titolo, editore o dati usati) e rispettano i filtri. */
export function filtraFonti(fonti: readonly Fonte[], filtro: FiltroFonti): Fonte[] {
  const cercato = normalizzaPerRicerca(filtro.testo);
  return fonti.filter(
    (fonte) =>
      (filtro.categoria === 'tutte' || fonte.categoria === filtro.categoria) &&
      (filtro.affidabilita === 'tutte' || fonte.affidabilita === filtro.affidabilita) &&
      (!cercato ||
        [fonte.titolo, fonte.editore, fonte.datiUsati, fonte.id].some((campo) =>
          normalizzaPerRicerca(campo).includes(cercato),
        )),
  );
}

export interface ConteggioVoci {
  totale: number;
  verificate: number;
  stimate: number;
}

export interface RiepilogoVoci {
  lampadine: ConteggioVoci;
  filamenti: ConteggioVoci;
  /** Data `checkedOn` più vecchia tra tutte le voci; null se nessuna voce ha una data. */
  controlloPiuVecchio: string | null;
}

/** Riepilogo numerico della pagina Fonti, ricavato dalle voci raccolte con `raccogliVoci`. */
export function riepilogoVoci(voci: readonly VoceConFonti[]): RiepilogoVoci {
  const conta = (cartella: string): ConteggioVoci => {
    const gruppo = voci.filter((voce) => voce.origine.includes(`/${cartella}/`));
    const verificate = gruppo.filter((voce) => voce.verified === true).length;
    return { totale: gruppo.length, verificate, stimate: gruppo.length - verificate };
  };
  const date = voci
    .map((voce) => voce.checkedOn)
    .filter((data): data is string => typeof data === 'string')
    .sort();
  return {
    lampadine: conta('bulbs'),
    filamenti: conta('filaments'),
    controlloPiuVecchio: date[0] ?? null,
  };
}

/** Per ogni fonte, l'elenco delle voci che la citano (per "quante voci la usano"). */
export function vociPerFonte(voci: readonly VoceConFonti[]): Map<string, string[]> {
  const mappa = new Map<string, string[]>();
  for (const voce of voci) {
    for (const id of voce.sourceIds) mappa.set(id, [...(mappa.get(id) ?? []), voce.origine]);
  }
  return mappa;
}
