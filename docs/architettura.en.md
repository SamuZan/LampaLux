<img src="immagini/bandiera-gb.svg" alt="" height="12" /> <b>English</b> &nbsp;|&nbsp; <a href="architettura.md"><img src="immagini/bandiera-it.svg" alt="" height="12" /> Italiano</a>

# Lampalux architecture

How the app is built inside: state and saving, interface components, geometry generator, simulation, rendering, comparison, Windows version. The contribution rules are in [CONTRIBUTING.md](../CONTRIBUTING.md), the physics in [fisica.en.md](fisica.en.md), the data in [database.en.md](database.en.md), the 3MF format in [formati-3mf.en.md](formati-3mf.en.md).

The code (identifiers, file names, comments) and the interface texts in `it.json` are in Italian; this document gives them as written and explains them in English.

## Contents
- [State schema](#state-schema)
- [Basic components](#basic-components)
- [Credits and sources: infrastructure](#credits-and-sources-infrastructure)
- [Visual system "Night and drawing"](#visual-system-night-and-drawing)
- [Geometry generator](#geometry-generator)
- [Lithophane layer editor](#lithophane-layer-editor)
- [Room: state and actions](#room-state-and-actions)
- [Lamp stability](#lamp-stability)
- [Realistic rendering](#realistic-rendering)
- [A/B comparison](#ab-comparison)
- [Installable and offline app](#installable-and-offline-app)
- [Online web app](#online-web-app)
- [Windows version](#windows-version)

## State schema

Source of truth: `src/store/schema.ts` (zod). TypeScript types are derived with `z.infer`, and the same schema validates projects read from IndexedDB and from imported files. **Every new field goes there, in the defaults (`src/store/predefiniti.ts`) and in this table.**

### Organisation
| File | Role |
|---|---|
| `src/store/schema.ts` | zod schema of `Progetto` (project), `VERSIONE_SCHEMA`, lists of allowed values (`PROFILI`, `ATTACCHI`, …) |
| `src/store/predefiniti.ts` | `creaProgettoPredefinito(nome)`: initial values of a new project |
| `src/store/progetto.ts` | Zustand store `useApp`: project + interface state + actions; `ID_STEP` |
| `src/store/fileProgetto.ts` | Validation, migrations, `.json` export/import |
| `src/store/archivio.ts` | IndexedDB (idb-keyval): save, load, list, delete |
| `src/app/ProtezioneApp.tsx` | Last line of defence: if the interface fails it shows a message with Reload, Start over and Download the project. The schema maxima stop a file with huge sizes from freezing the browser |
| `src/store/texturePersonali.ts` | "Mine" textures: collection in IndexedDB (save, rename, delete) and its state |
| `src/store/autosalvataggio.ts` | Automatic save after an 800 ms pause |
| `src/store/azioniProgetto.ts` | Interface operations: new, open, delete, export, import, restore at start-up |

### `useApp` store
- `progetto: Progetto` – the saved data (see below).
- `stepCorrente: number` – index in `ID_STEP` (`tipo`, `forma`, `lampadina`, `materiale`, `stanza`, `simulazione`, `export`). Interface state: **not** saved in the project. `src/store/passoRicordato.ts` remembers it in `sessionStorage` while the tab stays open: reloading the page returns to the same step of the same project.
- `statoSalvataggio: 'nuovo' | 'modificato' | 'in_corso' | 'salvato' | 'errore'` – a `nuovo` (new) project isn't saved until it is modified.
- Actions: `vaiAStep(i)`, `avanti()`, `indietro()` (limited to 0–6), `aggiornaSezione(sezione, modifiche)`, `rinomina(nome)`, `apriProgetto(p, stato)`, `nuovoProgetto()`, `impostaStatoSalvataggio(s)`. Every change updates `meta.modificatoIl` and sets the state to `modificato`.
- `aggiornaSezione` does a **shallow** merge: nested objects must be passed whole, e.g. `aggiornaSezione('lampada', { base: { ...lampada.base, diametroMm: 200 } })`.
- In the steps, read only the slice you need, e.g. `useApp((s) => s.progetto.paralume)`, to avoid useless re-renders.

### `Progetto`
Units: suffix `Mm` = millimetres (lamp), `M` = metres (room), `Deg` = degrees, `K` = kelvin; 0–1 fractions have no suffix.

| Path | Type | Default | Notes |
|---|---|---|---|
| `versioneSchema` | `8` | 8 | See "Migrations" (7 → 8: `lampada.base.modo: standard`, default custom base, wired `lampada.alimentazione`; 4 → 5: `meta.variante: null`; 5 → 6: `paralume.pattern.ombra: null`; 6 → 7: no data to change, it only makes older apps refuse `texture` layers) |
| `meta.id` | string | UUID | Key in IndexedDB; new at every import |
| `meta.nome` | string 1–120 | "Nuovo progetto" | |
| `meta.creatoIl`, `meta.modificatoIl` | ISO 8601 | now | |
| `meta.variante` | `{ di: id of project A }` \| null | null | Version 5: project created with "Duplicate as variant B". Informational only: the id may no longer exist (A deleted, project from a file or link). "Keep B" sets it back to null |
| **Step 1** `lampada.tipo` | `terra \| piantana \| tavolo \| sospensione` | `terra` | Floor, floor lamp on a stand, table, pendant |
| `lampada.base` | `{ forma: rotonda\|quadrata, diametroMm, altezzaMm, zavorra: nessuna\|cavita_sabbia }` | round, 180, 20, none | For floor lamps on a stand and table lamps; ballast: none or sand cavity |
| `lampada.base.texture` | `{ sorgente, profonditaMm, ripetizioneMm, ruotata, invertita }`; `sorgente` = `nessuna` \| `motivo { id, parametri }` \| `catalogo { id }` \| `immagine { nome, immagineDataUrl }` | none, 0.8, 20, no, no | Task 13.2: relief on the side of base and plinth. Zod `.default()` (`TEXTURE_BASE_PREDEFINITA`), no migration. Limits in `LIMITI_TEXTURE` (src/geometry/texture/rilievo.ts); the link only drops the user's own image |
| `lampada.base.modo` | `standard \| personalizzata` | `standard` | Version 8 (task 14.1): ready-made or custom base. `forma` only applies to `standard`; diameter, height, ballast and texture to both. Switching mode doesn't delete the other mode's data |
| `lampada.base.personalizzata.pianta` | `{ tipo, parametri, proporzione, rotazioneDeg }`; `tipo` = one of `SEZIONI` or `segue_paralume` | circle, –, 1, 0 | Plan. `diametroMm` is the largest dimension; `proporzione` 0.5–1 squashes the plan. `segue_paralume` (follows the shade) only applies to the floor lamp: elsewhere it becomes a circle (`piantaEffettiva`) without changing the saved choice |
| `lampada.base.personalizzata.fianco` | `{ punti: { h, r }[], raccordo: curva \| spigolo }` | straight, curve | Side profile, smooth or with edges. `h` 0 = on the floor, 1 = top; `r` relative to the largest dimension. Unordered or missing points: `puntiFianco` |
| `lampada.base.personalizzata.uscitaCavoDeg` | degrees | 0 | Cable exit, counter-clockwise from above; 0 = +x, as in the standard base |
| `lampada.alimentazione` | `{ tipo: filo }` \| `{ tipo: lampadina_ricaricabile }` \| `{ tipo: power_bank, misureMm: { l, w, h }, massaG, energia }` | wired | Version 8: wired, rechargeable bulb or power bank. `energia` = rated output capacity printed on the power bank, in **mAh at 5 V** (not that of the 3.7 V cells); null = not declared |
| `lampada.powerBank` | `{ misureMm, massaG, energia }` \| null | null | Last power bank used (14.4d), restored when going back to that supply. `.default(null)`, no migration |
| `lampada.piantana` | `{ altezzaSteloMm, diametroSteloMm, stelo: segmenti_filetto\|segmenti_baionetta\|tubo_commerciale }` | 1200, 20, segmenti_filetto | Stem: threaded segments, bayonet segments, commercial tube |
| `lampada.sospensione.lunghezzaCavoMm` | number > 0 | 800 | Cable length |
| **Step 2** `paralume.altezzaMm`, `paralume.diametroMm` | numbers > 0 | 220, 160 | Maximum outer diameter of the shade |
| `paralume.profilo` | `{ tipo: cilindro\|cono\|sfera\|botte\|clessidra\|spline, parametri: Record<string, number>, puntiControllo: {r, h}[] }` | cilindro, {}, [] | Cylinder, cone, sphere, barrel, hourglass, free curve. `r` relative to the radius, `h` 0–1 from the base |
| `paralume.sezione` | `{ tipo: cerchio\|poligono\|stella\|superellisse, parametri }` | cerchio | Circle, polygon, star, superellipse |
| `paralume.modificatori[]` | `{ id, tipo: torsione\|onde_verticali\|onde_orizzontali\|nervature\|sfaccettature\|rumore, attivo, parametri }` | [] | Twist, vertical waves, horizontal waves, ribs, facets, noise. Applied in order |
| `paralume.pattern` | `{ tipo: nessuno\|griglia\|esagoni\|voronoi\|spirale\|immagine, parametri, densitaBasso, densitaAlto, immagineDataUrl, ombra }` | nessuno, 0.5, 0.5, null, null | Hole pattern: none, grid, hexagons, Voronoi, spiral, image |
| `paralume.pattern.ombra` | `{ parete, centroM: { u, v }, larghezzaM, soglia, immagineDataUrl, costolaMinimaMm, ponti, larghezzaPontiMm }` \| null | null | Version 6: "recreate the shadow". `u` from the left seen from inside, `v` from the floor; the target image is another embedded image (the link removes it like the others). Limits in `PARAMETRI_OMBRA` and `LIMITI_LARGHEZZA_M` (src/geometry/ombraInversa.ts) |
| `paralume.parete` | `{ modalita: spessore\|vase_mode, spessoreMm, rilievo: { attivo, profonditaMm, livelli } }` (layers: see "Layered lithophane", from version 3) | spessore, 1.6 | Wall: thickness or vase mode. 1.6 mm = 4 lines of 0.4 mm |
| `paralume.attacco` | `{ tipo: E27\|E14\|GU10\|G9\|LED_STRIP\|MODULO_LED, passacavo, aerazione, distanzaMinimaMm }` | E27, yes, yes, 30 | Holder: cable passage, ventilation, minimum distance. `luce: 'basso'\|'alto'\|null` (flat LED kits only; null = towards the inside of the shade), with a default: no migration |
| `paralume.diffusore` | `{ attivo, diametroMm, altezzaMm, spessoreMm, chiusura: aperto\|disco\|cupola, giocoMm, incastro: pressione\|baionetta, dentino, filamentoId \| null }` | off, 120, 150, 0.8, aperto, 0.3, pressione, yes, null | Inner diffuser: open, disc or dome closure; press-fit or bayonet; snap tooth. zod `.default()` (`DIFFUSORE_PREDEFINITO`), no migration. `altezzaMm` = total height from the edge in the guide. Interface limits in `PARAMETRI_DIFFUSORE` (src/geometry/diffusore.ts) |
| **Step 3** `lampadina.bulbId` | string \| null | null | Id in the database |
| `lampadina.acceso`, `lampadina.intensita` | boolean, 0–1 | yes, 1 | On, intensity |
| `lampadina.cctK` | number \| null | null | null = CCT declared by the bulb |
| `lampadina.colore` | `{ h: 0–360, s: 0–1, v: 0–1 }` | 30, 0, 1 | For RGB |
| `lampadina.bianco` | 0–1 | 0 | White channel, RGBW/RGBCCT |
| `lampadina.preset` | `lettura\|relax\|cena\|notte` \| null | null | Reading, relax, dinner, night |
| **Step 4** `materiale.filamentId` | string \| null | null | Id in the database |
| `materiale.zone[]` | `{ id, filamentId, da: 0–1, a: 0–1 }` | [] | AMS colour bands from the bottom |
| `materiale.stampa` | `{ altezzaStratoMm, pareti: integer ≥ 1 }` | 0.2, 2 | Layer height, walls |
| `materiale.personalizzati[]` | `MaterialePersonale` (src/data/materialePersonale.ts) | [] | Calibrated materials; `.default([])`, no migration. `filamentId` can point to one of these (`personale-…`) |
| **Step 5** `stanza.preset` | `camera\|soggiorno\|studio\|corridoio` \| null | null | Bedroom, living room, study, corridor |
| `stanza.larghezzaM`, `profonditaM`, `altezzaM` | numbers > 0 | 4, 4, 2.7 | Width, depth, height |
| `stanza.superfici.{pareti,soffitto,pavimento}` | `{ colore: #rrggbb, riflettanza: 0–1, presetId: string \| null }` | preset `pittura-bianca` (0.8) / `pittura-bianca` (0.8) / `legno-chiaro` (0.35) | Walls, ceiling, floor. Presets with a source in `src/data/presets/riflettanze.json`; `presetId: null` = values typed by hand |
| `stanza.aperture[]` | `{ id, tipo: finestra\|porta, parete: frontale\|destra\|posteriore\|sinistra, posizioneM, larghezzaM, altezzaM, altezzaDalPavimentoM, vetro: nessuno\|singolo\|doppio\|triplo, oscurante: { tipo: nessuno\|tenda\|tapparella, apertura: 0–1 }, aperta }` | [] | Windows and doors; glazing none/single/double/triple; shading none/curtain/roller shutter. `posizioneM` from the left edge seen from inside; `aperta` (open) only for doors |
| `stanza.arredi[]` | `{ id, tipo: tavolo\|scrivania\|divano\|letto\|blocco, xM, yM, rotazioneDeg, larghezzaM, profonditaM, altezzaM }` | [] | Furniture: table, desk, sofa, bed, block. x, y = centre, from the front-left corner |
| `stanza.lampada` | `{ xM, yM, zM, rotazioneDeg }` | 2, 2, 0, 0 | Lamp position |
| `stanza.geo` | `{ citta, latitudine \| null, longitudine \| null, orientamentoNordDeg: 0–360 }` | '', null, null, 0 | City, latitude, longitude, orientation |
| **Step 6** `simulazione.modalita` | `notte\|giorno` | notte | Night, day |
| `simulazione.data`, `simulazione.minutiDelGiorno` | `YYYY-MM-DD`, 0–1439 | today, 1260 (21:00) | Local time |
| `simulazione.cielo`, `rendering`, `heatmap` | `sereno\|coperto`, `veloce\|realistica`, boolean | sereno, veloce, no | Clear/overcast sky, fast/realistic view |
| `simulazione.altezzaPianoLavoroM` | number ≥ 0 | 0.75 | Work plane height |
| `simulazione.costi` | `{ oreUsoGiorno: 0–24, prezzoEnergiaEuroKwh \| null, prezzoFilamentoEuroKg \| null }` | 4, null, null | No invented prices: the user enters them |
| **Step 7** `export` | `{ dividiInParti, impostazioniBambuStudio }` | yes, yes | Split into parts, Bambu Studio settings |
| `export.stampante` | `{ id, personalizzata: { volumeMm, ugelloMm } }` | `bambu-a1` | Printer. Version 2 |
| `export.sistemaMultimateriale` | id from `src/data/multimateriale.json` | printer default (A1 → `bambu-ams-lite`) | Version 4; when the printer changes it stays if compatible, otherwise the default returns (`multimaterialeDopoCambioStampante`) |
| `export.slicer` | `bambu_orca\|prusaslicer\|3mf_standard` | system family (A1 → `bambu_orca`) | Version 4 |

### Saving
- **IndexedDB** (idb-keyval; two databases because idb-keyval uses a single object store per database): `lampalux-progetti/progetti` (key `meta.id`, value `Progetto`) and `lampalux-impostazioni/kv` (`ultimoProgettoId`).
- **Personal textures** (13.4): separate database `lampalux-texture/texture` (key `id`, value `{ id, nome, immagineDataUrl, creataIl }`), 30 at most. Every change is a single transaction; invalid entries are skipped without deleting them. The project always holds a **copy** of the image, without an id: the collection entry is recognised because the image is identical. That is why every image first goes through the worker (`elaboraTexture` with `RICETTA_NEUTRA`), which turns it to grey at 512 px.
- At start-up the last project reopens; if there is none, a new one starts, which isn't saved until it is modified. Changes save themselves after an 800 ms pause and when the tab is hidden or closed. Before opening, creating or importing another project, pending changes are saved.
- **`.json` file**: `{ "formato": "lampalux-progetto", "esportatoIl": "<ISO>", "progetto": { … } }`, name `<project-name>.lampalux.json`. On import the project is validated, gets a new id (it never overwrites an existing project), is saved and opened. Errors: `json_non_valido`, `formato_sconosciuto`, `versione_futura`, `dati_non_validi` (messages in `it.json` → `progetto.errori`; zod details go to the console).
- Images (pattern, relief) are saved as data URLs inside the project: if they get heavy, consider a separate object store.

### Project link
- **Format**: `<app address>#progetto=1.<data>`. `1` = link format version; `<data>` = `{ "formato": "lampalux-progetto", "tolti": [{ "cosa", "quanti" }], "progetto": { … } }` compressed with `CompressionStream('deflate-raw')` and in base64url without `=`. Pure functions in `src/app/linkProgetto.ts`: `creaLink(progetto, indirizzoApp)`, `leggiLink(hash)`, `eLinkProgetto(hash)`.
- **What goes in**: everything except images (always removed, including the user's own textures on base and shade; motifs and catalogue textures are just an id and stay). If the link exceeds the limit, these are removed in order: the IES/EULUMDAT distributions of custom bulbs (`fotometria: null`, the declared data stays), then calibrated materials (replaced by their `filamentoBaseId`; without a base filament `materiale.filamentId` becomes null, the zones keep the id and the app treats it as an unknown filament). An imported STL model is not removed: with it the link almost never fits the limit and the `.json` is suggested.
- **`LUNGHEZZA_MASSIMA_LINK` = 8,000 characters (whole address)**. A design choice, not a documented limit: browsers accept much longer addresses, but messaging apps, mail programs and link previews cut long addresses or don't make them clickable, and a cut link doesn't open (`link_danneggiato`). Measured on 2026-12-13: new project 1,457 characters, the 6 gallery examples 1,560–1,732 (the lithophane without the photo): the limit leaves about 5× margin for a normal project, while a project with dense IES files or an imported model moves to the `.json` file.
- **On reading**: data over `LUNGHEZZA_MASSIMA_DATI_LETTI` (4 × 8,000 characters, to accept links from future versions with a higher limit) is rejected without decompressing; streaming decompression stops beyond `DIMENSIONE_MASSIMA_DECOMPRESSA` = 5 MB (a project without images weighs a few kB). Then `progettoDaDatiFile` (in `fileProgetto.ts`, also used by `progettoDaJson`): same migration, validation and new id as files. Errors: `link_danneggiato` (invalid base64url, compressed data, UTF-8 or JSON, too large, non-numeric link version), `formato_sconosciuto`, `versione_futura` (also for a link format > 1), `dati_non_validi` (texts in `it.json` → `progetto.link.ricevuto.errori`).
- **On opening** (`src/store/linkRicevuto.ts`, called by `App.tsx` at start-up and on every `hashchange`): the hash is removed at once with `history.replaceState` (reloading offers nothing again), then `FinestraLinkRicevuto` shows name, lamp type, what is missing, "Open as new project" (`salvaEApriProgetto`, then `#progetto`) and "Ignore". After the link the address is that of the home page, even if the link arrives with the wizard open.
- **Sending**: Project menu → "Copy project link" → `FinestraLinkProgetto` (mounted only while open): it prepares the link on opening, so on click `navigator.share` still has the user gesture. System share only if `navigator.share` exists and the pointer is `coarse` (smartphone, tablet); otherwise `navigator.clipboard.writeText`; if the clipboard is denied, the message asks to copy from the field (which gets selected). Result in a `role="status"` `aria-live="polite"`.
- `salvaEApriProgetto` is used by the gallery, the home page, file import and links.

### Migrations
When the schema changes incompatibly: increment `VERSIONE_SCHEMA` (the `z.literal` updates itself), add an `n → n+1` step in `migra()` of `fileProgetto.ts`, add a test with a project of the previous version. Projects of a version later than the app's are rejected with `versione_futura`.


## Basic components

Live examples: `npm run dev`, then http://localhost:5173/#esempi-ui (`src/pages/EsempiUI.tsx`, development only). Styles in `src/ui/ui.css`.

| Component | Use | Notes |
|---|---|---|
| `Slider` | `<Slider etichetta etichettaTesto valore min max passo unita aiuto predefinito onCambia onCambiaFine />` | Slider + number field (accepts a decimal comma), value always clamped and snapped to the step. `onCambia` on every movement (fast preview), `onCambiaFine` on release, from the keyboard or when confirming the field (high-quality regeneration). `predefinito` shows "Reset". `etichetta` may contain a `<GlossaryTerm>`; `etichettaTesto` is the plain-text version for tooltips and screen readers |
| `Tooltip` | `<Tooltip argomento="Spessore">Help text</Tooltip>` | (?) icon: opens on mouse hover or focus, a click/tap pins it; Esc or a tap elsewhere closes it. Stays inside the screen (`posizione.ts`) |
| `GlossaryTerm` | `<GlossaryTerm id="lumen">lumen</GlossaryTerm>` | Opens the panel on the entry. Without children it shows the glossary `termine`. Missing id → plain text + console warning; a test checks that every `id="…"` written in src exists |
| `Warning` | `<Warning livello="attenzione" \| "problema" titolo="…">text</Warning>` | Yellow = caution (`role="status"`), red = problem (`role="alert"`); the level is also written in words |
| `PannelloGlossario` | mounted once in `App` | Side panel (from the bottom on smartphones), doesn't block the page. Entry with definition, example and "See also", or a list with search. Also opens from the "Glossary" button in the header. State in `src/store/glossario.ts` (`useGlossario`) |

**Glossary** (`src/data/glossary.it.json`, validated by `src/data/glossario.ts`): `{ "voci": [{ "id": "kebab-case", "termine", "categoria", "definizione" (max 3 sentences), "esempio", "correlati": [id…] }] }`. `categoria` is one of the themes in `CATEGORIE_GLOSSARIO` (light, colour, bulbs, materials, printing, room, simulation; labels in `it.json` → `glossario.categorie`): the panel shows the list grouped by theme, alphabetical within each theme, also while searching.

**Terms inside it.json texts**: write `[[id|word]]` (or `[[id]]` to show the glossary term) and show the text with `<TestoConTermini testo={…} />` (`src/ui/TestoConTermini.tsx`, parser in `src/ui/termini.ts`). A test checks that every id exists in the glossary. Step headers use `src/steps/IntestazioneStep.tsx` (title + one-line `breve`; `introduzione`, the full text, opens from the "?"; from `it.json` → `step.<id>`). Next to each section title is its current value ("Dimensions  ⌀ 150 × 200 mm"): `riassunto` prop of `src/ui/Richiudibile.tsx`, texts computed in `src/steps/riassunti.ts`. Only essential sections, and those with a problem, start open.

## Credits and sources: infrastructure

### Why license-checker-rseidelsohn and not rollup-plugin-license
- **It sees the production dependencies, which is what the specification asks for** (also the test "every production dependency appears in licenses.json"). rollup-plugin-license only sees the modules that end up in the bundle: the list would change with every import.
- **It works before `dev`**: rollup-plugin-license only runs inside `vite build`, so `predev` would have no data.
- **Compatibility**: rollup-plugin-license declares Rollup 1–4 as a peer, while Vite 8 uses Rolldown. license-checker reads `node_modules` with `@npmcli/arborist`, independent of the bundler.
- **Corrections with a checksum**: `--clarificationsFile` lets you fix the licence of packages that only declare it in the LICENSE file (suncalc, webgl-constants) with the SHA-256 of the text. If the text changes, the script stops.
- Drawback: it also lists dependencies installed but not distributed (like sharp). This is handled with `scripts/licenze-eccezioni.json`, and the real bundle is checked in reviews.
- Tool licence: BSD-3-Clause, development dependency.

### Files
| File | Role |
|---|---|
| `scripts/genera-licenze.mjs` | `npm run licenses`, also run by `predev` and `prebuild`. Writes `src/data/generated/licenses.json` and `public/THIRD_PARTY_LICENSES.txt` (both ignored by git) |
| `scripts/licenze-chiarimenti.json` | Licences declared only in the LICENSE file, with checksum (license-checker format) |
| `scripts/licenze-eccezioni.json` | Packages approved by the author because they are not distributed (today only sharp) |
| `src/data/credits.manual.json` + `src/data/crediti.ts` | Tools, reference projects, fonts and icons, with a zod schema |
| `src/data/texture/catalogo.json` + `src/data/texture.ts` | Only place with author and licence (CC0-1.0 only) of the relief textures: read by the Credits page and by `genera-licenze.mjs`, which adds them at the end of `THIRD_PARTY_LICENSES.txt` |
| `scripts/genera-texture.mjs` | `npm run texture -- <folder of the originals>`: 16-bit 1K height maps → 8-bit grey WebP, 512 px, without the broad height differences and with stretched contrast. Same originals, same files. Uses `sharp`, already installed and not distributed |
| `scripts/licenze-codice-adattato/<id>.txt` | Licence text of code adapted from projects that aren't npm packages (today Texgrove and img2texture, MIT); `<id>` is that of the entry in credits.manual.json. `genera-licenze.mjs` copies it to `THIRD_PARTY_LICENSES.txt` with the entry's note (source file and commit) |
| `src/data/sources.json` + `src/data/fonti.ts` | Source registry, zod schema and pure checks (`controllaFonti`, `raccogliVoci`, `raccogliVociDaCodice`), reusable by the Sources page |
| `scripts/genera-fonti-md.mjs` | `npm run sources`: generates `docs/FONTI_DATI.md` (versioned), with the count of entries using each source |
| `tsconfig.test.json` | Tests use `node:fs` to read `package-lock.json`: Node types apply only to `tests/`, not to `src/` |

### `licenses.json`
`{ generatoIl, strumento, app: { nome, versione, commit, licenza (LICENSE text or null) }, riepilogo: { totale, dirette, indirette, nonDistribuiti, senzaTestoLicenza, perLicenza }, pacchetti: [{ id, nome, versione, licenza, diretta, distribuito, eccezione, autore, repository, homepage, testoLicenza, testoNotice }] }`. Direct dependencies first, then alphabetical.

### `sources.json`
As in the specification (`id, titolo, editore, url, tipo, consultatoIl, licenzaOTermini, datiUsati, affidabilita, note`), plus **`categoria`** (`lampadine | filamenti | fisica_colore | sole_cielo | stanza_luce | misure_utente`), used by the Sources page for grouping.

### What the tests check
- `tests/licenze.test.ts`:
  - every installed production dependency, read from `package-lock.json`, appears in `licenses.json`;
  - no missing, `UNKNOWN`, `UNLICENSED` or guessed (`*`) licence;
  - no forbidden licence (GPL, LGPL, AGPL, CC-BY-NC, CC-BY-SA) outside the approved exceptions. `OR` and `AND` expressions are evaluated;
  - exceptions don't cover direct dependencies;
  - `THIRD_PARTY_LICENSES.txt` mentions every distributed package;
  - `credits.manual.json` follows the schema.
- `tests/fonti.test.ts`:
  - registry schema (valid http/https URL, real date, required fields);
  - every `sourceIds` in the databases (`bulbs`, `filaments`, `presets`, `physics/data`) and every `sourceId:` in the code of `src/physics` exists;
  - `verified: true` requires a primary source (`scheda_tecnica_produttore`, `documentazione_produttore`, `tabella_ufficiale`);
  - no `consultatoIl` in the future;
  - unused sources are only a warning;
  - `docs/FONTI_DATI.md` is up to date.
- `npm test` doesn't regenerate the files: if a test asks for `npm run licenses` or `npm run sources`, the data is stale.


## Visual system "Night and drawing"

Chosen by the user on 2026-12-31 in place of "the room in the evening" (amber and violet): a lamp starts as a drawing and ends as light.

- **Colours** (`src/app/app.css`): paper `#ecece9` and ink `#17171a` by day, warm black `#0b0b0d` and ivory `#f3f1ed` by night. No tint in the interface, except success, warning and danger. The only colour is that of the light, in the preview and in the showcase.
- **Shapes** (`src/app/notteEDisegno.css`): 1 px lines, sharp corners, sliders like marks on a ruler, short choices underlined, solid main button.
- **Typefaces**: Marcellus (a single weight) for headings and the wordmark, Atkinson Hyperlegible Next for text and controls. Bricolage Grotesque remains only among the lithophane fonts.
- **Lamp preview**: a line drawing with dimensions until it is switched on (`src/render/DisegnoLinee.tsx`, rules in `vistaDisegno.ts`), then the lit view, always in the dark. Under the lines there is light shading taken from the normals, stronger where the surface departs from what surrounds it: this shows wavy shapes and textures.
- **Lit shade** (`src/render/luceParete.ts`, `MaterialeParalume.tsx`): stronger glow near the bulb and, with a relief, where the wall is thin. Thickness is read from the mesh, transmission from `bilancioPareteDiffusa` relative to the thinnest point; it is a display scale, not lux.
- **Glow**: `--alone` takes the colour of the chosen bulb (`aloneLampadina` in `src/render/luceLampadina.ts`).
- **Light on the parts** (`src/render/MaterialeBase.tsx`, `luceBase.ts`): outside the room view the shade casts the bulb's shadow, and base, plinth and stem receive the light of the glowing wall through an analytic view factor (`vistaParete`). `creaGeometriaParte` computes normals that keep edges above 40° sharp: with the mesh's averaged normals the light bled past the edges along the triangles. In the room the gobo applies.
- **Suitable bulbs** (`src/steps/lampadineAdatte.ts`): once the shape is ready, step 3 starts from the bulbs with the right socket and power supply that leave the minimum distance, brightest first; if there are none it shows the three that leave the most space. It uses the same measurement as the preview (`misuraSpazio`).
- **Space to keep clear** (`src/geometry/spazioLibero.ts`, `src/render/VolumeLibero.tsx`): the size of the source plus the minimum distance of step 2, green if clear and red if the wall or the diffuser is closer. It sits on camera layer 1, which `DisegnoLinee` draws after the lines. Space already taken is grey: lamp holder, cable (with 50 mm outside the base, to show which side it comes out) and power bank. With the M10×1 fitting, for E27 and E14 the lamp holder has the size of a typical model (`corpo` in `src/data/attacchi.json`) and the bulb cap goes inside it; if it is longer than the room it has, the note says how far it moves the bulb from the middle, and turns red if the bulb no longer fits in the shade. Preview, simulation, shadows, lux and stability use the same position (`quotaSorgenteMm` and `spostamentoLampadinaMm` in `src/geometry/attacco.ts`): in the middle if it fits, otherwise where the holder puts it. With the screw ring, and for GU10 and G9, only the place is shown (from the crossbar to the bulb, as wide as the hub). The distance is worked out on whole triangles (subdividing and discarding the far pieces), also for STL models (`DatiParalume.modello`), ignoring whatever lies beyond the fitting.
- Motion is turned off by the operating system's "reduce motion".

**Guide** (`#guida`, `src/pages/Guida.tsx`): the full texts of which the home page shows the short version. Index with `#guida/<part>` addresses; images in `src/pages/immagini/`, captured from the program.

**Home page** (`#`, `src/pages/Inizio.tsx` + `inizio.css`; the wizard is at `#progetto`):
- Always a night-time showcase (even with the light theme), with a real 3D example (`src/render/VetrinaLampada.tsx`): same geometry as the preview workers, without touching the store; the lamp rotates slowly, appears as a line drawing with dimensions, switches on after 2.6 s ("Switch on the lamp / Back to the drawing" leave the choice to the viewer) and casts the shadows of its holes on floor and wall. Fog and light intensity adapt to the lamp size.
- The second line of the title ("Switch it on before you print it.") lights up together with the lamp. With "reduce motion" there is no rotation or gradual switch-on; off-screen the scene stops drawing; without WebGL 2 the SVG silhouette remains.
- A strip of silhouettes to change example, "Start from this example", "Your projects" (the four most recent, then "Show all"; open, delete, download a copy of those that can't be opened, open a .json file), the same room in three images from the program (`src/pages/immagini/`: night, day, lux), the seven steps in sequence.
- If WebGL is missing, or fails after start-up (a graphics card that doesn't initialise), the showcase shows the example's silhouette instead of 3D (`Protezione3D` with `onErrore`).

## Geometry generator

### Pipeline
`src/geometry/pipeline.ts` → `generaParalume(wasm, parametriParalume, qualita, registri, immagini)`:

| # | Phase | Where | Works on |
|---|---|---|---|
| 1 | Profile | `profili/` | relative radius along the height |
| 2 | Section | `sezioni/` | horizontal shape in a circle of radius 1 |
| 3 | Modifiers | `modificatori/` | deform the rings of the outer surface, in order |
| 4 | Thickness | `spessore.ts` + `mesh.ts` | inner surface and closure into a manifold solid |
| 5 | Pattern (holes) | `pattern/` + `fori.ts` | boolean subtraction on the solid |
| 6 | Holder | `attacco.ts` | boolean union on the solid |

- **Order compared with the specification** (profile → section → modifiers → pattern → thickness → holder): thickness comes **before** the pattern. A hole must go through the whole wall, so it is subtracted from a solid that already has its thickness.
- **Conventions:** millimetres, z axis up (as in STL files), base at z = 0, shade axis on the z axis. The Three.js scene converts to metres with y up (`src/render/geometriaScena.ts`).
- **Sampling:** a grid of rings (bottom to top) × segments (counter-clockwise seen from above). With a linear profile and no modifiers 2 rings are enough, and exact; otherwise one ring every `passoVerticaleMm`. Quality (`QUALITA`): "anteprima" (preview) = 64 segments and 4 mm; "stampa" (print) = 256 segments and 1 mm.
- **Thickness:** a number, or a function (ring, point) → mm for the relief. Each point moves inwards horizontally **along its own radius** (towards the axis), by `thickness / cos(φ)`, where φ is the angle between the wall normal and the radial direction. So:
  - the thickness perpendicular to the wall is the requested one;
  - the edges stay flat (the bottom edge sits on the plate);
  - the inner points keep their angular order, so the inner ring doesn't knot near corners.
  - Earlier the offset was along the normal, and with 256 points per turn it failed near the recesses of stars.
  - Beyond 4 times the thickness the offset is limited, with the `spessore_limitato` warning.
  - If the wall flips or self-intersects the error is `parete_troppo_spessa`.
- **Overlapping rings:** after section and modifiers each ring must go around the axis exactly once, with increasing angles (`giraUnaVolta` in `superficie.ts`), otherwise the error is `forma_autointersecante`. The topological check of the mesh is not enough: a ring that turns several times still gives a closed mesh, but with interpenetrating walls.
- **Adapted points per turn** (`puntiPerGiro`): at least 12 for each wave or rib of the modifiers (`ondePerGiro`) and a multiple of the number of corners of the section (`spigoli`), so corners fall exactly on a point. The maximum is 1024. Without this, with 64 points the preview lost the crests of the ribs and differed from the STL by about 8% in volume.
- **Checks:** independent topological check (`verificaVarieta`: each edge traversed once per direction, genus from the Euler characteristic), then `Manifold.status()`. Volume and surface area come from manifold-3d.
- **Warnings and errors:**
  - types or phases not implemented produce a **warning** and the base shape is used (cylinder, circle, no modifier, no hole), so the preview always works;
  - **errors** (invalid dimensions, wall too thick, non-manifold mesh) block;
  - texts in `it.json` → `geometria.avvisi` and `geometria.errori`.

### Web Worker
- `worker.ts` receives `{ id, parametri, qualita }`, loads manifold-3d only once (`caricaManifold.ts`, with the `.wasm` URL provided by Vite) and sends back the mesh by transferring the buffers, without copying them.
- `cliente.ts`: if requests arrive while the worker is busy, only the last one is kept, and the others end with `superata` (superseded). There are two workers, "anteprima" and "export", so a change doesn't cancel an export in progress.
- `src/render/useGeometriaParalume.ts` connects the preview: it shows the last valid geometry and an error box above the preview if the shape is invalid.
- `generaParalume` receives the WASM module as an argument: in tests it runs in Node with the real manifold-3d `Module()`.

### STL export
`src/export/stl.ts`:
- `meshInStlBinario(mesh, descrizione)` produces the binary STL: ASCII header that doesn't start with "solid", computed normals, millimetres, z up.
- `scaricaStl` downloads it.
- The Project menu has "Export the shade for printing (.stl)", at "stampa" quality. Exports with explanations are in step 7.

### How to add a profile
1. Create `src/geometry/profili/<id>.ts` and export a `DefinizioneProfilo`:
   - `id` equal to one of `PROFILI` in `src/store/schema.ts`;
   - `parametri`: list of `DefinizioneParametro` (key, default, min, max, step, unit);
   - `lineare`: `true` only if the radius varies in a straight line; otherwise the pipeline uses more rings;
   - `raggio(h, valori)`: `h` goes from 0 (base) to 1 (top edge); returns the radius relative to the maximum radius, between 0 and 1, with the maximum equal to 1.
2. Add a line in `src/geometry/profili/index.ts`.
3. In `it.json`: the name in `geometria.profili.<id>`, and for each parameter `geometria.parametri.<key>.etichetta` and `.aiuto`. The test `geometria-cliente.test.ts` checks they exist.
4. Tests in `tests/geometria.test.ts`: compare the volume with the expected one and check the mesh is manifold (`verificaVarieta(r).manifold`).
   - For a curved profile the volume is compared with a tolerance, because it depends on the vertical step.
   - Use `parametri.ts → risolviParametri` for the values: it already clamps to min/max.

### How to add a section
- **Careful:** a section only needs to return n points to give a closed mesh, but that doesn't mean the shape is right. The test must check the shape: area, number of points, maximum radius 1, `giraUnaVolta`. See `tests/geometria-forme.test.ts`.
- For shapes with corners use `campionaPoligonoPolare` (`sezioni/polare.ts`), together with `spigoli(valori)`.
1. Create `src/geometry/sezioni/<id>.ts` with a `DefinizioneSezione`. `punti(n, valori)` must return **exactly n points**:
   - counter-clockwise seen from above;
   - centred on the origin, with the farthest at distance 1;
   - point i at angle 2πi/n, so the rings connect to each other.
   - If the shape has corners (polygon, star), resample it so the corners fall on grid points.
   - Watch out for very concave shapes: with a large thickness the inner surface can cross itself. The `parete_troppo_spessa` check catches it only if a side flips, so add a test with the maximum allowed thickness.
2. Add a line in `src/geometry/sezioni/index.ts`, then texts and tests as for profiles.

### How to add a modifier
- **Careful:** the effect must depend on the height `h` when needed (e.g. twist) and must be continuous around the turn: with a whole number of waves, the wave closes without a step.
- Use the point index (`i / n`) for the angle, not `atan2`: it is already in the 0–2π range and follows the shape.
- To move a point outwards use `spostaRadialmente` (`modificatori/raggio.ts`), which prevents negative radii.
- Declare `ondePerGiro(valori)` if the modifier creates waves or ribs around the turn.
- Default values must produce a visible effect: with all parameters at 0 the modifier, once activated, does nothing.
1. Create `src/geometry/modificatori/<id>.ts` with a `DefinizioneModificatore`. `applica(anello, h, valori, contesto)` receives the n points of a ring at normalised height `h` (with `contesto.altezzaMm` and `contesto.raggioMm`) and returns **n points, same z, same order**. Examples:
   - twist: rotates the ring by an angle that grows with h;
   - horizontal waves: changes the radius as a function of h.
2. Add a line in `src/geometry/modificatori/index.ts`, then texts and tests.
   - An active modifier makes the surface sampled with one ring every `passoVerticaleMm`.
   - The test "modifiers plug into the pipeline" shows how to try one with a custom registry (`generaParalume(wasm, p, qualita, { ...REGISTRI, modificatori: { … } })`).

### Free-curve profile
- `profili/spline.ts`: the radius passes through `paralume.profilo.puntiControllo` (`{ h: 0–1, r: 0–1 }`) with a **monotone** cubic Hermite interpolation (Fritsch–Carlson): it is smooth, passes through the points and between two points never goes beyond their values, so it doesn't exceed the diameter or go below zero. Radius limited to [`RAGGIO_MINIMO` = 0.05; 1]. With fewer than 2 points `PUNTI_SPLINE_PREDEFINITI` is used.
- For this `DefinizioneProfilo.raggio` receives a third argument, the control points (the other profiles ignore it).
- Interface: `src/ui/EditorCurva.tsx` (props `punti`, `altezzaMm`, `raggioMm`, `onCambia`, `onCambiaFine`), rules in `src/ui/puntiCurva.ts`: the first point stays at h = 0 and the last at h = 1, a point doesn't jump over its neighbours (minimum distance 0.02), at most `MASSIMO_PUNTI` = 12. Dragging with mouse and finger (pointer capture, `touch-action: none`), double click on an empty space to add a point, keyboard: arrows (Shift = large step) and Delete to remove. Add, Delete, Reset buttons. Live example in `#esempi-ui`. Mounted in step 2 when `profilo.tipo === 'spline'`.

### Hole patterns
- `pattern/<id>.ts` exports a `DefinizionePattern`. `disponi(contesto, valori)` returns the holes as `{ u, h, contorno }`:
  - `u` 0–1 around the turn, with the same measure as the ring's point index: holes also follow the twist;
  - `h` normalised height of the centre;
  - `contorno` in mm in the wall plane (x to the right seen from outside, y up), **convex and counter-clockwise**.
- `contesto` gives `altezzaMm`, `perimetroMm(h)` (measured on the outer surface), `densita(h)` (linear between `densitaBasso` and `densitaAlto`) and `immagine`.
- **Density** = open-area fraction of each cell: the hole side is `(cell − rib) · √density` (`comune.ts → dimensioneForo`). Holes smaller than `FORO_MINIMO_MM` (3 lines of 0.4 mm) are skipped. Density 0 → no hole (warning `nessun_foro`).
- Common parameters: `costolaMm` (material between holes, minimum 2 lines = 0.8 mm) and `margineMm` (solid bands at the bottom and top). Per pattern: `griglia` and `esagoni` (`passoMm`), `voronoi` (`celle`, `seme`), `spirale` (`bracci`, `giri`, `passoMm`), `immagine` (`passoMm`, `ripetizioni`).
- **Printability:** round holes are "teardrop" shaped (point up at 45°). Hexagons have their point up, but the two upper sides are at 60° from vertical: beyond the 45° limit, so the check reports `sbalzi_piccoli` (small overhangs; in practice they are small bridges, usually printable in PLA). Voronoi cells have sides in every direction: the almost horizontal sides at the top are small bridges, assessed by the printability checks.
- **Voronoi:** random seeds with a repeatable seed (mulberry32), 2 steps of Lloyd relaxation, cells computed on the unrolled wall (as wide as the average perimeter) which wraps around on itself. Each boundary is moved half a rib towards its own seed, so the rib is exact.
- **Image:** honeycomb halftone, the hole is larger where the image is light (more light passes). The image fills the band between the margins and goes around `ripetizioni` times. Without an image: warning `immagine_mancante` and no holes.
- `fori.ts → solidoFori`: each hole becomes a prism that **follows the wall**. Each point of the outline (sides divided every 2 mm) and of the caps (concentric rings every 2 mm) is brought onto the outer surface (bilinear interpolation of the grid) and extended along the horizontal normal, from 1 mm outside to 1 mm beyond the inner surface. With a flat cap, a large hole on a curved wall left an island of material in the middle. The prisms are joined with `Manifold.union` and subtracted in one go.
- Tests check that the solid stays manifold and that the **genus is 1 + number of holes**: each hole is a through hole, none merges with another and none leaves islands. The volume removed is the hole area times the thickness, within 3%.
- Times measured in Node (sphere + superellipse + twist, 300–900 holes): 0.14–0.5 s in preview, 0.6–1.2 s at print quality.
- **How to add a pattern:**
  1. new file in `pattern/` with a `DefinizionePattern` (if it needs the image, `richiedeImmagine: true`);
  2. a line in `pattern/index.ts`;
  3. the name in `it.json → geometria.pattern.<id>`, label and help of each parameter in `geometria.parametri` (checked by `geometria-cliente.test.ts`);
  4. the tests in `geometria-fori.test.ts` try every pattern in the registry on their own (margins, density 0, variable density, genus): add only the specific ones.

### Variable thickness: relief / lithophane
- **The single image has been replaced by layers** ("Layered lithophane" section below): the pipeline always receives a single grey map, composed in the worker.
- With `parete.rilievo.attivo` and an image, the thickness at each point is `spessoreMm + profonditaMm · (1 − grey)`: where the image is dark the wall is thicker and lets less light through. The outer surface stays smooth, the relief is inside. The image goes once around the shade, seen from outside it isn't mirrored and its top edge is at the top.
- The relief needs more points: `ImpostazioniQualita.passoRilievoMm` (preview 2 mm, print 0.8 mm), at most 1024 points per ring. At print quality the default shade has about 700,000 triangles (STL of about 35 MB) and is generated in under 1 s.
- It combines with holes. Without an image: warning `immagine_mancante` and uniform thickness.

### Images (pattern and relief)
- In the project they stay as data URLs (`pattern.immagineDataUrl`, `immagineDataUrl` of the relief's image layers). The **worker** decodes them into a `MappaGrigi` (`decodificaImmagine.ts`: `createImageBitmap` + `OffscreenCanvas`, reduced to 512 px per side, remembering the last 14 used: pattern + 12 layers + base texture). The pipeline only receives numbers (`generaParalume(…, immagini)`), so the tests run in Node with synthetic maps.
- Grey = average of the three channels (the expected images are already greyscale); transparent parts count as white. An unreadable image doesn't block the shape: warning `immagine_non_leggibile`.
- On upload it is worth reducing the image (e.g. 512 px) before saving it in the project, so as not to weigh down IndexedDB and the messages to the worker.

### Relief textures (base and plinth)
For the shade see the `texture` layer in "Layered lithophane": same sources and catalogue, different geometry.
- **Convention**: 1 = sticks out, 0 = smooth, transparent = 0 (the opposite of the shade relief). `u` left to right seen from outside, `v` top to bottom, one repeat = 1 both ways.
- `sorgente.ts → risolviTexture` (in the worker) turns the saved choice into `{ campiona, aspetto, dettaglio }`; what can't be found or read gives a smooth side and `texture_non_disponibile`.
- `texture/editor/` (13.5a): from an image to a repeatable texture, pure functions on `MappaGrigi`. `applicaRicetta(mappa, ricetta)` in a fixed order: rotation, crop, even light, repetition, blur, levels, inversion, steps. Repetition comes **before** the tones: blending the edges after the steps would create in-between heights. `ripetibile.ts` is adapted from img2texture (MIT). `punteggioGiunta`: jump between opposite edges divided by the one between neighbouring rows, threshold 2 measured on the catalogue. In the worker: job `texture`, `clienteGeometria('texture').elaboraTexture(…)`. The recipe isn't saved in the project.
- `src/steps/SceltaTexture.tsx` (13.6): catalogue, "Mine" (personal textures), own image, repeat, rotation and inversion. The same component serves the base and the shade: it gets the source and an `applica` function (false = not possible). Entries and recommended sizes are in `vociTexture.ts`, names in `src/ui/nomiTexture.ts`.
- `src/steps/SezioneTexture.tsx` (step 1) uses `SceltaTexture` and adds the depth; it only writes `lampada.base`. Actual sizes come from `useEsitoGeometria → datiSupporto.texture`. The grid is in `memo`: sliders don't redraw it.
- `src/steps/EditorTexture.tsx` (13.5b): "Create a texture from an image" window, in a chunk of its own. It keeps the recipe in its own state; project and collection only change with "Save and use" (`textureProgetto.ts → applicaESalva`), which also resets `ruotata` and `invertita`: the lamp shows what the preview shows. "Edit" replaces the entry in the collection. Crop gestures are in `src/ui/riquadroRitaglio.ts`, the 3×3 preview with grazing light in `src/ui/anteprimaTexture.ts`, the estimate of details narrower than the nozzle in `texture/editor/dettagli.ts` (morphological opening and closing, 10% threshold measured on the catalogue).
- A modal window covers the glossary panel: with `data-ospita-glossario` on the `<dialog>` the panel opens inside it.
- `rilievo.ts → estrudiConTexture` builds the outer solid instead of `extrude(contour, height)`; cavities, cable channel, seats and joints are subtracted afterwards. Without a texture it isn't called and the mesh is unchanged.
  - **Own mesh**, not `extrude` + `warpBatch`: manifold-3d keeps collinear points but reorders vertices and rounds coordinates (about 1e-9), so finding each contour point again would be fragile.
  - Original contour vertices are kept, so rim and footprint don't change. Whole number of repeats around; actual sizes in `RisultatoSupporto.texture`.
  - **Re-entrant corners**: the relief is at most 0.8 × the radius of the largest circle touching the side from outside at that point, so the surface can't cross itself.
  - **Cable exit** (`uscitaCavo`, review R13): points of the side inside the opening stay smooth. Where the side is oblique (the tip of a star) relief starting there would stick out past the edge and, once the material below is removed, leave a loose sliver. `tests/texture-catalogo-geometria.test.ts` tries the whole catalogue and every motif on round, square and star shapes.
  - **Overhangs**: going up in print direction, the relief grows at most as much as the height (45°).
  - **Weight** (`PASSO_TEXTURE` in pipeline.ts): 1.75 mm step in preview, 0.5 mm for print, finer if the pattern needs it (images: detail assumed to be 1/60 of the width); caps of 80,000 and 900,000 triangles. `texture_poco_definita` always uses the print step.
  - **Times** with a base or plinth of about 360 mm, 80 mm high: preview 90–165 ms, print 0.9–1.6 s.

### Vase mode
- `mesh.ts → chiudiPieno`: outer surface closed by a flat bottom and top (fans from the centre on the axis), i.e. a solid of genus 0. The slicer prints only the spiral outline; for an open shade 0 bottom and top layers are needed (explained in step 7).
- Thickness isn't controlled: the slicer's line width decides it. Holes and relief need a real wall and are ignored, with the warnings `pattern_ignorato_vase_mode` and `rilievo_ignorato_vase_mode`.

### Lamp holder
- `attacco.ts → solidoAttacco` builds a flat **spider** (thickness `spessoreCrocieraMm`) at the bottom edge (`posizione: 'basso'`) or top edge (`'alto'`, for pendants: it is printed upside down). The spider is cut at mid-wall (solid filling the surface at half thickness), so it bonds to the shade without coming out on the outside. Then it is joined to the solid after the holes.
  - **Ventilation on:** hub + `razze` arms (air passes between the arms). **Off:** solid disc.
  - **Fixing** (author's choice: both available): `raccordo` = hole for the M10×1 threaded nipple (all bulb holders); `ghiera` = hole for the threaded sleeve clamped by the ring nut (E27 40×2.5, E14 and G9 28×2, IEC 60399). GU10 has no ring nut: warning `fissaggio_non_disponibile` and the nipple is used.
  - Hole diameter = nominal thread diameter (from `src/data/attacchi.json`, with sources) + `giocoMm` (parameter, default 0.4 mm = one line).
  - **LED strip:** on the spider a column (`diametroColonnaMm`, `altezzaColonnaMm`, limited to the shade height) with `strisce` vertical grooves 1 mm deep, `larghezzaStrisciaMm` + clearance wide (8/10/12 mm, common widths from a source). With the cable passage the column is hollow (`diametroPassacavoMm`).
- **Fit check:** if fewer than 3 lines remain between the hole (or column) and the inner wall, over the whole occupied height, the holder isn't generated: warning `attacco_non_entra`. In vase mode: warning `attacco_ignorato_vase_mode`.
- **Schema:** `paralume.attacco` has the fields `integrato` (false = shade only), `fissaggio`, `posizione`, `parametri`, all with zod `.default()`: projects saved earlier stay valid without migration (test included). Parameters with limits and texts: `PARAMETRI_ATTACCO`, `parametriAttacco(tipo)`.
- **Data and sources:** `src/data/attacchi.json` (validated by `src/data/attacchi.ts`) with `sourceIds`, `verified`, `checkedOn` for every dimension; source category `componenti_stampa`. E14 with ring nut is `verified: false`: the 28×2 thread is read on a G9 cap and linked to the E14 through the scope of IEC 60399, not read on an E14 data sheet.
- `solidoDaMesh` lives in `solido.ts`, so the holder can use it too.
- **Interface:** shows the parameters of `parametriAttacco(tipo)`, the choice of fixing (only if the holder has a ring nut) and sets `posizione: 'alto'` when the lamp type is "sospensione" (pendant).
- **Genus in tests:** tube = 1; each arm adds 1; solid disc with hole = 1; hollow LED column on a solid disc = 1, solid = 0.

#### Insert for the flat LED kit (`MODULO_LED`)
- **Separate part** (author's decision of 2026-12-14): a plate with the disc on one side and the driver housing on the other, joined to the wall, would always have a bridge as wide as the disc. So:
  - **shade**: instead of the spider a **support ring** (same code: `pianoCrociera`/`solidoAttacco`, arms with ventilation, solid disc without) with a hole of radius = disc pocket; the hub reaches the insert radius;
  - **`inserto_modulo`** (part of the support worker, `src/geometry/attaccoModulo.ts`): rests against the ring from the inner side, held with the M10×1 nipple (cable hole in the centre, `DIAMETRO_TUBETTO_MM` from attacchi.json) or glued. It is always printed with its back on the plate: `capovolta` = light downwards.
  - **`coperchio_driver`** (external driver only): a cup printed with its bottom on the plate, inside `l × w × h` of the driver + clearance, glued to the back of the insert; cable exit hole in the bottom, towards the cable passage.
- **Insert**: plate (`spessoreInsertoMm`) + pocket of radius `d/2 + clearance` (clearance = `giocoMm`, default one line) `discoMm.spessore` deep, wall `pareteTascaMm` (min 3 lines). Fixing from `modulo.fissaggio`: **screws** = through holes on the `interasseMm` circle, optional countersink on the back (45° cone), one arm per screw; **magnets** = seat for the steel plate on the disc face (`diametroPiastrinaMm`, `spessorePiastrinaMm`: data sheets don't declare them, so they are parameters; the plate thickens if needed); **clips** = three tabs at the top of the pocket, undercut at 45° through the disc edge; **adhesive** = solid surface, no slots. `null` data from the data sheet → parameters (`numeroViti`, `interasseVitiMm` kept inside the pocket, `diametroViteMm`). `parametriAttacco('MODULO_LED', modulo)` shows only the parameters needed.
- **Ventilation**: slots between the arms behind the disc, never under the footprint of the driver housing (it stays closed) nor around the screws.
- **Light**: `attacco.luce` (null = towards the inside of the shade). The insert touches the ring with the face on that side; the housing is on the back.
- **Checks**: `modulo_mancante` (no kit chosen: no ring or insert), `attacco_non_entra` (insert + clearance wider than the shade at the occupied height), `aerazione_stretta` (less than `spazioAriaMm` between insert and wall; the ring is made anyway), `vano_driver_non_entra` (housing wider than the pocket), `coperchio_sporge` (with the light towards the inside the driver cover sticks out of the shade), vase mode and imported model: no insert.
- **Genus in tests**: cable hole 1 + one per slot + one per screw; cover 1.

#### Diffuser and circular guide
- `src/geometry/diffusore.ts`: dimensions (`misureDiffusore`), guide check (`pianoGuida`, called by `pianoCrociera`, field `guida`), solids (`solidoGuida`, `solidoDiffusore`), print warnings and distance from the source. Coordinates "from the plate": z = 0 on the face of the spider that rests on the plate, towards the inside of the shade (with the holder at the top the guide is flipped in `solidoAttacco`).
- **Guide** (part of the shade, joined to the spider / kit ring): a ring that starts from the plate (also between the arms, otherwise it would be floating), concentric, inner hole `raggioInterno − clearance − 4 lines`. **Press-fit**: groove as wide as the wall + 2 × clearance, 5 mm deep above the spider; with the **snap tooth** a 45° recess in the outer wall (the tooth sticks out clearance + 0.2 mm: it snaps by 0.2). **Bayonet**: `femminaBaionetta` from giunti.ts with the **roof of the turn sloped at 45°** (`tettoInclinato`: a flat roof at a large radius would be an overhang along the whole arc), 10 mm engagement, diffuser with a spider rim + `FONDO_MM`.
- **Diffuser** (`diffusore` part of the support, for every lamp type): revolution of the profile (tube, tooth, flat disc as thick as the wall, or a 45° conical dome with a parallel inner surface); bayonet = `maschioBaionetta` + hollowing. Origin on the rim; with the holder at the top it is mounted hanging (rotated 180°). It is printed with the rim on the plate, the flat disc upside down. `vaseMode` = open, press-fit, no tooth (the mesh stays the real tube).
- **Checks**: `diffusore_senza_guida` (pipeline: holder not printed or not fitting, vase mode, imported model, kit missing or with light facing out, guide not fitting between centre and wall with 3 lines); `diffusore_vicino_paralume` (less than 3 lines along its height), `diffusore_non_passa` (it doesn't go in through the opposite opening), `diffusore_sporge` (taller than the shade); from the support `diffusore_troppo_sottile` (2 lines, 1 in vase mode), `cupola_troppo_bassa` (becomes a disc), `non_entra_nel_piatto` and `sbalzi` like the other parts. **Distance from the source**: `distanzaLampadinaDiffusore` (attacco.ts, pure function for the interface, warning `diffusore_vicino_lampadina`) with the `attacco.distanzaMinimaMm` rule.
- `raggioMinimo` (attacco.ts, exported) interpolates the radius between the two heights: with a linear profile the grid has only two rings, and reading the nearest ring would be wrong.
- **Genus in tests**: open diffuser 1, with disc or dome 0.

### Base, plinth and floor-lamp stand
`src/geometry/supporto/` → `generaSupporto(wasm, lampada, paralume, qualita)` returns the **parts** besides the shade (`ParteSupporto`: mesh with its own origin, `quoteMontaggioMm` = where each copy goes in the assembled lamp, `capovolta` = printed with its top face on the plate) and `quotaParalumeMm`.

| Lamp type | Parts | Shade at height |
|---|---|---|
| floor (`terra`) | `zoccolo` (plinth): ring following the outline of the shade bottom, with a 3 mm rim the shade rests in and a cable exit (notch from below with a pointed top, 45°). Under the spider there is room for the nut and the cable | height − 3 mm |
| table (`tavolo`) | `base` (round or square) with the hole for the M10×1 nipple, the recess for nut and washer underneath and the cable channel towards the edge | base height |
| floor lamp on a stand, segments | `base` with the female joint, `segmento_stelo` × (n − 1) and `segmento_stelo_alto` (the hole for the nipple at the top). Male at the bottom, female at the top: they print vertically without overhangs (45° chamfer where the male widens). Number of segments: each piece, male included, fits the A1 build height (`src/data/stampante.json`) | base + stem |
| floor lamp on a stand, commercial tube | `base` with the tube seat and `adattatore_tubo` (slides onto the tube, holds the nipple). `lunghezzaTuboMm` = how long to cut the tube | base + stem |
| pendant (`sospensione`) | none (the ceiling rose is not provided) | cable length |

- **Joints** (`giunti.ts`): thread = a single-tooth section extruded with a 360° twist per pitch (single-start helix, depth 0.4 · pitch, flanks at about 50° from horizontal); bayonet = pin with two teeth chamfered underneath at 45°, vertical grooves and a 30° turn. The tests assemble two segments: the thread has an angle without interference, the bayonet goes in straight and locks at +30°, not sideways.
- **Three separate things** (task 14.2a), the same for the standard and the custom base: **body** (`corpo.ts`, the full solid), **mount** on top (`innesto.ts`: joint, tube, threaded tube and nut, shade seat), **inside** (`interno.ts`: cable channel, sand, void under the shade). `index.ts` puts them together. The body solid is created on request (`Corpo.solido()`): manifold-3d orders triangles by creation order, and the standard mesh must stay identical.
- **Custom body**: the lamp first goes through `correggiBase`. Every height has the same outline, scaled by the side (`raggioFianco`); there is a ring on every point of the side and, with the curve, in between too (`quoteFianco`, step measured along the side). It does not use `superficieEsterna`: the shade bottom to follow is an outline in mm, and corners need rings at exact heights; sections and curve are the same. Outlines go through `contornoPulito`: `offset` leaves nearly double vertices in inner corners, which become sub-micron slivers when subtracting. Texture on this body comes with 14.2b.
- **Cavities**: each one stays inside `Corpo.contornoTra(from, to)`, the narrowest outline of its height band, minus `m.parete`. Sand corners under 1 cm² are left solid.
- **Base**: the standard one is printed upside down, so cable channel, recess and ballast cavity open upwards; blind holes have a cone-shaped bottom (45°). With ballast: sand cavity open underneath, away from the centre and the channel, plus the `coperchio_zavorra` part (2 mm, smaller by the clearance) to glue on.
- **Minimum heights** (`altezzaMinimaMm` in `regoleBase.ts`): if base or plinth are too low for joint, nut or cable they are raised as much as needed, with the warning `base_alzata`. The default base (20 mm) works for floor and table, but the floor lamp on a stand with a joint needs about 35 mm. If the stem is too thin for joint and cable passage (walls under 4 lines): warning `stelo_troppo_sottile`, no stem.
- **Parameters** in `lampada.parametri` (field with `.default({})`, compatible with saved projects): `PARAMETRI_SUPPORTO` in `supporto/parametri.ts` (cable passage, clearance, joint length, thread pitch, nut recess, ballast walls). The nipple diameter comes from `attacchi.json`.
- **Worker**: the request has `lavoro: { tipo: 'paralume' } | { tipo: 'supporto' }`; there is a third worker, `supporto`, so changing the stem doesn't cancel the shade being calculated. `ClienteGeometria.generaSupporto`.
- **Preview**: `useSupportoLampada` + `Anteprima3D` draw the real parts (temporary cylinders until the worker answers) and put the shade at `quotaParalumeMm`.
- **Source**: `bambu-a1-specifiche` (volume 256×256×256 mm, nozzle 0.4 mm) in `src/data/stampante.json`.

### Base rules
`src/geometry/supporto/regoleBase.ts` is the only list of base design guidelines (task 14.1): pure functions for geometry, interface and tests. `controllaBase(lampada, contesto)` returns `{ id, esito, valore, limite, correzione }` for each rule; rules that don't apply, or lack data in the context, are left out. `correzione` goes as is to `aggiornaSezione('lampada', …)`.

| Rule | Value and limit | Fix |
|---|---|---|
| `altezza` (height) | chosen and minimum height (joint, channel, sand, power bank) | `corretta`: minimum, rounded up to the mm |
| `pareti` (walls) | thinnest wall around the central voids, counting one wall above and below too; `PARETE_MINIMA_MM` | `corretta`: widens the side there |
| `piano` (top) | largest top width and the one the joint or shade needs | `corretta`: widens the top, then the diameter |
| `sbalzi` (overhangs) | overhang of the side in the best orientation; `SBALZO_MASSIMO_GRADI` | `corretta`: `limitaFianco` |
| `cavo` (cable, if there is one) | room left for the sand beside centre and channel; > 0 | `corretta`: no sand |
| `sabbia` (sand, without a cable) | room left for the sand beside the centre; > 0 | `corretta`: no sand |
| `piatto` (plate) | size on the plate, texture relief included; printer volume | `attenzione`: a diameter that fits, if it still holds the joint |
| `stabilita` | tipping angle from the context; 15° | `attenzione`: minimum diameter, if any |
| `batteria` (battery only) | rechargeable bulb: opening of the shade and the one a hand needs | `attenzione`, no fix: the shade is changed in step 2 |
| `batteria` (power bank) | width of the base and the smallest one the compartment fits in; for the floor lamp, if a wider base is not enough, that of the shade bottom | `attenzione`: smallest diameter; no fix for the shade |
| `luce` (light) | power supply and the one the chosen light needs | `attenzione`: a suitable supply; the power bank only as `limite`, because `passaA` supplies its sizes |

- **Print orientation**: `versoDiStampa(fianco, altezza, raggio, versi)`, with `versi` from `versiPossibili(lampada)`. Upright (`diritta`): the radius grows upwards by 45° at most; upside down (`capovolta`): downwards. With sand or a power bank only upside down. The floor lamp only upright: upside down, the step the shade rests on would be an overhang. If both work, upside down wins. With `raccordo: curva` the true slope of the curve counts (`pendenzeEstreme`): between two points it can be steeper than the chord.
- **Fixes to the side only widen it** (design choice): walls don't get thinner, the footprint doesn't shrink and one rule doesn't undo another. `limitaFianco` picks the orientation that moves the most-moved point least, and leaves an already valid side alone.
- **Upright base with the nut**: the recess ceiling is a 45° cone (`cimaIncassoMm`) and `altezzaMinimaMm` accounts for it.
- **Floor lamp**: `pareti` also checks that the void under the crossbar stays as wide as the nut recess (or as the shade bottom, if smaller).
- **Sand**: `cavo` and `sabbia` estimate the room from the point farthest from the centre, which is generous for pointed plans. If the geometry finds no room it raises `sabbia_non_entra`: with `contesto.sabbiaFatta: false` the rule says so and proposes removing it.
- **Random bases** (`tests/basi-casuali.test.ts`): 600 lamps with a fixed seed, within the step 1 slider limits. `tests/aiuti/montaggioBase.ts` checks meshes, overhangs, walls and that every part fits in its place. A new case that slips through is added with its seed.
- `correggiBase` applies the automatic fixes one at a time for as long as needed. The rules look at the base already raised to its minimum height.

### Base editor
Step 1, `src/steps/base/` (task 14.3).
- **Ready-made models**: `src/data/presets/basi.json`, read and validated by `src/store/basiPronte.ts`. They are custom bases like any other: which one it is comes from the drawing (`modelloDi`, plan and side), it is not a saved field.
- **Calculations without React**: `baseProgetto.ts` (applying a model, changing lamp type, side minimums); `contestoBase.ts` prepares the context for `controllaBase`.
- **`internoBase(lampada, contesto)`** in `regoleBase.ts`: what sits inside the base and the minimum radii of the side, with the same measures as the rules. A point cannot go below the minimum at its height; if the segment between two points cuts the zone, the `pareti` rule fixes it.
- **Design checks**: they read `controllaBase` on the chosen lamp. For the plate the real mesh wins (`datiSupporto.parti[].entraNelPiatto`), and so it does for the sand (`contesto.sabbiaFatta`). They are the only place for warnings about the base: the "Stability" panel gives numbers and remedies, with no second warning.

### Power supply: wired or with a rechargeable bulb
Task 14.4a. The field is `lampada.alimentazione`; `src/store/alimentazione.ts` is the only place that derives its consequences.
- **Base without a cable**: `conCavo(lampada)` in `regoleBase.ts`. With `lampadina_ricaricabile` the channel and the outlet disappear, the threaded tube and nut stay; the side is closed, the texture covers the whole turn and the sand has more room. The chosen cable outlet stays saved. A pendant always counts as wired: it hangs from its cable.
- **Lumens**: `lampadinaInUso(lampadina, lampada)` returns the bulb with `lumenABatteria` in place of `lumen`, only on battery and only if declared. It is called before `src/physics/`, which knows nothing about batteries: whatever calculates or draws the light starts from it.
- **What powers the light** (14.4b): `alimentazioneLuce(lampadina)` answers `rete_230V`, `usb_5V` or `batteria` for every light, LED kits included. A 5 V kit counts as USB only without an external driver: with the driver, as sold, it runs from the mains. A USB light only suits `power_bank`.
- **Suitable bulb**: `alimentazioniLampadina`. A rechargeable bulb with `ricarica: 'usb'` only suits the battery supply, because the cap does not power it; the other rechargeable ones suit both. When they do not match, steps 1 and 3 offer two ways out and never change anything by themselves.
- **Charging by hand** (`src/geometry/apertura.ts`, design choice): **100 mm** are needed (`APERTURA_MANO_MM`), that is a hand edge-on with the thumb tucked in, or the bulb diameter plus 18 mm per side for the fingers, if larger. It is measured from the end opposite the fitting; if the shade lifts off, the wider end counts. It is neither a standard nor a measurement: it is cautious and only gives a warning.
- **Instructions**: `src/export/alimentazione.ts` writes "How it turns on", assembly and precautions for step 7, the guide and the exported files.

### Power bank compartment
Task 14.4c. `supporto/postoVano.ts` (sizes and position, no manifold), `postoVano` in `regoleBase.ts` (beside or below), `supporto/vanoPowerBank.ts` (solids). The charging window faces `uscitaCavoDeg`.
- **Position**: first **beside** the centre, then **below** the joint with a taller base (`altezzaMinimaMm` accounts for it). The compartment goes as far towards the side as it can, so the sockets are within reach. Compartment, tabs and screw lug stay `m.parete` away from the narrowest outline of their height band. If it does not fit it is not made: warning `power_bank_non_entra` and rule `batteria`.
- **Floor lamp**: it prints upright, so a ceiling would be a bridge. The compartment is open at the top too and must lie entirely under the shade; around it the bottom of the plinth is solid up to the top of the power bank.
- **Window**: narrower than the power bank by 3 mm plus the clearance on each side, so it cannot slide out. Upside down it reaches the floor; upright it has a sill and a 45° top edge, which stays open under the shade if it reaches the top.
- **Cable**: from the sockets it runs back in a groove in the ceiling. With the compartment beside the centre it goes down and passes below to the centre, in a passage as wide as the plug.
- **Cover** (`coperchio_batteria`): recessed by 0.8 mm, two pointed tabs on one long side, one countersunk screw on the other, vents. Tabs, lug and their seats are at 45° above and below: the same part suits a base printed either way up.
- **Parameters** (`PARAMETRI_POWER_BANK`, in `lampada.parametri`): clearance, plug width and thickness, cable diameter, screw. They are to be measured with a ruler, not product data.
- **Cover clearance**: it follows `giocoMm`, but between 0.2 and 0.4 mm; the tabs grow with it and always hold by 1 mm. With less the cover would not close, with more it fell out.
- **Rule `batteria`**: it tries the compartment on the base already corrected by `correggiBase`, because widening the side also moves the curve. It takes about 25 ms, up to 250 when the compartment does not fit.
- **Stability**: `RisultatoSupporto.powerBank.baricentroMm`, with the mass written in `lampada.alimentazione`.

### Power bank: choice, path of the light and instructions
Task 14.4d.
- **Changing the power supply** always goes through `passaA` (`store/alimentazione.ts`): the chosen power bank stays in `lampada.powerBank` and is restored when going back. That field is left out of the A/B comparison, because the lamp does not use it. The first time it starts from the shortest model in the list.
- **Model**: the project only holds sizes, mass and capacity; `modelloPowerBank` recognises the model from them. Maximum current and automatic switch-off are only stated for a recognised model.
- **The plug does not pass through the centre of the lamp**: the strip goes up from the compartment, starting with the end that has no cable, and the plug stays below. `geometry/passaggioStriscia.ts` checks the holes (diagonal of the cross-section plus 0.3 mm, a design choice) and suggests the right cable passage. The M10×1 tube is not used: the shade is glued. With a power bank the hole in the table base follows the cable passage when that is wider than the tube.
- **`luce` rule**: `limite` is the light's preferred supply; the button in steps 1 and 3 applies it with `passaA`, power bank included.
- **Instructions**: `guidaAlimentazione(progetto, vani)`, with `vani = vaniFatti(parti)`: the power bank and sand compartments the geometry really made. If the compartment was not made it says so and leaves out the screw and the cover; without the cavity there is no sand step.

### Printability and splitting into parts
- **Data:** `src/data/stampante.json` → volume 256×256×256 mm and nozzle 0.4 mm (`bambu-a1-specifiche`, verified) and overhang limit 45° from vertical (`bambu-wiki-overhang`, **not verified**: the Bambu Lab wiki answers HTTP 402 to programs; the value comes from the search-engine excerpt and is also the one required by the specification. To be checked again by opening the page).
- `stampabilita.ts` (pure functions): `analizzaStampa(mesh, capovolta)` → bounding box in the print orientation with the best rotation around z (every 5°: a long part fits diagonally), `entraNelPiatto`, area of overhangs beyond 45° (faces on the plate excluded; a chamfer at exactly 45° doesn't count). Design thresholds: overhangs tolerated up to 50 mm² (small bridges), minimum wall 2 lines (0.8 mm).
- **Print orientation:** the shade is printed upside down if the holder is at the top; base and tube adapter upside down; the rest upright (`capovolta` in the results).
- **Large and small overhangs:** overhanging faces that touch form a zone. `sbalzi` (supports needed) only if a zone exceeds `AREA_SBALZI_TOLLERATA_MM2`; many small zones, such as the top edges of holes, give `sbalzi_piccoli` (`avvisoSbalzi`).
- **Brim:** a part taller than 5 times its shortest side (`altoEStretto`, a project threshold) adds the brim advice to the print guide and to `pezzi.txt`.
- **Warnings:** `sbalzi`, `sbalzi_piccoli`, `parete_troppo_sottile`, `non_entra_nel_piatto` (also for base, plinth, cover), `paralume_da_dividere` (preview), `paralume_diviso` (export), `giunzioni_omesse`.
- **Splitting** (`divisione.ts`), only for the shade and only if `export.dividiInParti`:
  - `schemaDivisione`: horizontal bands if it is too tall (each one plus the tab fits in height), vertical sectors 2/3/4/6/8 if it is too wide (estimate on the outer points of the sector); in preview only the scheme is calculated, the pieces are cut at export (`OpzioniParalume.costruisciPezzi`).
  - Joints: a **tab** 3 lines thick inside the wall (between the inner surface offset by 0.2 mm and by 0.2 + 1.2 mm), overlapping 10 mm beyond the cut, attached to the piece below (or above, if printed upside down) and, in vertical cuts, at the end of each sector. The neighbouring piece rests on it and is glued. In horizontal cuts the tab is a vertical wall: no overhangs.
  - In vase mode there is no splitting (solid): warning `non_entra_nel_piatto`.
  - Times at print quality: 400 mm tall with honeycomb holes 1.5 s; 400 × 320 mm in 6 pieces 0.1 s.
- **Export** (Project menu → "Export the pieces to print"): `esportaPezzi` generates the shade (split if needed) and the parts at print quality and downloads `<name>-pezzi.zip` with one STL per piece, already rotated as it is printed and resting on z = 0 (`orientaPerStampa`), identical pieces only once with the quantity in the name (`-x4`), and `pezzi.txt` (UTF-8 with BOM) with list, quantities and length of tube to cut. Uncompressed ZIP written in-house (`src/export/zip.ts`, no new dependency), also checked with `python -m zipfile -t`. Shared `scaricaFile` in `src/export/scarica.ts`.

### Layered lithophane
- **Schema (version 3):** `paralume.parete.rilievo = { attivo, profonditaMm, livelli }`. `livelli` is a list (at most `MASSIMO_LIVELLI` = 12) of `immagine`, `testo` or `texture` layers (`livelloRilievoSchema`, discriminated union on `tipo`, in src/store/schema.ts). **The order is that of the list** (the first is at the bottom): no separate `ordine` field, which could contradict the list.
  - Fields shared by images and texts: `id`, `u` (centre around the turn, 0–1, from the left seen from outside; 0 and 1 are the seam), `v` (centre in height, **0 = bottom edge**, 1 = top edge, like the colour zones), `larghezza` (fraction of the turn), `altezza` (fraction of the height), both up to 4; `proporzioniBloccate` (editor only), `rotazioneDeg` (counter-clockwise seen from outside, around the centre, on the real dimensions in mm), `visibile`.
  - Image: `immagineDataUrl` (data URL only, otherwise null). The image is stretched to the layer rectangle.
  - Text: `contenuto` (≤ 500 characters, lines separated by `\n`, no automatic wrapping, whatever leaves the rectangle is cut), `font` (`atkinson` | `bricolage`), `dimensioneMm` (body height, 1–300), `grassetto` (weight 700 instead of 400), `allineamento` (`sinistra` | `centro` | `destra`), `interlinea` (0.5–4, multiples of the size). Block of lines centred vertically in the rectangle.
  - Texture (version 7, task 13.6): `id`, `visibile`, `sorgente` (as in `lampada.base.texture`), `ripetizioneMm`, `ruotata`, `invertita`. No position: it covers the whole shade. The depth is that of the relief.
  - List limits in the schema: 12 layers, sum of image data URLs (the user's own textures included) ≤ `PESO_MASSIMO_IMMAGINI_LIVELLI` (6,000,000 characters, about 6 MB), distinct ids. A project beyond the limits doesn't open (`dati_non_validi`): that is why the store actions refuse first (see the guide).
- **Migration 2 → 3** (`fileProgetto.ts`): the single image becomes `livelloImmagineIntero(url)` (u = v = 0.5, width = height = 1, rotation 0, visible), without an image `livelli: []`. The composed map matches the previous image except for resampling (difference < 0.02 grey, tested).
- **Unrolled shade:** `sviluppoParalume(paralume)` = `π · diametroMm × altezzaMm` (turn of the maximum diameter). For profiles that narrow and non-circular sections it is an approximation, as it was for the old single image.
- **Composition** (`src/geometry/livelli.ts`, pure functions): `mappaRilievo(livelli, sviluppo, dipendenze)` skips hidden layers, missing images and empty texts; decodes images, draws texts (`rasterizzaTesto`, on a 2D context at twice the map resolution) and calls `componiLivelli`: map of `dimensioniComposizione(sviluppo)` (2 px/mm, long side at most 1024 px), starting from white and **where layers overlap the darkest wins** (so the order doesn't change the result). Each pixel is mapped back into the layer with the inverse rotation (bilinear reading, clamped edges); columns outside 0…L−1 continue on the other side of the **seam**. The pipeline receives the map in `immagini.rilievo`.
- **Textures** (`rasterizzaTexture`): a whole number of repeats around the turn, so there is no seam; one repeat is drawn at map resolution with 4×4 samples per pixel, then repeated. The convention is the opposite of images: what sticks out is **dark** (thicker wall towards the inside, less light); the outside stays smooth. With at least one visible image or text, textures use half the depth (`QUOTA_TEXTURE_CON_ALTRI`): since the darkest wins, at full depth a text would vanish on the raised parts.
- **Light**: the wall used by the physics reads the same map, so lumens and shadows follow the depth with no extra code (tests in `tests/texture-paralume.test.ts`).
- **Worker** (`worker.ts`): composes only with the relief active and a wall with thickness; provides `decodificaImmagine`, an `OffscreenCanvas` and `famigliaFont` (`fontLivelli.ts`). Warnings: `immagine_mancante` (no layer to draw), `immagine_non_leggibile`, `font_non_disponibile` (written with `sans-serif`).
- **Fonts:** the same woff2 files as the interface (`@fontsource-variable/atkinson-hyperlegible-next` and `bricolage-grotesque`, OFL-1.1, already in Credits → "Fonts and icons"), imported with `?url` and loaded in the worker with `FontFace` + `self.fonts` (Latin and Latin Extended subsets, variable weight 200–800). No new font, no new dependency.
- **Check in the browser** (real worker, default shade in preview, "LUCE" 40 mm, depth 2 mm): without layers 0 triangles of the physical wall beyond the base thickness, with Atkinson bold 600, with Bricolage regular 356; no warnings (the fonts load); about 220 ms per request. Composed map drawn on screen: two-line text rotated by 20° crossing the seam and continuing on the left, grey square rotated by 45°.


## Lithophane layer editor
2D editor of the layers (images, texts and textures) in step 2, "Wall" section. Textures cover everything, so they have no box on the drawing: they are picked from the list and adjusted with the panel passed as `pannelloTexture` (`src/steps/PannelloTextureParalume.tsx`).

**Data and dimensions**
- Types: `LivelloRilievo`, `LivelloImmagine`, `LivelloTesto`, `LivelloTexture`, `LivelloPosizionato` (image or text) from `src/store/schema.ts`; constants `MASSIMO_LIVELLI`, `PESO_MASSIMO_IMMAGINI_LIVELLI`, `LUNGHEZZA_MASSIMA_TESTO`, `FONT_LIVELLO`, `ALLINEAMENTI_TESTO`, function `pesoImmaginiLivelli`.
- Editor rectangle: `sviluppoParalume(paralume)` from `src/geometry/livelli.ts` → `{ giroMm, altezzaMm }` (true proportions). Conversions, with L × A the rectangle in px: x = u · L, y = (1 − v) · A (**v is from the bottom**); width_px = larghezza · L, height_px = altezza · A. Rotation is counter-clockwise: in a canvas or SVG with y down draw with `rotate(-rotazioneDeg)`. Seam at the left and right edges: a layer that leaves one side must also be drawn on the other side (shifted by ± L).
- "Locked proportions": width and height are fractions of different measures, so the ratio to keep is the one in mm, `larghezza · giroMm / (altezza · altezzaMm)`.
- Texts: when resizing with locked proportions, also scale `dimensioneMm` by the same factor as the height; otherwise only the rectangle the text is cut to changes. To fit the rectangle to the text, measure on the main thread with a canvas (`measureText`) and the interface's CSS families (`'Atkinson Hyperlegible Next Variable'`, `'Bricolage Grotesque Variable'`), already loaded by `main.tsx`.
- Greyscale preview: `mappaRilievo(livelli, sviluppo, { decodifica, creaContesto, famigliaFont })` also runs on the main thread, with `creaContesto = (l, a) => new OffscreenCanvas(l, a).getContext('2d')`, a `decodifica` using `createImageBitmap` (like `decodificaImmagine.ts`) and a `famigliaFont` that returns the CSS families above after `document.fonts.load`. It is the same function as in the worker: the preview matches what gets printed. The map has values 0–1 and row 0 is the top edge.

**Store actions** (`src/store/azioniLivelli.ts`; the corresponding pure `conLivello…` functions are tested in `tests/livelli.test.ts`)
- `aggiungiLivello(livello)` → `EsitoLivelli`: `{ ok: true, livelli }` or `{ ok: false, motivo: 'troppi_livelli' | 'immagini_troppo_pesanti' }` (show `passoForma.parete.livelli.esiti.<motivo>`). New layers with `livelloImmagineIntero(dataUrl)` and `nuovoLivelloTesto(testo)` from `src/store/predefiniti.ts` (the latter: centred, a third of the turn × a third of the height, Atkinson bold 20 mm, centred, line spacing 1.2).
- `modificaLivello(id, modifiche)` → `EsitoLivelli`: any field except `id` and `tipo`; fields of the other type are ignored. Keeps values within limits (`limitaLivello`: `u` wraps around, rotation returns to −180…180, the rest is clamped to the limits of `LIMITI_LIVELLO`, which also give min, max and step for the numeric fields).
- `spostaLivello(id, indice)` (0 = below all), `duplicaLivello(id)` → `EsitoLivelli` (copy just above, shifted by 0.02), `eliminaLivello(id)`.
- **3D preview at the end of the gesture:** while dragging, keep position, dimensions and rotation in local component state and call `modificaLivello` only on release (like `EditorCurva` with `onCambia` / `onCambiaFine`). Every store change restarts the geometry.

## Room: state and actions
Step 5 (`src/steps/Step5Stanza.tsx`) changes the room only through the actions in `src/store/azioniStanza.ts`.

### How to read the state and call the actions
```tsx
import testi from '../i18n/it.json';
import { formatta } from '../i18n/formatta.ts';
import { useApp } from '../store/progetto.ts';
import { applicaPreset, impostaMisure, LIMITI_STANZA /* … */ } from '../store/azioniStanza.ts';

const t = testi.passoStanza;
const stanza = useApp((s) => s.progetto.stanza); // read only the room
```
**Don't use `aggiornaSezione('stanza', …)` directly**: the actions below keep openings, furniture and lamp inside the room and recalculate the lamp height.

### Actions (`src/store/azioniStanza.ts`)
| Action | When | Notes |
|---|---|---|
| `applicaPreset(id)` | choosing the room type | `id`: `'camera' \| 'soggiorno' \| 'studio' \| 'corridoio'`. Replaces dimensions, surfaces, openings, furniture and lamp position; the geographic location stays |
| `impostaMisure({ larghezzaM?, profonditaM?, altezzaM? })` | dimension sliders | One key at a time is fine. Brings openings, furniture and lamp back inside |
| `impostaSuperficie(superficie, { presetId })` | material drop-down | `superficie`: `'pareti' \| 'soffitto' \| 'pavimento'`. Sets the preset's colour and reflectance |
| `impostaSuperficie(superficie, { riflettanza })` | reflectance slider | `presetId` goes back to `null` (= "Custom") |
| `impostaSuperficie(superficie, { colore: '#rrggbb' })` | colour wheel | With `hexDaHsv(c)`; `presetId` goes back to `null` |
| `aggiungiApertura('finestra' \| 'porta', parete?)` | "Add window/door" buttons | Default wall: `'posteriore'`; the opening starts in the centre |
| `aggiornaApertura(id, modifica)` | every field of an opening | `modifica`: `parete`, `posizioneM`, `larghezzaM`, `altezzaM`, `altezzaDalPavimentoM`, `vetro`, `aperta`, `oscurante: { tipo?, apertura? }` (even a single key) |
| `rimuoviApertura(id)` | "Remove" button | |
| `aggiungiArredo(tipo)` | "Add furniture" button | `tipo`: `'tavolo' \| 'scrivania' \| 'divano' \| 'letto' \| 'blocco'`; starts in the centre |

### Conventions
- **Orientation** (`geo.orientamentoNordDeg`): the direction the front wall faces outwards, clockwise from north (0 = north, 90 = east). Compass: a circle with the letters N/E/S/O (Italian for W) and the front wall drawn as a segment; the north arrow is rotated by `−orientamentoNordDeg` relative to the wall. `role="img"` and `aria-label` with `geo.bussola.etichetta`.
- **Positions** of openings: from the left edge of the wall seen **from inside**. The "posteriore" wall is shown as "back wall".
- Numbers: the `Slider` already accepts a decimal comma; to show values use `formattaNumero` from `src/ui/numeri.ts`.
- Layout: one column on smartphones; no text written in the component; each section with an `<h3>` (step headers use `<h2>`).
- Opening and furniture ids are used as React `key`s.

## Lamp stability
`src/geometry/stabilita.ts` calculates the tipping angle from the mass and centre of gravity of the pieces (shade, base, stem, any sand).

- **Thresholds**: yellow below **15°**, red below **8°**. 8° is a minimum margin for light bumps and uneven floors (a rug under one side, thresholds); 15° leaves margin for the uncertainty of the calculation: the masses are estimates (±20–30%, like the app's other estimates) and a 30% error on the height of the centre of gravity shifts the angle by a few degrees. They are not values from a standard (the standards on luminaires were not consulted): they are cautious choices of the app, in `SOGLIA_ATTENZIONE_GRADI` and `SOGLIA_PROBLEMA_GRADI`.
- **Default base infill 40%** (`RIEMPIMENTO_BASE_PREDEFINITO`): not a product figure. Counting the base as 100% solid (like the maximum weight) would give a lamp more stable than it really is; a lighter base is the worst case. The right value comes from the slicer (the help explains the calculation). Stem and adapter stay solid: more weight at the top is also the cautious case.
- **Bulb weight**: the one set by hand; otherwise `ricaricabile.massaG` with its source; otherwise the default, and for a rechargeable bulb the app warns that it may weigh more. Without a cable its weight is not counted.
- The suggested diameter and sand aim at the yellow threshold (15°).

## Realistic rendering

Physics and approximations of the scene: [fisica.en.md](fisica.en.md), section 14. Here the design choices and the measurements.

### Library
- **three-gpu-pathtracer 0.0.27** (MIT): requires `three >= 0.185.0` and `three-mesh-bvh >= 0.9.15`, so it works with three 0.186.1 and three-mesh-bvh 0.9.17. 0.0.28 would want three 0.187: **don't** update it without updating three.
- Quirks of 0.0.27: `WebGLPathTracer` is marked "deprecated" (it recommends the WebGPU version) and writes a console warning at every start; `setSceneAsync` wants a BVH worker (`setScene`, synchronous, is used: 0.0–0.1 s with the test scenes); `dispose()` doesn't free the BVH, attributes, materials and the low-resolution renderer (`liberaPathTracer` does); the types say `iesTexture` but the code reads `iesMap`.
- `vite.config.ts`: three-gpu-pathtracer in `optimizeDeps.include`, otherwise on the first click Vite optimises it and reloads the page.

### Device thresholds (design choices, `src/render/realistica/capacita.ts`)
- **WebGL2** and **EXT_color_buffer_float** required: samples are accumulated in 32-bit float textures.
- **Textures ≥ 4096 px**: the scene data (BVH, attributes) goes into large textures.
- **Memory ≥ 4 GB** (`navigator.deviceMemory`, which Chrome rounds and caps at 8; Firefox and Safari don't provide it, and then nothing is blocked): below that, a render using more than 100 MB of video memory risks crashing the tab.
- **4K only on desktop** (non-touch screen); on phones and tablets Full HD at most.
- The disabled button shows the reason under the preview buttons (`anteprima.realistica.nonDisponibile.*`).

### Measurements (2026-11-07, Chrome, NVIDIA RTX 5070 Ti, Windows 11)
| Scene | Pixels | 100 samples | Estimated memory | Preparation |
|---|---|---|---|---|
| Floor lamp, white PLA + red PETG, no holes | 703 × 594 | 1.1 s | 14 MB | 0.0 s |
| Same, "Honeycomb" holes | 703 × 594 | 1.7 s | 26 MB | 0.1 s |
| Same without bulb (dark room) | 522 × 220 | 0.6 s | 4 MB | 0.0 s |
| "Honeycomb" holes, Full HD | 1920 × 1624 | not measured | 108 MB | 0.1 s |
| "Honeycomb" holes, 4K | 3840 × 3248 | not measured | 394 MB | 0.1 s |

- "Estimated memory" = sample accumulation (RGBA float × 2) + scene data (about 304 bytes per triangle): it is an **estimate**, not read from the GPU (the browser doesn't allow it).
- Full HD and 4K: during those tests the browser panel was slowed down by the system (even the fast view ran at 3 frames per second), so the times are not representative. **One sample per frame** is calculated: with the browser in the background the calculation slows down.
- Noise: at 500 samples it is still visible on walls lit through the holes (difference between neighbouring pixels ≈ 20% of the mean; 15% at 2000 samples). It comes mostly from the extended source seen through the holes and from the translucent wall (the ray passes or doesn't, at random). Not measured on a phone.


### Scene preparation
The BVH is built on the main thread with `setScene` (synchronous): `setSceneAsync` would want a BVH worker that Vite's pre-bundling can't serve. With the test scenes the pause is 0.0–0.1 s, only once when rendering starts.

## A/B comparison

### Data model
- A is **always the project open in the wizard**; B is another project from the archive, usually created with "Duplicate as variant B" (`creaVarianteB`: full copy, new id, name "<name> – B" from it.json → `confronto.nomeVariante`, within the schema's 120 characters, `meta.variante = { di: idA }`). B is edited, saved and exported like any project.
- Before duplicating or swapping, the open project is saved **even if it is new and unmodified** (`salvaAperto` in `src/store/confronto.ts`): "Keep A / Keep B" work on archived projects. `salvaProgetto(B)` remembers B as the last project: right after, A is set back (`ricordaUltimoProgetto`), because A stays open.

### Calculation (`src/confronto/`)
| File | Role |
|---|---|
| `calcolaRisultati.ts` | `calcolaRisultatiProgetto(p, calcolatori, segnale, alProgresso?)` → `RisultatiProgetto`. Steps shared with the hooks: `datiDaParalume` (useGeometriaParalume), `datiDaSupporto` (useSupportoLampada), `preparaLux` (useIlluminamentoStanza). The rest are the pure functions already used by the panels: `motivoSenzaLuce`, `progettoLuce`, `lampadinaScelta`, `risultatiSenzaLuce`, `riepilogoIlluminamento`, `luxMediSeparati`, `statisticheFattoreLuceDiurna`, `calcolaStabilita`, `datiTermici` |
| `calcolatoriWorker.ts` | `calcolatoriWorker()` / `terminaCalcolatori()`: **own** instances of the same worker scripts (geometry, shade light, cubemap, illuminance), shared by A and B |
| `codaWorker.ts` | `ClienteCoda` (FIFO, cancellable with `AbortSignal`), `Semaforo` (at most N jobs), `erroreAnnullato` / `eAnnullato` |
| `differenze.ts` | `differenzeParametri`, `differenzeRisultati`, `versoNumerico`, `impronta`, tables `CAMPI_PARAMETRI`, `GRANDEZZE`, `CATEGORIE` |

- **Steps of a project** (`PASSI_CALCOLO` = 6): shade and support in parallel ("anteprima" quality, only the scheme of the pieces, plus floating islands in the same request as the shade, like the "controlli" worker); shade light and cubemap (`LATO_GOBO`) in parallel; lux **at night** (lamp only) and **by day at the project's time** (`ingressoGiorno` with `modalita: 'giorno'`, whatever mode is saved) in parallel; then the fast calculations. An error in one worker doesn't stop the others: it becomes a result (`stampa.errore`, `luce: { ok: false, motivo: 'geometria' }` as in the hooks, `notte/giorno: { ok: false, motivo: 'errore' }`).
- **Own workers, not the scene's.** The preview clients keep only the last request: a comparison calculation would "supersede" the scene's (which would stay stale) and vice versa. So the comparison uses a FIFO queue per worker type, shared by A and B. They start at the first request and stop with `chiudiConfronto()`. Cost: up to 4 more workers while the comparison is open (the geometry one reloads `manifold.wasm`, already cached).
- **At most two calculations at a time** (`Semaforo(2)` in the store): A and B together; a third waits. **Cancellation**: each calculation has its own `AbortController`; cancelling removes queued requests and stops the worker of the one in progress (`terminate`, the worker is recreated at the next request), because a worker can't be interrupted halfway. The store cancels B's calculation when another B is chosen, and A's when A changes.
- Measured on 2026-12-13 (development server, the app panel's Chrome, default floor project with an E27 bulb and a filament): A and B together **≈ 0.9 s** with the real workers.

### Parameter differences
- A field of `CAMPI_PARAMETRI` (= keys of it.json → `confronto.campi`) is **one row**: free parameters, lists (decorations, windows, furniture, zones, layers, user bulbs and materials), colours, surfaces and printer change together and are shown as a group. A new schema field not yet listed still appears with the section name; the test `percorsiParametri` checks that today all are listed (default project and the 6 examples).
- **Excluded**: `meta` (id, name, dates, variant are necessarily different) and `simulazione.modalita`, `rendering`, `heatmap` (ways of looking at the scene: the comparison calculates both night and day).
- **Images and models** (`immagineDataUrl`, `posizioni`, `indici`, at any depth): compared by cyrb53 **fingerprint** (53 bits, hexadecimal), never by content; in the list they appear as `{ tipo: 'immagine', impronta }` or `{ tipo: 'modello', nomeFile, triangoli, impronta }`. Object keys are compared in alphabetical order (free parameters can have them in a different order).
- Units from the name suffix: `Mm` mm, `M` m, `Deg` °, `K` K, `G` g, `Percento` %, `EuroKwh` €/kWh, `EuroKg` €/kg.

### Direction table (`differenze.ts` → `GRANDEZZE`, `CATEGORIE`)
The direction says whether B is better or worse than A. **Below a 5% relative difference** (`SOGLIA_PRATICAMENTE_UGUALI`) the row is "practically the same", whatever the direction: the app's estimates have a 20–30% uncertainty (shade transmission model, reflectances, filament TD, CIE sky), so a difference of a few points says nothing. A value missing in A or B → "not comparable" (the view shows the reason).

| Quantity | Direction | Why |
|---|---|---|
| Lumens emitted by the bulb | neutral | It is the chosen bulb: what counts is the light leaving the shade |
| Lumens leaving the shade | more = better | Same energy, more useful light; you can always lower the intensity, not raise it beyond the maximum |
| Light lost in the shade (%) | less = better | Light paid for and not used, which heats the shade |
| Average shade luminance | neutral | A brighter or darker shade is a matter of looks |
| Luminance at the brightest point (glare) | less = better | The brightest point is the one that dazzles (glossary `abbagliamento`) |
| CCT, light colour | neutral | Taste and use (evening, work): neither is better |
| Average lux (floor, work plane, walls) at night and by day | more = better | Like lumens: with more light you can always dim |
| Uniformity on the work plane | more = better | Less contrast between bright and dark areas (glossary `uniformita`) |
| Lumens lost through windows and doors | less = better | Light leaving the room |
| Average daylight factor | more = better | More natural light (depends on the room, not on the lamp) |
| Pieces to print, warnings, overhang areas, floating islands | less = better | Simpler, safer printing; an island blocks the STL |
| Fits the plate | yes > no | |
| Tipping angle | more = better | More stable lamp |
| Stability (stable > caution > problem) | order | |
| Weight of the assembled lamp | neutral | Heavier is more stable but uses more material |
| Wall temperature | less = better | More margin from Tg. The percentage is calculated on the **rise above ambient** (`TEMPERATURA_AMBIENTE_C`, 25 °C): degrees Celsius have an arbitrary zero, and 45 → 47 °C is +10% of heating, not +4.4% |
| Thermal check (ok > caution > problem) | order | "unknown" (Tg not declared) is not compared |
| Grams (shade, base and stem, per filament), filament costs, power, kWh and energy cost | less = better | Less material, printing time and energy |

- **Duv excluded**: it oscillates around zero (the percentage explodes: seen in the browser, −0.00 → −0.00 = "−3·10¹⁴ %") and an absolute threshold would have to come from a source; colour and CCT already say whether the light changes tint.
- Rows per filament (colour zones) are aligned on the filament id, not on the order of the zones.


### Desktop and smartphone
- **Desktop** (≥ 768 px): at the top A and B side by side in **a single `Canvas`** with two drei `View`s (not two WebGL contexts), synchronised cameras (a single `OrbitControls` state copied to the other camera on every `change`); below, the results table with columns A, B, Difference and "What changes" beside or below; buttons in a fixed bar.
- **Smartphone** (< 768 px): a single preview with an A/B switch; table with stacked rows (name, then A → B and the direction), no horizontal scrolling at 375 px; buttons at the bottom.
- While `calcoloA/B` is `in_corso`: progress bar with `role="progressbar"` and `aria-valuenow`, the columns already done stay visible; announcement at the end of the calculation with `aria-live="polite"`.

## Installable and offline app
- `vite.config.ts`: `VitePWA` with `registerType: 'prompt'` (updates wait for "Update") and `clientsClaim: true` (on first opening the page is already controlled by the service worker, so lazy chunks come from the cache even offline). Precache of all files in `dist/` (`html, js, css, wasm, woff2, txt, webp` plus icons and manifest), no runtime cache, no external resources.
- `src/app/pwa.ts` → `avviaPwa()`: registers the service worker (only in production and not in the Windows program), holds `beforeinstallprompt`, listens for `appinstalled`.
- **Precache size** (build of 2026-11-12): 47 entries, 4.39 MiB. Largest files: `three-*.js` 737,278 bytes, `manifold-*.wasm` 541,470, `index-*.js` 430,555, `Crediti-*.js` 260,197. None exceeds the default 2 MiB of `maximumFileSizeToCacheInBytes`, which was therefore not raised. With the Windows version the precache is 57 entries, about 4.8 MiB. At the end of phase 13 (R13, build of 2026-12-22) it is **78 entries, 5.91 MiB**, 0.96 MiB of which are the 16 texture images.

## Online web app

The same web app build, published on GitHub Pages at **https://samuzan.github.io/LampaLux/** (decisions in task 12.0 of `docs/PROGRESSI.md`).

- **Base**: `/LampaLux/`, with the capitals of the repository name (the path is case-sensitive: `/lampalux/` gives 404). `vite.config.ts` reads it from the `LAMPALUX_BASE` variable; `src/app/baseSito.ts` normalises it and derives the manifest's `id`, `start_url` and `scope` from it. Without the variable the base stays `/`: `npm run build` and the Windows program do not change. In `index.html` the image `<meta>` tags use `%LAMPALUX_SITO%`: with `LAMPALUX_ORIGINE` (set only by the Pages build) it becomes the absolute address `https://samuzan.github.io/LampaLux/` and the plugin in `vite.config.ts` adds `og:url`; without it, it stays the base (`indirizzoSito` in `baseSito.ts`).
- **Command**: `npm run build:pages` = licences + typecheck + `scripts/build-pages.mjs` (sets `LAMPALUX_BASE=/LampaLux/` and `LAMPALUX_ORIGINE=https://samuzan.github.io`, then calls Vite's `build()`; works the same in PowerShell and Linux). To try it locally: `npx vite preview --base /LampaLux/`, then `http://localhost:4173/LampaLux/` (first remove any service worker with scope `/` left on the same port).
- **Workflow**: `.github/workflows/pages.yml`, events `release: published` and `workflow_dispatch` (no `push`). Job `build` on `windows-latest` with Node 26: `npm ci`, Electron binary (needed for the Chromium entry in the Credits), `npm run licenses`, typecheck, tests (60 s limit per test), `npm run build:pages`, upload of `dist/`. Job `deploy` (`actions/deploy-pages`) only if `build` succeeds: if a step fails the site stays as it was. Minimal permissions (`pages: write` and `id-token: write` only in `deploy`), no secrets, one deployment at a time.
- **Publishing a new version**: publish a Release on GitHub (a pre-release counts too; drafts do not), or Actions → "Pubblica su GitHub Pages" → "Run workflow" on the `main` branch. Within a few minutes the site is updated; anyone with the app open or installed sees "New version available" and updates with "Update" (`registerType: 'prompt'`). In the repository settings, Pages → Source must stay "GitHub Actions".
- **Network**: every request goes to `samuzan.github.io` (tested in 12.2). GitHub Pages logs visits, including the IP address ([data collection](https://docs.github.com/en/pages/getting-started-with-github-pages/what-is-github-pages#data-collection)); the app sends no data.

## Windows version

An [Electron](https://www.electronjs.org/) shell around the files in `dist/`: the app is the same as in the browser. How to install it and how to rebuild it: [WINDOWS.en.md](WINDOWS.en.md).

### Choices
| Question | Choice | Consequence |
|---|---|---|
| Shell | **Electron + electron-builder** | Chromium engine fixed by the Electron version (same as in the tests); downloads with the system's "Save as" window without touching the app code. Tauri 2 would make a ~10 MB package instead of ~100, but it uses Windows WebView2, which updates on its own, and asks whoever rebuilds for Rust and the C++ Build Tools |
| Packages | One-click NSIS installer for the current user (no administrator) + portable `.zip` | Targets `nsis` and `zip` in `electron-builder.yml` |
| Data | `%APPDATA%\Lampalux` (`productName: Lampalux`), same for installed and portable | Uninstalling **keeps** the projects (`deleteAppDataOnUninstall: false`) |
| Project link and augmented reality | Hidden | `app://lampalux/…` doesn't open on another PC; WebXR isn't available on Windows PCs |
| Service worker, "Install the app" | Not used | The files are already on disk (`avviaPwa` exits at once, `inDesktop()` in `src/app/desktop.ts`) |
| Updates | No automatic updates | `publish: null`; install over it with a higher version |

### Shell (`desktop/`)
- `main.ts`: single window; **no preload and no Node API in the page** (`contextIsolation`, `sandbox`, no `nodeIntegration`); strict CSP; navigation outside `app://` blocked, `https:` links opened in the default browser with `shell.openExternal`, `window.open` denied; all permissions (camera, microphone, location, notifications, clipboard) denied; `no-proxy-server` (no WPAD lookup at start-up: the app doesn't use the network); no remote DevTools in the installed program.
- Protocol `app://lampalux/` (`protocol.registerSchemesAsPrivileged` with `standard`, `secure`, `supportFetchAPI`, `codeCache`, then `protocol.handle`). Page, workers and `.wasm` share the same origin, so `corsEnabled` isn't needed; no `allowServiceWorkers`, no `bypassCSP`.
- `percorsi.ts` (pure functions, tested in `tests/desktopPercorsi.test.ts`): from URL to file inside `dist/`; `..` → 404, encoded paths or paths with a drive → 400, methods other than GET/HEAD → 405.
- **The origin `app://lampalux` must never change**: IndexedDB and localStorage (projects, language, theme) are tied to scheme and host. For the same reason `appId` and `productName` must not be changed after the first distribution.

### Package (`npm run dist:win`)
- `electron-builder.yml`: inside `app.asar` only `dist/`, `desktop/dist/` and `package.json`; next to the exe the `licenze/` folder (LICENSE, THIRD_PARTY_LICENSES.txt, CIE tables with `LEGGIMI-CIE.txt`, `LEGGIMI-LGPL.txt`); fuses: `runAsNode`, `NODE_OPTIONS`, `--inspect` and extra `file://` privileges off, `app.asar` integrity on.
- `scripts/pacchetto-windows.mjs`: warns if `LICENSE` is missing, stops if `LEGGIMI-LGPL.txt` doesn't name the installed Electron and Chromium versions, then writes `release/SHA256SUMS.txt`.
- Without WebGL (missing driver or a graphics card that doesn't start, as sometimes in Windows Sandbox) the 3D previews show a message or the silhouette (`src/render/Protezione3D.tsx`): the rest of the app works.
