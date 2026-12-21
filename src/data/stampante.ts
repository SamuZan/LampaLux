import { z } from 'zod';
import dati from './stampante.json';

/**
 * Stampanti 3D tra cui scegliere (src/data/stampante.json): volume di stampa e ugello di serie,
 * ognuna con la sua fonte in sources.json. La geometria non usa una stampante fissa: riceve un
 * `ProfiloStampa` (volume e ugello) risolto dalla scelta salvata nel progetto.
 */

const volume = z.object({
  x: z.number().positive(),
  y: z.number().positive(),
  z: z.number().positive(),
});

const stampanteSchema = z.object({
  id: z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/),
  marca: z.string().min(1),
  modello: z.string().min(1),
  volumeMm: volume,
  /** Ugello di serie (mm); null se il produttore non lo dichiara. */
  ugelloMm: z.number().positive().nullable(),
  note: z.string().optional(),
  sourceIds: z.array(z.string().min(1)).min(1),
  verified: z.boolean(),
  checkedOn: z.string(),
});

export const datiStampantiSchema = z
  .object({
    descrizione: z.string(),
    predefinita: z.string(),
    stampanti: z.array(stampanteSchema).min(1),
    /** Superfici più inclinate di così (dalla verticale) richiedono supporti. */
    sbalzo: z.object({
      id: z.string().min(1),
      gradiDallaVerticale: z.number().min(0).max(90),
      sourceIds: z.array(z.string().min(1)).min(1),
      verified: z.boolean(),
      checkedOn: z.string(),
    }),
  })
  .refine((d) => d.stampanti.some((s) => s.id === d.predefinita), 'Stampante predefinita assente');

export type Stampante = z.infer<typeof stampanteSchema>;

const datiStampanti = datiStampantiSchema.parse(dati);
export const STAMPANTI: readonly Stampante[] = datiStampanti.stampanti;
export const SBALZO_MASSIMO_GRADI = datiStampanti.sbalzo.gradiDallaVerticale;
export const SBALZO_FONTI: readonly string[] = datiStampanti.sbalzo.sourceIds;

/** Id della scelta «altra stampante», con misure scritte dall'utente. */
export const STAMPANTE_PERSONALIZZATA = 'personalizzata';

/**
 * Ugello usato quando il produttore non dichiara quello di serie: il diametro più diffuso, scelta
 * dell'app (l'interfaccia lo segnala). Serve solo per lo spessore minimo delle pareti.
 */
export const UGELLO_SE_NON_DICHIARATO_MM = 0.4;

/** Ciò che serve alla geometria per controllare che i pezzi si possano stampare. */
export interface ProfiloStampa {
  volumeMm: { x: number; y: number; z: number };
  ugelloMm: number;
}

const perId = new Map(STAMPANTI.map((s) => [s.id, s]));

export function stampantePerId(id: string): Stampante | undefined {
  return perId.get(id);
}

const profiloDi = (s: Stampante): ProfiloStampa => ({
  volumeMm: s.volumeMm,
  ugelloMm: s.ugelloMm ?? UGELLO_SE_NON_DICHIARATO_MM,
});

/** Stampante di riferimento (CONTRIBUTING.it.md): predefinita per i progetti nuovi e per i test. */
export const STAMPANTE_PREDEFINITA = stampantePerId(datiStampanti.predefinita) as Stampante;
export const PROFILO_PREDEFINITO: ProfiloStampa = profiloDi(STAMPANTE_PREDEFINITA);

/** Scelta salvata nel progetto (sezione `export`): id dell'elenco o misure dell'utente. */
export const sceltaStampanteSchema = z.object({
  id: z.string().min(1),
  /** Usate solo con id = «personalizzata». */
  personalizzata: z.object({ volumeMm: volume, ugelloMm: z.number().positive() }),
  /** Ugello montato scelto nello step 2; assente = quello di serie della stampante. */
  ugelloMontatoMm: z.number().positive().optional(),
});
export type SceltaStampante = z.infer<typeof sceltaStampanteSchema>;

export const sceltaPredefinita = (): SceltaStampante => ({
  id: STAMPANTE_PREDEFINITA.id,
  personalizzata: { ...PROFILO_PREDEFINITO, volumeMm: { ...PROFILO_PREDEFINITO.volumeMm } },
});

/**
 * Profilo di stampa della scelta. Un id che non esiste più nell'elenco (stampante tolta in una
 * versione successiva) torna alla predefinita, così il progetto si apre comunque.
 */
export function profiloStampa(scelta: SceltaStampante): ProfiloStampa {
  const diSerie = profiloDiSerie(scelta);
  return scelta.ugelloMontatoMm === undefined
    ? diSerie
    : { ...diSerie, ugelloMm: scelta.ugelloMontatoMm };
}

/** Profilo della stampante con il suo ugello di serie, senza l'ugello scelto nello step 2. */
export function profiloDiSerie(scelta: SceltaStampante): ProfiloStampa {
  if (scelta.id === STAMPANTE_PERSONALIZZATA) return scelta.personalizzata;
  const stampante = stampantePerId(scelta.id);
  return stampante ? profiloDi(stampante) : PROFILO_PREDEFINITO;
}

/**
 * Diametri d'ugello proposti nello step 2. Scelta dell'app, non un dato tecnico: non dice quali
 * ugelli esistono per ogni stampante (l'interfaccia invita a controllarlo).
 */
export const UGELLI_PROPOSTI_MM: readonly number[] = [0.2, 0.4, 0.6, 0.8];
