<img src="immagini/bandiera-gb.svg" alt="" height="12" /> <b>English</b> &nbsp;|&nbsp; <a href="database.md"><img src="immagini/bandiera-it.svg" alt="" height="12" /> Italiano</a>

# Technical data database

Lampalux's technical data lives in JSON files in `src/data`. Each entry cites its sources (`sourceIds` → `src/data/sources.json`) and says whether it is verified (`verified`) and when it was checked (`checkedOn`). General rules: [CONTRIBUTING.md](../CONTRIBUTING.md), "Technical data: never without a source".

Field names and enumerated values are in the code as written (partly English, partly Italian); this document explains them in English.

## Bulbs (`src/data/bulbs`)

- One file per manufacturer or group: `philips.json` (Philips and Philips Hue), `ledvance.json` (LEDVANCE and OSRAM), `ikea.json`, `tapo.json`, `shelly.json`, `nanoleaf.json`, `govee.json`, `xiaomi-yeelight.json`, `newgarden.json`, `paulmann.json`, `parmida.json`, `generiche.json` (generic).
- Each file has the shape `{ "descrizione": "…", "lampadine": [ … ] }`.
- Validation:
  - `src/data/schemaLampadina.ts`: `lampadinaDbSchema` validates a database entry, `lampadinaUtenteSchema` a bulb entered by the user. The consistency rules are the same. The module doesn't depend on the rest of the app, so the project schema uses it too.
  - `src/data/lampadine.ts`:
    - `caricaLampadine()` validates all the files and checks that ids are unique across files.
    - `LAMPADINE` is the list ready for the interface (step 3).
- Tests: `tests/lampadine.test.ts` (schema, coverage of manufacturers and bases, plausible efficacies). `tests/fonti.test.ts` checks that every `sourceIds` exists and that `verified: true` entries have a primary source.

### Fields

| Field | Type | Meaning |
| --- | --- | --- |
| `id` | kebab-case string | Unique in the whole database. It is what the project saves (`lampadina.bulbId`). |
| `brand` | string | Brand as it appears on the product (e.g. "Philips Hue", "TP-Link Tapo"). |
| `model` | string | Commercial name. If the manufacturer only uses a code (Tapo, Nanoleaf, Govee, Yeelight), it is that code. |
| `code` | string or null | Manufacturer code: model identifier in EPREL, the data sheet's "model number", or the EAN if it is the only one declared. |
| `base` | `E27` \| `E14` \| `GU10` \| `G9` \| `LED_STRIP` \| `MODULO_LED` | `ATTACCHI` in `src/data/schemaLampadina.ts`. `MODULO_LED` is a flat circular LED kit (see "Flat LED kits"). Step 2 prints all of them: for `MODULO_LED`, the support ring in the shade and the separate insert, with the dimensions taken from the `modulo` field. |
| `technology` | `led` \| `led_filament` \| `halogen` \| `incandescent` | `led_filament` only if the manufacturer declares it (e.g. "Filament"). |
| `watt` | number > 0 | Rated power (W). From EPREL: on-mode power. |
| `lumen` | number > 0 | Rated flux (lm). For LED strips: of the whole strip, `lengthM` long. |
| `control` | see below | How the light is adjusted. |
| `smart` | boolean | Connected bulb (Wi‑Fi, Zigbee, Bluetooth, Thread…). From EPREL: the "connected light source" field (`connectedLightSource`); without EPREL, from the manufacturer's data sheet. |
| `cctK` | integer or null | Fixed colour temperature (K). |
| `cctRangeK` | `[min, max]` or null | Colour temperature range (K), with min < max. |
| `cri` | 0–100 or null | Colour rendering index Ra. "≥ 80" is written as 80. |
| `beamAngleDeg` | 0–360 or null | Beam angle. EPREL gives it only for directional lamps (spotlights). Otherwise it is taken from the manufacturer's data sheet, or stays null. Always null for LED strips: the declared value applies to each stretch and the simulation would read it as a spotlight beam, so it goes in the `note`. |
| `sizeMm` | `{ d, h }` or null | Maximum diameter and height (including the base) in mm. For strips: `d` = width, `h` = thickness (null if not declared). |
| `lengthM` | number or null | Strip length (m). Required for `LED_STRIP` and null for all other bulbs. |
| `alimentazione` | `{ tipo: "rete_230V" }`, `{ tipo: "usb_5V", correnteMa, comando }` or null | What powers the light (task 14.4b). `usb_5V` only for LED strips: `correnteMa` is the current needed, `comando` is `telecomando` (remote), `cavo` (buttons on the cable) or `nessuno` (none); null = not declared. Null for LED kits (`modulo.alimentazione` says it) and for USB-only rechargeable bulbs (`ricaricabile` says it); required in every other database entry. The code always reads it through `alimentazioneLuce(lampadina)` (`src/store/alimentazione.ts`). In EPREL it is the `mains` field (`MLS` = mains voltage), checked for all entries on 2026-12-29. |
| `modulo` | object or null | Disc, fixing, driver, power supply and CE marking of the flat LED kit. Required for `MODULO_LED` and null for all other bulbs. |
| `ricaricabile` | `{ autonomiaH, lumenABatteria, ricarica, telecomando, massaG, sourceIds }` or null | Bulb with the battery inside (task 14.4a). Also null if the field is missing. `ricarica` (charging): `usb` (the cap only holds it), `nel_portalampada` (in the lampholder) or `entrambe` (both). Inside the object, null = not declared by the data sheet. `lumenABatteria` is the flux on battery, often lower than `lumen`: only the battery lamp uses it. Never for LED strips and kits. "Emergency" lamps are accepted only if the data sheet says they also light up outside a powered lampholder. |
| `maxTempC` | number or null | Maximum temperature declared by the manufacturer (°C). LEDVANCE data sheets give the temperature at the *tc* test point. Almost always null: the thermal estimate is done by the physics. |
| `note` | string, optional | Clarifications: variant, conflicting values between sources, undeclared fields. |
| `sourceIds` | strings (at least one) | Sources in `sources.json`. |
| `verified` | boolean | `true` only if every non-null value is read from an official source (manufacturer data sheet or page, EPREL record). |
| `checkedOn` | `YYYY-MM-DD` | Date of the check. |

**Consistency rules** (checked by the schema):
- `lengthM` only and always for `LED_STRIP`, `modulo` only and always for `MODULO_LED`;
- there is either `cctK` or `cctRangeK`, never both;
- `fixed` and `dimmable` require `cctK`;
- `dim_to_warm`, `tunable_white` and `rgbcct` require `cctRangeK`;
- `rgb` and `rgbw` may have no declared white.

### Flat LED kits (`base: "MODULO_LED"`)

A disc with LEDs mounted in place of the bulb, fixed with magnets, screws, clips or double-sided tape, with the driver on the disc or in a separate box. Watt, lumen, CCT, CRI, control, `beamAngleDeg` and `maxTempC` are the usual fields; `sizeMm` is the overall size (`d` diameter, `h` thickness). The `modulo` field (schema `moduloDbSchema`) adds, **all dimensions in mm**:

| Field | Values | Meaning |
| --- | --- | --- |
| `discoMm` | `{ d, spessore }` | Diameter and thickness of the disc, including magnets and driver on the disc. |
| `fissaggio` | `{ tipo: "viti", fori, interasseMm, diametroForoMm }` | Screws: number of holes, distance between the centres of two opposite holes (diameter of the hole circle), through-hole diameter. Each may be null if the data sheet doesn't say. |
| | `{ tipo: "magneti", numero, diametroMm, piastrinaFornita }` | Magnets: number and diameter; `piastrinaFornita` = the steel plate is in the kit (true/false), null if not declared. |
| | `{ tipo: "clip" }` \| `{ tipo: "adesivo" }` | Clips or adhesive: no dimensions. |
| `driver` | `{ tipo: "integrato" }` | Driver on the disc: the insert only needs a cable hole. |
| | `{ tipo: "esterno", dimensioniMm: { l, w, h }, cavoMm }` | External driver box (required) and cable between driver and disc (null if not declared). |
| `alimentazione` | `{ tipo: "rete_230V" }` \| `{ tipo: "bassa_tensione", volt }` | What reaches the disc: mains 230 V or low voltage. `volt` ≤ 120. |
| `latoEmissione` | `"opposta_al_fissaggio"` | The disc emits from one face only, the one opposite the magnets or screws. |
| `ce` | `{ dichiarata: true, sourceIds }` | In the database the CE marking is **required** and written in at least one source (preferably the EU declaration of conformity). A kit without CE in a source is not added. |
| `limiti` | `{ nonCoprire, nonSuSuperficiInfiammabili, distanzaMinimaOggettiM, nonVersoAlto, sourceIds }` | Installation limits written in the kit instructions (warnings and pictograms): do not cover, not on flammable surfaces, minimum distance from objects. In the database they are **required** with at least one source: whoever adds a kit reads the instructions. `false`/`null` = "the instructions don't say", not "it is allowed". If one is present, step 2, step 3 and the print guide show a **problem** ("the kit instructions don't allow this use"). `nonVersoAlto` = ceiling or wall only: it is a problem only if the disc faces up in the lamp, otherwise a caution (LEDVANCE MAG LED RING P). The Kanlux MODv2 kits, with the other three limits, were removed on 2026-12-22. |

The CE marking applies to the kit as sold by the manufacturer, not to the finished lamp (glossary entry `marcatura-ce`). The sources in `ce.sourceIds` are checked by `tests/fonti.test.ts` like the others.

### Control types (`control`)

| Value | Meaning | How to recognise it |
| --- | --- | --- |
| `fixed` | Fixed light, not dimmable | EPREL: dimmable "NO" |
| `dimmable` | Intensity only | Fixed white, dimmable |
| `dim_to_warm` | Dimming makes the light warmer (e.g. Philips WarmGlow) | CCT range, **not** connected |
| `tunable_white` | White adjustable from warm to cool | CCT range, connected, no colours |
| `rgb` | Colours only | Colours without a dedicated white |
| `rgbw` | Colours plus a fixed white | Colours and a single CCT |
| `rgbcct` | Colours plus adjustable white | Colours and a CCT range (almost all "smart" colour bulbs) |

The control is chosen by reading the manufacturer's description, i.e. the product name or the official page. The collection script also compares it with the EPREL fields `colourTuneableLightSource`, `connectedLightSource` and `dimmable`, and reports differences. Two differences have been found so far, each explained in the entry's `note`:
- **IKEA KAJPLATS "colour and white spectrum":** EPREL doesn't declare them as colour.
- **Shelly Duo Bulb Gen3:** EPREL declares it as colour, but Shelly describes it as tunable white.

### Where the values come from

1. **EPREL product information sheet.** It is the main source. Every bulb sold in the EU has a record in the European [EPREL](https://eprel.ec.europa.eu) database, filled in by the supplier under Regulation (EU) 2019/2015. The record gives:
   - flux, power, CCT, CRI;
   - dimensions, base, dimmability;
   - beam angle, for spotlights.

   Each record consulted is an `eprel-<number>` source, with the URL of the Italian PDF. Values are read from the public API `https://eprel.ec.europa.eu/api/products/lightsources/<number>`. EPREL dimensions have no fixed order: the smaller side is taken as diameter and the larger as height.
2. **Manufacturer page or data sheet.** A second source, when needed, for three things:
   - the commercial name (Hue, IKEA, Philips);
   - the control type;
   - the link between product and EPREL number: Hue and IKEA pages and Philips sheets give it.

   LEDVANCE/OSRAM PDF data sheets already contain all values. The LEDVANCE website blocks automated access, so the PDFs are the official ones distributed by retailers, marked as such in the source.
3. **Conflicts between sources.**
   - The EPREL value is used and the other is noted in `note`. For example, the Hue page of the White Filament says 550 lm, EPREL 580 lm.
   - If the conflict concerns the nature of the product, the bulb is excluded. For example, the SOLHETTA E27 806 lm "dimmable" is declared not dimmable in EPREL.

### Adding a bulb

1. Find the EPREL number: it is on the box, in the QR code of the energy label or on the manufacturer's page.
2. Read the record (`https://eprel.ec.europa.eu/screen/product/lightsources/<number>`) and, if the name or the control are unclear, the manufacturer's page.
3. Add the sources in `src/data/sources.json`: `eprel-<number>` and, if used, the manufacturer's page. Then run `npm run sources`.
4. Add the entry in the manufacturer's file with `verified: true` only if every value comes from those sources. Otherwise set `verified: false` and explain in `note`.
5. Run `npm test`.

### User bulbs

Bulbs added with the form in step 3 are saved in the project, in `lampadina.personalizzate`. So they stay in the user's browser and in the exported `.json` file, never anywhere else.
- They have the same fields and rules as database bulbs. Instead of `sourceIds` and `verified` they have `origine: "misura_utente"` (user measurement), i.e. they are never verified, and `fotometria`: the uploaded IES or EULUMDAT file, with its name and the distribution read, or null.
- Their id starts with `utente-`, so it never matches a database bulb.
- A flat LED kit can also be entered by hand: the form asks for disc, fixing (with the dimensions of the chosen type), driver, power supply and a "CE marking on the kit" switch. For the user the schema is `moduloUtenteSchema`: `ce` is `{ dichiarata: true | false, sourceIds: [] }`, i.e. what the user says, never verified; `limiti` defaults to "not declared" (`LIMITI_NON_DICHIARATI`: the form doesn't ask for them, the kit instructions apply). The `modulo` field defaults to null, so bulbs saved before it existed stay valid without a migration (`VERSIONE_SCHEMA` unchanged).
- `checkedOn` is the date of entry.
- Form logic: `src/store/lampadineUtente.ts`, tests in `tests/lampadine-utente.test.ts`.
  - `creaLampadina` validates the draft with the schema and returns the wrong fields.
  - `bozzaConFotometria` fills in flux, power and beam angle from the file.
- Projects saved before this field open with an empty list: the schema has a default value, so no migration is needed.

## Filaments (`src/data/filaments`)

- One file per brand: `prusament.json`, `bambu-lab.json`, `polymaker.json`, `esun.json`, `elegoo.json`, with the shape `{ "descrizione": "…", "filamenti": [ … ] }`.
- Validation and loading: `src/data/filamenti.ts` (`filamentoSchema`, `caricaFilamenti()` with unique ids across files, `FILAMENTI` for the interface).
- `tdPerCalcolo(filamento)`: the filament's TD or, if missing, the **median of the TDs declared for the same type and the same clarity**, with `stimato: true` (estimated) and the number of samples. It is null if no similar filament has a TD (today: translucent PLA and PETG): then calibration is needed.
- `riflettanzaPerCalcolo(filamento)`: the per-band reflectance R∞ of the Kubelka-Munk model. For opaque filaments it comes from the HEX colour (internal estimate `lampalux-stima-diffusione-hex`); for translucent and transparent ones it is 0 (non-scattering material).
- The TD → α per band conversion is in `src/physics/filamento.ts` and is explained in [fisica.en.md](fisica.en.md), "From TD to the absorption coefficient".
- Tests: `tests/filamenti.test.ts` (schema, content, clarity consistent with the name, estimated TD, conversion). `tests/fonti.test.ts` checks the sources as for bulbs.

### Fields

| Field | Type | Meaning |
| --- | --- | --- |
| `id` | kebab-case string | Unique in the whole database: brand, line and colour (e.g. `bambu-pla-matte-ice-blue`). It is what the project saves (`materiale.filamentId`). |
| `brand` | string | Brand as it appears on the spool ("Prusament", "Bambu Lab", "Polymaker"). |
| `line` | string | Manufacturer's line ("PLA Blend", "PETG Translucent", "Panchroma Matte"). |
| `type` | `PLA` \| `PETG` \| `ASA` \| `PC` \| `PVB` \| `PA` \| `PP` \| `TPU` \| `PEI` | Polymer family. Composites (carbon fibre, Woodfill) are in the family of their matrix, and the line says so. |
| `clarity` | `opaque` \| `translucent` \| `transparent` | From the declared name: "Translucent" → `translucent`; "Transparent" or "Clear" → `transparent`; otherwise `opaque`. A test checks the rule. |
| `colorName` | string | Manufacturer's colour name. |
| `hex` | upper-case `#RRGGBB` | Manufacturer's reference colour. The 8-digit HEX values of the Prusa page (with transparency) are shortened to 6, with a note. |
| `td` | 0.1–100 or null | HueForge Transmission Distance (mm), as published. Null if the source doesn't give it. |
| `alphaPerMm` | 8 numbers or null | Absorption coefficient per band (1/mm) **only if measured**. Always null today: it is derived from TD. |
| `tgC` | °C or null | Glass transition temperature (DSC) from the technical data sheet. |
| `vicatC` | °C or null | Vicat softening temperature (ISO 306). Polymaker only declares this one. Used by the thermal check together with `tgC`. |
| `densityGcm3` | g/cm³ or null | Density (ISO 1183), for weight and grams of filament. |
| `note` | string, optional | Missing values, colours inconsistent between batches, shortened HEX values. |
| `sourceIds` | strings (at least one) | Sources in `sources.json`, category `filamenti`. |
| `verified` | boolean | `true` only if every non-null value comes from a manufacturer source. |
| `checkedOn` | `YYYY-MM-DD` | Date of the check. |

### Where the values come from (2026-11-03)

| Brand | Entries | TD | HEX | Tg, Vicat, density |
| --- | --- | --- | --- | --- |
| Prusament | 101 (PLA, rPLA, PETG, PVB, ASA, PC, PA11, PP, TPU, Woodfill, PEI) | 78 entries, from Prusa's HueForge table (`prusa-td-hueforge`) | same table | not collected: the Prusament data sheets were not reachable (404) |
| Bambu Lab | 86 (PLA Basic, PLA Matte, PLA Translucent, PETG Basic, PETG Translucent) | Bambu Lab doesn't publish it | official "Hex Code" tables (`bambu-hex-*`) | official technical data sheets (`bambu-tds-*`) |
| Polymaker | 2 (Panchroma Matte Charcoal Black and Army Brown) | Polymaker wiki (`polymaker-wiki-hueforge`) | wiki | density and Vicat from the Panchroma V2.1 sheet (`polymaker-tds-panchroma`), Tg not declared |
| eSun (2026-11-07) | 54 (PLA-Matte, PETG-Matte, PLA-Clear, translucent and Clear PETG) | not published | colour picker of the esun3d.com store (`esun-store-*`, low reliability) | density from eSun TDS (`esun-tds-*`); Tg "N/A", Vicat not declared |
| Elegoo (2026-11-07) | 31 (PLA Translucent, PETG Translucent, PLA Matte) | not published | colour picker of the us.elegoo.com store (`elegoo-store-*`, low reliability) | no technical data sheet published |

Prusament, Bambu Lab and Polymaker entries are `verified: true`; eSun and Elegoo ones are `verified: false`, because the HEX is the store's interface colour and not a manufacturer code table. Notes:
- On the Bambu Lab store the "PETG HF" page no longer exists: there is **PETG Basic**, which was collected instead.
- Bambu Lab documents are downloaded from the EU store (product pages link "Filament TDS" and "Hex Code"); the website and the wiki answer 402 to automated access, the store can be read in a browser.
- The Polymaker wiki gives a numeric TD for only two colours; the Panchroma line pages answered with error 500.
- eSun, Sunlu, Elegoo and Creality don't publish TD or a HEX table (checked on 2026-11-07). Sunlu and Creality are not in the database: their stores show colours as images, without HEX, and have no reachable official data sheet. The transmission of eSun and Elegoo filaments needs calibration.

### Adding a filament

1. Look for the manufacturer's technical data sheet (Tg, Vicat, density), the colour table (HEX) and, if it exists, the TD published by the manufacturer.
2. Register every document in `src/data/sources.json` (category `filamenti`) and run `npm run sources`.
3. Add the entry in the brand's file (creating it if needed). Undeclared values: `null`, with a `note`.
4. Run `npm test`.

### Calibrated personal materials

Schema `materialePersonaleSchema` in `src/data/materialePersonale.ts`; they are saved in the project (`materiale.personalizzati`, `.default([])`: old projects stay valid), like user bulbs, so they stay in the browser. They are created in step 4 with the calibration ([fisica.en.md](fisica.en.md), "Calibration").

| Field | Type | Notes |
|---|---|---|
| `id` | `personale-xxxxxxxx` | The prefix avoids collisions with database ids; `materiale.filamentId` can point to a personal material |
| `nome` | text 1–80 | Default "<colour> calibrated" |
| `filamentoBaseId` | id or null | Database filament the sample was printed with |
| `type`, `hex`, `tgC` | | Copied from the base filament (they don't depend on future database changes) |
| `alphaPerMm` | 8 numbers ≥ 0 | α per band, used instead of TD |
| `riflettanzaInfinita` | 8 numbers 0–1 | R∞ per band used in the calculation (Kubelka-Munk, [fisica.en.md](fisica.en.md)). Default all 0: materials saved earlier were calculated without scattering |
| `alphaLuminosoPerMm`, `tdEquivalenteMm` | | Measured slope and equivalent TD (null if no TD between 0.05 mm and 1 m reproduces the measurements) |
| `trasmissioneSpessoreZero`, `r2` | | Intercept and goodness of fit of the line |
| `misure` | `{ riferimentoLux, gradini: [{ spessoreMm, lux }] }` | The readings the material comes from |
| `altezzaStratoMm`, `calibratoIl`, `origine: 'misura_utente'` | | Layer height, calibration date, origin |

## Photometric files (`src/import`)

For a custom bulb the user can upload the manufacturer's photometric file: IES (`.ies`, ANSI/IES LM-63) or EULUMDAT (`.ldt`). The file describes the luminous intensity direction by direction and replaces the estimated distribution.

- `leggiFileFotometrico(file)` (`fileFotometrico.ts`) reads the file chosen by the user:
  - rejects files over 2 MB;
  - decodes the text as UTF-8 or, if that is not valid, as Windows-1252;
  - chooses the reader from the extension or, without an extension, from the content.
- `leggiIes(testo)` (`ies.ts`, adapted from three.js's IESLoader) and `leggiLdt(testo)` (`ldt.ts`) return a result like that of project files: `{ ok: true, fotometria, avvisi }` or `{ ok: false, errore, dettagli }`. The texts for the user are in `it.json`/`en.json`, in `passoLampadina.fotometria.errori` and `passoLampadina.fotometria.avvisi`.
- `intensita(f, C, γ)`, `flussoLm(f)` and `riassunto(f)` (`fotometria.ts`) give the intensity in any direction, the total flux and the beam angle. They are used to pre-fill the bulb form and by the simulation.

### Common model (`fotometriaSchema`)

| Field | Meaning |
| --- | --- |
| `formato` | `ies` or `ldt` |
| `produttore`, `apparecchio`, `lampada` | Texts from the file (manufacturer, luminaire, lamp): for IES the keywords `[MANUFAC]`, `[LUMINAIRE]`/`[LUMCAT]` and `[LAMP]`/`[LAMPCAT]`; for LDT lines 1, 9 and 26b. null if missing. |
| `simmetria` | `rotazionale` (rotational), `quadranti` (C0–C90), `c0_c180`, `c90_c270`, `nessuna` (none). Planes not stored are obtained by reflection. |
| `pianiCDeg` | Angles of the stored C planes, ascending. |
| `gammaDeg` | γ angles, ascending: 0° downwards, 180° upwards. Outside the measured range (e.g. a spotlight measured only between 0° and 90°) the intensity is 0. |
| `candela` | `candela[plane][γ]` in absolute candela. |
| `flussoLampadeLm` | Rated lamp flux declared in the file; null in absolute photometry. |
| `potenzaW` | Declared power; null if missing. |

### Conventions of the two formats

- **IES.**
  - Numbers are read as a single stream, separated by spaces, line breaks or commas. This also handles files that split blocks across several lines.
  - `TILT=INCLUDE` is skipped, because it concerns discharge lamps. `TILT=<file>` is ignored with a warning.
  - Final candela = file values × multiplier × ballast factor. The second factor is not applied: LM-63-2019 uses it to indicate the file type.
  - Lumens per lamp = −1 indicates absolute photometry.
  - Only photometric type C (1) is supported. The horizontal angles determine the symmetry: a single angle, 0–90, 0–180, 90–270, or from 0 to beyond 180 (no symmetry).
- **EULUMDAT.**
  - Lines 1–25 are fixed. Then come the lamp sets (6 lines per set, the first is used) and then, as a stream of numbers, the 10 direct ratios, the Mc C angles, the Ng γ angles and the intensities in cd/1000 lm.
  - Decimal commas are accepted.
  - Intensities are converted to absolute candela with the lamp set's flux (line 26c). If the number of lamps is negative (absolute photometry), that flux is already the luminaire's.
  - Planes stored according to Isym:
    - 0: all;
    - 1: one;
    - 2: from C0 to C180;
    - 3: from C270 to C90 through C0, reflected onto C90–C270;
    - 4: from C0 to C90.
  - The conversion factor on line 24 is not applied, because the format doesn't say how to use it. If it differs from 1, a warning appears.
- **Consistency check.** For LDT files the flux calculated from the intensities is compared with LORL × lamp flux. If the difference exceeds 10%, the `flusso_diverso` warning appears.

Format sources: `credits.manual.json`, entries `three-iesloader`, `dialux-eulumdat`, `agi32-formati-fotometrici` and `eulumdat-rs` (the last only consulted, it is AGPL). The test files in `tests/fixtures/fotometria` are synthetic and have an analytically known flux.

### Current content (2026-10-31)

The database contains 46 bulbs, all with `verified: true` (updated on 2026-12-22: 6 LEDVANCE LED kit entries instead of the 4 Kanlux ones; on 2026-12-29: the first rechargeable one and 4 lights powered from 5 V USB). 25 are smart. One doubt is noted: the Nanoleaf NL67E200 is a colour bulb, but EPREL declares it not connected; without a Nanoleaf page saying otherwise, the EPREL value applies.

| Group | No. | Products |
| --- | --- | --- |
| Philips Hue | 7 | White and Color Ambiance A60, GU10 and E14; White Ambiance A60 and Filament ST72; White A67; White Filament A60 |
| Philips | 2 | WarmGlow GU10 (dim to warm); LED classic G93 |
| IKEA | 6 | KAJPLATS: 3 colour and 2 tunable white; SOLHETTA 4000 K |
| LEDVANCE / OSRAM | 12 | Classic A60; PAR16 GU10; SMART+ WiFi Multicolour; HALOPIN PRO halogen G9, reference for thermal checks; flat LED kits MAG LED RING P 12, 16 and 22 W (Ø 130, 180 and 230 × 31 mm), each at 3000 and 4000 K: screws or magnets, integrated driver, 230 V, class II, EU declaration 2026 / 9C1-4417229-EN-00; 5 V USB strips Flex COB (80 lm) and FLEX TV Mood Light (110 lm) |
| TP-Link Tapo | 3 | L530E, L510E, L630 |
| Shelly | 2 | Duo Bulb Gen3, Multicolor Bulb Gen3 |
| Nanoleaf | 4 | 3 bulbs and the 2 m Essentials strip |
| Govee | 2 | H6008, H6006 |
| Xiaomi / Yeelight | 2 | Xiaomi MJDPL04YL, Yeelight YLQPD-0011 |
| New Garden | 1 | Lapera E27: USB rechargeable, 350 lm, remote control |
| Paulmann | 1 | Function USB-Strip 30 cm: 5 V USB, 60 lm |
| Parmida | 1 | 2 m 5 V USB COB strip: 600 lm, buttons on the cable, no CE declared |
| Generic (V-TAC) | 3 | E27, GU10 with CRI 95, G9 |

LED strip data in EPREL records refers to a sample length (for example 0.5 m for Govee and 1 m for Tapo), not to the strip as sold. That is why the only strip in the database (Nanoleaf) comes from the manufacturer's data sheet.

## Power banks (`src/data/powerbank.json`)

Common, flat models for the battery base (task 14.4b). Schema and runtime in `src/data/powerbank.ts`, tests in `tests/powerbank.test.ts`.

| Field | Meaning |
| --- | --- |
| `misureMm` | `{ l, w, h }`: length, width, thickness, in decreasing order. |
| `massaG` | Mass (g). |
| `capacitaNominaleMah` | Capacity **at the 5 V output**, or null if not declared. It is not the big number on the box, which refers to the 3.7 V cells. |
| `correnteMaxMa` | Maximum current at 5 V from a single socket, or null. |
| `bassoConsumo` | `{ modo, sourceIds }` or null. `si_spegne`: the manufacturer declares that it switches off by itself with a small load. `modalita_dedicata`: it has a mode for small loads, to be activated by hand. Null = not declared: try it. |

- **Runtime**: `autonomiaPowerBankH(capacitaNominaleMah, watt)` = mAh × 5 V ÷ 1000 ÷ watts. Without the rated capacity it is null, no estimate.
- The user's own measures live in the project, in `lampada.alimentazione` (`energia` = rated capacity).
- **Content (2026-12-29)**: Varta Energy 5000, 10000 and 15000; Xiaomi 22.5W Lite and Mi Power Bank 3 Ultra Compact; TP-Link TL-PB10000 (no rated capacity). None declares `si_spegne`.

## Printers (`src/data/stampante.json`)

- Each entry has `id`, `marca` (brand), `modello` (model), `volumeMm` {x, y, z}, `ugelloMm` (nozzle; null if the manufacturer doesn't declare the standard nozzle), `sourceIds`, `verified` and `checkedOn`. Schema and functions are in `src/data/stampante.ts`.
- `predefinita` (default) is the reference printer (Bambu Lab A1, see [CONTRIBUTING.md](../CONTRIBUTING.md)).
- The project saves the choice in `export.stampante`: an `id` from the list, or `personalizzata` (custom) with the dimensions typed by the user. `profiloStampa()` turns it into the `ProfiloStampa` used by the geometry; if the `id` no longer exists, the default is used.
- To add a printer:
  1. read the build volume and standard nozzle on the official page;
  2. register the source in `sources.json` (category `componenti_stampa`) and run `npm run sources`;
  3. add the entry to the list and run `npm test`.

## Imported models (`paralume.modello`)

A shade can be an STL model made with another program (`src/import/stl.ts`). The mesh is saved in the project already indexed, centred on the axis and with its base at z = 0, as base64 text: `posizioni` (positions) in Float32 and `indici` (indices) in Uint32, little-endian. It has no sources: it is user data.
