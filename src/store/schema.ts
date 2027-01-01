import { z } from 'zod';
import { ATTACCHI, lampadinaUtenteSchema } from '../data/schemaLampadina.ts';
import { materialePersonaleSchema } from '../data/materialePersonale.ts';
import { FAMIGLIE_3MF } from '../data/multimateriale.ts';
import { sceltaStampanteSchema } from '../data/stampante.ts';

/**
 * Schema dello stato completo di un progetto Lampalux.
 *
 * È l'unica fonte di verità: i tipi TypeScript sono ricavati da qui con `z.infer`, e lo stesso
 * schema valida i progetti caricati da IndexedDB e dai file `.json` importati.
 * Documentazione campo per campo: docs/architettura.md, sezione "Schema dello stato".
 *
 * Unità (CONTRIBUTING.it.md): millimetri per la lampada (suffisso `Mm`), metri per la stanza (suffisso `M`),
 * gradi per gli angoli (`Deg`), kelvin per la temperatura di colore (`K`). Le frazioni 0–1 non hanno
 * suffisso.
 */

/** Incrementare a ogni modifica incompatibile e aggiungere il passo di migrazione in fileProgetto.ts. */
/**
 * Versione 2: stampante scelta (`export.stampante`) e modello importato (`paralume.modello`).
 * Versione 3: il rilievo ha un elenco di livelli (`parete.rilievo.livelli`) al posto di una sola
 * immagine.
 * Versione 4: sistema multimateriale e famiglia di slicer (`export.sistemaMultimateriale`,
 * `export.slicer`).
 * Versione 5: variante di un altro progetto (`meta.variante`, confronto A/B, compito 8.3a).
 * Versione 6: «ricrea l'ombra» (`paralume.pattern.ombra`, compito 8.5a).
 * Versione 7: livelli `texture` nel rilievo del paralume (compito 13.6).
 * Versione 8: base personalizzata (`lampada.base.modo`, `lampada.base.personalizzata`) e
 * alimentazione (`lampada.alimentazione`), compito 14.1.
 * Migrazioni in fileProgetto.ts.
 */
export const VERSIONE_SCHEMA = 8;

const frazione = z.number().min(0).max(1);
const positivo = z.number().positive();
const nonNegativo = z.number().nonnegative();
/**
 * Massimi di sicurezza (scelte di progetto), ben oltre quelli dei cursori (src/steps/misure.ts,
 * LIMITI_STANZA): un file scritto a mano o rovinato con misure di chilometri creerebbe mesh e
 * griglie che esauriscono la memoria e chiudono la scheda del browser.
 */
const MASSIMO_MM = 5_000;
const MASSIMO_PARALUME_MM = 1_000;
const MASSIMO_M = 50;
const mm = positivo.max(MASSIMO_MM);
const mmOZero = nonNegativo.max(MASSIMO_MM);
const metri = positivo.max(MASSIMO_M);
const metriOZero = nonNegativo.max(MASSIMO_M);
const angoloDeg = z.number().min(-360).max(360);
const coloreHex = z.string().regex(/^#[0-9a-fA-F]{6}$/, 'Colore atteso nel formato #rrggbb');
const dataIso = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Data attesa nel formato AAAA-MM-GG');
/** Parametri numerici liberi: i nomi e i range li definiscono i generatori della fase 2. */
const parametri = z.record(z.string(), z.number());
const base64 = z.string().regex(/^[A-Za-z0-9+/]*={0,2}$/, 'Testo base64 atteso');

/** Lunghezza massima di un'immagine incorporata: un PNG di 512 × 512 px sta ampiamente sotto. */
export const LUNGHEZZA_MASSIMA_IMMAGINE = 3_000_000;

/**
 * Immagine incorporata nel progetto (pattern, rilievo): solo un data URL raster in base64, mai un
 * indirizzo. Il worker della geometria la legge con fetch: con un URL esterno, aprire un progetto
 * ricevuto da altri contatterebbe un server sconosciuto. Un valore diverso diventa null, così il
 * progetto si apre lo stesso, senza quell'immagine.
 */
export const immagineIncorporata = z
  .string()
  .max(LUNGHEZZA_MASSIMA_IMMAGINE)
  .regex(/^data:image\/(png|jpeg|webp|gif|bmp|avif);base64,[A-Za-z0-9+/]+={0,2}$/)
  .nullable()
  .catch(null);

// ── Metadati ────────────────────────────────────────────────────────────────

export const metaSchema = z.object({
  id: z.string().min(1),
  nome: z.string().trim().min(1).max(120),
  creatoIl: z.iso.datetime(),
  modificatoIl: z.iso.datetime(),
  /**
   * Variante B di un altro progetto dell'archivio («Duplica come variante B», compito 8.3a): `di`
   * è l'id del progetto A. Solo informativo: se A viene cancellato, o il progetto arriva da un
   * file o da un link, l'id può non esistere più. null = progetto normale.
   */
  variante: z
    .object({ di: z.string().min(1) })
    .nullable()
    .default(null),
});

// ── Step 1 – Tipo di lampada ────────────────────────────────────────────────

export const TIPI_LAMPADA = ['terra', 'piantana', 'tavolo', 'sospensione'] as const;

/** Forme orizzontali: sezione del paralume e pianta della base personalizzata. */
export const SEZIONI = ['cerchio', 'poligono', 'stella', 'superellisse'] as const;

/** Nome mostrato per una texture propria (di solito il nome del file). */
export const LUNGHEZZA_MASSIMA_NOME_TEXTURE = 120;

/** Riempimento della base per la stabilità: scelta prudente (docs/architettura.md, «Stabilità della lampada»). */
export const RIEMPIMENTO_BASE_PREDEFINITO = 40;

/**
 * Da dove viene la texture a rilievo del fianco: un motivo geometrico o un'immagine del catalogo
 * (per id: se non esiste più il fianco è liscio, con un avviso), oppure un'immagine propria. Mai un
 * indirizzo.
 */
export const sorgenteTextureSchema = z.discriminatedUnion('tipo', [
  z.object({ tipo: z.literal('nessuna') }),
  z.object({ tipo: z.literal('motivo'), id: z.string().min(1), parametri }),
  z.object({ tipo: z.literal('catalogo'), id: z.string().min(1) }),
  z.object({
    tipo: z.literal('immagine'),
    nome: z.string().max(LUNGHEZZA_MASSIMA_NOME_TEXTURE),
    immagineDataUrl: immagineIncorporata,
  }),
]);

export const textureBaseSchema = z.object({
  sorgente: sorgenteTextureSchema,
  /** Quanto sporge al massimo il rilievo. */
  profonditaMm: mm,
  /** Larghezza voluta di una ripetizione: quella vera si adatta a un numero intero sul giro. */
  ripetizioneMm: mm,
  /** Disegno girato di 90°, l'unica rotazione che chiude sempre il giro. */
  ruotata: z.boolean(),
  invertita: z.boolean(),
});

export type SorgenteTexture = z.infer<typeof sorgenteTextureSchema>;
export type TextureBase = z.infer<typeof textureBaseSchema>;

export const TEXTURE_BASE_PREDEFINITA: TextureBase = {
  sorgente: { tipo: 'nessuna' },
  profonditaMm: 0.8,
  ripetizioneMm: 20,
  ruotata: false,
  invertita: false,
};

/** `standard` = base classica (tonda, quadrata o zoccolo); `personalizzata` = disegnata dall'utente. */
export const MODI_BASE = ['standard', 'personalizzata'] as const;
/** `segue_paralume`: contorno del fondo del paralume, solo per la lampada da terra. */
export const PIANTE_BASE = [...SEZIONI, 'segue_paralume'] as const;
export const RACCORDI_FIANCO = ['curva', 'spigolo'] as const;
/** Quanto si può schiacciare la pianta (scelta di progetto): 0,5 = larga il doppio che profonda. */
export const PROPORZIONE_MINIMA_BASE = 0.5;

/** Base disegnata dall'utente (compito 14.1): la misura massima resta `base.diametroMm`. */
export const basePersonalizzataSchema = z.object({
  pianta: z.object({
    tipo: z.enum(PIANTE_BASE),
    /** Parametri della sezione: nomi e limiti in src/geometry/sezioni. */
    parametri,
    /** Larghezza nella direzione corta rispetto a quella lunga. */
    proporzione: z.number().min(PROPORZIONE_MINIMA_BASE).max(1),
    rotazioneDeg: angoloDeg,
  }),
  fianco: z.object({
    /**
     * Altezza relativa ad altezzaMm (0 = a terra) e raggio relativo alla misura massima. Punti
     * fuori ordine o mancanti si sistemano in `puntiFianco` (src/geometry/supporto/regoleBase.ts).
     */
    punti: z.array(z.object({ h: frazione, r: frazione })),
    /** Come si uniscono i punti: curva morbida o tratti dritti. */
    raccordo: z.enum(RACCORDI_FIANCO),
  }),
  /** Verso cui esce il cavo, in senso antiorario visto dall'alto; 0 = +x, come nella base standard. */
  uscitaCavoDeg: angoloDeg,
});

export type BasePersonalizzata = z.infer<typeof basePersonalizzataSchema>;

/** Punto di partenza: un disco con il fianco dritto. Oggetti nuovi a ogni chiamata. */
export const basePersonalizzataPredefinita = (): BasePersonalizzata => ({
  pianta: { tipo: 'cerchio', parametri: {}, proporzione: 1, rotazioneDeg: 0 },
  fianco: {
    punti: [
      { h: 0, r: 1 },
      { h: 1, r: 1 },
    ],
    raccordo: 'curva',
  },
  uscitaCavoDeg: 0,
});

const datiPowerBankSchema = z.object({
  /** Misure del power bank appoggiato di piatto: lunghezza, larghezza, spessore. */
  misureMm: z.object({ l: mm, w: mm, h: mm }),
  massaG: positivo,
  /**
   * Capacità nominale in uscita scritta sul power bank, in mAh a 5 V; null = non dichiarata. Non
   * è la capacità delle celle a 3,7 V, il numero più grande sulla scatola.
   */
  energia: positivo.nullable(),
});

export type DatiPowerBank = z.infer<typeof datiPowerBankSchema>;

/** Da dove arriva la corrente (compito 14.1). */
export const alimentazioneSchema = z.discriminatedUnion('tipo', [
  z.object({ tipo: z.literal('filo') }),
  z.object({ tipo: z.literal('lampadina_ricaricabile') }),
  datiPowerBankSchema.extend({ tipo: z.literal('power_bank') }),
]);

export type Alimentazione = z.infer<typeof alimentazioneSchema>;

export const lampadaSchema = z.object({
  tipo: z.enum(TIPI_LAMPADA),
  base: z.object({
    /** Cambiare modo non cancella niente: i dati dell'altro modo restano salvati. */
    modo: z.enum(MODI_BASE),
    /** Solo per `standard`; le altre misure, la zavorra e la texture valgono per i due modi. */
    forma: z.enum(['rotonda', 'quadrata']),
    diametroMm: mm,
    altezzaMm: mm,
    zavorra: z.enum(['nessuna', 'cavita_sabbia']),
    /**
     * Texture a rilievo sul fianco di base e zoccolo (compito 13.2). Assente nei progetti salvati
     * prima: si usa la predefinita (nessuna), senza migrazione. Limiti e geometria in
     * src/geometry/texture/rilievo.ts.
     */
    texture: textureBaseSchema.default(() => ({ ...TEXTURE_BASE_PREDEFINITA })),
    personalizzata: basePersonalizzataSchema,
  }),
  alimentazione: alimentazioneSchema,
  /**
   * Ultimo power bank usato, da ritrovare tornando a quella alimentazione (compito 14.4d): lo scrive
   * `passaA` (store/alimentazione.ts). Quello in uso sta in `alimentazione`. Assente nei progetti
   * salvati prima: null, senza migrazione.
   */
  powerBank: datiPowerBankSchema.nullable().default(null),
  piantana: z.object({
    altezzaSteloMm: mm,
    diametroSteloMm: mm,
    stelo: z.enum(['segmenti_filetto', 'segmenti_baionetta', 'tubo_commerciale']),
  }),
  sospensione: z.object({
    lunghezzaCavoMm: mm,
  }),
  /** Parametri di base, zoccolo e stelo (incastri, passacavo…): nomi e limiti in src/geometry/supporto. */
  parametri: parametri.default({}),
  /**
   * Controllo di stabilità (compito 7.0c). Masse in grammi; null = valore predefinito con fonte
   * (src/data/masseComponenti.json). riempimentoBasePercento: quota della base (o dello zoccolo)
   * piena di plastica, rispetto al solido pieno.
   */
  stabilita: z
    .object({
      massaLampadinaG: positivo.nullable(),
      massaPortalampadaG: positivo.nullable(),
      riempimentoBasePercento: z.number().min(5).max(100),
    })
    .default({
      massaLampadinaG: null,
      massaPortalampadaG: null,
      riempimentoBasePercento: RIEMPIMENTO_BASE_PREDEFINITO,
    }),
});

// ── Step 2 – Forma del paralume ─────────────────────────────────────────────

export const PROFILI = ['cilindro', 'cono', 'sfera', 'botte', 'clessidra', 'spline'] as const;
export const MODIFICATORI = [
  'torsione',
  'onde_verticali',
  'onde_orizzontali',
  'nervature',
  'sfaccettature',
  'rumore',
] as const;
export const PATTERN = ['nessuno', 'griglia', 'esagoni', 'voronoi', 'spirale', 'immagine'] as const;
export { ATTACCHI };
export const FISSAGGI = ['raccordo', 'ghiera'] as const;

// ── Livelli del rilievo (litofania) ────────────────────────────────────────

/** Font dei testi del rilievo: quelli già nel progetto (licenza OFL, pagina Crediti). */
export const FONT_LIVELLO = ['atkinson', 'bricolage'] as const;
export const ALLINEAMENTI_TESTO = ['sinistra', 'centro', 'destra'] as const;

/** Limiti dei livelli (scelte di progetto, non dati tecnici): messaggi al worker e IndexedDB leggeri. */
export const MASSIMO_LIVELLI = 12;
/** Somma delle lunghezze dei data URL delle immagini dei livelli (circa 6 MB). */
export const PESO_MASSIMO_IMMAGINI_LIVELLI = 6_000_000;
export const LUNGHEZZA_MASSIMA_TESTO = 500;
/** Lato massimo di un livello, in frazioni del giro o dell'altezza (oltre esce comunque dal paralume). */
export const MISURA_MASSIMA_LIVELLO = 4;

/**
 * Parte comune di un livello. Posizione e misure sono sul paralume sviluppato (rettangolo giro ×
 * altezza): `u` = centro lungo il giro (0–1, da sinistra vista da fuori, 0 e 1 sono la cucitura),
 * `v` = centro in altezza (0 = bordo basso, 1 = bordo alto), `larghezza` in frazioni del giro,
 * `altezza` in frazioni dell'altezza. La rotazione è in senso antiorario vista da fuori, intorno
 * al centro, sulle misure vere in mm. L'ordine è quello dell'elenco (il primo sta sotto).
 */
const livelloBase = {
  id: z.string().min(1),
  u: frazione,
  v: frazione,
  larghezza: positivo.max(MISURA_MASSIMA_LIVELLO),
  altezza: positivo.max(MISURA_MASSIMA_LIVELLO),
  /** Solo per l'editor: ridimensionando, larghezza e altezza cambiano insieme. */
  proporzioniBloccate: z.boolean(),
  rotazioneDeg: angoloDeg,
  visibile: z.boolean(),
};

export const livelloImmagineSchema = z.object({
  tipo: z.literal('immagine'),
  ...livelloBase,
  /** L'immagine è stirata sul rettangolo del livello; null = immagine tolta o non valida. */
  immagineDataUrl: immagineIncorporata,
});

export const livelloTestoSchema = z.object({
  tipo: z.literal('testo'),
  ...livelloBase,
  /** Righe separate da «\n»; nessun a capo automatico. Ciò che esce dal rettangolo si taglia. */
  contenuto: z.string().max(LUNGHEZZA_MASSIMA_TESTO),
  font: z.enum(FONT_LIVELLO),
  /** Altezza del corpo del carattere sul paralume. */
  dimensioneMm: z.number().min(1).max(300),
  grassetto: z.boolean(),
  allineamento: z.enum(ALLINEAMENTI_TESTO),
  /** Distanza tra le righe in multipli della dimensione. */
  interlinea: z.number().min(0.5).max(4),
});

/**
 * Texture che copre tutto il paralume (compito 13.6): niente posizione né misure, solo la larghezza
 * di una ripetizione. Come sulla base il bianco sporge; qui «sporge» vuol dire parete più spessa.
 * La profondità è quella del rilievo, comune a tutti i livelli.
 */
export const livelloTextureSchema = z.object({
  tipo: z.literal('texture'),
  id: livelloBase.id,
  visibile: livelloBase.visibile,
  ...textureBaseSchema.omit({ profonditaMm: true }).shape,
});

export const livelloRilievoSchema = z.discriminatedUnion('tipo', [
  livelloImmagineSchema,
  livelloTestoSchema,
  livelloTextureSchema,
]);

/** Immagine incorporata in un livello, o null: ce l'hanno le immagini e le texture proprie. */
export function immagineLivello(l: z.infer<typeof livelloRilievoSchema>): string | null {
  if (l.tipo === 'immagine') return l.immagineDataUrl;
  if (l.tipo === 'texture' && l.sorgente.tipo === 'immagine') return l.sorgente.immagineDataUrl;
  return null;
}

/** Peso delle immagini dei livelli, da confrontare con PESO_MASSIMO_IMMAGINI_LIVELLI. */
export function pesoImmaginiLivelli(livelli: readonly z.infer<typeof livelloRilievoSchema>[]) {
  return livelli.reduce((somma, l) => somma + (immagineLivello(l)?.length ?? 0), 0);
}

export const livelliRilievoSchema = z
  .array(livelloRilievoSchema)
  .max(MASSIMO_LIVELLI)
  .refine((livelli) => pesoImmaginiLivelli(livelli) <= PESO_MASSIMO_IMMAGINI_LIVELLI, {
    message: 'Immagini dei livelli troppo pesanti',
  })
  .refine((livelli) => new Set(livelli.map((l) => l.id)).size === livelli.length, {
    message: 'Id dei livelli ripetuti',
  });

/** Pareti nel sistema della stanza; il nord geografico è dato da `geo.orientamentoNordDeg`. */
export const PARETI = ['frontale', 'destra', 'posteriore', 'sinistra'] as const;

/**
 * «Ricrea l'ombra» (compito 8.5a): dove l'utente vuole vedere l'immagine, sulla parete della
 * stanza. Da qui src/geometry/ombraInversa.ts ricava la maschera dei fori, che diventa
 * `pattern.immagineDataUrl` del pattern «immagine». Limiti dei numeri in `PARAMETRI_OMBRA`.
 */
export const ombraSchema = z.object({
  parete: z.enum(PARETI),
  /**
   * Centro dell'immagine sulla parete (m): `u` da sinistra a destra vista dall'interno (come
   * `posizioneM` delle aperture), `v` dal pavimento in su.
   */
  centroM: z.object({ u: metriOZero, v: metriOZero }),
  /** Larghezza dell'immagine sulla parete; l'altezza segue le proporzioni dell'immagine. */
  larghezzaM: metri,
  /** Grigio (0–1) da cui l'immagine sfocata dalla penombra diventa foro. */
  soglia: frazione,
  /** Immagine bersaglio: chiaro = luce sulla parete. */
  immagineDataUrl: immagineIncorporata,
  costolaMinimaMm: mm,
  /** Collega con ponti le parti di parete piena circondate dai fori. */
  ponti: z.boolean(),
  larghezzaPontiMm: mm,
});

export const CHIUSURE_DIFFUSORE = ['aperto', 'disco', 'cupola'] as const;
export const INCASTRI_DIFFUSORE = ['pressione', 'baionetta'] as const;

export const diffusoreSchema = z.object({
  attivo: z.boolean(),
  /** Diametro esterno del cilindro (mm). */
  diametroMm: mm,
  /** Altezza totale, chiusura compresa, dal bordo che entra nella guida (mm). */
  altezzaMm: mm,
  spessoreMm: mm,
  /** Estremità lontana dalla guida: aperta, disco piatto o cupola conica a 45°. */
  chiusura: z.enum(CHIUSURE_DIFFUSORE),
  /** Gioco radiale tra diffusore e guida, per lato (mm). */
  giocoMm: mmOZero,
  /** `pressione`: il bordo entra nella scanalatura della guida; `baionetta`: denti e giro di 30°. */
  incastro: z.enum(INCASTRI_DIFFUSORE),
  /** Solo con `pressione`: dentino sul bordo che scatta in un incavo della guida. */
  dentino: z.boolean(),
  /** Filamento del diffusore; null = lo stesso del paralume. */
  filamentoId: z.string().min(1).nullable(),
});

export type Diffusore = z.infer<typeof diffusoreSchema>;

export const DIFFUSORE_PREDEFINITO: Diffusore = {
  attivo: false,
  diametroMm: 120,
  altezzaMm: 150,
  spessoreMm: 0.8,
  chiusura: 'aperto',
  giocoMm: 0.3,
  incastro: 'pressione',
  dentino: true,
  filamentoId: null,
};

export const paralumeSchema = z.object({
  altezzaMm: mm.max(MASSIMO_PARALUME_MM),
  /** Diametro massimo esterno: il profilo lo modula lungo l'altezza. */
  diametroMm: mm.max(MASSIMO_PARALUME_MM),
  profilo: z.object({
    tipo: z.enum(PROFILI),
    parametri,
    /** Solo per `spline`: raggio relativo a diametroMm/2, altezza relativa ad altezzaMm (0 = base). */
    puntiControllo: z.array(z.object({ r: nonNegativo.max(5), h: frazione })),
  }),
  sezione: z.object({
    tipo: z.enum(SEZIONI),
    parametri,
  }),
  modificatori: z.array(
    z.object({
      id: z.string().min(1),
      tipo: z.enum(MODIFICATORI),
      attivo: z.boolean(),
      parametri,
    }),
  ),
  pattern: z.object({
    tipo: z.enum(PATTERN),
    parametri,
    /** Densità dei fori in basso e in alto (0 = nessun foro, 1 = massima). */
    densitaBasso: frazione,
    densitaAlto: frazione,
    immagineDataUrl: immagineIncorporata,
    /** «Ricrea l'ombra» (versione 6): null = maschera non calcolata dall'ombra. */
    ombra: ombraSchema.nullable(),
  }),
  parete: z.object({
    modalita: z.enum(['spessore', 'vase_mode']),
    spessoreMm: mm,
    rilievo: z.object({
      attivo: z.boolean(),
      profonditaMm: mmOZero,
      /** Immagini, testi e texture composti in una sola mappa di grigi (src/geometry/livelli.ts). */
      livelli: livelliRilievoSchema,
    }),
  }),
  attacco: z.object({
    tipo: z.enum(ATTACCHI),
    /** false = solo il paralume (es. per una lampada che si ha già). */
    integrato: z.boolean().default(true),
    /** Portalampada fissato con il tubetto M10×1 oppure con la sua ghiera. */
    fissaggio: z.enum(FISSAGGI).default('raccordo'),
    /** Crociera sul bordo basso (lampade da terra, tavolo, piantana) o alto (sospensione). */
    posizione: z.enum(['basso', 'alto']).default('basso'),
    /**
     * Kit LED piatto (`MODULO_LED`): verso dove emette il disco. null = verso l'interno del
     * paralume (in alto con l'attacco in basso, in basso con l'attacco in alto).
     */
    luce: z.enum(['basso', 'alto']).nullable().default(null),
    /** Nomi e limiti in src/geometry/attacco.ts. */
    parametri: parametri.default({}),
    passacavo: z.boolean(),
    aerazione: z.boolean(),
    distanzaMinimaMm: mmOZero,
  }),
  /**
   * Diffusore a cilindro cavo stampato a parte, incastrato su una guida circolare dell'attacco
   * (compito 9.2a). Assente nei progetti salvati prima: si usa il predefinito (spento), senza
   * migrazione. Limiti dell'interfaccia e geometria in src/geometry/diffusore.ts.
   */
  diffusore: diffusoreSchema.default(() => ({ ...DIFFUSORE_PREDEFINITO })),
  /**
   * Modello STL fatto con un altro programma che sostituisce il paralume generato (null = forma
   * parametrica). Mesh indicizzata in base64 (src/import/stl.ts): posizioni Float32, indici Uint32.
   */
  modello: z
    .object({
      nomeFile: z.string().min(1),
      triangoli: z.number().int().positive(),
      posizioni: base64,
      indici: base64,
    })
    .nullable(),
});

// ── Step 3 – Lampadina ──────────────────────────────────────────────────────

export const PRESET_LUCE = ['lettura', 'relax', 'cena', 'notte'] as const;

export const lampadinaSchema = z.object({
  /** Id della lampadina nel database (src/data/bulbs) o tra quelle personalizzate; null = non scelta. */
  bulbId: z.string().min(1).nullable(),
  acceso: z.boolean(),
  intensita: frazione,
  /** null = usa la CCT dichiarata dalla lampadina. */
  cctK: positivo.nullable(),
  /** Colore per le lampadine RGB: tonalità in gradi, saturazione e luminosità 0–1. */
  colore: z.object({ h: z.number().min(0).max(360), s: frazione, v: frazione }),
  /** Quota di bianco per le RGBW/RGBCCT. */
  bianco: frazione,
  preset: z.enum(PRESET_LUCE).nullable(),
  /** Lampadine inserite dall'utente, salvate con il progetto (assente nei progetti più vecchi). */
  personalizzate: z.array(lampadinaUtenteSchema).default([]),
});

// ── Step 4 – Materiale ──────────────────────────────────────────────────────

export const materialeSchema = z.object({
  /** Id del filamento nel database (src/data/filaments) o tra quelli calibrati; null = non scelto. */
  filamentId: z.string().min(1).nullable(),
  /**
   * Zone colore stampate con il sistema multimateriale scelto (`export.sistemaMultimateriale`), dal
   * basso verso l'alto in frazioni dell'altezza del paralume.
   */
  zone: z.array(
    z.object({
      id: z.string().min(1),
      filamentId: z.string().min(1),
      da: frazione,
      a: frazione,
    }),
  ),
  stampa: z.object({
    altezzaStratoMm: mm.min(0.01),
    pareti: z.number().int().min(1).max(100),
  }),
  /** Materiali calibrati dall'utente con il campione a gradini (restano nel progetto). */
  personalizzati: z.array(materialePersonaleSchema).default([]),
});

// ── Step 5 – Stanza ─────────────────────────────────────────────────────────

export const PRESET_STANZA = ['camera', 'soggiorno', 'studio', 'corridoio'] as const;
export const ARREDI = [
  'tavolo',
  'scrivania',
  'divano',
  'poltrona',
  'sedia',
  'letto',
  'armadio',
  'mobile_basso',
  'televisione',
  'blocco',
] as const;

const superficieSchema = z.object({
  colore: coloreHex,
  riflettanza: frazione,
  /** Id del preset di riflettanza (con fonte, fase 5); null = valore impostato a mano. */
  presetId: z.string().min(1).nullable(),
});

export const aperturaSchema = z.object({
  id: z.string().min(1),
  tipo: z.enum(['finestra', 'porta']),
  parete: z.enum(PARETI),
  /** Distanza del bordo sinistro dall'angolo sinistro della parete, vista dall'interno. */
  posizioneM: metriOZero,
  larghezzaM: metri,
  altezzaM: metri,
  altezzaDalPavimentoM: metriOZero,
  vetro: z.enum(['nessuno', 'singolo', 'doppio', 'triplo']),
  oscurante: z.object({
    tipo: z.enum(['nessuno', 'tenda', 'tapparella']),
    /** 1 = tutto aperto, 0 = tutto chiuso. */
    apertura: frazione,
  }),
  /** Solo per le porte. */
  aperta: z.boolean(),
});

export const arredoSchema = z.object({
  id: z.string().min(1),
  tipo: z.enum(ARREDI),
  /** Centro del blocco sul pavimento, dall'angolo frontale-sinistro. */
  xM: metriOZero,
  yM: metriOZero,
  rotazioneDeg: angoloDeg,
  larghezzaM: metri,
  profonditaM: metri,
  altezzaM: metri,
});

export const stanzaSchema = z.object({
  preset: z.enum(PRESET_STANZA).nullable(),
  larghezzaM: metri,
  profonditaM: metri,
  altezzaM: metri,
  superfici: z.object({
    pareti: superficieSchema,
    soffitto: superficieSchema,
    pavimento: superficieSchema,
  }),
  aperture: z.array(aperturaSchema),
  arredi: z.array(arredoSchema),
  /** Posizione della lampada: x, y sul pavimento; z = quota della base (o del rosone per le sospensioni). */
  lampada: z.object({
    xM: metriOZero,
    yM: metriOZero,
    zM: metriOZero,
    rotazioneDeg: angoloDeg,
  }),
  geo: z.object({
    citta: z.string(),
    latitudine: z.number().min(-90).max(90).nullable(),
    longitudine: z.number().min(-180).max(180).nullable(),
    /** Azimut verso cui guarda la parete frontale (verso l'esterno), dal nord in senso orario: 90 = est. */
    orientamentoNordDeg: z.number().min(0).max(360),
  }),
});

// ── Step 6 – Simulazione ────────────────────────────────────────────────────

export const simulazioneSchema = z.object({
  modalita: z.enum(['notte', 'giorno']),
  data: dataIso,
  /** Ora locale in minuti dalla mezzanotte. */
  minutiDelGiorno: z.number().int().min(0).max(1439),
  cielo: z.enum(['sereno', 'coperto']),
  rendering: z.enum(['veloce', 'realistica']),
  heatmap: z.boolean(),
  altezzaPianoLavoroM: metriOZero,
  costi: z.object({
    oreUsoGiorno: z.number().min(0).max(24),
    /** null = non impostato dall'utente: l'app non usa prezzi predefiniti. */
    prezzoEnergiaEuroKwh: nonNegativo.nullable(),
    prezzoFilamentoEuroKg: nonNegativo.nullable(),
  }),
});

// ── Step 7 – Export ─────────────────────────────────────────────────────────

export const exportSchema = z.object({
  dividiInParti: z.boolean(),
  /** Stampante per cui si controllano e si dividono i pezzi. */
  stampante: sceltaStampanteSchema,
  /** Id in src/data/multimateriale.json; il predefinito dipende dalla stampante. */
  sistemaMultimateriale: z.string().min(1),
  /** Famiglia di formato 3MF dello slicer per cui si esporta. */
  slicer: z.enum(FAMIGLIE_3MF),
  impostazioniBambuStudio: z.boolean(),
});

// ── Progetto completo ───────────────────────────────────────────────────────

export const progettoSchema = z.object({
  versioneSchema: z.literal(VERSIONE_SCHEMA),
  meta: metaSchema,
  lampada: lampadaSchema,
  paralume: paralumeSchema,
  lampadina: lampadinaSchema,
  materiale: materialeSchema,
  stanza: stanzaSchema,
  simulazione: simulazioneSchema,
  export: exportSchema,
});

export type Progetto = z.infer<typeof progettoSchema>;
export type Apertura = z.infer<typeof aperturaSchema>;
export type Arredo = z.infer<typeof arredoSchema>;
export type LivelloRilievo = z.infer<typeof livelloRilievoSchema>;
export type LivelloImmagine = z.infer<typeof livelloImmagineSchema>;
export type LivelloTesto = z.infer<typeof livelloTestoSchema>;
export type LivelloTexture = z.infer<typeof livelloTextureSchema>;
/** I livelli con una posizione e un riquadro sul paralume. */
export type LivelloPosizionato = LivelloImmagine | LivelloTesto;

/** Le sezioni modificabili dagli step (tutto tranne versione e metadati). */
export type SezioneProgetto = Exclude<keyof Progetto, 'versioneSchema' | 'meta'>;
