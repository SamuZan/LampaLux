import { multimaterialePredefinito } from '../data/multimateriale.ts';
import { presetRiflettanzaPerId } from '../data/presetStanza.ts';
import { sceltaPredefinita } from '../data/stampante.ts';
import {
  DIFFUSORE_PREDEFINITO,
  RIEMPIMENTO_BASE_PREDEFINITO,
  TEXTURE_BASE_PREDEFINITA,
  VERSIONE_SCHEMA,
  basePersonalizzataPredefinita,
  type LivelloImmagine,
  type LivelloTesto,
  type LivelloTexture,
  type Progetto,
} from './schema.ts';

/**
 * Valori iniziali di un progetto nuovo.
 *
 * Sono scelte di progetto (misure di partenza comode da modificare), non dati tecnici presi da
 * una fonte. Unica eccezione: le superfici della stanza usano i preset di riflettanza con fonte
 * (src/data/presets/riflettanze.json). Prezzi di energia e filamento restano null finché l'utente
 * non li inserisce.
 */

/**
 * Lampadina e filamento di partenza, presi dal database: con questi un progetto nuovo ha subito i
 * risultati della luce, il controllo termico e la stabilità. Lampadina E27 come l'attacco di
 * partenza, con misure e temperatura massima dichiarate; filamento bianco con densità e Tg
 * dichiarate (il TD è stimato, e lo step 4 lo dice).
 */
export const LAMPADINA_INIZIALE = 'ledvance-classic-a60-p-8-5w-827-e27';
export const FILAMENTO_INIZIALE = 'bambu-pla-basic-jade-white';

/** Superficie da un preset di riflettanza (gli id sono controllati da tests/stanza-azioni.test.ts). */
function superficieDaPreset(id: string): Progetto['stanza']['superfici']['pareti'] {
  const p = presetRiflettanzaPerId(id);
  if (!p) throw new Error(`Preset di riflettanza inesistente: ${id}`);
  return { colore: p.colore, riflettanza: p.riflettanza, presetId: p.id };
}

export function nuovoId(): string {
  return crypto.randomUUID();
}

/**
 * Livello immagine che copre tutto il paralume sviluppato (tutto il giro, tutta l'altezza): è il
 * rilievo dei progetti della versione 2 e il primo livello di un'immagine caricata.
 */
export function livelloImmagineIntero(immagineDataUrl: string | null): LivelloImmagine {
  return {
    tipo: 'immagine',
    id: nuovoId(),
    u: 0.5,
    v: 0.5,
    larghezza: 1,
    altezza: 1,
    proporzioniBloccate: false,
    rotazioneDeg: 0,
    visibile: true,
    immagineDataUrl,
  };
}

/**
 * Livello di testo nuovo, al centro del paralume. Il rettangolo è un terzo del giro per un
 * terzo dell'altezza; l'editor (2.12b) può adattarlo al testo.
 */
export function nuovoLivelloTesto(contenuto: string): LivelloTesto {
  return {
    tipo: 'testo',
    id: nuovoId(),
    u: 0.5,
    v: 0.5,
    larghezza: 1 / 3,
    altezza: 1 / 3,
    proporzioniBloccate: true,
    rotazioneDeg: 0,
    visibile: true,
    contenuto,
    font: 'atkinson',
    dimensioneMm: 20,
    grassetto: true,
    allineamento: 'centro',
    interlinea: 1.2,
  };
}

/** Livello texture nuovo: un motivo che si vede subito, da cambiare nel catalogo. */
export function nuovoLivelloTexture(): LivelloTexture {
  const { ripetizioneMm, ruotata, invertita } = TEXTURE_BASE_PREDEFINITA;
  return {
    tipo: 'texture',
    id: nuovoId(),
    visibile: true,
    sorgente: { tipo: 'motivo', id: 'godronatura', parametri: {} },
    ripetizioneMm,
    ruotata,
    invertita,
  };
}

function oggiIso(adesso: Date): string {
  const mese = String(adesso.getMonth() + 1).padStart(2, '0');
  const giorno = String(adesso.getDate()).padStart(2, '0');
  return `${adesso.getFullYear()}-${mese}-${giorno}`;
}

export function creaProgettoPredefinito(nome: string, adesso: Date = new Date()): Progetto {
  const istante = adesso.toISOString();
  return {
    versioneSchema: VERSIONE_SCHEMA,
    meta: { id: nuovoId(), nome, creatoIl: istante, modificatoIl: istante, variante: null },
    lampada: {
      tipo: 'terra',
      base: {
        modo: 'standard',
        forma: 'rotonda',
        diametroMm: 180,
        altezzaMm: 20,
        zavorra: 'nessuna',
        texture: { ...TEXTURE_BASE_PREDEFINITA },
        personalizzata: basePersonalizzataPredefinita(),
      },
      alimentazione: { tipo: 'filo' },
      powerBank: null,
      piantana: { altezzaSteloMm: 1200, diametroSteloMm: 20, stelo: 'segmenti_filetto' },
      sospensione: { lunghezzaCavoMm: 800 },
      parametri: {},
      stabilita: {
        massaLampadinaG: null,
        massaPortalampadaG: null,
        riempimentoBasePercento: RIEMPIMENTO_BASE_PREDEFINITO,
      },
    },
    paralume: {
      modello: null,
      altezzaMm: 220,
      diametroMm: 160,
      profilo: { tipo: 'cilindro', parametri: {}, puntiControllo: [] },
      sezione: { tipo: 'cerchio', parametri: {} },
      modificatori: [],
      pattern: {
        tipo: 'nessuno',
        parametri: {},
        densitaBasso: 0.5,
        densitaAlto: 0.5,
        immagineDataUrl: null,
        ombra: null,
      },
      parete: {
        modalita: 'spessore',
        spessoreMm: 1.6,
        rilievo: { attivo: false, profonditaMm: 0, livelli: [] },
      },
      attacco: {
        tipo: 'E27',
        integrato: true,
        fissaggio: 'raccordo',
        posizione: 'basso',
        luce: null,
        parametri: {},
        passacavo: true,
        aerazione: true,
        distanzaMinimaMm: 30,
      },
      diffusore: { ...DIFFUSORE_PREDEFINITO },
    },
    lampadina: {
      bulbId: LAMPADINA_INIZIALE,
      acceso: true,
      intensita: 1,
      cctK: null,
      colore: { h: 30, s: 0, v: 1 },
      bianco: 0,
      preset: null,
      personalizzate: [],
    },
    materiale: {
      filamentId: FILAMENTO_INIZIALE,
      zone: [],
      stampa: { altezzaStratoMm: 0.2, pareti: 2 },
      personalizzati: [],
    },
    stanza: {
      preset: null,
      larghezzaM: 4,
      profonditaM: 4,
      altezzaM: 2.7,
      superfici: {
        pareti: superficieDaPreset('pittura-bianca'),
        soffitto: superficieDaPreset('pittura-bianca'),
        pavimento: superficieDaPreset('legno-chiaro'),
      },
      aperture: [],
      arredi: [],
      lampada: { xM: 2, yM: 2, zM: 0, rotazioneDeg: 0 },
      geo: { citta: '', latitudine: null, longitudine: null, orientamentoNordDeg: 0 },
    },
    simulazione: {
      modalita: 'notte',
      data: oggiIso(adesso),
      minutiDelGiorno: 21 * 60,
      cielo: 'sereno',
      rendering: 'veloce',
      heatmap: false,
      altezzaPianoLavoroM: 0.75,
      costi: { oreUsoGiorno: 4, prezzoEnergiaEuroKwh: null, prezzoFilamentoEuroKg: null },
    },
    export: {
      dividiInParti: true,
      impostazioniBambuStudio: true,
      stampante: sceltaPredefinita(),
      ...multimaterialePredefinito(sceltaPredefinita().id),
    },
  };
}
