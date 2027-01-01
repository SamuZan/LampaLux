import type { IsoleSospese } from './isole.ts';
import type { ModuloLed } from '../data/schemaLampadina.ts';
import type { ProfiloStampa } from '../data/stampante.ts';
import type { Progetto } from '../store/schema.ts';

/**
 * Tipi del generatore di geometria (vedi docs/architettura.md, «Generatore di geometria»).
 *
 * Convenzioni: millimetri, asse z verso l'alto (come negli STL e negli slicer), base del paralume
 * a z = 0, asse del paralume sull'asse z. Le coordinate «normalizzate» vanno da 0 a 1.
 */

export interface Punto2 {
  x: number;
  y: number;
}

export interface Punto3 {
  x: number;
  y: number;
  z: number;
}

/** Parametri del paralume così come sono salvati nel progetto. */
export type ParametriParalume = Progetto['paralume'];
export type ParametriLampada = Progetto['lampada'];

/** Unità mostrate accanto ai parametri (le etichette sono in it.json). */
export type UnitaParametro = 'mm' | 'gradi' | 'rapporto' | 'numero';

/**
 * Descrizione di un parametro numerico: basta per costruire lo Slider dell'interfaccia
 * (CONTRIBUTING.it.md: etichetta, default, min, max, step, unità, chiave tooltip).
 * Etichetta e aiuto stanno in it.json → geometria.parametri.<chiave>.
 */
export interface DefinizioneParametro {
  chiave: string;
  predefinito: number;
  min: number;
  max: number;
  passo: number;
  unita: UnitaParametro;
}

export type ValoriParametri = Record<string, number>;

/** Dati comuni passati a profili, sezioni e modificatori. */
export interface Contesto {
  altezzaMm: number;
  /** Raggio massimo esterno (diametroMm / 2). */
  raggioMm: number;
}

/**
 * Profilo: come varia il raggio lungo l'altezza.
 * `raggio(h)` riceve l'altezza normalizzata (0 = base, 1 = bordo alto) e restituisce il raggio
 * relativo al raggio massimo (0–1; il valore più grande lungo l'altezza dovrebbe essere 1).
 */
export interface DefinizioneProfilo {
  id: string;
  parametri: readonly DefinizioneParametro[];
  /** true se il raggio varia in modo lineare: bastano due anelli (base e bordo alto). */
  lineare: boolean;
  /** `punti`: i punti di controllo salvati nel progetto (li usa solo il profilo a curva libera). */
  raggio(h: number, valori: ValoriParametri, punti: readonly PuntoControllo[]): number;
}

/** Punto di controllo del profilo a curva libera: `r` relativo al raggio massimo, `h` 0–1. */
export type PuntoControllo = ParametriParalume['profilo']['puntiControllo'][number];

/**
 * Sezione: la forma orizzontale del paralume, in un cerchio di raggio 1.
 * `punti(n)` deve restituire esattamente n punti in senso antiorario (visti dall'alto), centrati
 * nell'origine, con il più lontano a distanza 1. Il punto i corrisponde all'angolo 2πi/n: così gli
 * anelli si collegano tra loro e i modificatori sanno dove si trovano.
 */
export interface DefinizioneSezione {
  id: string;
  parametri: readonly DefinizioneParametro[];
  punti(n: number, valori: ValoriParametri): Punto2[];
  /**
   * Numero di spigoli della forma (poligono: lati; stella: punte × 2). Il numero di punti per
   * giro diventa un suo multiplo, così ogni spigolo cade esattamente su un punto.
   */
  spigoli?(valori: ValoriParametri): number;
}

/**
 * Modificatore: deforma un anello della superficie esterna (torsione, onde, nervature…).
 * Riceve gli n punti dell'anello all'altezza normalizzata h e restituisce n punti nuovi
 * (stessa quota z, stesso ordine). Si applicano in ordine, uno dopo l'altro.
 */
export interface DefinizioneModificatore {
  id: string;
  parametri: readonly DefinizioneParametro[];
  applica(
    anello: readonly Punto3[],
    h: number,
    valori: ValoriParametri,
    contesto: Contesto,
  ): Punto3[];
  /**
   * Numero di onde o costole in un giro. Si usano almeno PUNTI_PER_ONDA punti per ognuna:
   * altrimenti con pochi punti le creste cadono tra due punti e l'anteprima non somiglia all'STL.
   */
  ondePerGiro?(valori: ValoriParametri): number;
}

/**
 * Immagine in scala di grigi già decodificata (pattern «immagine» e rilievo).
 * `valori[riga * larghezza + colonna]`, righe dall'alto in basso, 0 = nero, 1 = bianco.
 * La decodifica del data URL avviene nel worker (decodificaImmagine.ts): la pipeline riceve solo
 * numeri, così gira anche nei test in Node.
 */
export interface MappaGrigi {
  larghezza: number;
  altezza: number;
  valori: Float32Array;
}

export interface ImmaginiParalume {
  pattern?: MappaGrigi | null;
  rilievo?: MappaGrigi | null;
}

/**
 * Un foro del pattern, nel sistema della parete: `u` è la posizione lungo il giro (0–1, come
 * l'indice dei punti di un anello), `h` l'altezza normalizzata del centro. `contorno` è la forma
 * del foro in mm, in senso antiorario vista da fuori: x verso destra lungo la parete, y verso l'alto.
 */
export interface Foro {
  u: number;
  h: number;
  contorno: Punto2[];
}

/** Dati della parete che servono a disporre i fori. */
export interface ContestoPattern {
  altezzaMm: number;
  /** Lunghezza del giro della superficie esterna all'altezza normalizzata h, in mm. */
  perimetroMm(h: number): number;
  /** Densità dei fori all'altezza h (0–1), tra densitaBasso e densitaAlto. */
  densita(h: number): number;
  immagine: MappaGrigi | null;
}

/**
 * Pattern di fori: restituisce l'elenco dei fori; la pipeline li trasforma in prismi che
 * attraversano la parete e li sottrae dal solido.
 */
export interface DefinizionePattern {
  id: string;
  parametri: readonly DefinizioneParametro[];
  /** true se senza immagine non produce fori (avviso «immagine_mancante»). */
  richiedeImmagine?: boolean;
  disponi(contesto: ContestoPattern, valori: ValoriParametri): Foro[];
}

/**
 * Motivo geometrico per le texture a rilievo di base e zoccolo (src/geometry/texture/): una
 * formula che dà l'altezza (0 = liscio, 1 = sporge) e si ripete con periodo 1 in `u` e in `v`.
 */
export interface DefinizioneMotivo {
  id: string;
  /** Altezza / larghezza di una ripetizione. */
  aspetto: number;
  parametri: readonly DefinizioneParametro[];
  /**
   * Dettaglio più fine (solco, fuga, bordo arrotondato) in frazione della larghezza della
   * ripetizione: per vederlo bene la mesh deve avere un passo di circa la metà.
   */
  dettaglio(valori: ValoriParametri): number;
  /** Larghezza consigliata, se il disegno chiede più spazio di quella predefinita. Scelta di progetto. */
  ripetizioneMm?: number;
  /** `u` da sinistra a destra, `v` dall'alto in basso. I `valori` sono già risolti. */
  altezza(u: number, v: number, valori: ValoriParametri): number;
}

export interface Registri {
  profili: Readonly<Record<string, DefinizioneProfilo>>;
  sezioni: Readonly<Record<string, DefinizioneSezione>>;
  modificatori: Readonly<Record<string, DefinizioneModificatore>>;
  pattern: Readonly<Record<string, DefinizionePattern>>;
}

/** Risoluzione della mesh: bassa mentre si trascina uno slider, alta per l'export. */
export type Qualita = 'anteprima' | 'stampa';

export interface ImpostazioniQualita {
  /** Punti per anello. */
  segmenti: number;
  /** Distanza massima tra due anelli quando la forma non è lineare. */
  passoVerticaleMm: number;
  /**
   * Con il rilievo attivo: distanza massima tra due punti della superficie, in orizzontale e in
   * verticale, perché l'immagine si veda. Se manca si usa passoVerticaleMm.
   */
  passoRilievoMm?: number;
  /** true: un anello ogni passoVerticaleMm anche per i profili lineari (serve al rilievo). */
  campionaSempre?: boolean;
  /** Mesh del fianco con una texture a rilievo; se manca si usa quella dell'anteprima. */
  texture?: PassoTexture;
}

/** Peso della mesh del fianco con la texture (src/geometry/texture/rilievo.ts). */
export interface PassoTexture {
  /** Distanza tra due punti quando il disegno non ne chiede una più fitta. */
  passoMm: number;
  /** Il passo non scende sotto questo, per quanto fine sia il disegno. */
  passoMinimoMm: number;
  /** Tetto ai triangoli del fianco: se si supera, il passo si allarga. */
  triangoliMassimi: number;
}

/**
 * Avvisi non bloccanti: la geometria viene comunque generata (eventualmente con una scelta più
 * semplice). Testi in it.json → geometria.avvisi.
 */
export type CodiceAvviso =
  | 'profilo_non_disponibile'
  | 'sezione_non_disponibile'
  | 'modificatore_non_disponibile'
  | 'pattern_non_disponibile'
  | 'pattern_ignorato_vase_mode'
  | 'rilievo_ignorato_vase_mode'
  | 'immagine_mancante'
  | 'immagine_non_leggibile'
  | 'font_non_disponibile'
  | 'nessun_foro'
  | 'attacco_ignorato_vase_mode'
  | 'attacco_non_entra'
  | 'fissaggio_non_disponibile'
  | 'modulo_mancante'
  | 'aerazione_stretta'
  | 'vano_driver_non_entra'
  | 'coperchio_sporge'
  | 'diffusore_senza_guida'
  | 'diffusore_vicino_paralume'
  | 'diffusore_non_passa'
  | 'diffusore_sporge'
  | 'diffusore_troppo_sottile'
  | 'diffusore_vicino_lampadina'
  | 'cupola_troppo_bassa'
  | 'base_alzata'
  | 'power_bank_non_entra'
  | 'sabbia_non_entra'
  | 'stelo_troppo_sottile'
  | 'sbalzi'
  | 'sbalzi_piccoli'
  | 'isole_sospese'
  | 'parete_troppo_sottile'
  | 'non_entra_nel_piatto'
  | 'paralume_da_dividere'
  | 'paralume_diviso'
  | 'giunzioni_omesse'
  | 'spessore_limitato'
  | 'attacco_ignorato_modello'
  | 'modello_non_entra'
  | 'texture_non_disponibile'
  | 'texture_poco_definita';

/** Errori bloccanti: non c'è una geometria valida. Testi in it.json → geometria.errori. */
export type CodiceErrore =
  'misure_non_valide' | 'parete_troppo_spessa' | 'mesh_non_manifold' | 'forma_autointersecante';

export class ErroreGeometria extends Error {
  constructor(
    readonly codice: CodiceErrore,
    dettagli: string,
  ) {
    super(`${codice}: ${dettagli}`);
    this.name = 'ErroreGeometria';
  }
}

/** Mesh indicizzata: vertici xyz in mm, triangoli in senso antiorario visti da fuori. */
export interface MeshIndicizzata {
  posizioni: Float32Array;
  indici: Uint32Array;
}

/**
 * La parete vista dalla lampadina, per la fisica della luce (src/steps/risultatiProgetto.ts):
 * la superficie interna campionata (anelli dal basso, segmenti in senso antiorario visti
 * dall'alto) e lo spessore della parete. Fori del pattern, rilievo e attacco non ci sono.
 */
/**
 * Parete del paralume per il calcolo della luce (src/geometry/pareteFisica.ts): triangoli visti
 * dalla lampadina, con fori, spessore del rilievo e crociera dell'attacco.
 */
export interface PareteFisica {
  /** Vertici a, b, c di ogni triangolo (mm): 9 numeri per triangolo. */
  posizioni: Float64Array;
  /** Spessore di ogni triangolo (mm). */
  spessoriMm: Float64Array;
  /** 1 se il triangolo è un foro o un'apertura della crociera (la luce passa libera). */
  aperti: Uint8Array;
}

export interface RisultatoGeometria extends MeshIndicizzata {
  volumeMm3: number;
  /** Parete per la fisica della luce; null per i modelli importati. */
  pareteFisica: PareteFisica | null;
  /**
   * Diffusore montato sulla guida (compito 9.2b, src/geometry/diffusore.ts `pareteDiffusore`), secondo
   * strato della luce; null se il diffusore è spento o non ha la guida.
   */
  pareteDiffusore: PareteFisica | null;
  superficieMm2: number;
  /** Numero di «buchi passanti» del solido: 1 per un paralume a tubo, di più con i fori. */
  genus: number;
  /** Fori effettivamente sottratti dalla parete. */
  numeroFori: number;
  /** Controlli di stampabilità del paralume intero, nell'orientamento di stampa. */
  stampa: AnalisiStampa;
  /**
   * Parti che inizierebbero a mezz'aria (src/geometry/isole.ts): con almeno una non si esporta.
   * null se il controllo non è stato chiesto (`OpzioniParalume.controllaIsole`).
   */
  isoleSospese: IsoleSospese | null;
  /** Si stampa a testa in giù (attacco in alto). */
  capovolta: boolean;
  /** Come va diviso se non entra nel piatto; null se entra intero. */
  divisione: SchemaDivisione | null;
  /** I pezzi, solo se richiesti (`OpzioniParalume.costruisciPezzi`). */
  pezzi: PezzoParalume[];
  /**
   * Il paralume intero tagliato alle quote delle zone colore (`OpzioniParalume.confiniZone`);
   * vuoto se non richiesto o se il paralume è diviso in pezzi (allora ogni pezzo ha i suoi).
   */
  volumiZona: VolumeZona[];
  avvisi: CodiceAvviso[];
  tempoMs: number;
}

/** Opzioni del paralume che non fanno parte della sua forma. */
export interface OpzioniParalume {
  /** Dividere il paralume se non entra nel piatto (impostazione dello step 7). */
  dividi?: boolean;
  /** Costruire davvero i pezzi (export); altrimenti si calcola solo lo schema (anteprima). */
  costruisciPezzi?: boolean;
  /** Volume e ugello della stampante scelta; senza, quella di riferimento (PROFILO_PREDEFINITO). */
  stampa?: ProfiloStampa;
  /** Cercare le isole sospese tagliando il solido a strati (lento: export e worker dei controlli). */
  controllaIsole?: boolean;
  /**
   * Confini delle zone colore in frazioni dell'altezza del solido (0–1, come `materiale.zone`):
   * paralume e pezzi si tagliano anche in un volume per tratto (export 3MF, compito 7.1c).
   */
  confiniZone?: readonly number[];
  /**
   * Kit LED piatto della lampadina scelta (attacco `MODULO_LED`): le misure dell'anello
   * d'appoggio vengono da qui. null o assente: l'attacco dà l'avviso `modulo_mancante`.
   */
  modulo?: ModuloLed | null;
}

/** Un tratto del paralume (o di un pezzo) tra due confini delle zone colore. */
export interface VolumeZona extends MeshIndicizzata {
  /** Indice del tratto dal basso: 0 = sotto il primo confine. */
  tratto: number;
  volumeMm3: number;
}

export interface AnalisiStampa {
  /** Dimensioni nell'orientamento di stampa, con la rotazione migliore intorno a z. */
  ingombroMm: { x: number; y: number; z: number };
  rotazioneGradi: number;
  entraNelPiatto: boolean;
  /** Area delle superfici a sbalzo oltre il limite (mm²). */
  areaSbalziMm2: number;
  /** Area della zona a sbalzo più grande (facce che si toccano). */
  sbalzoMaggioreMm2: number;
}

export interface SchemaDivisione {
  bande: number;
  settori: number;
}

export interface PezzoParalume extends MeshIndicizzata {
  /** Fascia dal basso (0) e settore in senso antiorario dall'asse x (0). */
  banda: number;
  settore: number;
  volumeMm3: number;
  stampa: AnalisiStampa;
  /** Il pezzo tagliato alle quote delle zone colore; vuoto se non richiesto. */
  volumiZona: VolumeZona[];
}

/** Parti stampate oltre al paralume (compito 2.6b). Nomi in it.json → geometria.parti. */
export type TipoParte =
  | 'base'
  | 'coperchio_zavorra'
  | 'coperchio_batteria'
  | 'zoccolo'
  | 'segmento_stelo'
  | 'segmento_stelo_alto'
  | 'adattatore_tubo'
  | 'inserto_modulo'
  | 'coperchio_driver'
  | 'diffusore';

export interface ParteSupporto extends MeshIndicizzata {
  tipo: TipoParte;
  /** Quota (mm) della z = 0 della parte nella lampada montata, una per ogni copia da stampare. */
  quoteMontaggioMm: number[];
  /** Si stampa capovolta, con la faccia superiore sul piatto (niente sbalzi sotto). */
  capovolta: boolean;
  volumeMm3: number;
  /** Baricentro del solido pieno (mm), nelle coordinate della parte (src/geometry/stabilita.ts). */
  baricentroMm: readonly [number, number, number];
  genus: number;
  stampa: AnalisiStampa;
}

/** Misure vere della texture sul fianco, adattate al giro (compito 13.2). */
export interface TextureApplicata {
  /** Ripetizioni sul giro, sempre intere. */
  ripetizioni: number;
  /** Larghezza vera di una ripetizione lungo il giro. */
  larghezzaMm: number;
  /** Altezza vera di una ripetizione. */
  altezzaMm: number;
  /** Passo della mesh usato. */
  passoMm: number;
}

export interface RisultatoSupporto {
  parti: ParteSupporto[];
  /** Quota del fondo del paralume nella lampada montata (mm). */
  quotaParalumeMm: number;
  /**
   * Misura massima della base come è stata costruita, dopo le correzioni delle linee guida; null se
   * non c'è una base o se segue il fondo del paralume.
   */
  diametroBaseMm: number | null;
  /** Con il tubo commerciale: quanto tagliarlo (mm). */
  lunghezzaTuboMm: number | null;
  /** Contorno convesso dei punti d'appoggio sul pavimento (mm); vuoto per la sospensione. */
  improntaMm: (readonly [number, number])[];
  /** Spazio per la sabbia nella cavità della zavorra (sopra il coperchio), nella lampada montata. */
  zavorra: { volumeMm3: number; baricentroMm: readonly [number, number, number] } | null;
  /** Baricentro del power bank nel suo vano, nella lampada montata; null senza vano. */
  powerBank: { baricentroMm: readonly [number, number, number] } | null;
  /** null = fianco liscio (nessuna texture, texture non disponibile o nessuna base). */
  texture: TextureApplicata | null;
  avvisi: CodiceAvviso[];
  tempoMs: number;
}
