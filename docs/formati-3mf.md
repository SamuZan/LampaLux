<a href="formati-3mf.en.md"><img src="immagini/bandiera-gb.svg" alt="" height="12" /> English</a> &nbsp;|&nbsp; <img src="immagini/bandiera-it.svg" alt="" height="12" /> <b>Italiano</b>

# Formati 3MF multimateriale

Come Lampalux scrive i file `.3mf` per i diversi slicer (`src/export/3mf/`). Fonti in `src/data/sources.json` (ids citati sotto); elenco leggibile in [FONTI_DATI.md](FONTI_DATI.md).

Dati: `src/data/multimateriale.json` (validatore `src/data/multimateriale.ts`). Ogni sistema ha `famiglia3mf`; il cambio manuale a quota usa la famiglia del primo sistema automatico della stampante, altrimenti `3mf_standard`. Fonti: `3mf-core-spec`, `3mf-materials-spec`, `orcaslicer-3mf-sorgente`, `bambustudio-3mf-sorgente`, `prusaslicer-3mf-sorgente` (PrusaSlicer 2.9.7), `prusa-help-3mf`, `prusa-help-color-change`. **Il codice di Bambu Studio, OrcaSlicer e PrusaSlicer è AGPL-3.0: è stato solo letto per i nomi di file, elementi e chiavi; non va copiato né adattato.**

## Parte comune (3MF Core 1.4.0 + Materials and Properties 1.2.1)
- Pacchetto ZIP con `[Content_Types].xml`, `_rels/.rels` (relazione verso il modello) e `3D/3dmodel.model` (PrusaSlicer annota che solo questa grafia funziona con Cura).
- `<model unit="millimeter">` (predefinito), `<resources>` con `<object id type="model">` → `<mesh>` (`<vertices>`/`<vertex x y z>`, `<triangles>`/`<triangle v1 v2 v3>`), oppure `<components>`/`<component objectid transform>`; `<build>`/`<item objectid transform>`: si stampa solo ciò che è in `<build>`.
- Colori: `<basematerials id>` con `<base name displaycolor="#RRGGBB">` (core) o `<m:colorgroup>`/`<m:color color>` (estensione, namespace `http://schemas.microsoft.com/3dmanufacturing/material/2015/02`); un oggetto o un triangolo li richiama con `pid` + `pindex` (indice da 0). Un oggetto con `<components>` non può avere `pid`. La specifica dice che `displaycolor` non garantisce nulla sul pezzo stampato.

## `3mf_standard` (Cura e altri)
| Serve per | Come |
|---|---|
| Più volumi in un oggetto con l'estrusore | Non esiste un attributo standard per l'estrusore: un `<object>` per zona (mesh separata), uniti in un `<object>` con `<components>`, e a ogni oggetto zona un `pid`/`pindex` di `basematerials`. Lo slicer deve poi associare materiale → estrusore. |
| Colori dei filamenti | `basematerials/base displaycolor` (o `colorgroup`). |
| Cambio colore a quota | Non previsto dallo standard: le quote vanno nella scheda riepilogativa / `istruzioni.txt`. |
| Impostazioni (vase mode, strato, fondo, coperchio) | Non previste: `istruzioni.txt`. |

## `bambu_orca` (Bambu Studio, OrcaSlicer, Creality Print, Anycubic Slicer Next, ElegooSlicer, Orca-Flashforge, Snapmaker Orca, QIDI Studio)
| Serve per | Come |
|---|---|
| Più volumi con l'estrusore | Le mesh nel modello 3MF (anche come componenti); in `Metadata/model_settings.config` un `<object id>` con `<metadata key value>` e un `<part id subtype="normal_part">` per volume, ciascuno con `<metadata key="extruder" value="N">` (N da 1). Il lettore toglie l'`extruder` del volume quando l'oggetto ha un volume solo e riporta a 1 gli estrusori oltre il numero di voci di `filament_settings_id` del JSON: quella lista deve avere un elemento per filamento. |
| Colori dei filamenti | `Metadata/project_settings.config`, **JSON** (scritto con `save_to_json`), chiave `filament_colour` (un `#RRGGBB` per filamento, nell'ordine degli estrusori). |
| Cambio colore a quota | `Metadata/custom_gcode_per_layer.xml`: radice `custom_gcodes_per_layer` → `plate` (con `plate_info id`) → `layer` con `top_z`, `type` (0 = ColorChange, 1 = PausePrint, 2 = ToolChange), `extruder`, `color`, `extra`, `gcode`; più `mode value` (`SingleExtruder`/`MultiAsSingle`/`MultiExtruder`). |
| Impostazioni | In `project_settings.config`: `spiral_mode` (vase mode), `layer_height`, `bottom_shell_layers`, `top_shell_layers`, `wall_loops`; la torre di spurgo è `enable_prime_tower`. |
| Da verificare | Chiavi minime che il JSON deve contenere perché Bambu Studio lo accetti senza un profilo di stampante (un file troppo scarno potrebbe essere letto come «solo geometria»); intestazione di versione `BambuStudio:3mfVersion`. Le derivate dichiarano di partire da Orca o da Bambu Studio (fonti nei README): stesso formato atteso, ma da provare almeno con Bambu Studio e OrcaSlicer. |

## `prusaslicer` (PrusaSlicer 2.9)
| Serve per | Come |
|---|---|
| Più volumi con l'estrusore | Un solo `<object>` nel modello con **tutti i triangoli dei volumi in fila**; `Metadata/Slic3r_PE_model.config`: `<config>` → `<object id>` → `<volume firstid lastid>` (intervallo di triangoli) con `<metadata type="volume" key="extruder" value="N">`, `name`, `volume_type` (`ModelPart`) e `matrix`. |
| Colori dei filamenti | `Metadata/Slic3r_PE.config`, testo a righe `; chiave = valore`: `extruder_colour` (e `filament_colour`) separati da `;`. |
| Cambio colore a quota | `Metadata/Prusa_Slicer_custom_gcode_per_print_z.xml`: `custom_gcodes_per_print_z` (attributo `bed_idx`) → `code` con `print_z`, `type` (stessa numerazione), `extruder`, `color`, `extra`, `gcode` (per le versioni vecchie; per un cambio colore il G-code di `color_change_gcode`); più `mode value`. |
| Impostazioni | In `Slic3r_PE.config`: `spiral_vase`, `layer_height`, `bottom_solid_layers`, `top_solid_layers`, `perimeters`; torre di spurgo `wipe_tower`. |
| Nota | PrusaSlicer 3.0 (anteprima, ramo master) ha riorganizzato il codice del 3MF: ricontrollare quando uscirà la versione stabile. |

## Come lo scrive Lampalux (`src/export/3mf/`)
- `nucleo.ts`: `[Content_Types].xml`, `_rels/.rels`, `3D/3dmodel.model` (mm, `basematerials` con `displaycolor`, oggetti, `components`, `build` con sole traslazioni: rotazione e centratura sono già nei vertici). `famiglie.ts`: i tre adattatori. `piatti.ts`: orientamento, rotazione migliore intorno a z e disposizione in file sul piatto (10 mm tra i pezzi). `index.ts`: dal progetto ai file.
- **Un file `.3mf` per piatto** (più `istruzioni.txt`) in un ZIP: nessun formato di piatti multipli da indovinare. Gruppi che non si mescolano su un piatto: paralume in vase mode (le impostazioni valgono per tutto il piatto), pezzo con cambi colore a quota (il cambio vale per tutto il piatto), il resto.
- **Modi colore** (`modoColore`): `uno`; `volumi` (sistemi con hardware: un volume per tratto, fasce vicine con lo stesso filamento unite); `quote` (cambio manuale, **e anche in vase mode**: gli slicer non stampano a spirale un oggetto con più volumi). Nel modo `quote` ogni file ha solo i filamenti che usa e i cambi sono di tipo 0 (ColorChange) sull'estrusore 1.
- **Quote**: dal piatto, nell'orientamento di stampa (capovolto si parte dalla cima del paralume). Confine a quota h, strato s: finisce con il filamento vecchio lo strato che termina a round(h/s)·s; nel file va la cima del primo strato nuovo, (round(h/s)+1)·s. Si suppone il primo strato alto quanto gli altri.
- **Bambu/Orca**: solo modello e `model_settings.config` (impostazioni e cambi colore in istruzioni.txt, dopo la prova con Bambu Studio e OrcaSlicer); metadati `Application` = Lampalux e `BambuStudio:3mfVersion` = 1 (namespace `http://schemas.bambulab.com/package/2021`); parti in `model_settings.config` con `id` = id dell'oggetto del volume (**provato: slot giusti** in Bambu Studio e OrcaSlicer). **Nessun `project_settings.config`** (decisione dell'utente del 2026-11-07, dopo la prova): Bambu Studio lo ignora e OrcaSlicer ne fa un profilo di stampante incompleto e pericoloso; impostazioni consigliate e colori dei filamenti solo in istruzioni.txt. **PrusaSlicer**: `slic3rpe:Version3mf` = 1 (namespace `http://schemas.slic3r.org/3mf/2017/06`), `instances_count`, matrice identità per volume, cambi colore nel formato senza `bed_idx` (letto come piatto 0).
- **Ancora non verificato** (letto nel sorgente solo in parte, 2026-11-07): se PrusaSlicer accetta `Slic3r_PE.config` parziale; se il cambio a `print_z` si applica prima o dopo lo strato indicato.

