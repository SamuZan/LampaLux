<img src="immagini/bandiera-gb.svg" alt="" height="12" /> <b>English</b> &nbsp;|&nbsp; <a href="formati-3mf.md"><img src="immagini/bandiera-it.svg" alt="" height="12" /> Italiano</a>

# Multi-material 3MF formats

How Lampalux writes `.3mf` files for the different slicers (`src/export/3mf/`). Sources in `src/data/sources.json` (ids cited below); readable list in [FONTI_DATI.md](FONTI_DATI.md) (in Italian).

Data: `src/data/multimateriale.json` (validator `src/data/multimateriale.ts`). Each system has a `famiglia3mf`; manual colour change at a given height uses the family of the printer's first automatic system, otherwise `3mf_standard`. Sources: `3mf-core-spec`, `3mf-materials-spec`, `orcaslicer-3mf-sorgente`, `bambustudio-3mf-sorgente`, `prusaslicer-3mf-sorgente` (PrusaSlicer 2.9.7), `prusa-help-3mf`, `prusa-help-color-change`. **The code of Bambu Studio, OrcaSlicer and PrusaSlicer is AGPL-3.0: it was only read for the names of files, elements and keys; it must not be copied or adapted.**

## Common part (3MF Core 1.4.0 + Materials and Properties 1.2.1)

- ZIP package with `[Content_Types].xml`, `_rels/.rels` (relationship to the model) and `3D/3dmodel.model` (PrusaSlicer notes that only this spelling works with Cura).
- `<model unit="millimeter">` (default), `<resources>` with `<object id type="model">` → `<mesh>` (`<vertices>`/`<vertex x y z>`, `<triangles>`/`<triangle v1 v2 v3>`), or `<components>`/`<component objectid transform>`; `<build>`/`<item objectid transform>`: only what is in `<build>` gets printed.
- Colours: `<basematerials id>` with `<base name displaycolor="#RRGGBB">` (core) or `<m:colorgroup>`/`<m:color color>` (extension, namespace `http://schemas.microsoft.com/3dmanufacturing/material/2015/02`); an object or a triangle refers to them with `pid` + `pindex` (index from 0). An object with `<components>` cannot have a `pid`. The specification says that `displaycolor` guarantees nothing about the printed part.

## `3mf_standard` (Cura and others)

| Needed for | How |
|---|---|
| Several volumes in one object, with the extruder | There is no standard attribute for the extruder: one `<object>` per zone (separate mesh), joined in an `<object>` with `<components>`, and each zone object gets a `pid`/`pindex` from `basematerials`. The slicer then has to map material → extruder. |
| Filament colours | `basematerials/base displaycolor` (or `colorgroup`). |
| Colour change at a height | Not covered by the standard: the heights go in the summary sheet / `istruzioni.txt`. |
| Settings (vase mode, layer, bottom, top) | Not covered: `istruzioni.txt`. |

## `bambu_orca` (Bambu Studio, OrcaSlicer, Creality Print, Anycubic Slicer Next, ElegooSlicer, Orca-Flashforge, Snapmaker Orca, QIDI Studio)

| Needed for | How |
|---|---|
| Several volumes with the extruder | The meshes in the 3MF model (also as components); in `Metadata/model_settings.config` an `<object id>` with `<metadata key value>` and a `<part id subtype="normal_part">` per volume, each with `<metadata key="extruder" value="N">` (N from 1). The reader drops the volume's `extruder` when the object has only one volume, and resets to 1 any extruder beyond the number of entries in the JSON's `filament_settings_id`: that list must have one element per filament. |
| Filament colours | `Metadata/project_settings.config`, **JSON** (written with `save_to_json`), key `filament_colour` (one `#RRGGBB` per filament, in extruder order). |
| Colour change at a height | `Metadata/custom_gcode_per_layer.xml`: root `custom_gcodes_per_layer` → `plate` (with `plate_info id`) → `layer` with `top_z`, `type` (0 = ColorChange, 1 = PausePrint, 2 = ToolChange), `extruder`, `color`, `extra`, `gcode`; plus `mode value` (`SingleExtruder`/`MultiAsSingle`/`MultiExtruder`). |
| Settings | In `project_settings.config`: `spiral_mode` (vase mode), `layer_height`, `bottom_shell_layers`, `top_shell_layers`, `wall_loops`; the purge tower is `enable_prime_tower`. |
| To be verified | Minimum keys the JSON must contain for Bambu Studio to accept it without a printer profile (a file that is too sparse could be read as "geometry only"); version header `BambuStudio:3mfVersion`. The derived slicers state that they start from Orca or from Bambu Studio (sources in their READMEs): same expected format, but to be tried at least with Bambu Studio and OrcaSlicer. |

## `prusaslicer` (PrusaSlicer 2.9)

| Needed for | How |
|---|---|
| Several volumes with the extruder | A single `<object>` in the model with **all the triangles of the volumes in a row**; `Metadata/Slic3r_PE_model.config`: `<config>` → `<object id>` → `<volume firstid lastid>` (range of triangles) with `<metadata type="volume" key="extruder" value="N">`, `name`, `volume_type` (`ModelPart`) and `matrix`. |
| Filament colours | `Metadata/Slic3r_PE.config`, line-based text `; key = value`: `extruder_colour` (and `filament_colour`) separated by `;`. |
| Colour change at a height | `Metadata/Prusa_Slicer_custom_gcode_per_print_z.xml`: `custom_gcodes_per_print_z` (attribute `bed_idx`) → `code` with `print_z`, `type` (same numbering), `extruder`, `color`, `extra`, `gcode` (for old versions; for a colour change, the G-code of `color_change_gcode`); plus `mode value`. |
| Settings | In `Slic3r_PE.config`: `spiral_vase`, `layer_height`, `bottom_solid_layers`, `top_solid_layers`, `perimeters`; purge tower `wipe_tower`. |
| Note | PrusaSlicer 3.0 (preview, master branch) reorganised the 3MF code: check again when the stable version is released. |

## How Lampalux writes it (`src/export/3mf/`)

- `nucleo.ts`: `[Content_Types].xml`, `_rels/.rels`, `3D/3dmodel.model` (mm, `basematerials` with `displaycolor`, objects, `components`, `build` with translations only: rotation and centring are already in the vertices). `famiglie.ts`: the three adapters. `piatti.ts`: orientation, best rotation around z and arrangement in rows on the plate (10 mm between parts). `index.ts`: from the project to the files.
- **One `.3mf` file per plate** (plus `istruzioni.txt`) in a ZIP: no multi-plate format to guess. Groups that are not mixed on one plate: shade in vase mode (the settings apply to the whole plate), part with colour changes at given heights (the change applies to the whole plate), everything else.
- **Colour modes** (`modoColore`): `uno` (single); `volumi` (systems with hardware: one volume per stretch, neighbouring bands with the same filament merged); `quote` (manual change at given heights, **also in vase mode**: slicers don't print an object with several volumes as a spiral). In `quote` mode each file contains only the filaments it uses and the changes are type 0 (ColorChange) on extruder 1.
- **Heights**: from the plate, in the print orientation (upside down, you start from the top of the shade). Boundary at height h, layer s: the layer ending at round(h/s)·s finishes with the old filament; the file contains the top of the first new layer, (round(h/s)+1)·s. The first layer is assumed to be as high as the others.
- **Bambu/Orca**: only model and `model_settings.config` (settings and colour changes in istruzioni.txt, after testing with Bambu Studio and OrcaSlicer); metadata `Application` = Lampalux and `BambuStudio:3mfVersion` = 1 (namespace `http://schemas.bambulab.com/package/2021`); parts in `model_settings.config` with `id` = id of the volume's object (**tested: correct slots** in Bambu Studio and OrcaSlicer). **No `project_settings.config`** (the author's decision of 2026-11-07, after the test): Bambu Studio ignores it and OrcaSlicer turns it into an incomplete and dangerous printer profile; recommended settings and filament colours only in istruzioni.txt. **PrusaSlicer**: `slic3rpe:Version3mf` = 1 (namespace `http://schemas.slic3r.org/3mf/2017/06`), `instances_count`, identity matrix per volume, colour changes in the format without `bed_idx` (read as plate 0).
- **Not yet verified** (read in the source only in part, 2026-11-07): whether PrusaSlicer accepts a partial `Slic3r_PE.config`; whether a change at `print_z` applies before or after the given layer.
