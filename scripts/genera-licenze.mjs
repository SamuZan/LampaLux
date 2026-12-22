/**
 * Genera i dati della pagina "Crediti e licenze" a partire dalle dipendenze di PRODUZIONE.
 *
 * Uscite:
 *   - src/data/generated/licenses.json   dati per la pagina Crediti
 *   - public/THIRD_PARTY_LICENSES.txt    testo completo di tutte le licenze (scaricabile dall'app),
 *     con in fondo il codice adattato da altri progetti (testi in scripts/licenze-codice-adattato/,
 *     un file <id>.txt per voce di src/data/credits.manual.json) e le texture CC0 di
 *     src/data/texture/catalogo.json
 *
 * Strumento: license-checker-rseidelsohn (motivazione in docs/architettura.md, «Crediti e fonti: infrastruttura»).
 * Configurazione:
 *   - scripts/licenze-chiarimenti.json  licenze dichiarate solo nel file LICENSE, con checksum del testo
 *   - scripts/licenze-eccezioni.json    pacchetti approvati dall'utente perché non distribuiti nel browser
 *     (`nonDistribuiti`) e devDependencies che finiscono nell'eseguibile per Windows
 *     (`distribuitiNelDesktop`: Electron, con Chromium e il suo LICENSES.chromium.html)
 *
 * Esecuzione: `npm run licenses` (parte da solo prima di `dev` e `build`). Lo script non blocca:
 * segnala i problemi in console; il controllo vero è in tests/licenze.test.ts.
 */
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { init as avviaControlloLicenze } from 'license-checker-rseidelsohn';

const radice = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const percorsoJson = join(radice, 'src/data/generated/licenses.json');
const percorsoTxt = join(radice, 'public/THIRD_PARTY_LICENSES.txt');
const percorsoChiarimenti = join(radice, 'scripts/licenze-chiarimenti.json');

const leggiJson = (percorso) => JSON.parse(readFileSync(percorso, 'utf-8'));
const pacchettoApp = leggiJson(join(radice, 'package.json'));
const configEccezioni = leggiJson(join(radice, 'scripts/licenze-eccezioni.json'));
const eccezioni = configEccezioni.nonDistribuiti;
const soloDesktop = configEccezioni.distribuitiNelDesktop ?? [];
const dirette = new Set(Object.keys(pacchettoApp.dependencies ?? {}));

function leggiTesto(percorso) {
  if (!percorso || !existsSync(percorso)) return null;
  return readFileSync(percorso, 'utf-8').replace(/\r\n/g, '\n').trim();
}

// Il licenseFile di license-checker può essere un README quando manca il LICENSE: lo si scarta.
function testoLicenza(info) {
  const file = info.licenseFile;
  if (!file || /readme/i.test(file.split(/[\\/]/).pop() ?? '')) return null;
  return leggiTesto(file);
}

function testoNotice(cartella) {
  if (!cartella || !existsSync(cartella)) return null;
  const nome = readdirSync(cartella).find((file) => /^notice(\.(md|txt))?$/i.test(file));
  return nome ? leggiTesto(join(cartella, nome)) : null;
}

function leggiPackageJson(cartella) {
  try {
    return leggiJson(join(cartella, 'package.json'));
  } catch {
    return {};
  }
}

function eccezionePer(nome) {
  return (
    eccezioni.find(
      (e) => e.nomi.includes(nome) || e.prefissi.some((prefisso) => nome.startsWith(prefisso)),
    ) ?? null
  );
}

function separaId(id) {
  const chiocciola = id.lastIndexOf('@');
  return { nome: id.slice(0, chiocciola), versione: id.slice(chiocciola + 1) };
}

function commitGit() {
  try {
    return execFileSync('git', ['rev-parse', '--short', 'HEAD'], {
      cwd: radice,
      encoding: 'utf-8',
    }).trim();
  } catch {
    return null;
  }
}

function autore(info, pkg, licenza) {
  const copyright = licenza
    ?.split('\n')
    .map((riga) => riga.trim())
    .find((riga) => /^copyright\b/i.test(riga) && !/notice/i.test(riga));
  if (copyright) return copyright;
  if (info.publisher) return info.publisher;
  if (typeof pkg.author === 'string') return pkg.author;
  return pkg.author?.name ?? null;
}

const pacchettiGrezzi = await new Promise((risolvi, rifiuta) =>
  avviaControlloLicenze(
    {
      start: radice,
      production: true,
      excludePrivatePackages: true,
      clarificationsFile: percorsoChiarimenti,
    },
    (errore, pacchetti) => (errore ? rifiuta(errore) : risolvi(pacchetti)),
  ),
);

const pacchetti = Object.entries(pacchettiGrezzi).map(([id, info]) => {
  const { nome, versione } = separaId(id);
  const pkg = leggiPackageJson(info.path);
  const licenzaTesto = testoLicenza(info);
  const eccezione = eccezionePer(nome);
  return {
    id,
    nome,
    versione,
    licenza: Array.isArray(info.licenses)
      ? info.licenses.join(' OR ')
      : String(info.licenses ?? ''),
    // Diretta solo la copia installata al primo livello: le copie annidate di altre versioni
    // (es. node_modules/@react-three/drei/node_modules/three-mesh-bvh) sono indirette.
    diretta: dirette.has(nome) && resolve(info.path ?? '') === join(radice, 'node_modules', nome),
    distribuito: eccezione === null,
    eccezione: eccezione?.id ?? null,
    motivoEccezione: eccezione?.motivo ?? null,
    autore: autore(info, pkg, licenzaTesto),
    repository: info.repository ?? null,
    homepage: typeof pkg.homepage === 'string' ? pkg.homepage : null,
    testoLicenza: licenzaTesto,
    testoNotice: testoNotice(info.path),
  };
});

// ── Pacchetti del solo eseguibile per Windows (compito 11.1) ────────────────
// license-checker con `production: true` non vede le devDependencies: Electron si aggiunge a mano,
// perché il suo binario (con Chromium) è dentro il programma installato.

const avvisiDesktop = [];

function voceDesktop(voce, nome) {
  const cartella = join(radice, 'node_modules', nome);
  const pkg = leggiPackageJson(cartella);
  if (!pkg.version) {
    avvisiDesktop.push(`${nome} non è installato: eseguire npm install.`);
    return null;
  }
  const testo = leggiTesto(join(cartella, 'LICENSE'));
  return {
    id: `${nome}@${pkg.version}`,
    nome,
    versione: pkg.version,
    licenza: String(pkg.license ?? ''),
    diretta: false,
    distribuito: true,
    eccezione: voce.id,
    motivoEccezione: voce.motivo,
    autore: autore({}, pkg, testo),
    repository: typeof pkg.repository === 'string' ? pkg.repository : (pkg.repository?.url ?? null),
    homepage: typeof pkg.homepage === 'string' ? pkg.homepage : null,
    testoLicenza: testo,
    testoNotice: null,
  };
}

const decodificaHtml = (testo) =>
  testo
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, '&');

/**
 * Chromium, dentro il binario di Electron. Il testo della sua licenza è la voce «The Chromium
 * Project» di LICENSES.chromium.html (che Electron porta con sé); le altre ~500 voci, cioè le terze
 * parti di Chromium, restano in quel file (5-6 MB), che va distribuito accanto all'eseguibile.
 * La versione di Chromium la dice Electron stesso, avviato come Node.
 */
function voceChromium(voce) {
  const dist = join(radice, 'node_modules/electron/dist');
  const html = leggiTesto(join(dist, 'LICENSES.chromium.html'));
  if (!html) {
    avvisiDesktop.push(
      'Manca node_modules/electron/dist (Electron scarica il binario al primo avvio): ' +
        'eseguire `node node_modules/electron/install.js` e poi di nuovo `npm run licenses`.',
    );
    return null;
  }
  const blocco = html.match(
    /<span class="title">The Chromium Project<\/span>[\s\S]*?<pre>([\s\S]*?)<\/pre>/,
  );
  const terzeParti = (html.match(/class="product"/g) ?? []).length;
  let versione = null;
  try {
    // Il pacchetto `electron`, chiamato da Node, restituisce il percorso del suo eseguibile
    // (electron.exe su Windows, electron su Linux: il workflow di Pages gira su Linux).
    const eseguibile = createRequire(import.meta.url)('electron');
    versione = execFileSync(eseguibile, ['-p', 'process.versions.chrome'], {
      env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' },
      encoding: 'utf-8',
    }).trim();
  } catch {
    avvisiDesktop.push('Non riesco ad avviare Electron per leggere la versione di Chromium.');
  }
  if (!blocco || !versione) return null;
  return {
    id: `chromium@${versione}`,
    nome: 'Chromium',
    versione,
    // Il testo della voce «The Chromium Project» è la licenza BSD a tre clausole.
    licenza: 'BSD-3-Clause',
    diretta: false,
    distribuito: true,
    eccezione: voce.id,
    motivoEccezione: voce.motivo,
    autore: 'The Chromium Authors',
    repository: 'https://source.chromium.org/chromium',
    homepage: 'https://www.chromium.org',
    testoLicenza: decodificaHtml(blocco[1])
      .split('\n')
      .map((r) => r.replace(/^\/\/ ?/, ''))
      .join('\n')
      .trim(),
    testoNotice:
      `Chromium include ${terzeParti} componenti di terze parti: le loro licenze sono nel file ` +
      'LICENSES.chromium.html distribuito accanto a Lampalux.exe nella versione per Windows.',
  };
}

for (const voce of soloDesktop) {
  for (const nome of voce.nomi) {
    const p = voceDesktop(voce, nome);
    if (p) pacchetti.push(p);
    if (nome === 'electron') {
      const chromium = voceChromium(voce);
      if (chromium) pacchetti.push(chromium);
    }
  }
}

pacchetti.sort((a, b) => Number(b.diretta) - Number(a.diretta) || a.id.localeCompare(b.id));

const perLicenza = {};
for (const p of pacchetti) perLicenza[p.licenza] = (perLicenza[p.licenza] ?? 0) + 1;

const testoLicenzaApp = leggiTesto(join(radice, 'LICENSE'));
const dati = {
  generatoIl: new Date().toISOString(),
  strumento: 'license-checker-rseidelsohn',
  app: {
    nome: pacchettoApp.name,
    versione: pacchettoApp.version,
    commit: commitGit(),
    // null = file LICENSE assente: l'utente deve ancora scegliere la licenza dell'app.
    licenza: testoLicenzaApp,
  },
  riepilogo: {
    totale: pacchetti.length,
    dirette: pacchetti.filter((p) => p.diretta).length,
    indirette: pacchetti.filter((p) => !p.diretta).length,
    nonDistribuiti: pacchetti.filter((p) => !p.distribuito).length,
    senzaTestoLicenza: pacchetti.filter((p) => !p.testoLicenza).length,
    perLicenza,
  },
  pacchetti,
};

mkdirSync(dirname(percorsoJson), { recursive: true });
writeFileSync(percorsoJson, `${JSON.stringify(dati, null, 2)}\n`);

// ── THIRD_PARTY_LICENSES.txt ────────────────────────────────────────────────

const riga = '='.repeat(78);
const trattino = '-'.repeat(78);
const blocco = (p) =>
  [
    riga,
    `${p.nome} ${p.versione}`,
    `Licenza: ${p.licenza}`,
    p.autore && `Autore / copyright: ${p.autore}`,
    p.repository && `Repository: ${p.repository}`,
    p.homepage && p.homepage !== p.repository && `Sito: ${p.homepage}`,
    trattino,
    p.testoLicenza ??
      '(Il pacchetto non include il testo della licenza: vale la licenza indicata sopra.)',
    p.testoNotice && `${trattino}\nNOTICE\n${trattino}\n${p.testoNotice}`,
  ]
    .filter(Boolean)
    .join('\n');

const distribuiti = pacchetti.filter((p) => p.distribuito);
const nonDistribuiti = pacchetti.filter((p) => !p.distribuito);
const { texture } = leggiJson(join(radice, 'src/data/texture/catalogo.json'));
// Codice adattato da progetti che non sono pacchetti npm: la loro licenza chiede di riportarne il
// testo. Quello ripreso da pacchetti npm (three.js) è già coperto sopra.
const adattati = leggiJson(join(radice, 'src/data/credits.manual.json'))
  .riferimenti.map((r) => ({
    ...r,
    testo: leggiTesto(join(radice, `scripts/licenze-codice-adattato/${r.id}.txt`)),
  }))
  .filter((r) => r.testo);
const txt = [
  `${pacchettoApp.name} ${pacchettoApp.version} – licenze dei componenti di terze parti`,
  `Generato il ${dati.generatoIl}${dati.app.commit ? ` dal commit ${dati.app.commit}` : ''}.`,
  `Componenti inclusi nell'app: ${distribuiti.length}.`,
  '',
  ...distribuiti.map(blocco),
  ...(nonDistribuiti.length
    ? [
        '',
        riga,
        `Dipendenze installate ma NON incluse nell'app per il browser (${nonDistribuiti.length}).`,
        'Elencate per trasparenza: servono solo a strumenti che girano in Node.',
        '',
        ...nonDistribuiti.map(blocco),
      ]
    : []),
  '',
  riga,
  `Codice adattato da altri progetti (${adattati.length}).`,
  '',
  ...adattati.map((r) =>
    [
      riga,
      r.nome,
      `Licenza: ${r.licenza}`,
      `Autore / copyright: ${r.autore}`,
      `Repository: ${r.url}`,
      r.uso.replaceAll('`', ''),
      // La nota dice file e commit di partenza e cosa è cambiato.
      r.note,
      trattino,
      r.testo,
    ].join('\n'),
  ),
  '',
  riga,
  `Texture a rilievo incluse nell'app (${texture.length}), mappe di altezza ridotte e convertite.`,
  'Licenza: CC0-1.0 (https://creativecommons.org/publicdomain/zero/1.0/).',
  'Grazie a Poly Haven (https://polyhaven.com) e ambientCG (https://ambientcg.com) e ai loro autori.',
  trattino,
  ...texture.map(({ origine: o }) => `${o.nome} – ${o.autore} – ${o.licenza} – ${o.url}`),
  '',
].join('\n');

mkdirSync(dirname(percorsoTxt), { recursive: true });
writeFileSync(percorsoTxt, txt);

// ── Avvisi (non bloccanti) ──────────────────────────────────────────────────

const sospette = pacchetti.filter(
  (p) =>
    p.distribuito && (!p.licenza || /UNKNOWN|UNLICENSED|\*|GPL|CC-BY-(NC|SA)/i.test(p.licenza)),
);
console.log(
  `Licenze: ${pacchetti.length} pacchetti di produzione (${dati.riepilogo.dirette} diretti), ` +
    `${nonDistribuiti.length} non distribuiti per eccezione approvata.`,
);
if (!testoLicenzaApp)
  console.log('Nota: file LICENSE assente, la licenza dell’app è da scegliere.');
for (const avviso of avvisiDesktop) console.warn(`ATTENZIONE: ${avviso}`);
for (const p of sospette)
  console.warn(`ATTENZIONE: ${p.id} ha licenza "${p.licenza}" da controllare.`);
