/**
 * Costruisce il pacchetto per Windows (compito 11.3): ultimo passo di `npm run dist:win`, dopo
 * la compilazione del guscio (desktop/dist/) e dell'app (dist/, con le licenze rigenerate).
 *
 * 1. svuota release/ (solo uscite di questo script, ignorata da git);
 * 2. avvisa se manca il file LICENSE dell'app (licenza MIT): il pacchetto si costruisce lo stesso,
 *    ma senza quel file non va dato ad altri;
 * 2b. si ferma se desktop/licenze/LEGGIMI-LGPL.txt non nomina le versioni di Electron e Chromium
 *    installate: quel file dice dove trovare i sorgenti delle parti LGPL (FFmpeg, WebKit/Blink),
 *    e dopo un aggiornamento di Electron va riscritto (versioni e revisione di FFmpeg dal DEPS);
 * 3. avvia electron-builder con electron-builder.yml (installatore NSIS e .zip portatile);
 * 4. scrive release/SHA256SUMS.txt: SHA-256 di ogni file da distribuire di release/ (.exe e
 *    .zip; non le cartelle di lavoro come win-unpacked/ né i registri builder-*.yml di
 *    electron-builder), nel formato di `sha256sum` (hash, due spazi, nome).
 */
import { build, Platform } from 'electron-builder';
import { createHash } from 'node:crypto';
import {
  createReadStream,
  existsSync,
  readFileSync,
  readdirSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const radice = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const uscita = join(radice, 'release');
const SOMME = 'SHA256SUMS.txt';

for (const necessario of ['dist/index.html', 'desktop/dist/main.js']) {
  if (!existsSync(join(radice, necessario))) {
    console.error(`Manca ${necessario}: usa \`npm run dist:win\`, che compila prima app e guscio.`);
    process.exit(1);
  }
}

const avvisoLicenza = !existsSync(join(radice, 'LICENSE'));
function stampaAvvisoLicenza() {
  if (!avvisoLicenza) return;
  console.warn(
    [
      '',
      "*** ATTENZIONE: manca il file LICENSE dell'app. ***",
      'Il pacchetto si costruisce lo stesso, ma senza il testo della licenza (MIT) non va',
      'dato ad altri: rimetti il file LICENSE nella cartella del progetto e ricompila.',
      '',
    ].join('\n'),
  );
}
stampaAvvisoLicenza();

// Versioni nominate nella nota LGPL = versioni nel pacchetto (Chromium dai dati dei Crediti,
// appena rigenerati da `npm run licenses`).
const versioneElectron = readFileSync(
  join(radice, 'node_modules/electron/dist/version'),
  'utf8',
).trim();
const crediti = JSON.parse(readFileSync(join(radice, 'src/data/generated/licenses.json'), 'utf8'));
const versioneChromium = crediti.pacchetti?.find((p) => p.id.startsWith('chromium@'))?.versione;
const notaLgpl = readFileSync(join(radice, 'desktop/licenze/LEGGIMI-LGPL.txt'), 'utf8');
const mancanti = [`Electron ${versioneElectron}`, `Chromium ${versioneChromium}`].filter(
  (testo) => !notaLgpl.includes(testo),
);
if (!versioneChromium || mancanti.length > 0) {
  console.error(
    [
      '',
      '*** desktop/licenze/LEGGIMI-LGPL.txt non corrisponde a Electron e Chromium installati. ***',
      `Mancano: ${mancanti.join(', ') || 'versione di Chromium nei dati dei Crediti'}.`,
      'Aggiorna versioni, link ai sorgenti e revisione di FFmpeg (DEPS di Chromium), poi riprova.',
      '',
    ].join('\n'),
  );
  process.exit(1);
}

rmSync(uscita, { recursive: true, force: true });
await build({
  targets: Platform.WINDOWS.createTarget(),
  config: 'electron-builder.yml',
  projectDir: radice,
});

function sha256(file) {
  return new Promise((risolvi, rifiuta) => {
    const hash = createHash('sha256');
    createReadStream(file)
      .on('data', (pezzo) => hash.update(pezzo))
      .on('end', () => risolvi(hash.digest('hex')))
      .on('error', rifiuta);
  });
}

const file = readdirSync(uscita)
  .filter((nome) => /\.(exe|zip)$/i.test(nome) && statSync(join(uscita, nome)).isFile())
  .sort();
const righe = [];
for (const nome of file) righe.push(`${await sha256(join(uscita, nome))}  ${nome}`);
writeFileSync(join(uscita, SOMME), righe.join('\n') + '\n');

console.log(`\nrelease/${SOMME}:`);
for (const riga of righe) console.log(`  ${riga}`);
for (const nome of file) {
  console.log(`  ${nome}: ${(statSync(join(uscita, nome)).size / 1024 / 1024).toFixed(1)} MiB`);
}
// Ripetuto in fondo, dove si vede dopo il lungo registro di electron-builder.
stampaAvvisoLicenza();
