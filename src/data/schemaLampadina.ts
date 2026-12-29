import { z } from 'zod';
import { fotometriaSchema } from '../import/fotometria.ts';

/**
 * Schema delle lampadine (docs/database.md): quelle del database (src/data/bulbs) e quelle inserite
 * dall'utente, salvate nel progetto. Modulo senza dipendenze dal resto dell'app, così lo possono
 * importare sia i dati (lampadine.ts) sia lo schema del progetto (store/schema.ts).
 */

/**
 * Attacchi della lampadina. `MODULO_LED` è un kit LED circolare piatto (disco con i LED, fissato con
 * magneti, viti, clip o adesivo) che si monta al posto della lampadina.
 */
export const ATTACCHI = ['E27', 'E14', 'GU10', 'G9', 'LED_STRIP', 'MODULO_LED'] as const;
export type Attacco = (typeof ATTACCHI)[number];

export const FISSAGGI_MODULO = ['viti', 'magneti', 'clip', 'adesivo'] as const;
export const DRIVER_MODULO = ['integrato', 'esterno'] as const;
export const ALIMENTAZIONI_MODULO = ['rete_230V', 'bassa_tensione'] as const;

/** Come si ricarica una lampadina con la batteria dentro (compito 14.4a). */
export const RICARICHE = ['usb', 'nel_portalampada', 'entrambe'] as const;

/** Come si accende una luce USB: telecomando compreso, tasti sul cavo o nessun comando suo. */
export const COMANDI_USB = ['telecomando', 'cavo', 'nessuno'] as const;

export const TECNOLOGIE = ['led', 'led_filament', 'halogen', 'incandescent'] as const;

export const CONTROLLI = [
  'fixed',
  'dimmable',
  'dim_to_warm',
  'tunable_white',
  'rgb',
  'rgbw',
  'rgbcct',
] as const;

export type Controllo = (typeof CONTROLLI)[number];

/** Controlli che richiedono un intervallo di CCT invece di un valore unico. */
export const CONTROLLI_CON_INTERVALLO: readonly Controllo[] = [
  'dim_to_warm',
  'tunable_white',
  'rgbcct',
];
/** Controlli con un bianco fisso, che quindi deve essere dichiarato. */
export const CONTROLLI_CON_CCT_FISSA: readonly Controllo[] = ['fixed', 'dimmable'];

export const dataIso = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Data attesa nel formato AAAA-MM-GG')
  .refine((testo) => !Number.isNaN(Date.parse(testo)), 'Data inesistente');

/** Le Hue White Ambiance più recenti dichiarano 1000–20 000 K. */
const kelvin = z.number().int().min(1000).max(20000);

/** Campi comuni a tutte le lampadine. */
const campi = {
  id: z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, 'Id in kebab-case'),
  brand: z.string().trim().min(1),
  model: z.string().trim().min(1),
  /** Codice del produttore (o EAN se è l'unico dichiarato); null se la scheda non lo dà. */
  code: z.string().min(1).nullable(),
  base: z.enum(ATTACCHI),
  technology: z.enum(TECNOLOGIE),
  /** Potenza nominale (W). */
  watt: z.number().positive(),
  /** Flusso nominale (lm). Per le strisce LED: di tutta la striscia lunga `lengthM`. */
  lumen: z.number().positive(),
  control: z.enum(CONTROLLI),
  /** Lampadina connessa (Wi‑Fi, Zigbee, Bluetooth, Thread…), comandabile da app o assistente. */
  smart: z.boolean(),
  cctK: kelvin.nullable(),
  cctRangeK: z.tuple([kelvin, kelvin]).nullable(),
  /** Indice di resa cromatica (Ra) dichiarato; «≥ 80» si scrive 80. */
  cri: z.number().min(0).max(100).nullable(),
  /**
   * Angolo del fascio (°); null per le lampadine che la scheda non dichiara. Per una striscia LED
   * vale per ogni tratto, non per la striscia avvolta attorno alla colonna: si scrive nella nota.
   */
  beamAngleDeg: z.number().positive().max(360).nullable(),
  /**
   * Ingombro (mm): `d` diametro massimo, `h` altezza compreso l'attacco. Per le strisce LED
   * `d` è la larghezza della striscia e `h` lo spessore (null se la scheda non lo dà).
   */
  sizeMm: z.object({ d: z.number().positive(), h: z.number().positive().nullable() }).nullable(),
  /** Lunghezza della striscia (m): obbligatoria per LED_STRIP, null per le altre. */
  lengthM: z.number().positive().nullable(),
  /** Temperatura massima della lampadina dichiarata dal produttore (°C); di solito null. */
  maxTempC: z.number().nullable(),
  /** Precisazioni sui valori (es. quale variante, cosa non è dichiarato). */
  note: z.string().optional(),
  checkedOn: dataIso,
};

/**
 * Cosa alimenta la luce (compito 14.4b). null per i kit LED, che lo dicono in `modulo.alimentazione`,
 * e per le lampadine che vanno solo con la loro batteria. Si legge con `alimentazioneLuce`
 * (store/alimentazione.ts), che risponde per tutte.
 */
const alimentazioneSorgente = z
  .discriminatedUnion('tipo', [
    /** Dalla rete, anche con il suo alimentatore. */
    z.object({ tipo: z.literal('rete_230V') }),
    z.object({
      tipo: z.literal('usb_5V'),
      /** Corrente richiesta (mA); null = non dichiarata. */
      correnteMa: z.number().positive().nullable(),
      /** null = non dichiarato. */
      comando: z.enum(COMANDI_USB).nullable(),
    }),
  ])
  .nullable();
export type AlimentazioneSorgente = NonNullable<z.infer<typeof alimentazioneSorgente>>;

const mm = z.number().positive();

/** Come il disco si fissa all'inserto: solo le misure che servono a stamparne la sede. */
const fissaggioModulo = z.discriminatedUnion('tipo', [
  z.object({
    tipo: z.literal('viti'),
    /** Numero dei fori di fissaggio; null se la scheda non lo dice. */
    fori: z.number().int().positive().nullable(),
    /** Distanza tra i centri di due fori opposti (mm), cioè il diametro del cerchio dei fori. */
    interasseMm: mm.nullable(),
    /** Diametro del foro passante (mm). */
    diametroForoMm: mm.nullable(),
  }),
  z.object({
    tipo: z.literal('magneti'),
    numero: z.number().int().positive().nullable(),
    diametroMm: mm.nullable(),
    /** Piastrina d'acciaio su cui si attaccano i magneti compresa nel kit; null se non dichiarato. */
    piastrinaFornita: z.boolean().nullable(),
  }),
  z.object({ tipo: z.literal('clip') }),
  z.object({ tipo: z.literal('adesivo') }),
]);

const driverModulo = z.discriminatedUnion('tipo', [
  /** Driver sul disco (modulo «autoalimentato»): basta il foro per il cavo. */
  z.object({ tipo: z.literal('integrato') }),
  z.object({
    tipo: z.literal('esterno'),
    /** Scatola del driver (mm): lunghezza, larghezza, altezza. */
    dimensioniMm: z.object({ l: mm, w: mm, h: mm }),
    /** Cavo tra driver e disco (mm); null se la scheda non lo dice. */
    cavoMm: mm.nullable(),
  }),
]);

const alimentazioneModulo = z.discriminatedUnion('tipo', [
  z.object({ tipo: z.literal('rete_230V') }),
  /** Il disco riceve bassa tensione (dal driver esterno o da un alimentatore). */
  z.object({ tipo: z.literal('bassa_tensione'), volt: z.number().positive().max(120) }),
]);

/**
 * Limiti d'installazione scritti nelle istruzioni del kit (avvertenze e pittogrammi), con le loro
 * fonti (revisione R9). `false` / null vuol dire «le istruzioni non lo dicono», non «è permesso».
 */
const limitiModulo = z.object({
  /** «Non coprire il prodotto», «garantire il libero accesso di aria». */
  nonCoprire: z.boolean(),
  /** Pittogramma «non adatto al montaggio su superfici normalmente infiammabili». */
  nonSuSuperficiInfiammabili: z.boolean(),
  /** Pittogramma della distanza minima dagli oggetti illuminati (m). */
  distanzaMinimaOggettiM: z.number().positive().max(10).nullable(),
  /** Solo a soffitto o a parete: vietato montarlo con la luce verso l'alto (default: kit salvati prima). */
  nonVersoAlto: z.boolean().default(false),
  sourceIds: z.array(z.string().min(1)),
});
export type LimitiModulo = z.infer<typeof limitiModulo>;
/** Kit dell'utente e kit salvati prima di R9: nessun limite conosciuto. */
export const LIMITI_NON_DICHIARATI: LimitiModulo = {
  nonCoprire: false,
  nonSuSuperficiInfiammabili: false,
  distanzaMinimaOggettiM: null,
  nonVersoAlto: false,
  sourceIds: [],
};

/**
 * Campi del kit LED circolare (`base: 'MODULO_LED'`). `ce` cambia tra database e utente: nel
 * database la marcatura CE è obbligatoria e scritta in una fonte; l'utente dice solo se c'è.
 */
function moduloSchema<C extends z.ZodType, L extends z.ZodType>(ce: C, limiti: L) {
  return z.object({
    /** Disco con i LED (mm): diametro e spessore, magneti o driver integrato compresi. */
    discoMm: z.object({ d: mm, spessore: mm }),
    fissaggio: fissaggioModulo,
    driver: driverModulo,
    alimentazione: alimentazioneModulo,
    /** Emette da una sola faccia, quella opposta al fissaggio. */
    latoEmissione: z.literal('opposta_al_fissaggio'),
    ce,
    limiti,
  });
}

export const moduloDbSchema = moduloSchema(
  z.object({ dichiarata: z.literal(true), sourceIds: z.array(z.string().min(1)).min(1) }),
  // Nel database i limiti sono obbligatori: le istruzioni del kit vanno lette.
  limitiModulo.extend({
    nonVersoAlto: z.boolean(),
    sourceIds: z.array(z.string().min(1)).min(1),
  }),
);
export const moduloUtenteSchema = moduloSchema(
  z.object({ dichiarata: z.boolean(), sourceIds: z.array(z.string().min(1)).max(0) }),
  limitiModulo.default(LIMITI_NON_DICHIARATI),
);
export type ModuloLed = z.infer<typeof moduloDbSchema> | z.infer<typeof moduloUtenteSchema>;

/**
 * Lampadina con la batteria dentro, che si accende anche in un portalampada senza corrente (compito
 * 14.4a). Le lampadine «di emergenza», che si accendono solo se manca la rete, non sono ricaricabili
 * in questo senso. null = la scheda non lo dichiara.
 */
function ricaricabileSchema<F extends z.ZodType>(sourceIds: F) {
  return z.object({
    /** Ore di autonomia al massimo della luce; se la scheda dà solo un'altra intensità, null e una nota. */
    autonomiaH: z.number().positive().nullable(),
    /** Flusso a batteria (lm): molte fanno meno luce che a rete. */
    lumenABatteria: z.number().positive().nullable(),
    ricarica: z.enum(RICARICHE).nullable(),
    telecomando: z.boolean().nullable(),
    massaG: z.number().positive().nullable(),
    sourceIds,
  });
}
const ricaricabileDbSchema = ricaricabileSchema(z.array(z.string().min(1)).min(1));
const ricaricabileUtenteSchema = ricaricabileSchema(z.array(z.string().min(1)).max(0));
export type Ricaricabile = z.infer<typeof ricaricabileDbSchema>;

type Campi = z.infer<z.ZodObject<typeof campi>> & {
  alimentazione: AlimentazioneSorgente | null;
  modulo: ModuloLed | null;
  ricaricabile: Ricaricabile | null;
};

/** Kit LED e lampadine che vanno solo con la loro batteria: l'alimentazione la dice un altro campo. */
const alimentazioneAltrove = (l: Campi) => l.modulo !== null || l.ricaricabile?.ricarica === 'usb';

/** Regole di coerenza tra i campi, uguali per il database e per le lampadine dell'utente. */
function regole(l: Campi, ctx: z.RefinementCtx) {
  const errore = (path: string, message: string) =>
    ctx.addIssue({ code: 'custom', path: [path], message });
  if ((l.base === 'LED_STRIP') !== (l.lengthM !== null)) {
    errore('lengthM', 'lengthM è obbligatoria per le strisce LED e solo per quelle');
  }
  if ((l.base === 'MODULO_LED') !== (l.modulo !== null)) {
    errore('modulo', 'modulo è obbligatorio per i kit LED (MODULO_LED) e solo per quelli');
  }
  if (l.ricaricabile && (l.base === 'LED_STRIP' || l.base === 'MODULO_LED')) {
    errore('ricaricabile', 'Solo una lampadina con attacco può avere la batteria dentro');
  }
  if (l.alimentazione && alimentazioneAltrove(l)) {
    errore('alimentazione', "L'alimentazione è già scritta in modulo o ricaricabile");
  }
  if (l.alimentazione?.tipo === 'usb_5V' && l.base !== 'LED_STRIP') {
    errore('alimentazione', 'Solo una striscia LED si alimenta dalla USB a 5 V');
  }
  if (l.cctK !== null && l.cctRangeK !== null) {
    errore('cctK', 'Indica cctK oppure cctRangeK, non entrambi');
  }
  if (l.cctRangeK && l.cctRangeK[0] >= l.cctRangeK[1]) {
    errore('cctRangeK', 'Intervallo CCT: il primo valore deve essere minore del secondo');
  }
  if (CONTROLLI_CON_INTERVALLO.includes(l.control) && l.cctRangeK === null) {
    errore('cctRangeK', `Il controllo ${l.control} richiede cctRangeK`);
  }
  if (CONTROLLI_CON_CCT_FISSA.includes(l.control) && l.cctK === null) {
    errore('cctK', `Il controllo ${l.control} richiede cctK`);
  }
}

/** Lampadina del database: ogni valore viene da una fonte registrata in sources.json. */
export const lampadinaDbSchema = z
  .object({
    ...campi,
    /** Nel database va sempre scritta, dopo averla controllata sulla fonte. */
    alimentazione: alimentazioneSorgente,
    /** Kit LED circolare: obbligatorio per MODULO_LED, null per le altre. */
    modulo: moduloDbSchema.nullable(),
    /** Batteria interna: si scrive solo per le lampadine ricaricabili. */
    ricaricabile: ricaricabileDbSchema.nullable().default(null),
    sourceIds: z.array(z.string().min(1)).min(1),
    /** true solo se ogni valore non nullo è letto da una fonte ufficiale. */
    verified: z.boolean(),
  })
  .superRefine((l, ctx) => {
    regole(l, ctx);
    if (l.alimentazione === null && !alimentazioneAltrove(l)) {
      ctx.addIssue({ code: 'custom', path: ['alimentazione'], message: 'Alimentazione mancante' });
    }
  });

/**
 * Lampadina inserita dall'utente («misura dell'utente», SPECIFICA «Fonti dei dati»): resta nel
 * progetto, nel suo browser, non è mai verificata e può avere la distribuzione della luce letta da
 * un file IES o EULUMDAT.
 */
export const lampadinaUtenteSchema = z
  .object({
    ...campi,
    /** Default null, cioè dalla rete: le lampadine salvate prima del compito 14.4b restano valide. */
    alimentazione: alimentazioneSorgente.default(null),
    /** Default null: le lampadine salvate prima del compito 9.1a restano valide. */
    modulo: moduloUtenteSchema.nullable().default(null),
    /** Default null: le lampadine salvate prima del compito 14.4a restano valide. */
    ricaricabile: ricaricabileUtenteSchema.nullable().default(null),
    origine: z.literal('misura_utente'),
    fotometria: z.object({ nomeFile: z.string().min(1), dati: fotometriaSchema }).nullable(),
  })
  .superRefine(regole);

export type LampadinaDb = z.infer<typeof lampadinaDbSchema>;
export type LampadinaUtente = z.infer<typeof lampadinaUtenteSchema>;
/** Una lampadina qualsiasi, del database o dell'utente. */
export type Lampadina = LampadinaDb | LampadinaUtente;

export const eDellUtente = (l: Lampadina): l is LampadinaUtente => 'origine' in l;
