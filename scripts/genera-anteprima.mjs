/**
 * Genera public/anteprima-social.png (1200×630 px, l'immagine di og:image e twitter:image) e la
 * versione inglese docs/immagini/anteprima-social-en.png (immagine d'anteprima del repository
 * GitHub, Settings → Social preview) da scripts/anteprima-social/anteprima.html, con Chrome o Edge in modalità headless: così i caratteri
 * variabili (woff2) e le sfumature sono gli stessi dell'app. Nessuna dipendenza npm.
 *
 * Browser: variabile d'ambiente CHROME, altrimenti i percorsi standard di Chrome/Edge su Windows,
 * macOS e Linux. Esecuzione: `npm run anteprima`.
 */
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const radice = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const sorgente = join(radice, 'scripts/anteprima-social/anteprima.html');
const uscite = [
  { file: join(radice, 'public/anteprima-social.png'), query: '' },
  { file: join(radice, 'docs/immagini/anteprima-social-en.png'), query: '?lingua=en' },
];

const candidati = [
  process.env.CHROME,
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
].filter(Boolean);
const browser = candidati.find((p) => existsSync(p));
if (!browser) {
  console.error('Chrome o Edge non trovato: indica il percorso con la variabile CHROME.');
  process.exit(1);
}

for (const { file, query } of uscite) {
  // Profilo temporaneo: non tocca il browser dell'utente e funziona anche se è già aperto.
  const profilo = mkdtempSync(join(tmpdir(), 'lampalux-anteprima-'));
  try {
    execFileSync(browser, [
      '--headless=new',
      '--disable-gpu',
      '--hide-scrollbars',
      '--force-device-scale-factor=1',
      '--allow-file-access-from-files',
      `--user-data-dir=${profilo}`,
      '--window-size=1200,630',
      '--virtual-time-budget=3000',
      `--screenshot=${file}`,
      pathToFileURL(sorgente).href + query,
    ]);
  } finally {
    rmSync(profilo, { recursive: true, force: true });
  }
  console.log(`${file.slice(radice.length + 1)}: 1200×630 px, ${statSync(file).size} byte`);
}
