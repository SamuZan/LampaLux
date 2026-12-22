import { formatta } from '../i18n/formatta.ts';
import { FORMATO_FILE, progettoDaDatiFile } from '../store/fileProgetto.ts';
import { immagineLivello, type Progetto } from '../store/schema.ts';

/**
 * Link del progetto: l'indirizzo dell'app con il progetto dentro il frammento (dopo #), che il
 * browser non manda mai al server.
 *
 *   <indirizzo dell'app>#progetto=1.<dati>
 *
 * `1` è la versione del formato del link; `<dati>` è il JSON
 * `{ "formato": "lampalux-progetto", "tolti": [...], "progetto": { ... } }` compresso con
 * `CompressionStream('deflate-raw')` e codificato in base64url (senza «=» finali). `tolti` dice a
 * chi apre il link cosa non c'è (immagini e, se il link era troppo lungo, distribuzioni IES e
 * materiali calibrati). In lettura si usano migrazione e validazione dei file `.json`.
 */

export const PREFISSO_LINK = '#progetto=';
export const VERSIONE_LINK = 1;

/**
 * Lunghezza massima dell'indirizzo intero. Scelta prudente (motivo in docs/architettura.md, link
 * del progetto): i browser ne accettano molto di più, ma app di messaggistica e programmi di posta
 * tagliano o non rendono cliccabili gli indirizzi lunghi. Oltre si propone il file `.json`.
 */
export const LUNGHEZZA_MASSIMA_LINK = 8_000;

/**
 * In lettura: dati compressi più lunghi di così si rifiutano senza decomprimerli. È il quadruplo
 * del massimo che l'app scrive, per accettare link di versioni future con un limite più alto.
 */
export const LUNGHEZZA_MASSIMA_DATI_LETTI = 4 * LUNGHEZZA_MASSIMA_LINK;

/**
 * In lettura: oltre questa dimensione del JSON decompresso la lettura si ferma, così un link
 * costruito apposta (pochi kB che si espandono in centinaia di MB) non blocca il browser. Un
 * progetto senza immagini pesa pochi kB, con le distribuzioni IES qualche decina.
 */
export const DIMENSIONE_MASSIMA_DECOMPRESSA = 5 * 1024 * 1024;

/** Cosa può mancare nel link, in ordine di rinuncia. */
export const COSE_TOLTE = [
  'immagine_pattern',
  'immagini_livelli',
  'immagine_texture',
  'fotometrie',
  'materiali_calibrati',
] as const;
export type CosaTolta = (typeof COSE_TOLTE)[number];
export interface VoceTolta {
  cosa: CosaTolta;
  quanti: number;
}

export type EsitoCreaLink =
  | { ok: true; link: string; tolti: VoceTolta[] }
  | { ok: false; errore: 'troppo_lungo'; lunghezza: number };

export type ErroreLink =
  'link_danneggiato' | 'formato_sconosciuto' | 'versione_futura' | 'dati_non_validi';

export type EsitoLeggiLink =
  | { ok: true; progetto: Progetto; tolti: VoceTolta[] }
  | { ok: false; errore: ErroreLink; dettagli: string[] };

/** true se l'hash dell'indirizzo contiene un progetto (e quindi non è una pagina dell'app). */
export const eLinkProgetto = (hash: string) => hash.startsWith(PREFISSO_LINK);

/** Frasi di it.json per le cose tolte: una sola, o singolare e plurale con «{n}». */
export type FrasiTolti = Record<CosaTolta, string | { uno: string; molti: string }>;

/** La frase che descrive una cosa tolta dal link. */
export function fraseTolta(frasi: FrasiTolti, { cosa, quanti }: VoceTolta): string {
  const frase = frasi[cosa];
  if (typeof frase === 'string') return frase;
  return quanti === 1 ? frase.uno : formatta(frase.molti, { n: quanti });
}

// ── Cosa si toglie ──────────────────────────────────────────────────────────

type Riduzione = (p: Progetto) => { progetto: Progetto; tolti: VoceTolta[] };

const voce = (cosa: CosaTolta, quanti: number): VoceTolta[] =>
  quanti > 0 ? [{ cosa, quanti }] : [];

/**
 * Immagine del motivo dei fori, immagini dei livelli del rilievo (litofania, comprese le
 * texture proprie) e texture propria della base. Motivi geometrici e texture del catalogo sono solo un id: restano.
 */
const togliImmagini: Riduzione = (p) => {
  const { pattern, parete } = p.paralume;
  const { ombra } = pattern;
  const { texture } = p.lampada.base;
  const { sorgente } = texture;
  const texturePropria = sorgente.tipo === 'immagine' && sorgente.immagineDataUrl !== null;
  const conImmagine = (pattern.immagineDataUrl !== null ? 1 : 0) + (ombra?.immagineDataUrl ? 1 : 0);
  let livelliTolti = 0;
  const livelli = parete.rilievo.livelli.map((l) => {
    if (immagineLivello(l) === null) return l;
    livelliTolti += 1;
    if (l.tipo === 'texture' && l.sorgente.tipo === 'immagine')
      return { ...l, sorgente: { ...l.sorgente, immagineDataUrl: null } };
    return l.tipo === 'immagine' ? { ...l, immagineDataUrl: null } : l;
  });
  return {
    progetto: {
      ...p,
      lampada: texturePropria
        ? {
            ...p.lampada,
            base: {
              ...p.lampada.base,
              texture: { ...texture, sorgente: { ...sorgente, immagineDataUrl: null } },
            },
          }
        : p.lampada,
      paralume: {
        ...p.paralume,
        pattern: {
          ...pattern,
          immagineDataUrl: null,
          ombra: ombra && { ...ombra, immagineDataUrl: null },
        },
        parete: { ...parete, rilievo: { ...parete.rilievo, livelli } },
      },
    },
    tolti: [
      ...voce('immagine_pattern', conImmagine),
      ...voce('immagini_livelli', livelliTolti),
      ...voce('immagine_texture', texturePropria ? 1 : 0),
    ],
  };
};

/** Distribuzioni della luce (IES/EULUMDAT) delle lampadine personalizzate: restano i dati dichiarati. */
const togliFotometrie: Riduzione = (p) => {
  const quante = p.lampadina.personalizzate.filter((l) => l.fotometria !== null).length;
  const personalizzate = p.lampadina.personalizzate.map((l) => ({ ...l, fotometria: null }));
  return {
    progetto: { ...p, lampadina: { ...p.lampadina, personalizzate } },
    tolti: voce('fotometrie', quante),
  };
};

/**
 * Materiali calibrati: dove erano scelti si usa il filamento con cui era stato stampato il
 * campione; senza filamento di partenza il materiale resta non scelto.
 */
const togliMateriali: Riduzione = (p) => {
  const { materiale } = p;
  const sostituto = new Map(materiale.personalizzati.map((m) => [m.id, m.filamentoBaseId]));
  const sostituisci = (id: string) => (sostituto.has(id) ? (sostituto.get(id) ?? null) : id);
  return {
    progetto: {
      ...p,
      materiale: {
        ...materiale,
        personalizzati: [],
        filamentId: materiale.filamentId === null ? null : sostituisci(materiale.filamentId),
        // Una zona deve avere un filamento: senza sostituto resta l'id, che l'app non trova e
        // tratta come filamento sconosciuto.
        zone: materiale.zone.map((z) => ({
          ...z,
          filamentId: sostituisci(z.filamentId) ?? z.filamentId,
        })),
      },
    },
    tolti: voce('materiali_calibrati', materiale.personalizzati.length),
  };
};

// ── Codifica ────────────────────────────────────────────────────────────────

async function trasforma(dati: Uint8Array, flusso: GenericTransformStream): Promise<Uint8Array> {
  const uscita = new Blob([dati as Uint8Array<ArrayBuffer>]).stream().pipeThrough(flusso);
  return new Uint8Array(await new Response(uscita).arrayBuffer());
}

function inBase64url(byte: Uint8Array): string {
  let binario = '';
  // A blocchi: String.fromCharCode con troppi argomenti supera la pila.
  for (let i = 0; i < byte.length; i += 0x8000) {
    binario += String.fromCharCode(...byte.subarray(i, i + 0x8000));
  }
  return btoa(binario).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function daBase64url(testo: string): Uint8Array | null {
  if (!/^[A-Za-z0-9_-]+$/.test(testo) || testo.length % 4 === 1) return null;
  try {
    const binario = atob(testo.replace(/-/g, '+').replace(/_/g, '/'));
    return Uint8Array.from(binario, (c) => c.charCodeAt(0));
  } catch {
    return null;
  }
}

/** Decomprime fermandosi appena il risultato supera `limite` byte; null se i dati non sono validi. */
async function decomprimi(dati: Uint8Array, limite: number): Promise<string | null> {
  const lettore = new Blob([dati as Uint8Array<ArrayBuffer>])
    .stream()
    .pipeThrough(new DecompressionStream('deflate-raw'))
    .getReader();
  const pezzi: Uint8Array[] = [];
  let totale = 0;
  try {
    for (;;) {
      const { done, value } = await lettore.read();
      if (done) break;
      totale += value.byteLength;
      if (totale > limite) {
        await lettore.cancel().catch(() => undefined);
        return null;
      }
      pezzi.push(value);
    }
    const tutto = new Uint8Array(totale);
    let posizione = 0;
    for (const pezzo of pezzi) {
      tutto.set(pezzo, posizione);
      posizione += pezzo.byteLength;
    }
    return new TextDecoder('utf-8', { fatal: true }).decode(tutto);
  } catch {
    return null;
  }
}

async function codifica(progetto: Progetto, tolti: VoceTolta[]): Promise<string> {
  const json = JSON.stringify({ formato: FORMATO_FILE, tolti, progetto });
  const compressi = await trasforma(
    new TextEncoder().encode(json),
    new CompressionStream('deflate-raw'),
  );
  return `${PREFISSO_LINK}${VERSIONE_LINK}.${inBase64url(compressi)}`;
}

/**
 * Crea il link del progetto a partire dall'indirizzo dell'app (senza #). Le immagini non entrano
 * mai; distribuzioni IES e materiali calibrati entrano se il link resta entro
 * LUNGHEZZA_MASSIMA_LINK. Se anche senza di loro è troppo lungo, niente link.
 */
export async function creaLink(progetto: Progetto, indirizzoApp: string): Promise<EsitoCreaLink> {
  const base = indirizzoApp.replace(/#.*$/, '');
  let attuale = progetto;
  let tolti: VoceTolta[] = [];
  let link = '';
  // Le immagini (primo passo) si tolgono sempre; gli altri passi solo se il link è ancora lungo.
  for (const riduci of [togliImmagini, togliFotometrie, togliMateriali]) {
    const ridotto = riduci(attuale);
    attuale = ridotto.progetto;
    tolti = [...tolti, ...ridotto.tolti];
    link = base + (await codifica(attuale, tolti));
    if (link.length <= LUNGHEZZA_MASSIMA_LINK) return { ok: true, link, tolti };
  }
  return { ok: false, errore: 'troppo_lungo', lunghezza: link.length };
}

// ── Lettura ─────────────────────────────────────────────────────────────────

const danneggiato = (dettaglio: string): EsitoLeggiLink => ({
  ok: false,
  errore: 'link_danneggiato',
  dettagli: [dettaglio],
});

/** Voci `tolti` del link; quelle non riconosciute si ignorano (non impediscono l'apertura). */
function leggiTolti(valore: unknown): VoceTolta[] {
  if (!Array.isArray(valore)) return [];
  return valore.flatMap((v: unknown): VoceTolta[] => {
    if (typeof v !== 'object' || v === null) return [];
    const { cosa, quanti } = v as Record<string, unknown>;
    return (COSE_TOLTE as readonly unknown[]).includes(cosa) &&
      typeof quanti === 'number' &&
      Number.isInteger(quanti) &&
      quanti > 0
      ? [{ cosa: cosa as CosaTolta, quanti }]
      : [];
  });
}

/**
 * Legge il progetto da un hash `#progetto=…`. Il progetto riceve un id nuovo (come un file
 * importato) e non sovrascrive mai niente.
 */
export async function leggiLink(hash: string, adesso: Date = new Date()): Promise<EsitoLeggiLink> {
  if (!eLinkProgetto(hash)) return { ok: false, errore: 'formato_sconosciuto', dettagli: [] };
  const resto = hash.slice(PREFISSO_LINK.length);
  const punto = resto.indexOf('.');
  const versione = resto.slice(0, Math.max(punto, 0));
  if (!/^\d{1,6}$/.test(versione)) return danneggiato('versione del link mancante');
  if (Number(versione) > VERSIONE_LINK) {
    return { ok: false, errore: 'versione_futura', dettagli: [`link versione ${versione}`] };
  }
  if (Number(versione) !== VERSIONE_LINK) return danneggiato(`link versione ${versione}`);

  const testo = resto.slice(punto + 1);
  if (testo.length > LUNGHEZZA_MASSIMA_DATI_LETTI) {
    return danneggiato(`dati di ${testo.length} caratteri`);
  }
  const compressi = daBase64url(testo);
  if (!compressi) return danneggiato('base64url non valido');
  const json = await decomprimi(compressi, DIMENSIONE_MASSIMA_DECOMPRESSA);
  if (json === null) return danneggiato('dati compressi non validi o troppo grandi');

  let dati: unknown;
  try {
    dati = JSON.parse(json);
  } catch (errore) {
    return danneggiato(String(errore));
  }
  const esito = progettoDaDatiFile(dati, adesso);
  if (!esito.ok) {
    // progettoDaDatiFile non dà errori di file (dimensione, JSON): quelli sono già gestiti sopra.
    const errore: ErroreLink =
      esito.errore === 'versione_futura' || esito.errore === 'dati_non_validi'
        ? esito.errore
        : 'formato_sconosciuto';
    return { ok: false, errore, dettagli: esito.dettagli };
  }
  const tolti = leggiTolti((dati as Record<string, unknown>)['tolti']);
  return { ok: true, progetto: esito.progetto, tolti };
}
