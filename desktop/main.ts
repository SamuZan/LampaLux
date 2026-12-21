/**
 * Guscio desktop di Lampalux (fase 11, compito 11.1): una finestra Electron attorno ai file di
 * `dist/`, serviti dal protocollo `app://lampalux/`. L'app non sa di Electron: niente preload,
 * niente API di Node nella pagina. Scelte in docs/architettura.md, «Versione per Windows».
 *
 * Avvio: `npm run desktop` (file di dist/) oppure `npm run desktop:dev` (server di Vite, solo in
 * sviluppo, con DevTools e ricarica).
 */
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import {
  app,
  BrowserWindow,
  Menu,
  nativeTheme,
  protocol,
  session,
  shell,
  type WebContents,
} from 'electron';
import {
  apribileFuori,
  eUrlApp,
  ORIGINE_APP,
  percorsoInDist,
  SCHEMA_APP,
  tipoMime,
} from './percorsi.js';

/** Sviluppo solo da sorgenti (mai nel programma installato) e solo se chiesto. */
const SVILUPPO = !app.isPackaged && process.argv.includes('--dev');
const URL_SVILUPPO = 'http://localhost:5173';
const URL_INIZIO = SVILUPPO ? `${URL_SVILUPPO}/` : `${ORIGINE_APP}/`;

/** `--sfondo` di src/app/app.css (chiaro, scuro): colore della finestra mentre la pagina carica. */
const SFONDO = { chiaro: '#f1f0f8', scuro: '#141127' } as const;

/**
 * Content-Security-Policy di ogni risposta del protocollo (pagina e worker): solo file dell'app,
 * WASM di manifold-3d (`'wasm-unsafe-eval'`), immagini e download da `blob:`/`data:` generati
 * dall'app. Nessuna origine esterna: l'eseguibile non fa richieste di rete.
 */
const CSP = [
  "default-src 'self'",
  "script-src 'self' 'wasm-unsafe-eval'",
  "worker-src 'self'",
  "style-src 'self'",
  "img-src 'self' data: blob:",
  "font-src 'self'",
  "connect-src 'self' data: blob:",
  "media-src 'self' blob:",
  "manifest-src 'self'",
  "object-src 'none'",
  "frame-src 'none'",
  "base-uri 'none'",
  "form-action 'none'",
  "frame-ancestors 'none'",
].join('; ');

// Prima di `ready`. Schema standard (web storage e URL relativi), sicuro (contesto sicuro per
// worker e WASM), con fetch. Niente service worker (i file sono già sul disco), niente bypassCSP;
// niente corsEnabled: pagina, worker e .wasm hanno tutti la stessa origine.
protocol.registerSchemesAsPrivileged([
  {
    scheme: SCHEMA_APP,
    privileges: { standard: true, secure: true, supportFetchAPI: true, codeCache: true },
  },
]);
app.enableSandbox();

// Nessuna richiesta di rete (R11). L'app non usa la rete, ma Chromium segue le impostazioni proxy
// di Windows e con «Rileva automaticamente le impostazioni» (WPAD) a ogni avvio chiede `wpad` al
// DNS e scarica http://wpad/wpad.dat: nel net-log di R11 la richiesta usciva verso un server
// esterno. Senza proxy non parte niente; i link esterni li apre il browser predefinito.
app.commandLine.appendSwitch('no-proxy-server');
// Nel programma installato niente DevTools da remoto: la fuse EnableNodeCliInspectArguments
// spegne solo `--inspect`, mentre `--remote-debugging-port` apriva ancora una porta CDP locale
// da cui si poteva comandare la pagina (provato in R11). Tolti prima di `ready`, la porta non
// si apre. In sviluppo restano (Playwright li usa).
if (app.isPackaged) {
  app.commandLine.removeSwitch('remote-debugging-port');
  app.commandLine.removeSwitch('remote-debugging-pipe');
}

function testo(stato: number, messaggio: string): Response {
  return new Response(messaggio, {
    status: stato,
    headers: { 'content-type': 'text/plain; charset=utf-8', 'x-content-type-options': 'nosniff' },
  });
}

function servi(cartellaDist: string): void {
  protocol.handle(SCHEMA_APP, async (richiesta) => {
    if (richiesta.method !== 'GET' && richiesta.method !== 'HEAD') {
      return testo(405, 'Metodo non ammesso');
    }
    const percorso = percorsoInDist(richiesta.url, cartellaDist);
    if (!percorso) return testo(400, 'Richiesta rifiutata');
    let dati: Buffer;
    try {
      dati = await readFile(percorso);
    } catch {
      return testo(404, 'File non trovato');
    }
    return new Response(richiesta.method === 'HEAD' ? null : new Uint8Array(dati), {
      status: 200,
      headers: {
        'content-type': tipoMime(percorso),
        'content-length': String(dati.byteLength),
        'content-security-policy': CSP,
        'x-content-type-options': 'nosniff',
        'cache-control': 'no-cache',
      },
    });
  });
}

const dellApp = (url: string): boolean =>
  SVILUPPO ? url.startsWith(`${URL_SVILUPPO}/`) || url === URL_SVILUPPO : eUrlApp(url);

/** Link esterni: solo `https:` nel browser predefinito; tutto il resto ignorato. */
function apriFuori(url: string): void {
  if (apribileFuori(url)) void shell.openExternal(url);
}

/** Regole per ogni WebContents (finestra e qualsiasi altro, per prudenza). */
function proteggi(contenuti: WebContents): void {
  contenuti.on('will-navigate', (evento, url) => {
    if (dellApp(url)) return;
    evento.preventDefault();
    apriFuori(url);
  });
  contenuti.on('will-redirect', (evento, url) => {
    if (!dellApp(url)) evento.preventDefault();
  });
  contenuti.setWindowOpenHandler(({ url }) => {
    apriFuori(url);
    return { action: 'deny' };
  });
  contenuti.on('will-attach-webview', (evento) => evento.preventDefault());
}

function negaPermessi(): void {
  const sessione = session.defaultSession;
  // Nessuna funzione dell'app ne richiede (decisione di 11.0: fotocamera solo per l'AR, nascosta;
  // appunti solo per «Copia link», nascosto; nessuna posizione).
  sessione.setPermissionRequestHandler((_contenuti, _permesso, risposta) => risposta(false));
  sessione.setPermissionCheckHandler(() => false);
  sessione.setDevicePermissionHandler(() => false);
}

/** Download degli export: finestra «Salva con nome» del sistema, con il nome scelto dall'app. */
function gestisciDownload(): void {
  session.defaultSession.on('will-download', (_evento, elemento) => {
    elemento.setSaveDialogOptions({
      defaultPath: join(app.getPath('downloads'), elemento.getFilename()),
    });
  });
}

let finestra: BrowserWindow | null = null;

function creaFinestra(): void {
  finestra = new BrowserWindow({
    title: 'Lampalux',
    width: 1280,
    height: 840,
    minWidth: 640,
    minHeight: 480,
    show: false,
    backgroundColor: nativeTheme.shouldUseDarkColors ? SFONDO.scuro : SFONDO.chiaro,
    autoHideMenuBar: true,
    webPreferences: {
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
      webSecurity: true,
      devTools: SVILUPPO,
      spellcheck: false,
    },
  });
  finestra.removeMenu();
  // Il titolo resta «Lampalux» qualunque cosa scriva la pagina.
  finestra.on('page-title-updated', (evento) => evento.preventDefault());
  finestra.once('ready-to-show', () => finestra?.show());
  finestra.on('closed', () => {
    finestra = null;
  });

  if (SVILUPPO) {
    finestra.webContents.on('before-input-event', (evento, tasto) => {
      if (tasto.type !== 'keyDown') return;
      if (tasto.key === 'F12') finestra?.webContents.toggleDevTools();
      else if (tasto.key === 'F5' || (tasto.control && tasto.key.toLowerCase() === 'r')) {
        finestra?.webContents.reload();
      } else return;
      evento.preventDefault();
    });
    // Il server di Vite può non essere ancora pronto: si riprova ogni secondo.
    finestra.webContents.on('did-fail-load', (_e, _codice, _descrizione, url, principale) => {
      if (principale && url.startsWith(URL_SVILUPPO)) {
        setTimeout(() => void finestra?.loadURL(URL_INIZIO), 1000);
      }
    });
    console.log(`Lampalux (sviluppo) su ${URL_SVILUPPO}; dati in ${app.getPath('userData')}`);
  }
  void finestra.loadURL(URL_INIZIO);
}

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (!finestra) return;
    if (finestra.isMinimized()) finestra.restore();
    finestra.show();
    finestra.focus();
  });
  app.on('web-contents-created', (_evento, contenuti) => proteggi(contenuti));
  app.on('window-all-closed', () => app.quit());

  void app.whenReady().then(() => {
    Menu.setApplicationMenu(null);
    negaPermessi();
    gestisciDownload();
    servi(join(app.getAppPath(), 'dist'));
    creaFinestra();
  });
}
