import { extname, isAbsolute, join, relative, resolve } from 'node:path';

/**
 * Guscio desktop (compito 11.1): da un URL `app://lampalux/…` al file da servire dentro `dist/`.
 * Funzioni pure, senza Electron, provate in tests/desktopPercorsi.test.ts.
 *
 * L'origine `app://lampalux` non deve cambiare mai: IndexedDB e localStorage (progetti salvati,
 * lingua, tema) sono legati a schema e host (docs/architettura.md, «Versione per Windows»).
 */

export const SCHEMA_APP = 'app';
export const HOST_APP = 'lampalux';
export const ORIGINE_APP = `${SCHEMA_APP}://${HOST_APP}`;

/** Vero se `url` è dell'app (`app://lampalux/…`). `URL.origin` non serve: per gli schemi non
 *  speciali Node risponde `"null"`. */
export function eUrlApp(url: string): boolean {
  try {
    const indirizzo = new URL(url);
    return (
      indirizzo.protocol === `${SCHEMA_APP}:` &&
      indirizzo.hostname.toLowerCase() === HOST_APP &&
      !indirizzo.port &&
      !indirizzo.username &&
      !indirizzo.password
    );
  } catch {
    return false;
  }
}

/** Vero se `url` si può aprire nel browser predefinito: solo `https:`, mai altri schemi. */
export function apribileFuori(url: string): boolean {
  try {
    return new URL(url).protocol === 'https:';
  } catch {
    return false;
  }
}

/** Un segmento decodificato è valido solo se non può uscire dalla cartella né cambiare unità. */
function segmentoValido(segmento: string): boolean {
  return (
    segmento !== '.' &&
    segmento !== '..' &&
    !/[/\\:\0]/.test(segmento) &&
    // Nomi che Windows tratta da sé (punti o spazi finali vengono tolti: «..  » diventa «..»).
    !/[. ]$/.test(segmento)
  );
}

/**
 * Percorso assoluto del file dentro `cartellaDist` per `url`, oppure `null` se l'URL va rifiutato
 * (altro schema o host, `..` anche codificato, barre rovesciate, unità Windows, codifica rotta).
 * Query e frammento non contano. Un percorso senza estensione (la radice o una rotta dell'app che
 * non è un file) restituisce `index.html`; un file con estensione che non esiste lo gestisce
 * il chiamante (404).
 */
export function percorsoInDist(url: string, cartellaDist: string): string | null {
  if (!eUrlApp(url)) return null;
  const indirizzo = new URL(url);
  const grezzi = indirizzo.pathname.split('/').slice(1);
  const segmenti: string[] = [];
  for (const [i, grezzo] of grezzi.entries()) {
    // «//» in mezzo al percorso: rifiutato (su Windows `\\server` o radice assoluta).
    if (grezzo === '') {
      if (i === grezzi.length - 1) break;
      return null;
    }
    let segmento: string;
    try {
      segmento = decodeURIComponent(grezzo);
    } catch {
      return null;
    }
    if (!segmentoValido(segmento)) return null;
    segmenti.push(segmento);
  }

  const ultimo = segmenti.at(-1);
  const relativo =
    ultimo === undefined || extname(ultimo) === '' ? 'index.html' : join(...segmenti);
  const radice = resolve(cartellaDist);
  const assoluto = resolve(radice, relativo);
  // Seconda difesa, indipendente dai controlli sui segmenti.
  const dentro = relative(radice, assoluto);
  if (!dentro || dentro.startsWith('..') || isAbsolute(dentro)) return null;
  return assoluto;
}

const TIPI_MIME: Readonly<Record<string, string>> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.map': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  // `WebAssembly.instantiateStreaming` (manifold-3d) accetta solo application/wasm.
  '.wasm': 'application/wasm',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.ttf': 'font/ttf',
  '.otf': 'font/otf',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.txt': 'text/plain; charset=utf-8',
};

/** Tipo MIME dall'estensione; sconosciuta → `application/octet-stream`. */
export function tipoMime(percorso: string): string {
  return TIPI_MIME[extname(percorso).toLowerCase()] ?? 'application/octet-stream';
}
