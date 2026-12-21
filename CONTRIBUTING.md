<img src="docs/immagini/bandiera-gb.svg" alt="" height="12" /> <b>English</b> &nbsp;|&nbsp; <a href="CONTRIBUTING.it.md"><img src="docs/immagini/bandiera-it.svg" alt="" height="12" /> Italiano</a>

# Contributing to Lampalux

Thanks for your interest. Lampalux is an app for non-expert makers: every number it shows must have a source, every technical term an explanation, and the app must run entirely in the browser, with no server. The rules below are there to keep it that way.

Setup, commands and folder structure are in the [README](README.md). How the app works inside: [docs/architettura.en.md](docs/architettura.en.md).

The code (file names, identifiers, comments) is in Italian; the interface is in Italian and English.

## Before every change

- `npm run typecheck`, `npm test`, `npm run lint` and `npm run format:check` must pass. Tests are never disabled or deleted to make them pass.
- Small changes on a single topic; short commit messages.
- If a change is visible in the browser, try it at 375 px and at 1280 px, with the light and the dark theme.

## Technical data: never without a source

- No made-up technical data: lumen, CCT, CRI, TD, Tg, density, product codes, URLs. Without a source, the entry is not added.
- Every database entry (`src/data/bulbs/`, `src/data/filaments/`, `src/data/presets/`, `src/physics/data/`) has `sourceIds` pointing to `src/data/sources.json`, plus `verified` and `checkedOn`. `verified: true` requires a primary source (manufacturer data sheet or documentation, official table). Schemas and fields: [docs/database.en.md](docs/database.en.md).
- Physical constants (`src/physics/constants.ts`) and the values in the code of `src/physics/` cite their source with `sourceId:`.
- **New source**: an entry in `src/data/sources.json`, then `npm run sources` (regenerates [docs/FONTI_DATI.md](docs/FONTI_DATI.md)). The sources test checks that every id exists and that the document is up to date.
- Design choices (thresholds, margins, cautious values) are not technical data: write them as such in the code and explain them in the documentation.

## Critical parts

`src/physics/` (photometry, transmission, colour, room) and `src/render/shaders/` (GLSL) are the heart of the results. Touch them only if the change really requires it, with tests and with the explanation in [docs/fisica.en.md](docs/fisica.en.md). Physics functions are pure, with no React or Three.js, and always have a test.

## Conventions

- **Internal units**: millimetres for the lamp geometry (suffix `Mm`), metres for the room (`M`), degrees (`Deg`), kelvin (`K`); lumen, lux and candela for light. Conversions happen only at the boundaries: interface and export.
- **Texts**: no interface text written inside components. They go in `src/i18n/it.json`, which is the reference, and then in all the other languages (`en.json`, …) with the same keys, the same `{name}` placeholders and the same `[[id]]` terms (checked by `tests/lingue.test.ts`).
- **Technical terms**: every term shown must exist in the glossary (`src/data/glossary.it.json` and the other languages) and be wrapped in `<GlossaryTerm id="…">`, or written `[[id|word]]` in texts shown with `<TestoConTermini>`.
- **Sourced data in the interface**: shown with `<SourceLink id="…">` next to it.
- **Parameters**: each one has a label, default value, minimum, maximum, step, unit and tooltip key.
- **Heavy geometry**: always in the Web Worker (`src/geometry/worker.ts`), never on the main thread.
- **React components**: functional, typed props, no `any`.
- **Reference printer**: Bambu Lab A1 with AMS Lite (256 × 256 × 256 mm plate, 0.4 mm nozzle). It is the default for new projects and for tests; print dimensions (ribs, tabs, thicknesses) start from the 0.4 mm nozzle.
- **Accessibility**: accessible roles and names on controls, WCAG AA contrast, "reduce motion" respected.

## Dependencies and licences

Lampalux is released under the [MIT](LICENSE) licence. Everything that goes into the app must be compatible with it.

- **Allowed licences** for dependencies: MIT, BSD, ISC, Apache-2.0, MPL-2.0, CC0, Unlicense, BlueOak-1.0.0; SIL OFL for fonts.
- **Not allowed** (unless an exception is discussed and documented): GPL, LGPL, AGPL, CC-BY-NC, CC-BY-SA, unknown licences.
- **Exceptions already approved**:
  - `sharp` (LGPL in the libvips binaries): installed but not distributed;
  - Electron/Chromium in the Windows version: some parts of Chromium are LGPL (FFmpeg in `ffmpeg.dll`, parts of WebKit/Blink); the package includes `licenze/LEGGIMI-LGPL.txt` with versions and sources;
  - two CIE tables (`src/physics/data/cie-d65.json`, `cie-s026-melanopica.json`) under CC BY-SA 4.0, in separate files.
- After adding, removing or updating a dependency: `npm run licenses`. The tests fail if a licence that is not allowed appears.
- **Code copied or adapted** from other projects: a comment at the top of the file with URL, licence, author and version or commit, and an entry in `src/data/credits.manual.json`. The same allowed licences apply: **no GPL or AGPL code** (for example from Bambu Studio, OrcaSlicer, PrusaSlicer or Kromacut, which were only read as references).

## Documentation

Each document has an Italian version (`.md`) and an English one (`.en.md`).

| File | Contents |
|---|---|
| [docs/HOW_IT_STARTED.md](docs/HOW_IT_STARTED.md) | How it started and how it was developed |
| [docs/SPECIFICA.en.md](docs/SPECIFICA.en.md) | What the app must do |
| [docs/architettura.en.md](docs/architettura.en.md) | State, saving, components, geometry, rendering, comparison, Windows version |
| [docs/fisica.en.md](docs/fisica.en.md) | Physical models and approximations |
| [docs/database.en.md](docs/database.en.md) | Schemas of the technical data |
| [docs/formati-3mf.en.md](docs/formati-3mf.en.md) | 3MF files for the different slicers |
| [docs/FONTI_DATI.md](docs/FONTI_DATI.md) | List of sources (generated, in Italian) |
| [docs/WINDOWS.en.md](docs/WINDOWS.en.md) | Windows version: installing and building |
