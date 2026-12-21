import { z } from 'zod';
import dati from './multimateriale.json';
import { STAMPANTI, stampantePerId } from './stampante.ts';

/**
 * Sistemi multimateriale (src/data/multimateriale.json): AMS, MMU3, CFS, cambio utensile… e il
 * cambio manuale a quota, valido per ogni stampante. Ogni sistema dice con quali stampanti di
 * stampante.json funziona e quale famiglia di formato 3MF usa il suo slicer (docs/formati-3mf.md).
 */

export const TIPI_SISTEMA = [
  /** Ugello singolo: il filamento si ritira e si cambia, con spurgo. */
  'cambio_filamento',
  /** Più testine o ugelli passivi che la stampante prende e posa. */
  'cambio_utensile',
  /** Due ugelli fissi sulla stessa testa. */
  'doppio_ugello',
  /** Nessun hardware: pausa alla quota e cambio di bobina a mano. */
  'manuale_a_quota',
] as const;

export const FAMIGLIE_3MF = ['bambu_orca', 'prusaslicer', '3mf_standard'] as const;
export type Famiglia3mf = (typeof FAMIGLIE_3MF)[number];

/** Id del sistema senza hardware, presente per ogni stampante. */
export const SISTEMA_MANUALE = 'manuale-a-quota';

const idKebab = z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/);
const dataIso = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const conFonte = {
  sourceIds: z.array(z.string().min(1)).min(1),
  verified: z.boolean(),
  checkedOn: dataIso,
  note: z.string().optional(),
};

const famigliaSchema = z.object({ id: z.enum(FAMIGLIE_3MF), nome: z.string().min(1), ...conFonte });

const sistemaSchema = z
  .object({
    id: idKebab,
    marca: z.string().min(1).nullable(),
    nome: z.string().min(1),
    tipo: z.enum(TIPI_SISTEMA),
    numeroMassimoFilamenti: z.number().int().min(2).nullable(),
    stampantiCompatibili: z.union([z.literal('tutte'), z.array(idKebab).min(1)]),
    slicerConsigliato: z.string().min(1).nullable(),
    famiglia3mf: z.enum(FAMIGLIE_3MF).nullable(),
    ...conFonte,
  })
  .refine(
    (s) =>
      s.tipo === 'manuale_a_quota'
        ? s.stampantiCompatibili === 'tutte' && s.numeroMassimoFilamenti === null
        : Array.isArray(s.stampantiCompatibili) &&
          s.numeroMassimoFilamenti !== null &&
          s.marca !== null &&
          s.slicerConsigliato !== null &&
          s.famiglia3mf !== null,
    'Un sistema con hardware ha marca, stampanti, numero di filamenti, slicer e famiglia 3MF; quello manuale vale per «tutte» le stampanti',
  );

export type SistemaMultimateriale = z.infer<typeof sistemaSchema>;

/** Valida i dati e i collegamenti con l'elenco delle stampanti (`idStampanti`). */
export function datiMultimaterialeSchema(idStampanti: readonly string[]) {
  const esistenti = new Set(idStampanti);
  return z
    .object({
      descrizione: z.string(),
      famiglieSlicer: z.array(famigliaSchema),
      sistemi: z.array(sistemaSchema).min(1),
    })
    .superRefine((d, ctx) => {
      const id = d.sistemi.map((s) => s.id);
      if (new Set(id).size !== id.length)
        ctx.addIssue({ code: 'custom', message: 'Id dei sistemi ripetuti' });
      const manuale = d.sistemi.find((s) => s.id === SISTEMA_MANUALE);
      if (manuale?.tipo !== 'manuale_a_quota')
        ctx.addIssue({ code: 'custom', message: `Manca il sistema «${SISTEMA_MANUALE}»` });
      const famiglie = d.famiglieSlicer.map((f) => f.id);
      for (const f of FAMIGLIE_3MF)
        if (famiglie.filter((x) => x === f).length !== 1)
          ctx.addIssue({ code: 'custom', message: `Famiglia «${f}» assente o ripetuta` });
      for (const s of d.sistemi) {
        if (s.stampantiCompatibili === 'tutte') continue;
        for (const st of s.stampantiCompatibili)
          if (!esistenti.has(st))
            ctx.addIssue({ code: 'custom', message: `${s.id}: stampante «${st}» non in elenco` });
      }
    });
}

const datiMultimateriale = datiMultimaterialeSchema(STAMPANTI.map((s) => s.id)).parse(dati);
export const SISTEMI_MULTIMATERIALE: readonly SistemaMultimateriale[] = datiMultimateriale.sistemi;
export const FAMIGLIE_SLICER = datiMultimateriale.famiglieSlicer;

export function sistemaPerId(id: string): SistemaMultimateriale | undefined {
  return SISTEMI_MULTIMATERIALE.find((s) => s.id === id);
}

/**
 * Sistemi utilizzabili con la stampante, nell'ordine dell'elenco: prima quelli con hardware, il
 * manuale per ultimo. Per una stampante non in elenco («personalizzata») solo il manuale.
 */
export function sistemiPerStampante(stampanteId: string): SistemaMultimateriale[] {
  const nota = stampantePerId(stampanteId) !== undefined;
  const conHardware = SISTEMI_MULTIMATERIALE.filter(
    (s) =>
      nota && Array.isArray(s.stampantiCompatibili) && s.stampantiCompatibili.includes(stampanteId),
  );
  return [...conHardware, sistemaPerId(SISTEMA_MANUALE) as SistemaMultimateriale];
}

/** Famiglia 3MF dello slicer per un sistema; il manuale usa quella della stampante. */
function famigliaPer(sistema: SistemaMultimateriale, stampanteId: string): Famiglia3mf {
  if (sistema.famiglia3mf) return sistema.famiglia3mf;
  return sistemiPerStampante(stampanteId)[0]?.famiglia3mf ?? '3mf_standard';
}

/** Scelta salvata nel progetto (sezione `export`). */
export interface SceltaMultimateriale {
  sistemaMultimateriale: string;
  slicer: Famiglia3mf;
}

/** Predefinito per la stampante: il primo sistema compatibile e la famiglia del suo slicer. */
export function multimaterialePredefinito(stampanteId: string): SceltaMultimateriale {
  const sistema = sistemiPerStampante(stampanteId)[0] as SistemaMultimateriale;
  return { sistemaMultimateriale: sistema.id, slicer: famigliaPer(sistema, stampanteId) };
}

/**
 * Scelta di un sistema dall'interfaccia: il sistema e la famiglia del suo slicer (il manuale usa
 * quella della stampante). undefined se il sistema non funziona con la stampante.
 */
export function sceltaSistema(
  stampanteId: string,
  sistemaId: string,
): SceltaMultimateriale | undefined {
  const sistema = sistemiPerStampante(stampanteId).find((s) => s.id === sistemaId);
  return (
    sistema && { sistemaMultimateriale: sistema.id, slicer: famigliaPer(sistema, stampanteId) }
  );
}

/**
 * Dopo un cambio di stampante: un sistema con hardware che funziona ancora resta (con lo slicer
 * scelto); il cambio manuale resta, con lo slicer della nuova stampante; altrimenti torna il
 * predefinito della nuova stampante.
 */
export function multimaterialeDopoCambioStampante(
  stampanteId: string,
  attuale: SceltaMultimateriale,
): SceltaMultimateriale {
  const sistema = sistemiPerStampante(stampanteId).find(
    (s) => s.id === attuale.sistemaMultimateriale,
  );
  if (!sistema) return multimaterialePredefinito(stampanteId);
  if (sistema.famiglia3mf === null)
    return { sistemaMultimateriale: sistema.id, slicer: famigliaPer(sistema, stampanteId) };
  return { sistemaMultimateriale: sistema.id, slicer: attuale.slicer };
}
