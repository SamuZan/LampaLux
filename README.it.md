<div align="center">

<img src="public/icone/logo.svg" alt="Logo di Lampalux" width="96" />

# Lampalux

**Disegna una lampada. Accendila prima di stamparla.**

Paralumi da stampare in 3D, con la luce simulata nella tua stanza, di giorno e di notte.

<a href="README.md"><img src="docs/immagini/bandiera-gb.svg" alt="" height="12" /> English</a> &nbsp;|&nbsp; <img src="docs/immagini/bandiera-it.svg" alt="" height="12" /> <b>Italiano</b>

[![Ultima versione](https://img.shields.io/github/v/release/SamuZan/LampaLux?label=release&color=ffd9a3)](https://github.com/SamuZan/LampaLux/releases/latest)
![Licenza: MIT](https://img.shields.io/badge/licenza-MIT-ffd9a3)
![Piattaforme: web e Windows](https://img.shields.io/badge/piattaforma-web%20%7C%20Windows-0b0b0d)
![Interfaccia: italiano e inglese](https://img.shields.io/badge/interfaccia-Italiano%20%7C%20English-55555b)

<a href="https://github.com/SamuZan/LampaLux/releases/latest"><img src="https://img.shields.io/badge/Scarica%20per%20Windows-ffd9a3?style=for-the-badge&logo=windows&logoColor=0b0b0d&labelColor=ffd9a3&color=ffd9a3" alt="Scarica Lampalux per Windows" height="40" /></a>
&nbsp;
<a href="https://samuzan.github.io/LampaLux/"><img src="https://img.shields.io/badge/Provala%20online-ffd9a3?style=for-the-badge&logo=googlechrome&logoColor=0b0b0d&labelColor=ffd9a3&color=ffd9a3" alt="Prova Lampalux online" height="40" /></a>

</div>

<p align="center"><img src="docs/immagini/screenshot/home.png" alt="La pagina iniziale, con una lampada d'esempio accesa in una stanza buia" width="900" /></p>

---

## Cos'è

Lampalux è un'app gratuita per chi vuole progettare la propria lampada senza imparare programmi CAD complessi. Scegli una forma, una lampadina e un filamento; Lampalux ti mostra **che luce farà la lampada** prima di scaldare la stampante: quanto illumina, di che colore, che ombre disegna sulle pareti, se il materiale scalda troppo.

Funziona tutta nel browser: nessun server, nessun account, nessun dato inviato altrove. I progetti restano sul tuo computer (nella memoria del browser o nei file `.json` che esporti).

La storia del progetto è in [How Lampalux came about](docs/HOW_IT_STARTED.md) (in inglese).

## Cosa fa

| Area | Cosa trovi |
|---|---|
| **Wizard in 7 step** | tipo di lampada, forma del paralume, lampadina, materiale e colori, stanza, simulazione di notte e di giorno, export |
| **Esempi pronti** | dieci lampade da cui partire, dal cilindro Voronoi alla stella senza fili, mostrate accese nella pagina iniziale |
| **Disegno e luce** | l'anteprima mostra la lampada come disegno tecnico con le misure, oppure accesa; tema chiaro e scuro |
| **Forme parametriche** | profili, sezioni, pattern, litofania a livelli, filetti e baionette, base e piantana, kit LED circolari e diffusore |
| **Base su misura** | cinque modelli pronti o una base disegnata da te, con controlli che la tengono stampabile; a filo, con una lampadina ricaricabile o con un power bank in un vano sotto la base |
| **Texture a rilievo** | mattoni, legno, pietra, intrecci e motivi geometrici sul fianco della base o dentro il paralume; un editor crea una texture da una tua foto, che resta sul dispositivo |
| **Lampadine e filamenti veri** | un database in cui ogni valore ha una fonte (EPREL, schede dei produttori); puoi aggiungere la tua lampadina |
| **Stanza di notte** | luce attraverso il paralume, ombre sulle pareti (gobo), mappa dell'illuminamento in lux, rendering realistico facoltativo |
| **Stanza di giorno** | posizione del sole per il tuo luogo e la data, cielo CIE, luce dalle finestre |
| **Controlli di sicurezza** | calore vicino alla lampadina rispetto alla temperatura di rammollimento del filamento, stabilità della lampada e spazio da lasciare libero intorno a lampadina, portalampada e cavo |
| **Pronta da stampare** | STL, 3MF multimateriale per gli slicer più diffusi (Bambu Studio, OrcaSlicer, PrusaSlicer), IES/LDT, PNG, guida alla stampa e al montaggio |
| **Scheda riepilogativa** | un foglio A4 da stampare o salvare in PDF: misure, lampadina, luce, pezzi, filamenti con grammi e costo, cose da comprare |
| **Aiuto nell'app** | una guida illustrata ai sette passi e un glossario che spiega i termini tecnici |
| **Extra** | confronto A/B, link del progetto, indicatore circadiano, «ricrea l'ombra», realtà aumentata, video del giorno |
| **Funziona offline** | app installabile; dopo la prima apertura funziona anche senza internet |

La stampante di riferimento è una Bambu Lab A1 con AMS Lite, ma sono supportate anche altre stampanti e altri sistemi multimateriale.

## Immagini

L'interfaccia è in inglese, con il tema chiaro e quello scuro. La lampada è l'esempio «Cilindro Voronoi», tranne nel passo Materiale, che mostra la «Clessidra a onde in due colori».

<table>
  <tr>
    <td width="50%"><img src="docs/immagini/screenshot/forma.png" alt="Forma: il paralume come disegno quotato, con i controlli di stampa" /><br /><sub>Forma: il paralume come disegno quotato, con i controlli di stampa</sub></td>
    <td width="50%"><img src="docs/immagini/screenshot/base.png" alt="Base su misura: trascina i punti per disegnare il fianco" /><br /><sub>Base su misura: trascina i punti per disegnare il fianco</sub></td>
  </tr>
  <tr>
    <td width="50%"><img src="docs/immagini/screenshot/materiale.png" alt="Materiale: la lampada accesa, con i colori dei filamenti" /><br /><sub>Materiale: la lampada accesa, con i colori dei filamenti</sub></td>
    <td width="50%"><img src="docs/immagini/screenshot/stanza-notte.png" alt="Stanza di notte: il paralume disegna il suo motivo sulle pareti" /><br /><sub>Stanza di notte: il paralume disegna il suo motivo sulle pareti</sub></td>
  </tr>
  <tr>
    <td width="50%"><img src="docs/immagini/screenshot/stanza-giorno.png" alt="Stanza di giorno: sole e luce del cielo dalle finestre" /><br /><sub>Stanza di giorno: sole e luce del cielo dalle finestre</sub></td>
    <td width="50%"><img src="docs/immagini/screenshot/mappa-lux.png" alt="Mappa dell'illuminamento in lux, vista dall'alto" /><br /><sub>Mappa dell'illuminamento in lux, vista dall'alto</sub></td>
  </tr>
  <tr>
    <td width="50%"><img src="docs/immagini/screenshot/export.png" alt="Export: 3MF, STL e gli altri file" /><br /><sub>Export: 3MF, STL e gli altri file</sub></td>
    <td width="50%"><img src="docs/immagini/screenshot/scheda.png" alt="Scheda riepilogativa da stampare o salvare in PDF" /><br /><sub>Scheda riepilogativa da stampare o salvare in PDF</sub></td>
  </tr>
</table>

## Requisiti

- **Scheda video con WebGL 2** e driver aggiornati: disegna la scena 3D. Senza, l'app mostra una sagoma piatta al posto del 3D. Il rendering realistico chiede in più le texture float e almeno 4 GB di memoria; se il dispositivo non ce la fa, l'app lo dice.
- **App web**: un browser recente per computer. Si installa come app con Chrome o Edge su PC, o con Chrome su Android; la realtà aumentata chiede un telefono con un browser che supporti WebXR.
- **Programma per Windows**: Windows 10 o 11 a 64 bit (x64), circa 365 MB su disco, nessun permesso di amministratore.
- **Stampante**: qualsiasi stampante che legge STL o 3MF. Lampalux è pensata per una Bambu Lab A1 con AMS Lite (piatto 256 × 256 × 256 mm, ugello 0,4 mm); altre stampanti e sistemi multimateriale si scelgono nell'app.

## Come iniziare

### Programma per Windows

Lampalux esiste anche come programma per Windows 10/11 a 64 bit: installatore per il solo utente corrente, senza permessi di amministratore, oppure versione portatile in `.zip`. Funziona senza internet.

Il programma non è firmato, quindi Windows può mostrare l'avviso «Windows ha protetto il PC»: prima di procedere confronta l'impronta SHA-256 con `SHA256SUMS.txt` preso dalla stessa fonte di cui ti fidi. I progetti stanno in `%APPDATA%\Lampalux` e restano dopo la disinstallazione; quelli dell'app web si portano con **Progetto → Esporta file progetto (.json)** e **Importa file progetto (.json)**.

Guida completa (installazione passo passo, SmartScreen, disinstallazione, firma del codice facoltativa): [docs/WINDOWS.md](docs/WINDOWS.md).

### App web, online

Apri **[https://samuzan.github.io/LampaLux/](https://samuzan.github.io/LampaLux/)**: niente da installare, nessuna iscrizione.

- **Installabile come app**: con Chrome o Edge su PC, o con Chrome su Android, usa il tasto di installazione nella barra degli indirizzi o nel menu del browser (la pagina «Installa l'app» spiega come).
- **Offline dopo la prima visita**: l'app resta nel browser e si apre anche senza internet; quando online c'è una versione nuova mostra «Aggiorna» e aspetta te.
- **I progetti restano in quel browser.** Per portarli in un altro browser, su un altro computer o nel programma per Windows usa **Progetto → Esporta file progetto (.json)** e poi **Importa file progetto (.json)**.
- **Privacy**: l'app non manda dati da nessuna parte. La pagina è servita da GitHub Pages, che come ogni server web registra le visite (indirizzo IP compreso): vedi [GitHub Pages, raccolta dei dati](https://docs.github.com/en/pages/getting-started-with-github-pages/what-is-github-pages#data-collection) e l'[informativa sulla privacy di GitHub](https://docs.github.com/en/site-policy/privacy-policies/github-general-privacy-statement) (in inglese).

La versione online può essere più recente dell'ultima release per Windows: alcune delle funzioni descritte qui possono arrivare nel programma per Windows con la release successiva.

### App web, dal codice sorgente

Serve [Node.js](https://nodejs.org/) 22.12 o successivo.

```powershell
npm install
npm run dev
```

Apri http://localhost:5173. Per provarla dal telefono sulla stessa rete: `npm run dev -- --host`.

## Limiti e precisione

- **I numeri della luce sono stime**, indicativamente ±20–30% senza calibrare il filamento; non sono calcoli illuminotecnici certificati. Calibrare il materiale con un luxmetro sul telefono li avvicina.
- **I dati dei produttori possono cambiare.** Ogni valore di lampadine e filamenti ha la sua fonte e la data del controllo (pagina Fonti dei dati); una lampadina o il colore di un filamento possono essere diversi da quelli che compri.
- **I controlli di calore e stabilità sono indicazioni prudenti**, non certificazioni di sicurezza: le soglie sono scelte dell'app, non prese da una norma. Usa lampadine che scaldano poco (LED) e rispetta i limiti indicati dal produttore della lampadina.
- **I livelli di lux consigliati sono indicativi** e non sostituiscono le norme sull'illuminazione.
- Le semplificazioni note della fisica sono elencate in [docs/fisica.md](docs/fisica.md).

## Per chi sviluppa

<details>
<summary><b>Comandi</b></summary>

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
| `npm run texture -- <cartella>` | riconverte le texture a rilievo di `src/data/texture/` dagli originali scaricati (fuori dal repository) |
| `npm run icone` | rigenera le icone PNG dell'app installabile in `public/icone/` da `logo.svg` |
| `npm run desktop` | avvia il guscio per Windows senza creare il pacchetto |
| `npm run dist:win` | crea installatore e `.zip` per Windows in `release/` (prima, una volta: `node node_modules/electron/install.js`) |

</details>

<details>
<summary><b>Struttura del progetto</b></summary>

```
src/
  app/        wizard, intestazione, galleria di esempi
  steps/      un componente per step (Step1Tipo … Step7Export) e i pannelli dei risultati
  pages/      pagina di inizio, Guida, Installa l'app, Crediti, Fonti dei dati
  ui/         componenti riutilizzabili (Slider, Tooltip, GlossaryTerm, ColorWheel, SourceLink…)
  geometry/   paralume, pattern, attacchi, base e piantana (in Web Worker, con manifold-3d)
  physics/    fotometria, trasmissione, colore, stanza, sole e cielo (funzioni pure, con test)
  render/     scena Three.js, gobo, heatmap, rendering realistico
  confronto/  confronto A/B di due progetti
  import/     lettura di file IES ed EULUMDAT
  export/     STL, ZIP, 3MF, IES, LDT, PNG, scheda riepilogativa
  data/       lampadine, filamenti, stampanti, sistemi multimateriale, fonti, glossario, esempi
  store/      stato Zustand, archivio dei progetti, migrazioni
  i18n/       testi dell'interfaccia (it.json, en.json)
desktop/      guscio per Windows (Electron)
public/       icone dell'app (`icone/`), testo delle licenze (generato)
scripts/      generatori dei crediti, delle fonti, delle icone e dell'immagine d'esempio
docs/         specifica, fisica, database, architettura, fonti dei dati (generato)
tests/        test Vitest
```

L'app è installabile (Chrome/Edge su PC, Chrome su Android) e dopo la prima apertura funziona senza internet: `vite-plugin-pwa` mette in cache tutti i file dell'app (`vite.config.ts`), la registrazione del service worker sta in `src/app/pwa.ts` e lo stato in `src/store/pwa.ts`. Il service worker esiste solo nella build (`npm run build` + `npm run preview`), non in `npm run dev`.

Unità: millimetri per la lampada, metri per la stanza, lumen/lux/candele/kelvin per la luce. I testi dell'interfaccia stanno in `src/i18n/it.json` (riferimento) ed `en.json`; ogni termine tecnico mostrato è nel glossario (`src/data/glossary.it.json`).

</details>

Regole e convenzioni per contribuire: [CONTRIBUTING.it.md](CONTRIBUTING.it.md). Come è fatta l'app dentro: [docs/architettura.md](docs/architettura.md).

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

## Errori e idee

Hai trovato un errore, un dato sbagliato o una lampadina che manca? Apri una [segnalazione (issue) su GitHub](https://github.com/SamuZan/LampaLux/issues): scrivi cosa hai fatto, cosa ti aspettavi e, se puoi, allega il file del progetto (`.json`) o uno screenshot. Lì sono benvenute anche le idee per nuove funzioni.

## Licenza

Lampalux è software libero, distribuito con la **licenza MIT** (file [`LICENSE`](LICENSE)), © 2026 Samuel. Chiunque può usarla, copiarla, modificarla, ridistribuirla e venderla, anche dentro altri programmi, purché mantenga la nota di copyright e il testo della licenza. Il software è fornito «così com'è», senza garanzie.

La licenza MIT vale per il codice di Lampalux. Le parti di altri restano con le loro licenze, elencate nella pagina Crediti e in `THIRD_PARTY_LICENSES.txt`: in particolare le due tabelle CIE in `src/physics/data/` (CC BY-SA 4.0), i font (SIL OFL 1.1) e, nella versione per Windows, Electron e Chromium (`LICENSE.electron.txt`, `LICENSES.chromium.html`; le parti LGPL di Chromium sono descritte in `licenze/LEGGIMI-LGPL.txt`).
