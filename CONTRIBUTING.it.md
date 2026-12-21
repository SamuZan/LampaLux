<a href="CONTRIBUTING.md"><img src="docs/immagini/bandiera-gb.svg" alt="" height="12" /> English</a> &nbsp;|&nbsp; <img src="docs/immagini/bandiera-it.svg" alt="" height="12" /> <b>Italiano</b>

# Contribuire a Lampalux

Grazie dell'interesse. Lampalux è un'app per maker non esperti: ogni numero che mostra deve avere una fonte, ogni termine tecnico una spiegazione, e l'app deve funzionare tutta nel browser, senza server. Le regole qui sotto servono a tenerla così.

Avvio, comandi e struttura delle cartelle sono nel [README](README.it.md). Come è fatta l'app dentro: [docs/architettura.md](docs/architettura.md).

## Prima di ogni modifica

- `npm run typecheck`, `npm test`, `npm run lint` e `npm run format:check` devono passare. Non si disattivano né si cancellano test per farli passare.
- Modifiche piccole e su un argomento solo; messaggi di commit brevi, in italiano.
- Se una modifica si vede nel browser, provala a 375 px e a 1280 px, con il tema chiaro e quello scuro.

## Dati tecnici: mai senza fonte

- Nessun dato tecnico inventato: lumen, CCT, CRI, TD, Tg, densità, codici prodotto, URL. Senza una fonte la voce non si aggiunge.
- Ogni voce dei database (`src/data/bulbs/`, `src/data/filaments/`, `src/data/presets/`, `src/physics/data/`) ha `sourceIds` che puntano a `src/data/sources.json`, più `verified` e `checkedOn`. `verified: true` richiede una fonte primaria (scheda tecnica o documentazione del produttore, tabella ufficiale). Schemi e campi: [docs/database.md](docs/database.md).
- Le costanti fisiche (`src/physics/constants.ts`) e i valori nel codice di `src/physics/` citano la loro fonte con `sourceId:`.
- **Nuova fonte**: una voce in `src/data/sources.json`, poi `npm run sources` (rigenera [docs/FONTI_DATI.md](docs/FONTI_DATI.md)). Il test delle fonti controlla che ogni id esista e che il documento sia aggiornato.
- Le scelte di progetto (soglie, margini, valori prudenti) non sono dati tecnici: vanno scritte come tali nel codice e motivate nella documentazione.

## Parti critiche

`src/physics/` (fotometria, trasmissione, colore, stanza) e `src/render/shaders/` (GLSL) sono il cuore dei risultati. Si toccano solo se la modifica lo richiede davvero, con test e con la spiegazione in [docs/fisica.md](docs/fisica.md). Le funzioni di fisica sono pure, senza React né Three.js, e hanno sempre un test.

## Convenzioni

- **Unità interne**: millimetri per la geometria della lampada (suffisso `Mm`), metri per la stanza (`M`), gradi (`Deg`), kelvin (`K`); lumen, lux e candele per la luce. Le conversioni avvengono solo ai confini: interfaccia ed export.
- **Testi**: nessun testo dell'interfaccia scritto nei componenti. Vanno in `src/i18n/it.json`, che è il riferimento, e poi in tutte le altre lingue (`en.json`, …) con le stesse chiavi, gli stessi segnaposto `{nome}` e gli stessi termini `[[id]]` (lo controlla `tests/lingue.test.ts`).
- **Termini tecnici**: ogni termine mostrato deve esistere nel glossario (`src/data/glossary.it.json` e le altre lingue) ed essere avvolto in `<GlossaryTerm id="…">`, oppure scritto `[[id|parola]]` nei testi mostrati con `<TestoConTermini>`.
- **Dati con fonte nell'interfaccia**: accanto hanno `<SourceLink id="…">`.
- **Parametri**: ognuno ha etichetta, valore predefinito, minimo, massimo, passo, unità e chiave del tooltip.
- **Geometria pesante**: sempre nel Web Worker (`src/geometry/worker.ts`), mai nel thread principale.
- **Componenti React**: funzionali, props tipizzate, niente `any`.
- **Stampante di riferimento**: Bambu Lab A1 con AMS Lite (piatto 256 × 256 × 256 mm, ugello 0,4 mm). È la predefinita dei progetti nuovi e dei test; le misure di stampa (costole, linguette, spessori) partono dall'ugello da 0,4 mm.
- **Accessibilità**: ruoli e nomi accessibili sui controlli, contrasti WCAG AA, «riduci movimento» rispettato.

## Dipendenze e licenze

Lampalux è distribuita con la licenza [MIT](LICENSE). Tutto ciò che entra nell'app deve essere compatibile.

- **Licenze ammesse** per le dipendenze: MIT, BSD, ISC, Apache-2.0, MPL-2.0, CC0, Unlicense, BlueOak-1.0.0; per i font SIL OFL.
- **Non ammesse** (salvo eccezione discussa e documentata): GPL, LGPL, AGPL, CC-BY-NC, CC-BY-SA, licenze sconosciute.
- **Eccezioni già approvate**:
  - `sharp` (LGPL nei binari di libvips): installato ma non distribuito;
  - Electron/Chromium nella versione per Windows: alcune parti di Chromium sono LGPL (FFmpeg in `ffmpeg.dll`, parti di WebKit/Blink); il pacchetto porta `licenze/LEGGIMI-LGPL.txt` con versioni e sorgenti;
  - due tabelle CIE (`src/physics/data/cie-d65.json`, `cie-s026-melanopica.json`) sotto CC BY-SA 4.0, in file separati.
- Dopo aver aggiunto, tolto o aggiornato una dipendenza: `npm run licenses`. I test falliscono se compare una licenza non ammessa.
- **Codice copiato o adattato** da altri progetti: commento in testa al file con URL, licenza, autore e versione o commit, e una voce in `src/data/credits.manual.json`. Valgono le stesse licenze ammesse: **niente codice GPL o AGPL** (per esempio da Bambu Studio, OrcaSlicer, PrusaSlicer o Kromacut, che sono stati solo letti come riferimento).

## Documentazione

| File | Contenuto |
|---|---|
| [docs/HOW_IT_STARTED.md](docs/HOW_IT_STARTED.md) | Come è nata e come è stata sviluppata (in inglese) |
| [docs/SPECIFICA.md](docs/SPECIFICA.md) | Cosa deve fare l'app |
| [docs/architettura.md](docs/architettura.md) | Stato, salvataggio, componenti, geometria, rendering, confronto, versione per Windows |
| [docs/fisica.md](docs/fisica.md) | Modelli fisici e approssimazioni |
| [docs/database.md](docs/database.md) | Schemi dei dati tecnici |
| [docs/formati-3mf.md](docs/formati-3mf.md) | File 3MF per i diversi slicer |
| [docs/FONTI_DATI.md](docs/FONTI_DATI.md) | Elenco delle fonti (generato) |
| [docs/WINDOWS.md](docs/WINDOWS.md) | Versione per Windows: installare e ricompilare |
