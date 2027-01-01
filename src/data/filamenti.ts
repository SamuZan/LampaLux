import { z } from 'zod';
import { riflettanzaDaHex } from '../physics/filamento.ts';
import { bandeUniformi, N_BANDE, type Bande } from '../physics/spettro.ts';

/**
 * Database dei filamenti (src/data/filaments, un file JSON per marca), documentato in
 * docs/database.md. Ogni valore viene da una fonte registrata in sources.json; un campo che la
 * fonte non dichiara resta `null`. La conversione TD → α è in src/physics/filamento.ts.
 */

/** Famiglia del polimero (i compositi con fibre restano nella famiglia della matrice). */
export const TIPI_FILAMENTO = [
  'PLA',
  'PETG',
  'ASA',
  'PC',
  'PVB',
  'PA',
  'PP',
  'TPU',
  'PEI',
] as const;

/**
 * Aspetto dichiarato dal produttore nel nome della linea o del colore: `translucent` per
 * «Translucent», `transparent` per «Transparent» o «Clear», altrimenti `opaque`.
 */
export const LIMPIDEZZE = ['opaque', 'translucent', 'transparent'] as const;

const dataIso = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Data attesa nel formato AAAA-MM-GG')
  .refine((testo) => !Number.isNaN(Date.parse(testo)), 'Data inesistente');

const temperatura = z.number().min(0).max(400).nullable();

export const filamentoSchema = z.object({
  id: z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, 'Id in kebab-case'),
  brand: z.string().trim().min(1),
  /** Linea del produttore (es. «PLA Matte», «PETG Translucent»). */
  line: z.string().trim().min(1),
  type: z.enum(TIPI_FILAMENTO),
  clarity: z.enum(LIMPIDEZZE),
  colorName: z.string().trim().min(1),
  /** Colore di riferimento del produttore, «#RRGGBB». */
  hex: z.string().regex(/^#[0-9A-F]{6}$/, 'HEX atteso come #RRGGBB maiuscolo'),
  /** Transmission Distance di HueForge (mm, scala 0,1–100); null se la fonte non lo dà. */
  td: z.number().min(0.1).max(100).nullable(),
  /** α per banda (1/mm) solo se misurato; altrimenti null e si ricava dal TD. */
  alphaPerMm: z.array(z.number().nonnegative()).length(N_BANDE).nullable(),
  /** Temperatura di transizione vetrosa (°C, DSC). */
  tgC: temperatura,
  /** Temperatura di rammollimento Vicat (°C, ISO 306). */
  vicatC: temperatura,
  // Fino a 5: il PETG caricato al 75% di tungsteno arriva a 4 g/cm³.
  densityGcm3: z.number().min(0.8).max(5).nullable(),
  note: z.string().optional(),
  sourceIds: z.array(z.string().min(1)).min(1),
  verified: z.boolean(),
  checkedOn: dataIso,
});

export type Filamento = z.infer<typeof filamentoSchema>;

/** Un file di src/data/filaments. */
export const fileFilamentiSchema = z.object({
  descrizione: z.string(),
  filamenti: z.array(filamentoSchema),
});

/**
 * Valida i file del database e controlla che gli id siano unici tra tutte le marche.
 * Lancia un errore con file e campo se qualcosa non torna.
 */
export function caricaFilamenti(file: Record<string, unknown>): Filamento[] {
  const tutti: Filamento[] = [];
  const visti = new Map<string, string>();
  for (const [nome, dati] of Object.entries(file)) {
    const esito = fileFilamentiSchema.safeParse(dati);
    if (!esito.success) {
      const dettagli = esito.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`);
      throw new Error(`${nome}: ${dettagli.join('; ')}`);
    }
    for (const filamento of esito.data.filamenti) {
      const altro = visti.get(filamento.id);
      if (altro) throw new Error(`${nome}: id "${filamento.id}" già usato in ${altro}`);
      visti.set(filamento.id, nome);
      tutti.push(filamento);
    }
  }
  return tutti;
}

export const FILAMENTI: readonly Filamento[] = caricaFilamenti(
  import.meta.glob<unknown>('./filaments/*.json', { import: 'default', eager: true }),
);

export interface TdPerCalcolo {
  tdMm: number;
  /** true se il TD non è del filamento ma la mediana di filamenti simili. */
  stimato: boolean;
  /** Quanti TD dichiarati concorrono al valore (1 se è quello del filamento). */
  campioni: number;
}

const mediana = (valori: readonly number[]): number => {
  const ordinati = [...valori].sort((a, b) => a - b);
  const meta = Math.floor(ordinati.length / 2);
  return ordinati.length % 2
    ? (ordinati[meta] ?? 0)
    : ((ordinati[meta - 1] ?? 0) + (ordinati[meta] ?? 0)) / 2;
};

/**
 * TD da usare nel calcolo: quello del filamento o, se manca, la mediana dei TD dichiarati per lo
 * stesso tipo e la stessa limpidezza (stima, da mostrare come tale). null se non ci sono filamenti
 * simili con un TD: serve la calibrazione.
 */
export function tdPerCalcolo(
  filamento: Filamento,
  database: readonly Filamento[] = FILAMENTI,
): TdPerCalcolo | null {
  if (filamento.td !== null) return { tdMm: filamento.td, stimato: false, campioni: 1 };
  const simili = database
    .filter((f) => f.type === filamento.type && f.clarity === filamento.clarity)
    .flatMap((f) => (f.td === null ? [] : [f.td]));
  if (simili.length === 0) return null;
  return { tdMm: mediana(simili), stimato: true, campioni: simili.length };
}

/**
 * Riflettanza R∞ per banda da usare nel calcolo (src/physics/parete.ts, Kubelka-Munk). I filamenti
 * coprenti diffondono la luce: R∞ viene dal loro colore HEX (`riflettanzaDaHex`, stima interna).
 * Traslucidi e trasparenti si trattano come materiali che non diffondono (R∞ = 0, Beer-Lambert):
 * il loro HEX non è il colore di uno strato spesso visto in riflessione.
 */
export function riflettanzaPerCalcolo(filamento: Pick<Filamento, 'clarity' | 'hex'>): Bande {
  return filamento.clarity === 'opaque' ? riflettanzaDaHex(filamento.hex) : bandeUniformi(0);
}

export interface TgPerControllo {
  tgC: number;
  /** true se la Tg non è del filamento ma la mediana dei filamenti dello stesso tipo. */
  stimata: boolean;
}

/**
 * Tg da usare nel controllo termico: quella del filamento o, se manca, la mediana delle Tg
 * dichiarate per lo stesso tipo (stima, da mostrare come tale). null se non ce ne sono.
 */
export function tgPerControllo(
  filamento: Pick<Filamento, 'type' | 'tgC'>,
  database: readonly Filamento[] = FILAMENTI,
): TgPerControllo | null {
  if (filamento.tgC !== null) return { tgC: filamento.tgC, stimata: false };
  const simili = database
    .filter((f) => f.type === filamento.type)
    .flatMap((f) => (f.tgC === null ? [] : [f.tgC]));
  return simili.length === 0 ? null : { tgC: mediana(simili), stimata: true };
}
