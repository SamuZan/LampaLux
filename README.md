# Lampalux

> **In English:** Lampalux is a free web app (also available as a Windows program) for designing parametric 3D-printable lamps and seeing the light they cast in a room, by day and by night, before you print. It runs entirely in the browser, with no server, and its interface is available in Italian and English. Read [how it started](docs/HOW_IT_STARTED.md). The rest of the documentation is in Italian. Licence: [MIT](LICENSE).

App web per progettare lampade parametriche stampabili in 3D e vedere la luce che producono in una stanza, di giorno e di notte. Funziona tutta nel browser: nessun server, nessun dato inviato altrove (i progetti restano in IndexedDB o nei file `.json` che esporti).

Il wizard ha 7 step: tipo di lampada, forma del paralume, lampadina, materiale e colori, stanza di notte, stanza di giorno, export (STL, 3MF per lo slicer, IES/LDT, PNG, progetto JSON, scheda da stampare).

## Avvio

Serve Node.js 22.12 o successivo.

```powershell
npm install
npm run dev
```

Apri http://localhost:5173. Per provarla dal telefono sulla stessa rete: `npm run dev -- --host`.

| Comando | Cosa fa |
|---|---|
| `npm run dev` | server di sviluppo (rigenera prima i dati dei crediti) |
| `npm run build` | typecheck + build di produzione in `dist/` |
| `npm run preview` | serve la build di `dist/` |
| `npm run typecheck` | controllo dei tipi (app, test, configurazione) |
| `npm test` | test con Vitest |
| `npm run lint` / `npm run format:check` | ESLint / Prettier |
| `npm run licenses` | rigenera i dati della pagina Crediti e `public/THIRD_PARTY_LICENSES.txt` |
| `npm run sources` | rigenera `docs/FONTI_DATI.md` da `src/data/sources.json` |
| `npm run icone` | rigenera le icone PNG dell'app installabile in `public/icone/` da `logo.svg` |

## Lampalux per Windows

La stessa app esiste come programma per Windows 10/11 a 64 bit (guscio Electron, funziona senza internet): installatore per il solo utente corrente, senza permessi di amministratore, oppure versione portatile in `.zip`. Il programma non è firmato, quindi Windows può mostrare l'avviso «Windows ha protetto il PC»: prima di procedere confronta l'impronta SHA-256 con `SHA256SUMS.txt` preso dalla stessa fonte di cui ti fidi. I progetti stanno in `%APPDATA%\Lampalux` e restano dopo la disinstallazione; quelli dell'app web si portano con **Progetto → Esporta file progetto (.json)** e **Importa file progetto (.json)**.

Per ricompilare: `npm ci`, `node node_modules/electron/install.js` (una volta), `npm run dist:win` → `release/`. Per provarlo senza pacchetto: `npm run desktop`.

Guida completa (installazione passo passo, SmartScreen, disinstallazione, firma del codice facoltativa): [docs/WINDOWS.md](docs/WINDOWS.md).

## Struttura

```
src/
  app/        wizard, intestazione, galleria di esempi
  steps/      un componente per step (Step1Tipo … Step7Export) e i pannelli dei risultati
  pages/      Crediti, Fonti dei dati
  ui/         componenti riutilizzabili (Slider, Tooltip, GlossaryTerm, ColorWheel, SourceLink…)
  geometry/   paralume, pattern, attacchi, base e piantana (in Web Worker, con manifold-3d)
  physics/    fotometria, trasmissione, colore, stanza, sole e cielo (funzioni pure, con test)
  render/     scena Three.js, gobo, heatmap, rendering realistico
  import/     lettura di file IES ed EULUMDAT
  export/     STL, ZIP, 3MF, IES, LDT, PNG
  data/       lampadine, filamenti, stampanti, sistemi multimateriale, fonti, glossario, esempi
  store/      stato Zustand, archivio dei progetti, migrazioni
  i18n/       testi dell'interfaccia (it.json)
public/       icone dell'app (`icone/`), testo delle licenze (generato)
scripts/      generatori dei crediti, delle fonti, delle icone e dell'immagine d'esempio
docs/         SPECIFICA, fisica, database, FONTI_DATI (generato)
tests/        test Vitest
```

L'app è installabile (Chrome/Edge su PC, Chrome su Android) e dopo la prima apertura funziona senza internet: `vite-plugin-pwa` mette in cache tutti i file dell'app (`vite.config.ts`), la registrazione del service worker sta in `src/app/pwa.ts` e lo stato in `src/store/pwa.ts`. Il service worker esiste solo nella build (`npm run build` + `npm run preview`), non in `npm run dev`.

Unità: millimetri per la lampada, metri per la stanza, lumen/lux/candele/kelvin per la luce. I testi dell'interfaccia stanno solo in `src/i18n/it.json`; ogni termine tecnico mostrato è nel glossario (`src/data/glossary.it.json`).

## Aggiungere dati

Regola di base: **nessun dato tecnico senza fonte**. Ogni voce ha `sourceIds` (id di `src/data/sources.json`), `verified` (true solo se ogni valore viene da quelle fonti) e `checkedOn` (data del controllo). Dopo aver aggiunto una fonte esegui `npm run sources`, dopo ogni modifica `npm test`: i test controllano schema, fonti esistenti e coerenza. Dettagli in [docs/database.md](docs/database.md).

### Lampadine (`src/data/bulbs/<produttore>.json`)
1. Trova il numero EPREL (confezione o etichetta energetica) e leggi la scheda su eprel.ec.europa.eu; se serve, anche la pagina del produttore.
2. Registra le fonti in `sources.json` (es. `eprel-<numero>`) ed esegui `npm run sources`.
3. Aggiungi la voce nel file del produttore: id, brand, model, code, base, technology, watt, lumen, control, cctK o cctRangeK, cri, beamAngleDeg, sizeMm, maxTempC, sourceIds, verified, checkedOn. Valori non dichiarati: `null` con una `note`.

Chi usa l'app può anche aggiungere una propria lampadina dallo step 3 (resta nel progetto, mai verificata).

### Filamenti (`src/data/filaments/<marca>.json`)
1. Cerca scheda tecnica (Tg, densità), tabella dei colori (HEX) e, se pubblicato, il TD del produttore.
2. Registra ogni documento in `sources.json` (categoria `filamenti`) ed esegui `npm run sources`.
3. Aggiungi la voce nel file della marca (creandolo se serve): id, brand, line, type, colorName, hex, td, alphaPerMm, tgC, densityGcm3, sourceIds, verified, checkedOn.

### Stampanti (`src/data/stampante.json`)
1. Leggi volume di stampa e ugello di serie sulla pagina ufficiale.
2. Registra la fonte in `sources.json` (categoria `componenti_stampa`) ed esegui `npm run sources`.
3. Aggiungi la voce: `id` (minuscole e trattini), `marca`, `modello`, `volumeMm` {x, y, z}, `ugelloMm` (null se non dichiarato), sourceIds, verified, checkedOn.

Ogni stampante può sempre usare il cambio colore manuale a quota; se ha un sistema multimateriale, aggiungi il suo id anche a quel sistema (sotto).

### Sistemi multimateriale (`src/data/multimateriale.json`)
Lampalux non è legata a un solo sistema: supporta il cambio filamento a ugello singolo, il cambio utensile, il doppio ugello e il cambio colore manuale a quota (pausa) per le stampanti a un filamento.
1. Leggi sulla pagina ufficiale quanti filamenti gestisce (anche con più unità collegate) e con quali stampanti funziona.
2. Registra le fonti in `sources.json` ed esegui `npm run sources`.
3. Aggiungi la voce in `sistemi`: `id`, `marca`, `nome`, `tipo` (`cambio_filamento` | `cambio_utensile` | `doppio_ugello` | `manuale_a_quota`), `numeroMassimoFilamenti`, `stampantiCompatibili` (id di `stampante.json`), `slicerConsigliato`, `famiglia3mf` (`bambu_orca` | `prusaslicer` | `3mf_standard`), sourceIds, verified, checkedOn.

Il primo sistema compatibile dell'elenco è il predefinito per quella stampante. La famiglia 3MF decide come l'export scrive volumi, colori e cambi a quota (vedi [src/export/3mf/famiglie.ts](src/export/3mf/famiglie.ts)).

## Dipendenze, crediti e fonti

- Licenze ammesse per le dipendenze: MIT, BSD, ISC, Apache-2.0, MPL-2.0, CC0, Unlicense, BlueOak-1.0.0 (font: SIL OFL). Dopo ogni nuova dipendenza esegui `npm run licenses`: i test falliscono se compare una licenza non ammessa.
- **Eccezione LGPL (versione per Windows)**: Chromium, dentro Electron, contiene FFmpeg (`ffmpeg.dll`, LGPL v2.1+) e alcune parti di WebKit/Blink (LGPL 2/2.1). Electron non si usa senza, e la LGPL ne permette l'uso in un programma MIT: eccezione decisa il 2026-12-21. Il pacchetto porta `licenze/LEGGIMI-LGPL.txt` con versioni e link ai sorgenti; `npm run dist:win` si ferma se quel file non nomina le versioni di Electron e Chromium installate.
- La pagina **Crediti** elenca ogni libreria distribuita e i progetti consultati solo come riferimento; la pagina **Fonti dei dati** elenca ogni fonte di `sources.json`.
- I programmi con licenza AGPL/GPL (Bambu Studio, OrcaSlicer, PrusaSlicer…) sono stati letti solo come documentazione del formato 3MF: nessun codice copiato.

## Contribuire

Regole e convenzioni: [CONTRIBUTING.md](CONTRIBUTING.md). Come è fatta l'app dentro: [docs/architettura.md](docs/architettura.md). Come è nata e come è stata sviluppata (in inglese): [docs/HOW_IT_STARTED.md](docs/HOW_IT_STARTED.md).

## Licenza

Lampalux è software libero, distribuito con la **licenza MIT** (file [`LICENSE`](LICENSE)), © 2026 Samuel. Chiunque può usarla, copiarla, modificarla, ridistribuirla e venderla, anche dentro altri programmi, purché mantenga la nota di copyright e il testo della licenza. Il software è fornito «così com'è», senza garanzie.

La licenza MIT vale per il codice di Lampalux. Le parti di altri restano con le loro licenze, elencate nella pagina Crediti e in `THIRD_PARTY_LICENSES.txt`: in particolare le due tabelle CIE in `src/physics/data/` (CC BY-SA 4.0), i font (SIL OFL 1.1) e, nella versione per Windows, Electron e Chromium (`LICENSE.electron.txt`, `LICENSES.chromium.html`; le parti LGPL di Chromium sono descritte in `licenze/LEGGIMI-LGPL.txt`).
