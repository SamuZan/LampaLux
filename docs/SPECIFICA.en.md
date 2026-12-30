<img src="immagini/bandiera-gb.svg" alt="" height="12" /> <b>English</b> &nbsp;|&nbsp; <a href="SPECIFICA.md"><img src="immagini/bandiera-it.svg" alt="" height="12" /> Italiano</a>

# Specification: Lampalux – parametric lamp generator with light simulation

> Full project specification: what Lampalux must do. It is the reference for every phase. The contribution rules are in [CONTRIBUTING.md](../CONTRIBUTING.md), the architecture in [architettura.en.md](architettura.en.md).
>
> This is a translation of the original brief, which was written in Italian and addressed to the AI assistant that wrote the code. Where field names, file names or values appear in code style they are kept as in the code.

---

## Role and goal

You are a senior developer expert in web 3D graphics (Three.js), photometry and 3D printing. You must build **Lampalux**: a web app, in Italian, for designing parametric 3D-printable lamps (STL/3MF) that **simulates the light produced** by the lamp. The simulation takes into account the bulb, the material and the thickness of the shade, and shows how the lamp lights a room by day and by night.

The end user is a maker, not a lighting engineer. They own a Bambu Lab A1 printer with AMS Lite. Every step must be explained simply.

**Before writing code**: read the whole document, propose a work plan divided into phases and a folder structure, ask me about anything ambiguous and wait for my confirmation. Then proceed one phase at a time. At the end of each phase show what works and how to try it, then run the tests.

---

## Technical stack (proposed, you may justify alternatives)

- Vite + TypeScript (strict) + React
- Three.js through React Three Fiber + drei
- `three-gpu-pathtracer` for the realistic rendering mode
- `manifold-3d` (WASM) for robust booleans and always "manifold" (printable) meshes
- `suncalc` for the sun position
- Zustand for state, Vitest for tests
- Fully local operation, in the browser, without a backend. Projects saved in IndexedDB and exportable/importable as `.json` files
- Responsive interface: it must also work on a smartphone (with reduced graphics quality)

---

## App structure: step-by-step wizard

The app is a **wizard** with a progress bar. You can go back at any time, and the 3D preview always stays visible beside it (or above it, on mobile). The Back and Next buttons stay visible while the panel scrolls. A new project already has a bulb and a filament, so the results are there straight away; if a needed choice is missing in a step already passed, the bar marks it with “!” instead of ✓.

Each step contains:
- a title and a short explanation (2–3 sentences) of what is being decided and why it matters;
- for each parameter: label, sensible default value, unit, allowed range and a **(?)** icon with a tooltip;
- **difficult words** (e.g. lumen, lux, CCT, CRI, Beer-Lambert, manifold, vase mode, UGR, daylight factor) highlighted and clickable: they open a side **glossary** with a simple definition, a practical example and, where useful, a small diagram;
- clear warnings (yellow = caution, red = problem) when a choice is risky, for example "wall too thin for the A1" or "halogen bulb in a PLA shade: risk of deformation".

### Step 1 – Lamp type
- **Floor**: the shade rests directly on the floor, with feet or an integrated base.
- **With a stand / stem**: adjustable stem height, base diameter and shape. The stem can be printed in segments with a threaded or bayonet joint, or be a commercial tube with a diameter of choice.
- (extra) **Table** and **pendant** (height from the ceiling, cable length).
- **Stability** check: calculation of the centre of gravity (considering the estimated weight of filament, holder and bulb) and a tipping warning. If the base is too light, suggest increasing its diameter or adding ballast (for example a cavity to fill with sand).
- **Base** in two ways. **Ready-made base**: model, measures and ballast. **Create your own**: plan, side drawn with points, height, cable exit. For the floor lamp the plan can follow the shade.
  - Guidelines always in view ("Design checks"): height, walls, top, overhangs, cable, plate, stability. What can be corrected is corrected in the preview and in the files; "Fix" writes it into the drawing.
- **Power**: cable; a **rechargeable bulb** (closed base, no electrical parts: the recommended choice); a **power bank** in a compartment under the base, only for 5 V USB lights. The app does not design circuits.
- **Relief textures** on the **side** of the base (table, stand) or plinth (floor); the top face and the stem stay smooth.
  - Catalogue included in the app: geometric motifs drawn by the code and **CC0-only** height maps (Poly Haven, ambientCG), with author and licence next to the choice and in the credits. No network requests.
  - Settings: depth (0.2–2 mm), repeat width (5–100 mm, adapted to a whole number of repeats around: no seam), quarter turn, inversion, motif parameters.
  - **Own textures**: an editor turns a photo or a logo into a repeatable pattern (crop, even light, levels, steps, "make it repeat"). They stay in the browser, in a collection of 30 at most, and the project keeps a copy; the photo's metadata, location included, is dropped.
  - Printability: the relief only sticks out (walls never get thinner), grows at most at 45° in print direction, leaves 1 mm smooth at the top and bottom and the cable exit clear. Weight, cost, stability and size take it into account.

### Step 2 – Shade shape (parametric generator)
- Profile: cylinder, cone, sphere, barrel, hourglass, or a **free curve** with draggable control points (spline).
- Section: circle, N-sided polygon, star, superellipse.
- Combinable modifiers: twist, vertical and horizontal waves, ribs, facets, organic noise.
- **Hole/cut-out patterns**: grid, hexagons, Voronoi, spirals, motifs from a greyscale image, with density and size varying along the height.
- **Variable thickness** (lithophane): layers of images, texts and textures (the same catalogue as the base) on the **inner** surface; the outside stays smooth. More thickness means less light.
- **Vase mode** (single wall) or a wall with a set thickness.
- Integrated **lamp holder**: E27, E14, GU10, G9, LED strip, **flat circular LED module** (kit with CE marking, see step 3). It includes cable passage, ventilation and minimum distance between bulb and wall. For the LED module the holder is a printed **insert**: seat for the disc with clearance, fixing as provided by the kit (screws, magnets on a steel plate, clips), space and exit for the driver if it is external, ventilation behind the circuit, emitting side facing down or up.
- **Diffuser** (optional): a hollow cylinder printed separately, open or closed at the top, that fits onto a **circular guide** made on the holder or on the LED module insert. It softens the light and the shadows of the shade. Parameters: diameter, height, thickness (vase mode recommended), top closure, fit clearance, its own filament (usually translucent). Checks: the diffuser sits between bulb and shade with the minimum distance from both, fits the A1 plate, and the estimated temperature at its wall stays below the Tg of its filament.
- Printability checks on the Bambu A1 (volume 256×256×256 mm): overhangs beyond 45°, minimum thickness relative to the nozzle, maximum dimensions. If the object doesn't fit the plate, propose splitting it into parts with joints.

### Step 3 – Bulb (database)
- **Database of bulbs by manufacturer** (DIALux style): Philips (including Hue), Osram/Ledvance, IKEA (TRÅDFRI / DIRIGERA), Xiaomi/Yeelight, Govee, Nanoleaf, TP-Link Tapo, Shelly, and generic bulbs.
- Fields for each bulb: manufacturer, model, code, base, type, power (W), flux (lm), CCT or CCT range, CRI, beam angle, dimmable yes/no, control type, dimensions (to check the fit in the shade), estimated operating temperature, link to the data sheet and **verification date**.
- **IMPORTANT – no invented data**: values must be taken from official data sheets, with the source URL. If you can't verify a figure, mark it as "estimated" and show it that way in the interface too. A small but correct initial database (about 30–50 bulbs) is better. The database is a separate, documented JSON file, easy to extend.
- The user can add **custom bulbs** and **import IES (.ies) and EULUMDAT (.ldt) files** provided by manufacturers.
- Filters: manufacturer, base, lumens, smart yes/no, control type.
- **Flat circular LED kits with CE marking**: disc modules (LED circuit with or without an integrated driver) to mount instead of the bulb. Extra fields compared with bulbs: disc diameter and thickness, type of fixing and its dimensions (screw spacing and diameter, magnets), integrated or external driver with its dimensions, power supply (230 V mains or low voltage), emitting side and angle, **CE marking declared by the manufacturer** with its source (data sheet or declaration of conformity). Only kits with the CE marking written in a consultable source enter the database. The interface explains that the marking applies to the kit, **not** to the finished lamp built by the user, and that the connection to the mains must be made according to the kit's instructions or by a competent person.
- In the simulation the module is an **extended flat source** (a disc emitting from one side only), not a point: softer shadows and a different distribution from a bulb.

#### Controls depending on the bulb type
- **Not dimmable**: on/off only, with fixed values.
- **Dimmable (intensity only)**: intensity slider from 0 to 100%. For "dim-to-warm" LEDs, the light also gets warmer as the intensity is lowered.
- **Tunable white**: slider from warm to cool light, within the declared CCT range (e.g. 2200K–6500K), plus the intensity slider.
- **RGB / RGBW / RGBCCT**: **colour wheel** (hue and saturation) plus a brightness slider. For RGBW also switching to white. Show a warning if the chosen colour greatly reduces the real lumens (a saturated blue LED emits far fewer perceived lumens than white).
- Quick presets: "reading", "relax", "dinner", "night".

### Step 4 – Material (filament database)
- **Filament database** by brand and line: Bambu Lab (PLA Basic, PLA Matte, PLA Translucent, PETG HF, PETG Translucent…), Prusament, Polymaker, eSun, Sunlu, Elegoo, plus generic entries by type.
- Fields: brand, line, type, colour (name + hex), **light transmission**, glass transition (Tg) or deflection temperature, density (to estimate weight and cost), link to the source.
- For transmission, use as a starting point the **TD (Transmission Distance)** value from the HueForge community, if available and if the licence allows it (check and cite the source), converted into an absorption coefficient. Otherwise use typical values by type and colour, marked as "estimate".
- Several colours per zone (e.g. bands or gradients) with the chosen printer's **multi-material system** (Bambu Lab AMS and AMS lite, Prusa MMU3 or INDX, Creality CFS, Anycubic ACE Pro, Elegoo CANVAS, Flashforge IFS, QIDI Box, tool-changer printers) or, without an automatic system, with a **colour change at a height** (the printer pauses and you change the spool by hand). List with sources in `src/data/multimateriale.json`; 3MF export with the colours already assigned.
- **Material calibration**:
  1. the app generates a stepped STL sample (e.g. 0.4 / 0.8 / 1.2 / 1.6 / 2.0 mm);
  2. the user prints it with their own filament and measures the lux through each step with a light-meter app on the smartphone (give step-by-step instructions: same lamp, same distance, dark room, a measurement without the sample as reference);
  3. the app calculates the real coefficients and saves them as a "calibrated personal material".
- Explain that layer height, infill, number of walls and orientation change the transmission. Point to vase mode as the most predictable case.
- **Thermal check**: compare the estimated bulb temperature with the material's Tg (PLA ~55–60 °C, PETG ~80 °C, ASA ~100 °C) taking into account the distance from the wall and the ventilation. Block or warn in risky cases, for example a halogen or incandescent bulb in PLA.

### Step 5 – Room
- Dimensions (width, depth, height) and presets: bedroom, living room, study, corridor.
- Colour or reflectance of walls, ceiling and floor, with presets (white ~80%, light wood ~40%, concrete ~30%…).
- **Windows and doors**: any number; for each, wall, position, width, height, height from the floor, type of glazing (single/double, transmission), curtains or shutters (open, closed or partial). Doors can be open or closed.
- Position of the lamp in the room, draggable, and rotation.
- Optional simple furniture (table, sofa, bed as blocks) to see shadows and lux on work surfaces.
- **Geographic location and orientation** of the room (compass, city or coordinates), used for the sun.

### Step 6 – Simulation and results
#### Night mode
- The lamp's light in the dark room.
- **Projection of the shade's shadows** on walls, ceiling and floor. From the centre of the bulb a **shade transmission cubemap** is generated (transparent at the holes, attenuated according to thickness and material, coloured according to the filter), used as a "gobo" for the point light in a custom shader.
- **Windows at night** behave as weak mirrors (about 4% for each glass surface, considering single or double glazing): you see the lamp's reflection.
- **How much light leaves through the windows**: lumens lost outside, with a "seen from outside" preview of the lit window.

#### Day mode
- Sun calculated with `suncalc` for date, time and location. Sky with a simplified model (e.g. CIE clear/overcast).
- **Light entering through windows and doors**: lux map and **daylight factor** (explained in the glossary).
- **The lamp's shadow cast by the sun**: rays passing through the window hit the shade and project its pattern (holes and transparency) onto the floor or the walls.
- **Time slider** to animate the time of day and the date, and see how light and shadows change.

#### Numerical indicators (results panel)
- Lumens emitted by the bulb and **effective lumens leaving** the shade, with % loss.
- Average, minimum and maximum **lux** on floor and work plane, with a false-colour map (heatmap) that can be switched on.
- **Luminance of the shade surface** (cd/m²) and a glare estimate, in a simple form: "glaring / ok / soft".
- **Final perceived colour** (swatch + approximate CCT) after the material filter.
- Comparison with recommended levels (e.g. reading ~300–500 lux, living room ~100–200 lux), presented as indications, not as standards.
- Consumption (W) and estimated annual cost based on hours of use and energy price, both adjustable.
- Weight, filament (g) and filament cost.

#### Rendering modes
- **Fast** (real time, rasterisation with the gobo): for changing parameters.
- **Realistic** (progressive path tracing with bounces on the walls): for a "photographic" view, started with a button.

### Step 7 – Export
The files to print (3MF and STL) stand out at the top; below them, the print settings, the other files and the instructions for the slicer.
- **STL** and **3MF** for the chosen slicer family (Bambu Studio/OrcaSlicer and derivatives, PrusaSlicer, standard 3MF for Cura and others): colours and filaments per zone or colour changes at the boundary heights and, if the format allows it, recommended settings (vase mode, layer height, bottom and top layers).
- Separate parts if needed: shade, base, stem segments, holder adapter, LED module insert, diffuser (with its filament and recommended settings, e.g. vase mode).
- **IES file** (LM-63 format) generated by the simulation, for use in DIALux evo or Blender. Explain in the glossary what it is and what it is for.
- Screenshots and PNG renders of the room and the lamp.
- `.json` project that can be saved and reloaded.
- Printable summary sheet (PDF or print page): dimensions, material, bulb, results, list of components to buy (holder, cable, switch, ballast).

---

## Physical model (to implement and document in `docs/fisica.md`)

1. **Source**: bulb as a point source (or small sphere) with flux Φ in lumens. Isotropic distribution, from the declared beam or from an imported IES file.
2. **Colour**: approximate bulb spectrum (black body for the CCT; for RGB, typical LED primaries). Multiplication by the material's spectral transmission, in at least 3 RGB bands, ideally about 8 bands in the visible range. Conversion to displayed colour and to lumens through the eye sensitivity curve V(λ).
3. **Shade wall**: transmission T = (1 − R)² · e^(−α·d), where d is the thickness crossed (taking the angle of incidence into account) and α comes from the database or from calibration. PLA scatters a lot: transmitted light must be treated as diffuse (Lambertian).
4. **Holes**: open fraction of the solid angle seen from the bulb, i.e. unattenuated direct light.
5. **Internal bounces**: integrating-cavity model. Light reflected inside has more chances to get out. Return the total output flux.
6. **Room**: direct illuminance (inverse-square law × cosine) plus interreflections (simplified radiosity method or path tracing).
7. **Day**: direct solar radiation and diffuse sky radiation, glass transmission, calculation of the daylight factor.

**Accuracy**: state in the interface that these are estimates (roughly ±20–30% without calibration), not certified calculations.

**Tests**: verify with analytical cases. Examples: closed sphere with uniform thickness and the result expected from Beer-Lambert; shade without material, hence 100% of the flux; lux at a known distance from an isotropic source; energy conservation (output light can never exceed input).

---

## Information pages: "Credits and licences" and "Data sources"

Two pages reachable at any time from the **Info** menu (ⓘ icon in the header) and from a link in the footer. They are not part of the wizard.

### A. "Credits and licences" page

**Purpose**: acknowledge other people's work and meet the obligations of open-source licences (MIT, BSD and Apache-2.0 require the copyright notice and the licence text to be reproduced when the app is distributed).

**Content, in this order:**
1. **Lampalux**: name, version (from `package.json`), git commit hash and build date, app licence (`LICENSE` file in the root, full text can be opened). If the `LICENSE` file isn't there, show "Licence to be defined".
2. **Libraries used by the app** (generated automatically): a card for each production dependency, including indirect dependencies, with:
   - name and version;
   - licence (SPDX identifier, e.g. `MIT`, `Apache-2.0`, `MPL-2.0`) with a coloured badge;
   - author or copyright holder;
   - link to the repository and the homepage;
   - full licence text in a collapsible panel;
   - for Apache-2.0 licences, also the content of the `NOTICE` file, if present.
   - Direct dependencies (those in `package.json`) go at the top; indirect ones in a collapsible section "Indirect dependencies (N)".
   - At the top, a search box and a filter by licence type.
3. **Development tools and precomputed data**: tools used only to generate files included in the app, for example the colour-science Python library for the CIE tables. Give name, licence, link and what was generated.
4. **Reference and inspiration projects**: projects consulted for ideas (vasemaker, LumaForge, TD calibration sample on Printables). For each: author, link, licence if known, and the exact wording **"Consulted as a reference, no code copied"** or **"Code adapted in: `path/file.ts`"**.
5. **Fonts and icons**, if any: name, author, licence (e.g. SIL OFL for Google fonts), link.
6. A **"Download all licences (.txt)"** button that downloads `THIRD_PARTY_LICENSES.txt`.

**Implementation:**
- Script `scripts/genera-licenze.mjs`, using `license-checker-rseidelsohn` (or `rollup-plugin-license` inside Vite: evaluate and justify the choice) **only on production dependencies**. It produces:
  - `src/data/generated/licenses.json` (data for the page);
  - `public/THIRD_PARTY_LICENSES.txt` (full text of all licences).
- The script runs automatically before `dev` and `build` (npm scripts `predev` and `prebuild`) and can be run by hand with `npm run licenses`.
- Non-npm entries (points 3, 4 and 5) live in `src/data/credits.manual.json`, edited by hand.
- **Rule on copied or adapted code**: if a file contains code taken or adapted from another project, it must have a header comment with source URL, licence, author and commit or version. An entry must also be added to `credits.manual.json`. Before copying, check that the licence is compatible:
  - allowed: MIT, BSD-2/3, ISC, Apache-2.0, MPL-2.0 (MPL-2.0 only without modifying its original files, or by publishing the changes to those files), CC0, Unlicense, SIL OFL for fonts;
  - **forbidden unless an exception is approved by the author**: GPL, LGPL, AGPL, CC-BY-NC, CC-BY-SA, proprietary licences, missing or unknown licence.
- **Automatic test** (`tests/licenze.test.ts`): fails if a production dependency
  - has no recognised licence (`UNKNOWN`, `UNLICENSED`, empty);
  - has a licence in the forbidden list;
  - doesn't appear in `licenses.json` (i.e. the script wasn't rerun).

### B. "Data sources" page

**Purpose**: transparency. For every number the app uses (a bulb's lumens, a filament's TD, CIE tables, recommended lux levels) the user must be able to see **where it comes from, when it was verified and how reliable it is**.

**Single source registry**: `src/data/sources.json`. Each source has (field names and values are in Italian, as in the code):
```json
{
  "id": "prusa-td-hueforge",
  "titolo": "Valori di trasparenza dei filamenti e codici esadecimali di HueForge",
  "editore": "Prusa Research",
  "url": "https://help.prusa3d.com/it/article/valori-di-trasparenza-dei-filamenti-e-codici-esadecimali-di-hueforge_762314",
  "tipo": "documentazione_produttore",
  "consultatoIl": "2026-11-02",
  "licenzaOTermini": "Da verificare – usati singoli valori citando la fonte",
  "datiUsati": "Valore TD e codice HEX dei filamenti Prusament",
  "affidabilita": "alta",
  "note": ""
}
```
(`titolo` title, `editore` publisher, `tipo` type, `consultatoIl` date consulted, `licenzaOTermini` licence or terms, `datiUsati` data used, `affidabilita` reliability.)
- `tipo` can be: `scheda_tecnica_produttore` (manufacturer data sheet), `documentazione_produttore` (manufacturer documentation), `database_community`, `norma_o_standard` (standard), `pubblicazione_scientifica` (scientific publication), `tabella_ufficiale` (official table, e.g. CIE), `misura_utente` (user measurement, calibration), `stima_interna` (internal estimate: a calculated or typical value, with the method explained in the `note` field).
- `affidabilita`: `alta` (high, official data), `media` (medium, community or typical values), `bassa` (low, estimate).

**Data ↔ sources link:**
- Every bulb, filament, room preset (reflectances) and physics table has the field `sourceIds: string[]` pointing to the registry `id`s, plus `verified: boolean` and `checkedOn: "YYYY-MM-DD"`.
- Physical constants in the code (e.g. PLA refractive index, typical glass reflectance, typical Tg) live in `src/physics/constants.ts`. Each has a comment with `sourceId` and is listed on the page.
- **Technical standards** (e.g. UNI EN 12464-1 for recommended lux) are protected by copyright. They are only cited as a reference, with rounded indicative values, without reproducing their tables. The app must say "indicative values, they do not replace the standard".
- Data entered by the user (custom bulbs, calibrated materials) is marked as `misura_utente` and stays only in their browser.

**Page content:**
1. A short introduction: how to read the sources and what verified, estimated and reliability mean.
2. A numerical summary: number of bulbs and filaments, how many verified and how many estimated, date of the oldest check.
3. Sources grouped by category (Bulbs, Filaments, Physics and colour, Sun and sky, Room and light levels, User measurements). For each: title, publisher, link, date consulted, type, reliability, licence or terms, what is used and **how many entries use it** (clickable: opens the list of entries).
4. A **"Limits and accuracy"** section: simulations are estimates (about ±20–30% without calibration); manufacturers' data can change; how to report an error.
5. Search and filters by category and reliability.

**Links from the rest of the app**: wherever a figure taken from a source appears (bulb card, filament card, results panel), there is a small "source" icon that opens the Sources page already positioned on the right source (anchor `#fonte-<id>`).

**Implementation and checks:**
- Validator (zod) with a test (`tests/fonti.test.ts`) that fails if:
  - an entry uses a `sourceId` that doesn't exist in the registry;
  - an entry with `verified: true` doesn't have at least one source of type `scheda_tecnica_produttore`, `documentazione_produttore` or `tabella_ufficiale`;
  - a source in the registry isn't used by any entry (reported as a warning, not an error);
  - `consultatoIl` is missing or the URL is invalid.
- Script `scripts/genera-fonti-md.mjs` that generates `docs/FONTI_DATI.md` (readable version on GitHub) from `sources.json`. Run with: `npm run sources`.

## General requirements
- Interface **in Italian**, with texts and glossary in separate files (ready for translation into other languages).
- Light/dark theme, basic accessibility (contrast, keyboard navigation).
- Performance: mesh regeneration in a Web Worker, low-resolution preview while dragging sliders and high resolution on release.
- The development PC has an RTX 5070 Ti, but the app must degrade acceptably on a laptop or a smartphone too.
- Commented code in the physics parts and a `README.md` with start-up instructions, project structure and how to add bulbs and filaments to the databases.

## Suggested phases
1. App skeleton, wizard, glossary, project saving.
2. Shade generator plus base/stand, printability checks, STL/3MF export.
3. Bulb database and controls (dimmer, tunable white, RGB wheel).
4. Filament database, transmission model, calibration, thermal check.
5. Room with windows and doors, night simulation with shade shadows, indicators.
6. Day simulation (sun, sky, shadows from the window, time slider).
7. Path tracing, IES export, summary sheet, polish and tests.

## Extra ideas (to propose after the main core)
- **A/B comparison** between two projects side by side (e.g. two materials or two patterns).
- **"Evening/circadian light" indicator**: how much blue component there is, with advice for the evening.
- **Preset gallery** of ready-made lamps to start from.
- **Lithophane from a photo** on the shade, with a preview of how it looks when lit.
- **"Recreate the shadow" mode**: you upload an image and the app generates the holes so that the projection on the wall reproduces it.
- **Installable and offline app (PWA)**: it installs on PC and phone and works without internet.
- **Sharing via link**: the project compressed in the address, without going through a server.
- **Augmented reality preview (WebXR)**: the lamp at full size in the real room, filmed by the phone camera.
- **Video of the day**: recording of the animation from morning to evening in a WebM file.

The extra ideas were developed in phase 8, flat circular LED kits and the diffuser in phase 9.
