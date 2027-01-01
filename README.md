<div align="center">

<img src="public/icone/logo.svg" alt="Lampalux logo" width="96" />

# Lampalux

**Design a lamp. Switch it on before you print it.**

3D-printable lampshades, with the light simulated in your room, by day and by night.

<img src="docs/immagini/bandiera-gb.svg" alt="" height="12" /> <b>English</b> &nbsp;|&nbsp; <a href="README.it.md"><img src="docs/immagini/bandiera-it.svg" alt="" height="12" /> Italiano</a>

[![Latest release](https://img.shields.io/github/v/release/SamuZan/LampaLux?label=release&color=ffd9a3)](https://github.com/SamuZan/LampaLux/releases/latest)
![Licence: MIT](https://img.shields.io/badge/licence-MIT-ffd9a3)
![Platforms: web and Windows](https://img.shields.io/badge/platform-web%20%7C%20Windows-0b0b0d)
![Interface: English and Italian](https://img.shields.io/badge/interface-English%20%7C%20Italiano-55555b)

<a href="https://github.com/SamuZan/LampaLux/releases/latest"><img src="https://img.shields.io/badge/Download%20for%20Windows-ffd9a3?style=for-the-badge&logo=windows&logoColor=0b0b0d&labelColor=ffd9a3&color=ffd9a3" alt="Download Lampalux for Windows" height="40" /></a>
&nbsp;
<a href="https://samuzan.github.io/LampaLux/"><img src="https://img.shields.io/badge/Try%20it%20online-ffd9a3?style=for-the-badge&logo=googlechrome&logoColor=0b0b0d&labelColor=ffd9a3&color=ffd9a3" alt="Try Lampalux online" height="40" /></a>

</div>

<p align="center"><img src="docs/immagini/screenshot/home.png" alt="The start page, with an example lamp lit in a dark room" width="900" /></p>

---

## What it is

Lampalux is a free app for makers who want to design their own lamp without learning complex CAD software. You pick a shape, a bulb and a filament; Lampalux shows you **what light the lamp will give** before you heat up the printer: how bright, what colour, what shadows on the walls, whether the material gets too hot.

It runs entirely in the browser: no server, no account, no data sent anywhere. Your projects stay on your computer (in the browser's storage or in the `.json` files you export).

The story behind the project is in [How Lampalux came about](docs/HOW_IT_STARTED.md).

## Features

| Area | What you get |
|---|---|
| **7-step wizard** | lamp type, shade shape, bulb, material and colours, the room, simulation by night and by day, export |
| **Ready-made examples** | ten lamps to start from, from the Voronoi cylinder to the cordless star, each shown lit on the start page |
| **Drawing and light** | the preview shows the lamp as a technical drawing with its dimensions, or switched on; light and dark theme |
| **Parametric shapes** | profiles, sections, patterns, lithophane layers, threads and bayonets, base and stand, circular LED kits and diffuser |
| **Custom base** | five ready-made models or a base you draw yourself, with checks that keep it printable; powered by cable, by a rechargeable bulb or by a power bank in a compartment under the base |
| **Relief textures** | bricks, wood, stone, weaves and geometric motifs on the side of the base or inside the shade; an editor turns your own photo into a texture, and it stays on your device |
| **Real bulbs and filaments** | a database where every value has a source (EPREL, manufacturer data sheets); you can add your own bulb |
| **Room at night** | light through the shade, shadows on the walls (gobo), illuminance map in lux, optional realistic rendering |
| **Room by day** | sun position for your place and date, CIE sky, light from windows |
| **Safety checks** | heat near the bulb versus the filament's softening temperature, lamp stability, and the space to keep clear around the bulb, lamp holder and cable |
| **Ready to print** | STL, multi-material 3MF for the common slicers (Bambu Studio, OrcaSlicer, PrusaSlicer), IES/LDT, PNG, a printing and assembly guide |
| **Summary sheet** | one A4 page to print or save as PDF: dimensions, bulb, light, parts, filaments with grams and cost, things to buy |
| **Built-in help** | an illustrated guide to the seven steps and a glossary that explains the technical terms |
| **Extras** | A/B comparison, project link, circadian indicator, "recreate the shadow", augmented reality, video of the day |
| **Works offline** | installable web app; after the first visit it also works without internet |

The reference printer is a Bambu Lab A1 with AMS Lite, but other printers and multi-material systems are supported too.

## Screenshots

The interface is in English, in the light and dark themes. The lamp is the "Voronoi cylinder" example, except in the Material step, which shows the "Two-colour wavy hourglass".

<table>
  <tr>
    <td width="50%"><img src="docs/immagini/screenshot/forma.png" alt="Shape: the shade as a drawing with its dimensions, with print checks" /><br /><sub>Shape: the shade as a drawing with its dimensions, with print checks</sub></td>
    <td width="50%"><img src="docs/immagini/screenshot/base.png" alt="Your own base: drag the points to draw its side" /><br /><sub>Your own base: drag the points to draw its side</sub></td>
  </tr>
  <tr>
    <td width="50%"><img src="docs/immagini/screenshot/materiale.png" alt="Material: the lamp switched on, in the colours of the filaments" /><br /><sub>Material: the lamp switched on, in the colours of the filaments</sub></td>
    <td width="50%"><img src="docs/immagini/screenshot/stanza-notte.png" alt="Room at night: the shade casts its pattern on the walls" /><br /><sub>Room at night: the shade casts its pattern on the walls</sub></td>
  </tr>
  <tr>
    <td width="50%"><img src="docs/immagini/screenshot/stanza-giorno.png" alt="Room by day: sun and sky light from the windows" /><br /><sub>Room by day: sun and sky light from the windows</sub></td>
    <td width="50%"><img src="docs/immagini/screenshot/mappa-lux.png" alt="Illuminance map in lux, seen from above" /><br /><sub>Illuminance map in lux, seen from above</sub></td>
  </tr>
  <tr>
    <td width="50%"><img src="docs/immagini/screenshot/export.png" alt="Export: 3MF, STL and the other files" /><br /><sub>Export: 3MF, STL and the other files</sub></td>
    <td width="50%"><img src="docs/immagini/screenshot/scheda.png" alt="Summary sheet to print or save as PDF" /><br /><sub>Summary sheet to print or save as PDF</sub></td>
  </tr>
</table>

## Requirements

- **Graphics with WebGL 2** and up-to-date drivers: it draws the 3D scene. Without it the app shows a flat outline instead of the 3D view. The realistic rendering also needs float textures and at least 4 GB of memory; the app tells you if your device can't do it.
- **Web app**: a recent desktop browser. You install it as an app with Chrome or Edge on a PC or with Chrome on Android; augmented reality needs a phone whose browser supports WebXR.
- **Windows program**: Windows 10 or 11, 64-bit (x64), about 365 MB of disk space, no administrator rights.
- **Printer**: any printer that reads STL or 3MF. Lampalux is designed around a Bambu Lab A1 with AMS Lite (256 × 256 × 256 mm build volume, 0.4 mm nozzle), and other printers and multi-material systems can be chosen in the app.

## Getting started

### Windows program

Lampalux is also available as a program for Windows 10/11 (64-bit): an installer for the current user only (no administrator rights needed) or a portable `.zip`. It works without internet.

The program is not code-signed, so Windows may show the "Windows protected your PC" warning: before going ahead, compare the SHA-256 fingerprint with `SHA256SUMS.txt` taken from the same source you trust. Projects are stored in `%APPDATA%\Lampalux` and are kept when you uninstall.

Full guide (step-by-step install, SmartScreen, uninstall, building and code signing): [docs/WINDOWS.en.md](docs/WINDOWS.en.md).

### Web app, online

Open **[https://samuzan.github.io/LampaLux/](https://samuzan.github.io/LampaLux/)**: nothing to install or sign up for.

- **Installable as an app**: in Chrome or Edge on a PC, or in Chrome on Android, use the install button in the address bar or the browser menu (the app's "Install the app" page explains how).
- **Works offline after the first visit**: the app is stored in the browser and opens without internet; when a new version is online it shows "Update" and waits for you.
- **Your projects stay in that browser.** To take them to another browser, computer or to the Windows program, use **Project → Export project file (.json)** and then **Import project file (.json)**.
- **Privacy**: the app sends no data anywhere. The page is served by GitHub Pages, which, like any web server, logs visits (including the IP address): see [GitHub Pages, data collection](https://docs.github.com/en/pages/getting-started-with-github-pages/what-is-github-pages#data-collection) and the [GitHub privacy statement](https://docs.github.com/en/site-policy/privacy-policies/github-general-privacy-statement).

The online version can be newer than the latest release for Windows: some of the features described here may reach the Windows program with the next release.

### Web app, from the source code

You need [Node.js](https://nodejs.org/) 22.12 or later.

```powershell
npm install
npm run dev
```

Open http://localhost:5173. To try it from a phone on the same network: `npm run dev -- --host`.

## Limits and accuracy

- **The light figures are estimates**, roughly ±20–30% without calibrating your filament; they are not certified lighting calculations. Calibrating the material with a phone light meter brings them closer.
- **Manufacturers' data can change.** Every bulb and filament value has its source and the date it was checked (the Data sources page); a bulb or a filament colour may differ from the one you buy.
- **Heat and stability checks are cautious guides**, not safety certifications: the thresholds are the app's own choices, not taken from a standard. Use bulbs that stay cool (LED) and follow the bulb maker's limits.
- **Recommended lux levels are indicative** and do not replace the lighting standards.
- Known simplifications of the physics are listed in [docs/fisica.en.md](docs/fisica.en.md).

## For developers

<details>
<summary><b>Commands</b></summary>

| Command | What it does |
|---|---|
| `npm run dev` | development server (regenerates the credits data first) |
| `npm run build` | type check + production build in `dist/` |
| `npm run preview` | serves the build in `dist/` |
| `npm run typecheck` | type check (app, tests, configuration) |
| `npm test` | tests with Vitest |
| `npm run lint` / `npm run format:check` | ESLint / Prettier |
| `npm run licenses` | regenerates the Credits page data and `public/THIRD_PARTY_LICENSES.txt` |
| `npm run sources` | regenerates `docs/FONTI_DATI.md` from `src/data/sources.json` |
| `npm run texture -- <folder>` | converts the relief textures in `src/data/texture/` again from the downloaded originals (outside the repository) |
| `npm run icone` | regenerates the installable app's PNG icons in `public/icone/` from `logo.svg` |
| `npm run desktop` | runs the Windows shell without packaging |
| `npm run dist:win` | builds the Windows installer and `.zip` in `release/` (first run `node node_modules/electron/install.js` once) |

</details>

<details>
<summary><b>Project structure</b></summary>

```
src/
  app/        wizard, header, example gallery
  steps/      one component per step (Step1Tipo … Step7Export) and the results panels
  pages/      start page, Guide, Install the app, Credits, Data sources
  ui/         reusable components (Slider, Tooltip, GlossaryTerm, ColorWheel, SourceLink…)
  geometry/   shade, patterns, fittings, base and stand (in a Web Worker, with manifold-3d)
  physics/    photometry, transmission, colour, room, sun and sky (pure functions, with tests)
  render/     Three.js scene, gobo, heatmap, realistic rendering
  confronto/  A/B comparison of two projects
  import/     reading IES and EULUMDAT files
  export/     STL, ZIP, 3MF, IES, LDT, PNG, summary sheet
  data/       bulbs, filaments, printers, multi-material systems, sources, glossary, examples
  store/      Zustand state, project archive, migrations
  i18n/       interface texts (it.json, en.json)
desktop/      Windows shell (Electron)
public/       app icons (`icone/`), licence texts (generated)
scripts/      generators for credits, sources, icons and the preview image
docs/         specification, physics, database, architecture, data sources (generated)
tests/        Vitest tests
```

Units: millimetres for the lamp, metres for the room, lumen/lux/candela/kelvin for light. The service worker that makes the app work offline only exists in the build (`npm run build` + `npm run preview`), not in `npm run dev`.

</details>

<details>
<summary><b>Adding bulbs, filaments, printers</b></summary>

Basic rule: **no technical data without a source**. Every entry has `sourceIds` (ids from `src/data/sources.json`), `verified` (true only if every value comes from those sources) and `checkedOn` (date of the check). After adding a source run `npm run sources`, after every change `npm test`: the tests check the schema, that the sources exist and that the data is consistent.

- **Bulbs** (`src/data/bulbs/<manufacturer>.json`): start from the EPREL number (on the box or the energy label) and read the record on eprel.ec.europa.eu.
- **Filaments** (`src/data/filaments/<brand>.json`): technical data sheet (Tg, density), colour table (HEX) and, if published, the manufacturer's TD.
- **Printers** (`src/data/stampante.json`) and **multi-material systems** (`src/data/multimateriale.json`): build volume, nozzle, number of filaments and compatible printers from the official page.

Step-by-step details: [docs/database.en.md](docs/database.en.md).

</details>

Rules and conventions for contributing: [CONTRIBUTING.md](CONTRIBUTING.md). How the app works inside: [docs/architettura.en.md](docs/architettura.en.md). The physics of light: [docs/fisica.en.md](docs/fisica.en.md).

## Bugs and ideas

Found a mistake, a wrong figure or a bulb that's missing? Open an [issue on GitHub](https://github.com/SamuZan/LampaLux/issues): say what you did, what you expected and, if you can, attach the project file (`.json`) or a screenshot. Ideas for new features are welcome there too.

## Licence

Lampalux is free software, released under the **MIT licence** ([`LICENSE`](LICENSE)), © 2026 Samuel. Anyone may use, copy, modify, redistribute and sell it, also inside other programs, as long as they keep the copyright notice and the licence text. The software is provided "as is", without warranty.

The MIT licence covers Lampalux's own code. Third-party parts keep their own licences, listed on the Credits page and in `THIRD_PARTY_LICENSES.txt`: in particular the two CIE tables in `src/physics/data/` (CC BY-SA 4.0), the fonts (SIL OFL 1.1) and, in the Windows version, Electron and Chromium (`LICENSE.electron.txt`, `LICENSES.chromium.html`; Chromium's LGPL parts are described in `licenze/LEGGIMI-LGPL.txt`). Programs licensed under AGPL/GPL (Bambu Studio, OrcaSlicer, PrusaSlicer…) were only read as documentation of the 3MF format: no code was copied.
