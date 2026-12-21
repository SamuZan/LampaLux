# How Lampalux came about

## The idea

Lampalux was conceived by Samuel, a building engineering and architecture student who has always loved 3D modelling.

With today's user-friendly 3D printers, printing has become very easy; modelling, much less so. CAD and BIM programs (Fusion, Rhino and others) are making complex shapes easier to create, partly thanks to artificial intelligence, but they are still paid software and still require a technical background.

Lampalux is meant for people who want to get into DIY lamps without knowing how to use complex software: plenty of design freedom, without getting too technical.

Then there is the part that, when the project started, the author had not found in any other program: **the light**. Anyone with a 3D printer can print a lampshade, but before printing it they don't know what light it will give: how bright it is, what colour, what shadows it draws on the walls, whether the material gets too hot. Lampalux helps you find out **before heating up the printer** whether what you want to make to light a room will actually work.

## Who it is for

For makers who are not experts in lighting or 3D modelling. That is why:

- the app guides you step by step, in 7 steps: lamp type, shape, bulb, material and colours, the room at night, the room by day, files to print;
- every technical term (lumen, colour temperature, reflectance…) has a plain explanation in the glossary;
- every number shown says where it comes from.

The reference printer is a Bambu Lab A1 with AMS Lite, but the app knows other printers too and prepares files for the most common slicers.

The app is available in Italian and English.

## How it was developed

- **A specification written by the author** ([SPECIFICA.md](SPECIFICA.md), in Italian): what the app must do, for whom, and by which rules.
- **Written with an AI assistant** ([Claude Code](https://claude.com/claude-code), by Anthropic): the author is a building engineer by training with no programming background, so the code was written by the assistant, starting from the author's ideas and following the author's decisions. The specification was split into phases and each phase into small tasks: one task at a time, each with its own checks (type checking, automated tests, testing in the browser) before moving on. The important decisions (licence, what to show, which data to use, what to do when data is missing) were made by the author.
- **A review at the end of each phase**: going over the work done, tests on desktop and smartphone, in light and dark theme, checks of network requests and licences. The reviews found real bugs, which were fixed before moving on.
- **Testing in the browser and beyond**: the web app on desktop and (simulated) smartphone, 3MF files opened in Bambu Studio and OrcaSlicer, the Windows program installed on a clean PC (Windows Sandbox).

The phases, in order: wizard and basic components; glossary; geometry and STL export; bulbs; material physics; the room at night; the room by day; multi-material, export and finishing touches; extras (installable app, project link, A/B comparison, circadian indicator, "recreate the shadow", augmented reality, video of the day); circular LED kits and diffuser; English language; Windows version.

## Main choices

- **Browser only, no server.** Projects stay on your computer (IndexedDB) or in the files you export. After the first visit the app also works offline.
- **No data without a source.** Lumen, colour temperatures, filament translucency, softening temperatures: every value has a recorded source, listed on the "Data sources" page. When a source is missing, the app says so instead of making something up. Estimates are called estimates.
- **Simple but honest physics.** The lighting calculations are approximations explained in [fisica.md](fisica.md) (in Italian), with their limits written down.
- **Checked licences.** Every library used has a compatible licence, verified by a test; projects consulted only as references are cited in the Credits. Lampalux is released under the [MIT](../LICENSE) licence.
- **A Windows program too**, for those who prefer an installed app: it is the same app, in an Electron shell, with no network access.

## Free, and not finished

Lampalux is free, in two versions: the web app and the installable Windows program. The project does not end with the first published version: updates will follow, also based on feedback from the people who use it.

## What is left to do

- More languages (German, Spanish, French, Portuguese and others), with translations reviewed by native speakers.
- Test prints: threads, bayonets and snap joints (the dimensions are design values and need tuning on real parts), the LED kit insert and the diffuser.
- Tests on real phones: performance and augmented reality.
- Testing 3MF files in PrusaSlicer (Bambu Studio and OrcaSlicer are already tested).
- Code signing for the Windows program, so the SmartScreen warning shows up less often.
- An easy way to use the web app without installing anything (for example by publishing it as a website).
- The ideas that will come from the people who use the app.

To contribute: [CONTRIBUTING.md](../CONTRIBUTING.md) (in Italian).
