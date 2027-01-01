<a href="architettura.en.md"><img src="immagini/bandiera-gb.svg" alt="" height="12" /> English</a> &nbsp;|&nbsp; <img src="immagini/bandiera-it.svg" alt="" height="12" /> <b>Italiano</b>

# Architettura di Lampalux

Come è fatta l'app dentro: stato e salvataggio, componenti dell'interfaccia, generatore di geometria, simulazione, rendering, confronto, versione per Windows. Le regole per contribuire sono in [CONTRIBUTING.it.md](../CONTRIBUTING.it.md), la fisica in [fisica.md](fisica.md), i dati in [database.md](database.md), il formato 3MF in [formati-3mf.md](formati-3mf.md).

## Indice
- [Schema dello stato](#schema-dello-stato)
- [Componenti di base](#componenti-di-base)
- [Crediti e fonti: infrastruttura](#crediti-e-fonti-infrastruttura)
- [Sistema visivo «Notte e disegno»](#sistema-visivo-notte-e-disegno)
- [Generatore di geometria](#generatore-di-geometria)
- [Editor dei livelli della litofania](#editor-dei-livelli-della-litofania)
- [Stanza: stato e azioni](#stanza-stato-e-azioni)
- [Stabilità della lampada](#stabilità-della-lampada)
- [Rendering realistico](#rendering-realistico)
- [Confronto A/B](#confronto-ab)
- [App installabile e offline](#app-installabile-e-offline)
- [App web online](#app-web-online)
- [Versione per Windows](#versione-per-windows)

## Schema dello stato

Fonte di verità: `src/store/schema.ts` (zod). I tipi TypeScript si ricavano con `z.infer`, e lo stesso schema valida i progetti letti da IndexedDB e dai file importati. **Ogni campo nuovo va aggiunto lì, nei predefiniti (`src/store/predefiniti.ts`) e in questa tabella.**

### Organizzazione
| File | Ruolo |
|---|---|
| `src/store/schema.ts` | Schema zod di `Progetto`, `VERSIONE_SCHEMA`, elenchi dei valori ammessi (`PROFILI`, `ATTACCHI`, …) |
| `src/store/predefiniti.ts` | `creaProgettoPredefinito(nome)`: valori iniziali di un progetto nuovo |
| `src/store/progetto.ts` | Store Zustand `useApp`: progetto + stato dell'interfaccia + azioni; `ID_STEP` |
| `src/store/fileProgetto.ts` | Validazione, migrazioni, export/import `.json` |
| `src/store/archivio.ts` | IndexedDB (idb-keyval): salva, carica, elenca, elimina |
| `src/app/ProtezioneApp.tsx` | Ultima difesa: se l'interfaccia cede mostra un messaggio con Ricarica, Riparti dall'inizio e Scarica il progetto. I massimi dello schema evitano che un file con misure enormi blocchi il browser |
| `src/store/texturePersonali.ts` | «Le mie texture»: raccolta in IndexedDB (salva, rinomina, elimina) e il suo stato |
| `src/store/autosalvataggio.ts` | Salvataggio automatico dopo 800 ms di pausa |
| `src/store/azioniProgetto.ts` | Operazioni dell'interfaccia: nuovo, apri, elimina, esporta, importa, ripristino all'avvio |

### Store `useApp`
- `progetto: Progetto` – i dati salvati (vedi sotto).
- `stepCorrente: number` – indice in `ID_STEP` (`tipo`, `forma`, `lampadina`, `materiale`, `stanza`, `simulazione`, `export`). Stato dell'interfaccia: **non** salvato nel progetto. `src/store/passoRicordato.ts` lo ricorda in `sessionStorage` finché la scheda resta aperta: ricaricando la pagina si torna allo stesso passo dello stesso progetto.
- `statoSalvataggio: 'nuovo' | 'modificato' | 'in_corso' | 'salvato' | 'errore'` – un progetto `nuovo` non si salva finché non viene modificato.
- Azioni: `vaiAStep(i)`, `avanti()`, `indietro()` (limitati a 0–6), `aggiornaSezione(sezione, modifiche)`, `rinomina(nome)`, `apriProgetto(p, stato)`, `nuovoProgetto()`, `impostaStatoSalvataggio(s)`. Ogni modifica aggiorna `meta.modificatoIl` e porta lo stato a `modificato`.
- `aggiornaSezione` fa un'unione **superficiale**: gli oggetti annidati vanno passati interi, es. `aggiornaSezione('lampada', { base: { ...lampada.base, diametroMm: 200 } })`.
- Negli step leggere solo la porzione necessaria, es. `useApp((s) => s.progetto.paralume)`, per evitare ridisegni inutili.

### `Progetto` (versione schema 1)
Unità: suffisso `Mm` = millimetri (lampada), `M` = metri (stanza), `Deg` = gradi, `K` = kelvin; le frazioni 0–1 non hanno suffisso.

| Percorso | Tipo | Predefinito | Note |
|---|---|---|---|
| `versioneSchema` | `8` | 8 | Vedi "Migrazioni" (7 → 8: `lampada.base.modo: standard`, base personalizzata predefinita, `lampada.alimentazione` a filo; 4 → 5: `meta.variante: null`; 5 → 6: `paralume.pattern.ombra: null`; 6 → 7: nessun dato da cambiare, serve solo perché un'app vecchia rifiuti i livelli `texture`) |
| `meta.id` | stringa | UUID | Chiave in IndexedDB; nuovo a ogni importazione |
| `meta.nome` | stringa 1–120 | "Nuovo progetto" | |
| `meta.creatoIl`, `meta.modificatoIl` | ISO 8601 | adesso | |
| `meta.variante` | `{ di: id del progetto A }` \| null | null | Versione 5 (compito 8.3a): progetto creato con «Duplica come variante B». Solo informativo: l'id può non esistere più (A cancellato, progetto arrivato da file o link). «Tieni B» lo rimette a null |
| **Step 1** `lampada.tipo` | `terra \| piantana \| tavolo \| sospensione` | `terra` | |
| `lampada.base` | `{ forma: rotonda\|quadrata, diametroMm, altezzaMm, zavorra: nessuna\|cavita_sabbia }` | rotonda, 180, 20, nessuna | Per piantana e tavolo |
| `lampada.base.texture` | `{ sorgente, profonditaMm, ripetizioneMm, ruotata, invertita }`; `sorgente` = `nessuna` \| `motivo { id, parametri }` \| `catalogo { id }` \| `immagine { nome, immagineDataUrl }` | nessuna, 0,8, 20, no, no | Compito 13.2: rilievo sul fianco di base e zoccolo. `.default()` di zod (`TEXTURE_BASE_PREDEFINITA`), nessuna migrazione. Limiti in `LIMITI_TEXTURE` (src/geometry/texture/rilievo.ts); il link toglie solo l'immagine propria |
| `lampada.base.modo` | `standard \| personalizzata` | `standard` | Versione 8 (compito 14.1). `forma` vale solo per `standard`; diametro, altezza, zavorra e texture per i due modi. Cambiare modo non cancella i dati dell'altro |
| `lampada.base.personalizzata.pianta` | `{ tipo, parametri, proporzione, rotazioneDeg }`; `tipo` = una delle `SEZIONI` o `segue_paralume` | cerchio, –, 1, 0 | `diametroMm` è la misura massima; `proporzione` 0,5–1 schiaccia la pianta. `segue_paralume` vale solo per la lampada da terra: altrove diventa un cerchio (`piantaEffettiva`), senza cambiare la scelta salvata |
| `lampada.base.personalizzata.fianco` | `{ punti: { h, r }[], raccordo: curva \| spigolo }` | dritto, curva | `h` 0 = a terra, 1 = in cima; `r` relativo alla misura massima. Punti fuori ordine o mancanti: `puntiFianco` |
| `lampada.base.personalizzata.uscitaCavoDeg` | gradi | 0 | Antiorario visto dall'alto; 0 = +x, come nella base standard |
| `lampada.alimentazione` | `{ tipo: filo }` \| `{ tipo: lampadina_ricaricabile }` \| `{ tipo: power_bank, misureMm: { l, w, h }, massaG, energia }` | filo | Versione 8. `energia` = capacità nominale in uscita scritta sul power bank, in **mAh a 5 V** (non quella delle celle a 3,7 V); null = non dichiarata |
| `lampada.powerBank` | `{ misureMm, massaG, energia }` \| null | null | Ultimo power bank usato (14.4d), da ritrovare tornando a quella alimentazione. `.default(null)`, nessuna migrazione |
| `lampada.piantana` | `{ altezzaSteloMm, diametroSteloMm, stelo: segmenti_filetto\|segmenti_baionetta\|tubo_commerciale }` | 1200, 20, segmenti_filetto | |
| `lampada.sospensione.lunghezzaCavoMm` | numero > 0 | 800 | |
| **Step 2** `paralume.altezzaMm`, `paralume.diametroMm` | numeri > 0 | 220, 160 | Diametro massimo esterno |
| `paralume.profilo` | `{ tipo: cilindro\|cono\|sfera\|botte\|clessidra\|spline, parametri: Record<string, number>, puntiControllo: {r, h}[] }` | cilindro, {}, [] | `r` relativo al raggio, `h` 0–1 dalla base. I nomi dei `parametri` li definisce la fase 2 |
| `paralume.sezione` | `{ tipo: cerchio\|poligono\|stella\|superellisse, parametri }` | cerchio | |
| `paralume.modificatori[]` | `{ id, tipo: torsione\|onde_verticali\|onde_orizzontali\|nervature\|sfaccettature\|rumore, attivo, parametri }` | [] | Applicati in ordine |
| `paralume.pattern` | `{ tipo: nessuno\|griglia\|esagoni\|voronoi\|spirale\|immagine, parametri, densitaBasso, densitaAlto, immagineDataUrl, ombra }` | nessuno, 0,5, 0,5, null, null | |
| `paralume.pattern.ombra` | `{ parete, centroM: { u, v }, larghezzaM, soglia, immagineDataUrl, costolaMinimaMm, ponti, larghezzaPontiMm }` \| null | null | Versione 6 (compito 8.5a): «ricrea l'ombra». `u` da sinistra vista dall'interno, `v` dal pavimento; l'immagine bersaglio è un'altra immagine incorporata (il link la toglie come le altre). Limiti in `PARAMETRI_OMBRA` e `LIMITI_LARGHEZZA_M` (src/geometry/ombraInversa.ts) |
| `paralume.parete` | `{ modalita: spessore\|vase_mode, spessoreMm, rilievo: { attivo, profonditaMm, livelli } }` (livelli: vedi «Litofania a livelli», dalla versione 3) | spessore, 1,6 | 1,6 mm = 4 linee da 0,4 mm |
| `paralume.attacco` | `{ tipo: E27\|E14\|GU10\|G9\|LED_STRIP\|MODULO_LED, passacavo, aerazione, distanzaMinimaMm }` | E27, sì, sì, 30 | `luce: 'basso'\|'alto'\|null` (9.1b, solo kit LED; null = verso l'interno del paralume), con predefinito: nessuna migrazione |
| `paralume.diffusore` | `{ attivo, diametroMm, altezzaMm, spessoreMm, chiusura: aperto\|disco\|cupola, giocoMm, incastro: pressione\|baionetta, dentino, filamentoId \| null }` | spento, 120, 150, 0,8, aperto, 0,3, pressione, sì, null | Compito 9.2a: `.default()` di zod (`DIFFUSORE_PREDEFINITO`), nessuna migrazione. `altezzaMm` = altezza totale dal bordo nella guida. Limiti dell'interfaccia in `PARAMETRI_DIFFUSORE` (src/geometry/diffusore.ts) |
| **Step 3** `lampadina.bulbId` | stringa \| null | null | Id nel database (fase 3) |
| `lampadina.acceso`, `lampadina.intensita` | booleano, 0–1 | sì, 1 | |
| `lampadina.cctK` | numero \| null | null | null = CCT dichiarata dalla lampadina |
| `lampadina.colore` | `{ h: 0–360, s: 0–1, v: 0–1 }` | 30, 0, 1 | Per RGB |
| `lampadina.bianco` | 0–1 | 0 | RGBW/RGBCCT |
| `lampadina.preset` | `lettura\|relax\|cena\|notte` \| null | null | |
| **Step 4** `materiale.filamentId` | stringa \| null | null | Id nel database (fase 4) |
| `materiale.zone[]` | `{ id, filamentId, da: 0–1, a: 0–1 }` | [] | Fasce AMS dal basso |
| `materiale.stampa` | `{ altezzaStratoMm, pareti: intero ≥ 1 }` | 0,2, 2 | |
| `materiale.personalizzati[]` | `MaterialePersonale` (src/data/materialePersonale.ts) | [] | Materiali calibrati (4.4); `.default([])`, nessuna migrazione. `filamentId` può puntare a uno di questi (`personale-…`) |
| **Step 5** `stanza.preset` | `camera\|soggiorno\|studio\|corridoio` \| null | null | |
| `stanza.larghezzaM`, `profonditaM`, `altezzaM` | numeri > 0 | 4, 4, 2,7 | |
| `stanza.superfici.{pareti,soffitto,pavimento}` | `{ colore: #rrggbb, riflettanza: 0–1, presetId: string \| null }` | preset `pittura-bianca` (0,8) / `pittura-bianca` (0,8) / `legno-chiaro` (0,35) | Preset con fonte in `src/data/presets/riflettanze.json` (compito 5.2-0); `presetId: null` = valori scritti a mano |
| `stanza.aperture[]` | `{ id, tipo: finestra\|porta, parete: frontale\|destra\|posteriore\|sinistra, posizioneM, larghezzaM, altezzaM, altezzaDalPavimentoM, vetro: nessuno\|singolo\|doppio\|triplo, oscurante: { tipo: nessuno\|tenda\|tapparella, apertura: 0–1 }, aperta }` | [] | `posizioneM` dal bordo sinistro visto dall'interno; `aperta` solo per le porte |
| `stanza.arredi[]` | `{ id, tipo: tavolo\|scrivania\|divano\|letto\|blocco, xM, yM, rotazioneDeg, larghezzaM, profonditaM, altezzaM }` | [] | x, y = centro, dall'angolo frontale-sinistro |
| `stanza.lampada` | `{ xM, yM, zM, rotazioneDeg }` | 2, 2, 0, 0 | |
| `stanza.geo` | `{ citta, latitudine \| null, longitudine \| null, orientamentoNordDeg: 0–360 }` | '', null, null, 0 | |
| **Step 6** `simulazione.modalita` | `notte\|giorno` | notte | |
| `simulazione.data`, `simulazione.minutiDelGiorno` | `AAAA-MM-GG`, 0–1439 | oggi, 1260 (21:00) | Ora locale |
| `simulazione.cielo`, `rendering`, `heatmap` | `sereno\|coperto`, `veloce\|realistica`, booleano | sereno, veloce, no | |
| `simulazione.altezzaPianoLavoroM` | numero ≥ 0 | 0,75 | |
| `simulazione.costi` | `{ oreUsoGiorno: 0–24, prezzoEnergiaEuroKwh \| null, prezzoFilamentoEuroKg \| null }` | 4, null, null | Nessun prezzo inventato: li inserisce l'utente |
| **Step 7** `export` | `{ dividiInParti, impostazioniBambuStudio }` | sì, sì | |
| `export.stampante` | `{ id, personalizzata: { volumeMm, ugelloMm } }` | `bambu-a1` | Versione 2 |
| `export.sistemaMultimateriale` | id di `src/data/multimateriale.json` | predefinito della stampante (A1 → `bambu-ams-lite`) | Versione 4; al cambio di stampante resta se compatibile, altrimenti torna il predefinito (`multimaterialeDopoCambioStampante`) |
| `export.slicer` | `bambu_orca\|prusaslicer\|3mf_standard` | famiglia del sistema (A1 → `bambu_orca`) | Versione 4 |

### Salvataggio
- **IndexedDB** (idb-keyval; due database perché idb-keyval usa un solo object store per database): `lampalux-progetti/progetti` (chiave `meta.id`, valore `Progetto`) e `lampalux-impostazioni/kv` (`ultimoProgettoId`).
- **Texture personali** (13.4): database a parte `lampalux-texture/texture` (chiave `id`, valore `{ id, nome, immagineDataUrl, creataIl }`), massimo 30. Ogni modifica è una sola transazione; le voci non valide si saltano senza cancellarle. Il progetto ha sempre una **copia** dell'immagine, senza id: la voce della raccolta si riconosce perché l'immagine è identica. Per questo ogni immagine passa prima dal worker (`elaboraTexture` con `RICETTA_NEUTRA`), che la porta in grigio e a 512 px.
- All'avvio si riapre l'ultimo progetto; se non c'è, si parte da uno nuovo, che non viene salvato finché non lo si modifica. Le modifiche si salvano da sole dopo 800 ms di pausa e quando la scheda viene nascosta o chiusa. Prima di aprire, creare o importare un altro progetto si salvano le modifiche in sospeso.
- **File `.json`**: `{ "formato": "lampalux-progetto", "esportatoIl": "<ISO>", "progetto": { … } }`, nome `<nome-progetto>.lampalux.json`. All'importazione il progetto viene validato, riceve un id nuovo (non sovrascrive mai un progetto esistente), viene salvato e aperto. Errori: `json_non_valido`, `formato_sconosciuto`, `versione_futura`, `dati_non_validi` (messaggi in `it.json` → `progetto.errori`; i dettagli zod vanno in console).
- Le immagini (pattern, rilievo) sono salvate come data URL dentro il progetto: se diventano pesanti, valutare un object store separato.

### Link del progetto
- **Formato**: `<indirizzo dell'app>#progetto=1.<dati>`. `1` = versione del formato del link; `<dati>` = `{ "formato": "lampalux-progetto", "tolti": [{ "cosa", "quanti" }], "progetto": { … } }` compresso con `CompressionStream('deflate-raw')` e in base64url senza `=`. Funzioni pure in `src/app/linkProgetto.ts`: `creaLink(progetto, indirizzoApp)`, `leggiLink(hash)`, `eLinkProgetto(hash)`.
- **Cosa entra**: tutto tranne le immagini (sempre tolte, comprese le texture proprie della base e del paralume; motivi e texture del catalogo sono un id e restano). Se il link supera il limite si tolgono, in quest'ordine, le distribuzioni IES/EULUMDAT delle lampadine personalizzate (`fotometria: null`, restano i dati dichiarati) e poi i materiali calibrati (al loro posto il `filamentoBaseId`; senza filamento di partenza `materiale.filamentId` diventa null, le zone tengono l'id e l'app lo tratta come filamento sconosciuto). Un modello STL importato non si toglie: con quello il link non sta quasi mai nel limite e si propone il `.json`.
- **`LUNGHEZZA_MASSIMA_LINK` = 8 000 caratteri (indirizzo intero)**. Scelta di progetto, non un limite documentato: i browser accettano indirizzi molto più lunghi, ma app di messaggistica, programmi di posta e anteprime dei link tagliano o non rendono cliccabili gli indirizzi lunghi, e un link tagliato non si apre (`link_danneggiato`). Misura del 2026-12-13: progetto nuovo 1 457 caratteri, i 6 esempi della galleria 1 560–1 732 (la litofania senza la foto): il limite lascia circa 5 volte di margine a un progetto normale, mentre un progetto con IES fitte o un modello importato passa al file `.json`.
- **In lettura**: dati oltre `LUNGHEZZA_MASSIMA_DATI_LETTI` (4 × 8 000 caratteri, per accettare link di versioni future con un limite più alto) rifiutati senza decomprimere; decompressione a flusso interrotta oltre `DIMENSIONE_MASSIMA_DECOMPRESSA` = 5 MB (un progetto senza immagini pesa pochi kB). Poi `progettoDaDatiFile` (nuova, in `fileProgetto.ts`, la usa anche `progettoDaJson`): stessa migrazione, validazione e id nuovo dei file. Errori: `link_danneggiato` (base64url, dati compressi, UTF-8 o JSON non validi, troppo grandi, versione del link non numerica), `formato_sconosciuto`, `versione_futura` (anche per un formato del link > 1), `dati_non_validi` (testi in `it.json` → `progetto.link.ricevuto.errori`).
- **All'apertura** (`src/store/linkRicevuto.ts`, chiamato da `App.tsx` all'avvio e a ogni `hashchange`): l'hash si toglie subito con `history.replaceState` (ricaricare non ripropone niente), poi `FinestraLinkRicevuto` mostra nome, tipo di lampada, cosa manca, «Apri come nuovo progetto» (`salvaEApriProgetto`, poi `#progetto`) e «Ignora». Dopo il link l'indirizzo è quello della pagina di inizio, anche se il link arriva con il wizard aperto.
- **Invio**: menu Progetto → «Copia link del progetto» → `FinestraLinkProgetto` (montata solo mentre è aperta): prepara il link all'apertura, così al clic `navigator.share` ha ancora il gesto dell'utente. Condivisione del sistema solo se `navigator.share` esiste e il puntatore è `coarse` (smartphone, tablet); altrimenti `navigator.clipboard.writeText`; se gli appunti sono negati, il messaggio invita a copiare dal campo (che si seleziona). Esito in un `role="status"` `aria-live="polite"`.
- `apriProgettoDaEsempio` rinominata `salvaEApriProgetto`: la usano galleria, pagina di inizio, import del file e link.

### Migrazioni
Quando lo schema cambia in modo incompatibile: incrementare `VERSIONE_SCHEMA` (il `z.literal` si aggiorna da solo), aggiungere in `migra()` di `fileProgetto.ts` un passo `n → n+1`, aggiungere un test con un progetto della versione precedente. I progetti di una versione successiva a quella dell'app vengono rifiutati con `versione_futura`.


## Componenti di base

Esempi dal vivo: `npm run dev`, poi http://localhost:5173/#esempi-ui (`src/pages/EsempiUI.tsx`, solo in sviluppo). Stili in `src/ui/ui.css`.

| Componente | Uso | Note |
|---|---|---|
| `Slider` | `<Slider etichetta etichettaTesto valore min max passo unita aiuto predefinito onCambia onCambiaFine />` | Cursore + campo numerico (accetta la virgola), valore sempre limitato e portato sul passo. `onCambia` a ogni movimento (anteprima veloce), `onCambiaFine` al rilascio, da tastiera o confermando il campo (rigenerazione in alta qualità). `predefinito` mostra "Ripristina". `etichetta` può contenere un `<GlossaryTerm>`; `etichettaTesto` è la versione testuale per tooltip e lettori di schermo |
| `Tooltip` | `<Tooltip argomento="Spessore">Testo dell'aiuto</Tooltip>` | Icona (?): si apre al passaggio del mouse o con il focus, un clic/tocco lo fissa; Esc o un tocco altrove lo chiudono. Resta dentro lo schermo (`posizione.ts`) |
| `GlossaryTerm` | `<GlossaryTerm id="lumen">lumen</GlossaryTerm>` | Apre il pannello sulla voce. Senza figli mostra il `termine` del glossario. Id inesistente → testo normale + avviso in console; un test controlla che ogni `id="…"` scritto in src esista |
| `Warning` | `<Warning livello="attenzione" \| "problema" titolo="…">testo</Warning>` | Giallo = attenzione (`role="status"`), rosso = problema (`role="alert"`); il livello è scritto anche a parole |
| `PannelloGlossario` | montato una volta in `App` | Pannello laterale (dal basso su smartphone), non blocca la pagina. Voce con definizione, esempio e "Vedi anche", oppure elenco con ricerca. Si apre anche dal pulsante "Glossario" nell'intestazione. Stato in `src/store/glossario.ts` (`useGlossario`) |

**Glossario** (`src/data/glossary.it.json`, validato da `src/data/glossario.ts`): `{ "voci": [{ "id": "kebab-case", "termine", "categoria", "definizione" (max 3 frasi), "esempio", "correlati": [id…] }] }`. Contiene le 30 voci del compito 1.1, riviste in R1. `categoria` è uno dei temi di `CATEGORIE_GLOSSARIO` (luce, colore, lampadine, materiali, stampa, stanza, simulazione; etichette in `it.json` → `glossario.categorie`): il pannello mostra l'elenco diviso per tema, in ordine alfabetico dentro ogni tema, anche durante la ricerca.

**Termini dentro i testi di it.json**: si scrive `[[id|parola]]` (oppure `[[id]]` per mostrare il termine del glossario) e si mostra il testo con `<TestoConTermini testo={…} />` (`src/ui/TestoConTermini.tsx`, parser in `src/ui/termini.ts`). Un test controlla che ogni id esista nel glossario. Le intestazioni degli step usano `src/steps/IntestazioneStep.tsx` (titolo + riga `breve`; `introduzione`, il testo intero, si apre dal «?»; da `it.json` → `step.<id>`). Accanto al titolo di ogni sezione c'è il suo valore («Misure  ⌀ 150 × 200 mm»): prop `riassunto` di `src/ui/Richiudibile.tsx`, testi calcolati in `src/steps/riassunti.ts`. All'inizio sono aperte solo le sezioni essenziali e quelle con un problema.

## Crediti e fonti: infrastruttura

### Perché license-checker-rseidelsohn e non rollup-plugin-license
- **Vede le dipendenze di produzione, che è ciò che chiede la specifica** (anche il test "ogni dipendenza di produzione compare in licenses.json"). rollup-plugin-license vede solo i moduli finiti nel bundle: oggi mancherebbero quasi tutte le librerie (manifold-3d, suncalc, culori… non sono ancora importate) e l'elenco cambierebbe a ogni import.
- **Funziona prima di `dev`**: rollup-plugin-license gira solo dentro `vite build`, quindi `predev` non avrebbe dati.
- **Compatibilità**: rollup-plugin-license dichiara come peer Rollup 1–4, mentre Vite 8 usa Rolldown. license-checker legge `node_modules` con `@npmcli/arborist`, indipendente dal bundler.
- **Correzioni con checksum**: `--clarificationsFile` permette di fissare la licenza dei pacchetti che la dichiarano solo nel file LICENSE (suncalc, webgl-constants) con lo SHA-256 del testo. Se il testo cambia, lo script si ferma.
- Svantaggio: elenca anche dipendenze installate ma non distribuite (come sharp). Si gestisce con `scripts/licenze-eccezioni.json`, e in R0 si controlla il bundle reale.
- Licenza dello strumento: BSD-3-Clause, dipendenza di sviluppo.

### File
| File | Ruolo |
|---|---|
| `scripts/genera-licenze.mjs` | `npm run licenses`, eseguito anche da `predev` e `prebuild`. Scrive `src/data/generated/licenses.json` e `public/THIRD_PARTY_LICENSES.txt` (entrambi ignorati da git) |
| `scripts/licenze-chiarimenti.json` | Licenze dichiarate solo nel file LICENSE, con checksum (formato di license-checker) |
| `scripts/licenze-eccezioni.json` | Pacchetti approvati dall'utente perché non distribuiti (oggi solo sharp) |
| `src/data/credits.manual.json` + `src/data/crediti.ts` | Strumenti, progetti di riferimento, font e icone, con schema zod |
| `src/data/texture/catalogo.json` + `src/data/texture.ts` | Unico posto con autore e licenza (solo CC0-1.0) delle texture a rilievo: lo leggono la pagina Crediti e `genera-licenze.mjs`, che le aggiunge in fondo a `THIRD_PARTY_LICENSES.txt` |
| `scripts/genera-texture.mjs` | `npm run texture -- <cartella degli originali>`: mappe di altezza 1K a 16 bit → WebP in grigio a 8 bit, 512 px, senza i dislivelli larghi (si sottrae una sfocatura di 24 px che continua oltre il bordo), contrasto disteso (taglio dello 0,2% per estremo). Riduzione a blocchi interi, così la ripetizione resta esatta. Usa `sharp`, già installata e non distribuita |
| `scripts/licenze-codice-adattato/<id>.txt` | Testo della licenza del codice adattato da progetti che non sono pacchetti npm (oggi Texgrove e img2texture, MIT); `<id>` è quello della voce in credits.manual.json. `genera-licenze.mjs` lo copia in `THIRD_PARTY_LICENSES.txt` |
| `src/data/sources.json` + `src/data/fonti.ts` | Registro delle fonti, schema zod e controlli puri (`controllaFonti`, `raccogliVoci`, `raccogliVociDaCodice`), riusabili dalla pagina Fonti |
| `scripts/genera-fonti-md.mjs` | `npm run sources`: genera `docs/FONTI_DATI.md` (versionato), con il conteggio delle voci che usano ogni fonte |
| `tsconfig.test.json` | I test usano `node:fs` per leggere `package-lock.json`: i tipi di Node valgono solo per `tests/`, non per `src/` |

### `licenses.json`
`{ generatoIl, strumento, app: { nome, versione, commit, licenza (testo di LICENSE o null) }, riepilogo: { totale, dirette, indirette, nonDistribuiti, senzaTestoLicenza, perLicenza }, pacchetti: [{ id, nome, versione, licenza, diretta, distribuito, eccezione, autore, repository, homepage, testoLicenza, testoNotice }] }`. Prima le dipendenze dirette, poi in ordine alfabetico.

### `sources.json`
Come da specifica (`id, titolo, editore, url, tipo, consultatoIl, licenzaOTermini, datiUsati, affidabilita, note`), più **`categoria`** (`lampadine | filamenti | fisica_colore | sole_cielo | stanza_luce | misure_utente`), che serve alla pagina Fonti per raggruppare.

### Cosa controllano i test
- `tests/licenze.test.ts`:
  - ogni dipendenza di produzione installata, letta da `package-lock.json`, compare in `licenses.json`;
  - nessuna licenza mancante, `UNKNOWN`, `UNLICENSED` o indovinata (`*`);
  - nessuna licenza vietata (GPL, LGPL, AGPL, CC-BY-NC, CC-BY-SA) fuori dalle eccezioni approvate. Le espressioni `OR` e `AND` vengono valutate;
  - le eccezioni non coprono dipendenze dirette;
  - `THIRD_PARTY_LICENSES.txt` cita ogni pacchetto distribuito;
  - `credits.manual.json` rispetta lo schema.
- `tests/fonti.test.ts`:
  - schema del registro (URL http/https valido, data reale, campi obbligatori);
  - ogni `sourceIds` dei database (`bulbs`, `filaments`, `presets`, `physics/data`) e ogni `sourceId:` nel codice di `src/physics` esiste;
  - `verified: true` richiede una fonte primaria (`scheda_tecnica_produttore`, `documentazione_produttore`, `tabella_ufficiale`);
  - niente `consultatoIl` nel futuro;
  - le fonti non usate sono solo un avviso;
  - `docs/FONTI_DATI.md` è aggiornato.
- `npm test` non rigenera i file: se un test chiede `npm run licenses` o `npm run sources`, i dati sono vecchi.


## Sistema visivo «Notte e disegno»

Scelto dall'utente il 2026-12-31 al posto di «la stanza la sera» (ambra e viola): una lampada nasce come disegno e finisce come luce.

- **Colori** (`src/app/app.css`): carta `#ecece9` e inchiostro `#17171a` di giorno, nero caldo `#0b0b0d` e avorio `#f3f1ed` di notte. Nessuna tinta nell'interfaccia, tranne successo, attenzione e pericolo. L'unico colore è quello della luce, nell'anteprima e nella vetrina.
- **Forme** (`src/app/notteEDisegno.css`): linee da 1 px, angoli vivi, cursori come tacche su un regolo, scelte brevi sottolineate, pulsante principale pieno.
- **Caratteri**: Marcellus (un solo peso) per titoli e marchio, Atkinson Hyperlegible Next per testi e comandi. Bricolage Grotesque resta solo tra i caratteri delle litofanie.
- **Anteprima della lampada**: disegno a linee con le quote finché non si accende (`src/render/DisegnoLinee.tsx`, regole in `vistaDisegno.ts`), poi vista illuminata, sempre al buio. Sotto le linee c'è un'ombra leggera presa dalle normali, più forte dove la superficie devia da quella intorno: così si vedono forme ondulate e texture.
- **Paralume acceso** (`src/render/luceParete.ts`, `MaterialeParalume.tsx`): bagliore maggiore vicino alla lampadina e, con il rilievo, dove la parete è sottile. Spessore letto dalla mesh, trasmissione da `bilancioPareteDiffusa` relativa al punto più sottile; scala di visualizzazione, non lux.
- **Alone**: `--alone` prende il colore della lampadina scelta (`aloneLampadina` in `src/render/luceLampadina.ts`).
- **Luce sui pezzi** (`src/render/MaterialeBase.tsx`, `luceBase.ts`): fuori dalla stanza il paralume fa ombra alla lampadina, e base, zoccolo e stelo ricevono la luce della parete accesa con un fattore di vista analitico (`vistaParete`). `creaGeometriaParte` calcola le normali tenendo vivi gli spigoli oltre 40°: con le normali medie della mesh la luce colava oltre i bordi lungo i triangoli. Nella stanza vale il gobo.
- **Lampadine adatte** (`src/steps/lampadineAdatte.ts`): con la forma pronta lo step 3 parte dalle lampadine con attacco e alimentazione giusti che lasciano la distanza minima, dalla più luminosa; se non ce ne sono mostra le tre che lasciano più spazio. Usa la stessa misura dell'anteprima (`misuraSpazio`).
- **Spazio da lasciare libero** (`src/geometry/spazioLibero.ts`, `src/render/VolumeLibero.tsx`): ingombro della sorgente più la distanza minima dello step 2, verde se libero e rosso se parete o diffusore sono più vicini. Sta sul livello 1 della camera, che `DisegnoLinee` disegna dopo le linee. In grigio gli spazi già occupati: portalampada, cavo (con 50 mm fuori dalla base, per far vedere da che lato esce) e power bank. Con il raccordo M10×1, per E27 ed E14 il portalampada ha le misure di un modello tipico (`corpo` in `src/data/attacchi.json`) e l'attacco della lampadina gli entra dentro; se è più lungo del posto che ha, la nota dice di quanto sposta la lampadina dal centro, e diventa rossa se la lampadina non entra più nel paralume. Anteprima, simulazione, ombre, lux e stabilità usano la stessa posizione (`quotaSorgenteMm` e `spostamentoLampadinaMm` in `src/geometry/attacco.ts`): al centro se ci sta, altrimenti dove la porta il portalampada. Con la ghiera, e per GU10 e G9, si mostra solo il posto (dalla crociera alla lampadina, largo quanto il mozzo). La distanza si calcola sui triangoli interi (suddivisione con scarto dei pezzi lontani), anche dei modelli STL (`DatiParalume.modello`), di cui si ignora ciò che sta oltre l'attacco.
- Il movimento si disattiva con «riduci movimento» del sistema operativo.

**Guida** (`#guida`, `src/pages/Guida.tsx`): i testi completi di cui la pagina di inizio mostra la versione breve. Indice con indirizzi `#guida/<parte>`; immagini in `src/pages/immagini/`, catturate dal programma.

**Pagina di inizio** (`#`, `src/pages/Inizio.tsx` + `inizio.css`; il wizard è in `#progetto`):
- Vetrina sempre notturna (anche col tema chiaro), con un esempio vero in 3D (`src/render/VetrinaLampada.tsx`): stesse geometrie dei worker dell'anteprima, senza toccare lo store; la lampada gira piano, compare come disegno a linee con le quote, dopo 2,6 s si accende («Accendi la lampada / Torna al disegno» lasciano la scelta a chi guarda) e proietta le ombre dei fori su pavimento e parete. Nebbia e intensità della luce si adattano alla misura della lampada.
- La seconda riga del titolo («Accendila prima di stamparla.») si accende insieme alla lampada. Con «riduci movimento» niente rotazione né accensione graduale; fuori dallo schermo la scena smette di disegnare; senza WebGL 2 resta la sagoma SVG.
- Striscia di sagome per cambiare esempio, «Parti da questo esempio», «I tuoi progetti» (quattro recenti, poi «Mostra tutti»; apri, elimina, scarica copia dei non apribili, apri un file .json), la stessa stanza in tre immagini del programma (`src/pages/immagini/`: notte, giorno, lux), i sette passi in sequenza.
- Se WebGL non c'è, o cede dopo l'avvio (scheda video che non si inizializza), la vetrina mostra la sagoma dell'esempio al posto del 3D (`Protezione3D` con `onErrore`).

## Generatore di geometria

### Pipeline
`src/geometry/pipeline.ts` → `generaParalume(wasm, parametriParalume, qualita, registri, immagini)`:

| # | Fase | Dove | Lavora su |
|---|---|---|---|
| 1 | Profilo | `profili/` | raggio relativo lungo l'altezza |
| 2 | Sezione | `sezioni/` | forma orizzontale in un cerchio di raggio 1 |
| 3 | Modificatori | `modificatori/` | deformano gli anelli della superficie esterna, in ordine |
| 4 | Spessore | `spessore.ts` + `mesh.ts` | superficie interna e chiusura in un solido manifold |
| 5 | Pattern (fori) | `pattern/` + `fori.ts` | sottrazione booleana sul solido |
| 6 | Attacco | `attacco.ts` | unione booleana sul solido |

- **Ordine rispetto alla specifica** (profilo → sezione → modificatori → pattern → spessore → attacco): lo spessore viene **prima** del pattern. Un foro deve attraversare tutta la parete, quindi si sottrae da un solido che ha già lo spessore.
- **Convenzioni:** millimetri, asse z verso l'alto (come negli STL), base a z = 0, asse del paralume sull'asse z. La scena Three.js converte in metri con y verso l'alto (`src/render/geometriaScena.ts`).
- **Campionamento:** griglia di anelli (dal basso in alto) × segmenti (antiorari visti dall'alto). Con profilo lineare e senza modificatori bastano 2 anelli, ed è esatto; altrimenti un anello ogni `passoVerticaleMm`. Qualità (`QUALITA`): «anteprima» = 64 segmenti e 4 mm; «stampa» = 256 segmenti e 1 mm.
- **Spessore:** un numero, oppure una funzione (anello, punto) → mm per il rilievo. Ogni punto si sposta verso l'interno in orizzontale **lungo il proprio raggio** (verso l'asse), di `spessore / cos(φ)`, dove φ è l'angolo tra la normale della parete e la direzione radiale. Così:
  - lo spessore perpendicolare alla parete è quello richiesto;
  - i bordi restano piatti (il bordo in basso appoggia sul piatto);
  - i punti interni mantengono l'ordine angolare, quindi l'anello interno non si annoda vicino agli spigoli.
  - Prima della revisione R2 lo spostamento era lungo la normale, e con 256 punti per giro falliva vicino alle rientranze delle stelle.
  - Oltre 4 volte lo spessore lo spostamento viene limitato, con l'avviso `spessore_limitato`.
  - Se la parete si ribalta o si incrocia l'errore è `parete_troppo_spessa`.
- **Anelli che si sovrappongono:** dopo sezione e modificatori ogni anello deve girare intorno all'asse una volta sola, con angoli crescenti (`giraUnaVolta` in `superficie.ts`), altrimenti l'errore è `forma_autointersecante`. Il controllo topologico della mesh non basta: un anello che fa più giri dà comunque una mesh chiusa, ma con le pareti compenetrate.
- **Punti per giro adattati** (`puntiPerGiro`): almeno 12 per ogni onda o costola dei modificatori (`ondePerGiro`) e un multiplo del numero di spigoli della sezione (`spigoli`), così gli spigoli cadono esattamente su un punto. Il massimo è 1024. Senza questo, con 64 punti l'anteprima perdeva le creste delle nervature e differiva dall'STL di circa l'8% nel volume.
- **Verifiche:** controllo topologico indipendente (`verificaVarieta`: ogni spigolo percorso una volta per verso, genus dalla caratteristica di Eulero), poi `Manifold.status()`. Volume e superficie vengono da manifold-3d.
- **Avvisi ed errori:**
  - tipi o fasi non ancora implementati producono un **avviso** e si usa la forma di base (cilindro, cerchio, nessun modificatore, nessun foro), così l'anteprima funziona mentre arrivano i compiti 2.2–2.6;
  - gli **errori** (misure non valide, parete troppo spessa, mesh non manifold) bloccano;
  - testi in `it.json` → `geometria.avvisi` e `geometria.errori`.

### Web Worker
- `worker.ts` riceve `{ id, parametri, qualita }`, carica manifold-3d una sola volta (`caricaManifold.ts`, con l'URL del `.wasm` fornito da Vite) e rimanda la mesh trasferendo i buffer, senza copiarli.
- `cliente.ts`: se arrivano richieste mentre il worker lavora si tiene solo l'ultima, e le altre finiscono con `superata`. Ci sono due worker, «anteprima» ed «export», così una modifica non annulla un export in corso.
- `src/render/useGeometriaParalume.ts` collega l'anteprima: mostra l'ultima geometria valida e un riquadro d'errore sopra l'anteprima se la forma non è valida.
- `generaParalume` riceve il modulo WASM come argomento: nei test gira in Node con `Module()` di manifold-3d vero.

### Export STL
`src/export/stl.ts`:
- `meshInStlBinario(mesh, descrizione)` produce l'STL binario: intestazione ASCII che non inizia con «solid», normali calcolate, millimetri, z in alto.
- `scaricaStl` lo fa scaricare.
- Nel menu Progetto c'è «Esporta il paralume per la stampa (.stl)», a qualità «stampa». Gli export con le spiegazioni sono nello step 7.

### Come aggiungere un profilo
1. Crea `src/geometry/profili/<id>.ts` ed esporta una `DefinizioneProfilo`:
   - `id` uguale a uno di `PROFILI` in `src/store/schema.ts`;
   - `parametri`: elenco di `DefinizioneParametro` (chiave, predefinito, min, max, passo, unità);
   - `lineare`: `true` solo se il raggio varia in linea retta; altrimenti la pipeline usa più anelli;
   - `raggio(h, valori)`: `h` va da 0 (base) a 1 (bordo alto); restituisce il raggio relativo al raggio massimo, tra 0 e 1, con il massimo uguale a 1.
2. Aggiungi una riga in `src/geometry/profili/index.ts`.
3. In `it.json`: il nome in `geometria.profili.<id>`, e per ogni parametro `geometria.parametri.<chiave>.etichetta` e `.aiuto`. Il test `geometria-cliente.test.ts` controlla che ci siano.
4. Test in `tests/geometria.test.ts`: confronta il volume con quello atteso e controlla che la mesh sia manifold (`verificaVarieta(r).manifold`).
   - Per un profilo curvo il volume si confronta con una tolleranza, perché dipende dal passo verticale.
   - Usa `parametri.ts → risolviParametri` per i valori: limita già a min/max.

### Come aggiungere una sezione
- **Attenzione:** basta che una sezione restituisca n punti per avere una mesh chiusa, ma non è detto che la forma sia giusta. Il test deve controllare la forma: area, numero di punte, raggio massimo 1, `giraUnaVolta`. Vedi `tests/geometria-forme.test.ts`.
- Per le forme con spigoli conviene `campionaPoligonoPolare` (`sezioni/polare.ts`), insieme a `spigoli(valori)`.
1. Crea `src/geometry/sezioni/<id>.ts` con una `DefinizioneSezione`. `punti(n, valori)` deve restituire **esattamente n punti**:
   - in senso antiorario visti dall'alto;
   - centrati nell'origine, con il più lontano a distanza 1;
   - il punto i all'angolo 2πi/n, così gli anelli si collegano tra loro.
   - Se la forma ha spigoli (poligono, stella), conviene ricampionarla in modo che gli spigoli cadano su punti della griglia.
   - Attenzione alle forme molto concave: con uno spessore grande la superficie interna può incrociarsi. Il controllo `parete_troppo_spessa` lo intercetta solo se un lato si ribalta, quindi aggiungi un test con lo spessore massimo ammesso.
2. Aggiungi una riga in `src/geometry/sezioni/index.ts`, poi i testi e i test come per i profili.

### Come aggiungere un modificatore
- **Attenzione:** l'effetto deve dipendere dall'altezza `h` quando serve (es. la torsione) e deve essere continuo lungo il giro: con un numero intero di onde, l'onda si chiude senza scalino.
- Usa l'indice del punto (`i / n`) per l'angolo, non `atan2`: è già nell'intervallo 0–2π e segue la forma.
- Per spostare un punto verso l'esterno usa `spostaRadialmente` (`modificatori/raggio.ts`), che impedisce raggi negativi.
- Dichiara `ondePerGiro(valori)` se il modificatore crea onde o costole lungo il giro.
- I valori predefiniti devono produrre un effetto visibile: con tutti i parametri a 0 il modificatore, appena attivato, non fa nulla.
1. Crea `src/geometry/modificatori/<id>.ts` con una `DefinizioneModificatore`. `applica(anello, h, valori, contesto)` riceve gli n punti di un anello all'altezza normalizzata `h` (con `contesto.altezzaMm` e `contesto.raggioMm`) e restituisce **n punti, stessa quota z, stesso ordine**. Esempi:
   - torsione: ruota l'anello di un angolo che cresce con h;
   - onde orizzontali: cambia il raggio in funzione di h.
2. Aggiungi una riga in `src/geometry/modificatori/index.ts`, poi i testi e i test.
   - Un modificatore attivo fa campionare la superficie con un anello ogni `passoVerticaleMm`.
   - Il test «i modificatori si inseriscono nella pipeline» mostra come provarne uno con un registro su misura (`generaParalume(wasm, p, qualita, { ...REGISTRI, modificatori: { … } })`).

### Profilo a curva libera
- `profili/spline.ts`: il raggio passa per `paralume.profilo.puntiControllo` (`{ h: 0–1, r: 0–1 }`) con un'interpolazione cubica di Hermite **monotona** (Fritsch–Carlson): è liscia, passa per i punti e tra due punti non va mai oltre i loro valori, quindi non supera il diametro e non va sotto zero. Raggio limitato a [`RAGGIO_MINIMO` = 0,05; 1]. Con meno di 2 punti si usano `PUNTI_SPLINE_PREDEFINITI`.
- Per questo `DefinizioneProfilo.raggio` riceve un terzo argomento, i punti di controllo (gli altri profili lo ignorano).
- Interfaccia: `src/ui/EditorCurva.tsx` (props `punti`, `altezzaMm`, `raggioMm`, `onCambia`, `onCambiaFine`), regole in `src/ui/puntiCurva.ts`: il primo punto resta a h = 0 e l'ultimo a h = 1, un punto non scavalca i vicini (distanza minima 0,02), al massimo `MASSIMO_PUNTI` = 12. Trascinamento con mouse e dito (pointer capture, `touch-action: none`), doppio clic su uno spazio vuoto per aggiungere un punto, tastiera: frecce (Maiusc = passo grande) e Canc per eliminare. Pulsanti Aggiungi, Elimina, Ripristina. Esempio dal vivo in `#esempi-ui`. **Il compito 2.7 lo deve montare nello step 2 quando `profilo.tipo === 'spline'`.**

### Pattern di fori
- `pattern/<id>.ts` esporta una `DefinizionePattern`. `disponi(contesto, valori)` restituisce i fori come `{ u, h, contorno }`:
  - `u` 0–1 lungo il giro, con la stessa misura dell'indice dei punti dell'anello: i fori seguono anche la torsione;
  - `h` altezza normalizzata del centro;
  - `contorno` in mm nel piano della parete (x a destra vista da fuori, y in alto), **convesso e antiorario**.
- `contesto` dà `altezzaMm`, `perimetroMm(h)` (misurato sulla superficie esterna), `densita(h)` (lineare tra `densitaBasso` e `densitaAlto`) e `immagine`.
- **Densità** = frazione d'area aperta di ogni cella: il lato del foro è `(cella − costola) · √densità` (`comune.ts → dimensioneForo`). I fori più piccoli di `FORO_MINIMO_MM` (3 linee da 0,4 mm) si saltano. Densità 0 → nessun foro (avviso `nessun_foro`).
- Parametri comuni: `costolaMm` (materiale tra i fori, minimo 2 linee = 0,8 mm) e `margineMm` (fasce piene in basso e in alto). Per pattern: `griglia` ed `esagoni` (`passoMm`), `voronoi` (`celle`, `seme`), `spirale` (`bracci`, `giri`, `passoMm`), `immagine` (`passoMm`, `ripetizioni`).
- **Stampabilità:** i fori tondi sono «a goccia» (punta in alto a 45°). Gli esagoni hanno la punta in alto, ma i due lati superiori sono a 60° dalla verticale: oltre il limite di 45°, quindi il controllo del compito 2.6c segnala `sbalzi_piccoli` (in pratica sono piccoli ponti, di solito stampabili in PLA). Le celle Voronoi hanno lati in ogni direzione: i lati quasi orizzontali in alto sono piccoli ponti, da valutare con i controlli di stampabilità del compito 2.6.
- **Voronoi:** semi casuali con seme ripetibile (mulberry32), 2 passi di rilassamento di Lloyd, celle calcolate sulla parete srotolata (larga quanto il perimetro medio) che si richiude su sé stessa. Ogni confine è spostato di metà costola verso il proprio seme, quindi la costola è esatta.
- **Immagine:** retino a nido d'ape, il foro è più grande dove l'immagine è chiara (passa più luce). L'immagine occupa la fascia tra i margini e fa il giro `ripetizioni` volte. Senza immagine: avviso `immagine_mancante` e nessun foro.
- `fori.ts → solidoFori`: ogni foro diventa un prisma che **segue la parete**. Ogni punto del contorno (lati divisi a 2 mm) e dei tappi (anelli concentrici a 2 mm) viene portato sulla superficie esterna (interpolazione bilineare della griglia) e allungato lungo la normale orizzontale, da 1 mm fuori a 1 mm oltre la superficie interna. Con un tappo piatto, un foro grande su una parete curva lasciava un'isola di materiale in mezzo. I prismi si uniscono con `Manifold.union` e si sottraggono in un colpo solo.
- I test verificano che il solido resti manifold e che il **genus sia 1 + numero di fori**: ogni foro è un buco passante, nessuno si fonde con un altro e nessuno lascia isole. Il volume tolto è l'area dei fori per lo spessore, entro il 3%.
- Tempi misurati in Node (sfera + superellisse + torsione, 300–900 fori): 0,14–0,5 s in anteprima, 0,6–1,2 s a qualità stampa.
- **Come aggiungere un pattern:**
  1. nuovo file in `pattern/` con una `DefinizionePattern` (se serve l'immagine, `richiedeImmagine: true`);
  2. una riga in `pattern/index.ts`;
  3. il nome in `it.json → geometria.pattern.<id>`, etichetta e aiuto di ogni parametro in `geometria.parametri` (lo controlla `geometria-cliente.test.ts`);
  4. i test in `geometria-fori.test.ts` provano da soli ogni pattern del registro (margini, densità 0, densità variabile, genus): aggiungi solo quelli specifici.

### Spessore variabile: rilievo / litofania
- **Dal compito 2.12a l'immagine unica è sostituita dai livelli** (sezione «Litofania a livelli» qui sotto): la pipeline riceve sempre una sola mappa di grigi, composta nel worker.
- Con `parete.rilievo.attivo` e un'immagine, lo spessore in ogni punto è `spessoreMm + profonditaMm · (1 − grigio)`: dove l'immagine è scura la parete è più spessa e passa meno luce. La superficie esterna resta liscia, il rilievo è all'interno. L'immagine fa un giro del paralume, vista da fuori non è specchiata e il suo bordo alto è in alto.
- Il rilievo richiede più punti: `ImpostazioniQualita.passoRilievoMm` (anteprima 2 mm, stampa 0,8 mm), al massimo 1024 punti per anello. A qualità stampa il paralume predefinito ha circa 700 000 triangoli (STL di circa 35 MB) e si genera in meno di 1 s.
- Si combina con i fori. Senza immagine: avviso `immagine_mancante` e spessore uniforme.

### Immagini (pattern e rilievo)
- Nel progetto restano data URL (`pattern.immagineDataUrl`, `immagineDataUrl` dei livelli immagine del rilievo). Il **worker** le decodifica in `MappaGrigi` (`decodificaImmagine.ts`: `createImageBitmap` + `OffscreenCanvas`, ridotte a 512 px di lato, con memoria delle ultime 14 usate: pattern + 12 livelli + texture della base). La pipeline riceve solo numeri (`generaParalume(…, immagini)`), così i test girano in Node con mappe sintetiche.
- Grigio = media dei tre canali (le immagini previste sono già in scala di grigi); le parti trasparenti contano come bianco. Un'immagine illeggibile non blocca la forma: avviso `immagine_non_leggibile`.
- Al caricamento conviene ridurre l'immagine (es. 512 px) prima di salvarla nel progetto, per non appesantire IndexedDB e i messaggi al worker.

### Texture a rilievo (base e zoccolo)
Per il paralume vedi il livello `texture` in «Litofania a livelli»: stesse sorgenti e stesso catalogo, geometria diversa.
- **Convenzione**: 1 = sporge, 0 = liscio, trasparente = 0 (il contrario del rilievo del paralume). `u` da sinistra a destra, `v` dall'alto in basso, una ripetizione = 1 nei due versi.
- `src/geometry/texture/motivi.ts`: 9 formule adattate da Texgrove (MIT); `motiviPropri.ts`: squame, onde, foglie e fibra di carbonio, scritte in casa; `index.ts`: registro `MOTIVI` per id. Ogni `DefinizioneMotivo` ha `altezza(u, v, valori)`, `aspetto` (altezza / larghezza della ripetizione), `dettaglio(valori)` (parte più fine, in frazione della larghezza) e al massimo due parametri; `ripetizioneMm` solo se la misura predefinita è troppo piccola per il disegno (foglie).
- `campiona.ts`: `CampionatoreTexture` = `(u, v) → 0-1` periodico nei due versi, da un motivo (`campionaMotivo`) o da un'immagine (`campionaMappa`, bilineare); `mappaMotivo` disegna una ripetizione per le miniature, da mostrare con `disegnaMappa` (`src/ui/anteprimaLitofania.ts`).
- `sorgente.ts`: `risolviTexture(sorgente)` nel worker → `{ texture: { campiona, aspetto, dettaglio } | null, avvisi }`. Il catalogo si legge per **id**, dai file dell'app; le immagini proprie solo da data URL. Ciò che non si trova o non si legge dà fianco liscio e avviso `texture_non_disponibile`.
- `texture/editor/` (13.5a): da un'immagine a una texture ripetibile, funzioni pure su `MappaGrigi`. `applicaRicetta(mappa, ricetta)` in ordine fisso: rotazione, ritaglio, luce uniforme, ripetizione, sfocatura, livelli, inversione, gradini. La ripetizione sta **prima** dei toni: sfumare i bordi dopo i gradini creerebbe altezze intermedie. `ripetibile.ts` è adattato da img2texture (MIT). `punteggioGiunta`: salto tra bordi opposti diviso per quello tra righe vicine, soglia 2 misurata sul catalogo. Nel worker: lavoro `texture`, `clienteGeometria('texture').elaboraTexture(…)`. La ricetta non si salva nel progetto.
- `src/steps/SceltaTexture.tsx` (13.6): catalogo, «Le mie», «Carica la tua», ripetizione, rotazione e inversione. È lo stesso componente per la base e per il paralume: riceve la sorgente e una funzione `applica` (false = non si è potuto). Elenco delle voci e misure consigliate in `vociTexture.ts`, nomi in `src/ui/nomiTexture.ts`.
- `src/steps/SezioneTexture.tsx` (step 1) usa `SceltaTexture` e aggiunge la profondità; scrive solo `lampada.base`. Le misure vere arrivano da `useEsitoGeometria → datiSupporto.texture`. La griglia è in `memo`: gli slider non la ridisegnano.
- `src/steps/EditorTexture.tsx` (13.5b): finestra «Crea una texture da un'immagine», in un chunk a parte. Tiene la ricetta nel suo stato; progetto e raccolta cambiano solo con «Salva e usa» (`textureProgetto.ts → applicaESalva`), che azzera anche `ruotata` e `invertita`: sulla lampada si vede ciò che si vede nell'anteprima. «Modifica» sostituisce la voce della raccolta. Gesti sul ritaglio in `src/ui/riquadroRitaglio.ts`, anteprima 3×3 con luce radente in `src/ui/anteprimaTexture.ts`, stima dei dettagli più stretti dell'ugello in `texture/editor/dettagli.ts` (apertura e chiusura morfologica, soglia 10 % misurata sul catalogo).
- Una finestra modale copre il pannello del glossario: con `data-ospita-glossario` sul `<dialog>` il pannello si apre lì dentro.
- `rilievo.ts → estrudiConTexture`: il solido esterno di base e zoccolo con la texture, lungo un fianco qualsiasi (`fianco`: quote e grandezza del contorno). Quello verticale è il caso più semplice della stessa strada, non un ramo a parte; cavità, canale, sedi e incastri si sottraggono dopo. Senza texture non viene chiamato e la mesh è quella di sempre.
  - **Mesh propria**, non `extrude` + `warpBatch`: manifold-3d non unisce i punti allineati, ma riordina i vertici e arrotonda le coordinate (circa 1e-9), quindi ritrovare il punto del giro sarebbe fragile. I tappi vengono da `wasm.triangulate`; `manifoldDaMesh` lascia a manifold-3d il controllo che la mesh sia chiusa.
  - **Contorno**: ogni lato si divide in parti uguali e i vertici originali restano, così bordo e impronta non cambiano. Giro con un numero intero di ripetizioni; le misure vere sono in `RisultatoSupporto.texture`.
  - **Angoli rientranti**: la sporgenza è al massimo 0,8 volte il raggio del cerchio più grande che tocca il fianco da fuori in quel punto (`sporgenzaMassima`), così la superficie non si incrocia.
  - **Uscita del cavo** (`uscitaCavo`, revisione R13): i punti del fianco dentro l'apertura, che guarda verso `gradi`, restano lisci. Dove il fianco è di sbieco (punta di una stella) il rilievo nato lì ne supererebbe il bordo e, tolto il materiale sotto, resterebbe una scheggia sospesa. `tests/texture-catalogo-geometria.test.ts` prova tutto il catalogo e tutti i motivi su tonda, quadrata e stella.
  - **Fianco che cambia raggio** (14.2b, `texture/fianco.ts`): il rilievo si sposta lungo la normale della superficie, poi `sporgenzeInPiano` lo riporta sulle quote dei giri. I giri restano così in piano, e su questo si regge il limite degli sbalzi. Il passo della mesh e l'altezza della ripetizione si misurano lungo il fianco, con una lunghezza sola per tutto il giro (distanza media dei lati dal centro = area doppia / perimetro): le righe del disegno restano orizzontali. Le ripetizioni si contano dove il fianco è più largo; dove si stringe il disegno si stringe con lui.
  - **Dove si spegne** (scelta di progetto): il rilievo cala tra 55° e 75° dalla verticale e accanto a un ripiano torna pieno in 2 mm. Oltre è faccia superiore, che resta liscia.
  - **Sbalzi**: `limitaSbalzi` tiene entro 45° fianco e rilievo insieme, nel verso di stampa. In salita il rilievo cresce meno dove il fianco si allarga (niente, se è già a 45°) e di più dove si stringe. Lungo il giro interviene solo dove il fianco si stringe molto e il disegno scivola di lato (punte di una stella, angoli): lì una parete rivolta verso il centro resterebbe sospesa. Le formule sono nel commento della funzione.
  - **Peso** (`PASSO_TEXTURE` in pipeline.ts): passo 1,75 mm in anteprima e 0,5 mm in stampa, più fitto se il disegno lo chiede (metà del dettaglio, per le immagini supposto 1/60 della larghezza, un quarto della ripetizione), tetto 80 000 e 900 000 triangoli. `texture_poco_definita` si calcola sempre con il passo di stampa: riguarda il pezzo, non l'anteprima.
  - **Tempi** con base o zoccolo da circa 360 mm, alti 80 mm: anteprima 90-165 ms, stampa 0,9-1,6 s; a cupola (tonda e a stella) 110-160 ms e 1,0-1,2 s.

### Vase mode
- `mesh.ts → chiudiPieno`: superficie esterna chiusa da fondo e coperchio piatti (ventagli dal centro sull'asse), cioè un solido pieno di genus 0. Lo slicer stampa solo il contorno a spirale; per un paralume aperto servono 0 strati di fondo e di coperchio (da spiegare nello step 7).
- Lo spessore non si controlla: lo decide la larghezza della linea nello slicer. Fori e rilievo richiedono una parete vera e vengono ignorati, con gli avvisi `pattern_ignorato_vase_mode` e `rilievo_ignorato_vase_mode`.

### Attacco del portalampada
- `attacco.ts → solidoAttacco` costruisce una **crociera** piatta (spessore `spessoreCrocieraMm`) sul bordo basso (`posizione: 'basso'`) o alto (`'alto'`, per le sospensioni: si stampa capovolto). La crociera è tagliata a metà parete (solido pieno della superficie a metà spessore), così si lega al paralume senza uscire all'esterno. Poi viene unita al solido dopo i fori.
  - **Aerazione sì:** mozzo + `razze` bracci (l'aria passa tra i bracci). **No:** disco pieno.
  - **Fissaggio** (scelta dell'utente: entrambi disponibili): `raccordo` = foro per il tubetto filettato M10×1 (tutti gli attacchi a bulbo); `ghiera` = foro per la camicia filettata stretta dalla ghiera (E27 40×2,5, E14 e G9 28×2, IEC 60399). GU10 non ha la ghiera: avviso `fissaggio_non_disponibile` e si usa il raccordo.
  - Diametro del foro = diametro nominale del filetto (da `src/data/attacchi.json`, con le fonti) + `giocoMm` (parametro, predefinito 0,4 mm = una linea).
  - **Striscia LED:** sulla crociera una colonna (`diametroColonnaMm`, `altezzaColonnaMm`, limitata all'altezza del paralume) con `strisce` scanalature verticali profonde 1 mm, larghe `larghezzaStrisciaMm` + gioco (8/10/12 mm, larghezze comuni da fonte). Con il passacavo la colonna è cava (`diametroPassacavoMm`).
- **Controllo d'ingombro:** se tra foro (o colonna) e parete interna restano meno di 3 linee, su tutta l'altezza occupata, l'attacco non si genera: avviso `attacco_non_entra`. In vase mode: avviso `attacco_ignorato_vase_mode`.
- **Schema:** `paralume.attacco` ha i nuovi campi `integrato` (false = solo paralume), `fissaggio`, `posizione`, `parametri`, tutti con `.default()` di zod: i progetti salvati prima restano validi senza migrazione (test incluso). Parametri con limiti e testi: `PARAMETRI_ATTACCO`, `parametriAttacco(tipo)`.
- **Dati e fonti:** `src/data/attacchi.json` (validato da `src/data/attacchi.ts`) con `sourceIds`, `verified`, `checkedOn` per ogni misura; nuova categoria di fonti `componenti_stampa`. E14 con ghiera è `verified: false`: il filetto 28×2 è letto su un cappuccio G9 e collegato all'E14 tramite il campo di applicazione della norma IEC 60399, non letto su una scheda E14.
- `solidoDaMesh` è stato spostato da `pipeline.ts` a `solido.ts` per usarlo anche nell'attacco.
- **Interfaccia:** mostra i parametri di `parametriAttacco(tipo)`, la scelta del fissaggio (solo se l'attacco ha la ghiera) e impostare `posizione: 'alto'` quando il tipo di lampada è «sospensione».
- **Genus nei test:** tubo = 1; ogni razza aggiunge 1; disco pieno con foro = 1; colonna LED cava su disco pieno = 1, piena = 0.

#### Inserto per il kit LED piatto (`MODULO_LED`, compito 9.1b)
- **Pezzo a parte** (decisione dell'utente del 2026-12-14): una piastra con il disco da un lato e il vano del driver dall'altro, unita alla parete, avrebbe sempre un ponte largo quanto il disco. Così:
  - **paralume**: al posto della crociera un **anello d'appoggio** (stesso codice: `pianoCrociera`/`solidoAttacco`, razze con l'aerazione, disco pieno senza) con il foro di raggio = tasca del disco; il mozzo arriva al raggio dell'inserto;
  - **`inserto_modulo`** (parte del worker del supporto, `src/geometry/attaccoModulo.ts`): appoggiato all'anello dal lato interno, fermato con il tubetto M10×1 (foro del cavo al centro, `DIAMETRO_TUBETTO_MM` da attacchi.json) o incollato. Si stampa sempre con il retro sul piatto: `capovolta` = luce verso il basso.
  - **`coperchio_driver`** (solo driver esterno): tazza stampata con il fondo sul piatto, interno `l × w × h` del driver + gioco, incollata sul retro dell'inserto; foro d'uscita del cavo nel fondo, verso il passacavo.
- **Inserto**: piastra (`spessoreInsertoMm`) + tasca di raggio `d/2 + gioco` (gioco = `giocoMm`, predefinito una linea) profonda `discoMm.spessore`, parete `pareteTascaMm` (min 3 linee). Fissaggio da `modulo.fissaggio`: **viti** = fori passanti sul cerchio `interasseMm`, svasatura facoltativa sul retro (cono 45°), una razza per vite; **magneti** = sede della piastrina d'acciaio sulla faccia del disco (`diametroPiastrinaMm`, `spessorePiastrinaMm`: le schede non li dichiarano, quindi parametri; la piastra si ispessisce se serve); **clip** = tre alette in cima alla tasca, sotto a 45° passante per lo spigolo del disco; **adesivo** = piano pieno, niente feritoie. Dati `null` della scheda → parametri (`numeroViti`, `interasseVitiMm` tenuto dentro la tasca, `diametroViteMm`). `parametriAttacco('MODULO_LED', modulo)` mostra solo i parametri che servono.
- **Aerazione**: feritoie tra le razze dietro il disco, mai sotto l'impronta del vano del driver (resta chiuso) né intorno alle viti.
- **Luce**: `attacco.luce` (null = verso l'interno del paralume). L'inserto tocca l'anello con la faccia che sta da quel lato; il vano sta sul retro.
- **Controlli**: `modulo_mancante` (nessun kit scelto: niente anello né inserto), `attacco_non_entra` (inserto + gioco più largo del paralume all'altezza occupata), `aerazione_stretta` (meno di `spazioAriaMm` tra inserto e parete, l'anello si fa lo stesso), `vano_driver_non_entra` (vano più largo della tasca), `coperchio_sporge` (9.1d: con la luce verso l'interno il coperchio del driver esce dal paralume), vase mode e modello importato: niente inserto.
- **Genus nei test**: foro del cavo 1 + una per feritoia + una per vite; coperchio 1.

#### Diffusore e guida circolare
- `src/geometry/diffusore.ts`: misure (`misureDiffusore`), controllo della guida (`pianoGuida`, chiamato da `pianoCrociera`, campo `guida`), solidi (`solidoGuida`, `solidoDiffusore`), avvisi di stampa e distanza dalla sorgente. Coordinate «dal piatto»: z = 0 sulla faccia della crociera che appoggia sul piatto, verso l'interno del paralume (con l'attacco in alto la guida si capovolge in `solidoAttacco`).
- **Guida** (parte del paralume, unita alla crociera / anello del kit): anello che parte dal piatto (anche tra le razze, altrimenti sarebbe sospeso), concentrico, foro interno `raggioInterno − gioco − 4 linee`. **Pressione**: scanalatura larga parete + 2 × gioco, profonda 5 mm sopra la crociera; con il **dentino** un incavo a 45° nella parete esterna (il dentino sporge gioco + 0,2 mm: scatta di 0,2). **Baionetta**: `femminaBaionetta` di giunti.ts con il **tetto del giro inclinato a 45°** (`tettoInclinato`: il tetto piatto a raggio grande sarebbe uno sbalzo lungo tutto l'arco), incastro 10 mm, diffusore con il bordo a crociera + `FONDO_MM`.
- **Diffusore** (parte `diffusore` del supporto, per ogni tipo di lampada): rivoluzione del profilo (tubo, dentino, disco piatto spesso quanto la parete o cupola conica a 45° con superficie interna parallela); baionetta = `maschioBaionetta` + svuotatura. Origine sul bordo; con l'attacco in alto è montato appeso (ruotato di 180°). Si stampa col bordo sul piatto, il disco piatto capovolto. `vaseMode` = aperto, pressione, senza dentino (la mesh resta il tubo vero).
- **Controlli**: `diffusore_senza_guida` (pipeline: attacco non stampato o che non entra, vase mode, modello importato, kit mancante o con la luce verso fuori, guida che non sta tra centro e parete con 3 linee); `diffusore_vicino_paralume` (meno di 3 linee lungo la sua altezza), `diffusore_non_passa` (non si infila dall'apertura opposta), `diffusore_sporge` (più alto del paralume); dal supporto `diffusore_troppo_sottile` (2 linee, 1 in vase mode), `cupola_troppo_bassa` (diventa disco), `non_entra_nel_piatto` e `sbalzi` come le altre parti. **Distanza dalla sorgente**: `distanzaLampadinaDiffusore` (attacco.ts, funzione pura per l'interfaccia, avviso `diffusore_vicino_lampadina`) con la regola di `attacco.distanzaMinimaMm`.
- `raggioMinimo` (attacco.ts, ora esportata) interpola il raggio alle due quote: con un profilo lineare la griglia ha solo due anelli e prima si leggeva l'anello più vicino.
- **Genus nei test**: diffusore aperto 1, con disco o cupola 0.

### Base, zoccolo e piantana
`src/geometry/supporto/` → `generaSupporto(wasm, lampada, paralume, qualita)` restituisce le **parti** oltre al paralume (`ParteSupporto`: mesh con origine propria, `quoteMontaggioMm` = dove va ogni copia nella lampada montata, `capovolta` = si stampa con la faccia superiore sul piatto) e `quotaParalumeMm`.

| Tipo di lampada | Parti | Paralume a quota |
|---|---|---|
| terra | `zoccolo`: anello che segue il contorno del fondo del paralume, con un bordo di 3 mm in cui il paralume si appoggia e l'uscita del cavo (intaglio dal basso con la cima a punta, 45°). Sotto la crociera resta lo spazio per il dado e il cavo | altezza − 3 mm |
| tavolo | `base` (tonda o quadrata) con il foro per il tubetto M10×1, l'incasso per dado e rondella sotto e il canale del cavo verso il bordo | altezza della base |
| piantana, segmenti | `base` con l'incastro femmina, `segmento_stelo` × (n − 1) e `segmento_stelo_alto` (in cima il foro per il tubetto). Maschio in basso, femmina in alto: si stampano in verticale senza sbalzi (smusso a 45° dove il maschio si allarga). Numero di segmenti: ogni pezzo, maschio compreso, entra nell'altezza del piatto della A1 (`src/data/stampante.json`) | base + stelo |
| piantana, tubo commerciale | `base` con la sede del tubo e `adattatore_tubo` (si infila sul tubo, regge il tubetto). `lunghezzaTuboMm` = quanto tagliare il tubo | base + stelo |
| sospensione | nessuna (il rosone non è previsto) | lunghezza del cavo |

- **Incastri** (`giunti.ts`): filetto = sezione con un dente estrusa con una torsione di 360° per passo (elica a un principio, profondità 0,4 · passo, fianchi a circa 50° dall'orizzontale); baionetta = perno con due denti smussati sotto a 45°, scanalature verticali e giro di 30°. I test montano due segmenti: il filetto ha un angolo senza interferenze, la baionetta entra dritta e si blocca a +30°, di traverso no.
- **Tre cose separate** (compito 14.2a), uguali per base standard e personalizzata: **corpo** (`corpo.ts`, il solido pieno), **innesto** in cima (`innesto.ts`: incastro, tubo, tubetto e dado, sede del paralume), **interno** (`interno.ts`: canale del cavo, sabbia, vuoto sotto il paralume). `index.ts` le unisce. Il solido del corpo si crea a richiesta (`Corpo.solido()`): manifold-3d ordina i triangoli secondo l'ordine di creazione, e la mesh standard deve restare identica.
- **Corpo personalizzato**: la lampada passa prima da `correggiBase`. A ogni quota c'è lo stesso contorno, ingrandito dal fianco (`raggioFianco`); gli anelli stanno su tutti i punti del fianco e, con la curva, anche in mezzo (`quoteFianco`, passo misurato lungo il fianco). Non usa `superficieEsterna`: il fondo del paralume da seguire è un contorno in mm e gli spigoli vogliono anelli a quote precise; sezioni e curva sono le stesse. I contorni passano da `contornoPulito`: `offset` lascia vertici quasi doppi negli angoli rientranti, che nelle sottrazioni danno schegge sotto il micron. Con la texture il solido viene da `estrudiConTexture`, con la curva divisa in tratti da 0,5 mm.
- **Cavità**: ognuna sta in `Corpo.contornoTra(da, a)`, il contorno più stretto della sua fascia, meno `m.parete`. Gli angoli per la sabbia sotto 1 cm² si lasciano pieni.
- **Base**: quella standard si stampa capovolta, così canale del cavo, incasso e cavità della zavorra sono aperti verso l'alto; i fori ciechi hanno il fondo a cono (45°). Con la zavorra: cavità per la sabbia aperta sotto, lontana dal centro e dal canale, più la parte `coperchio_zavorra` (2 mm, più piccolo del gioco) da incollare.
- **Altezze minime** (`altezzaMinimaMm` in `regoleBase.ts`): se base o zoccolo sono troppo bassi per incastro, dado o cavo vengono alzati quanto basta, con l'avviso `base_alzata`. La base predefinita (20 mm) va bene per terra e tavolo, ma per la piantana con incastro serve circa 35 mm. Se lo stelo è troppo sottile per incastro e passacavo (pareti sotto 4 linee): avviso `stelo_troppo_sottile`, niente stelo.
- **Parametri** in `lampada.parametri` (nuovo campo con `.default({})`, compatibile con i progetti salvati): `PARAMETRI_SUPPORTO` in `supporto/parametri.ts` (passacavo, gioco, lunghezza degli incastri, passo del filetto, incasso del dado, pareti della zavorra). Il diametro del tubetto viene da `attacchi.json`.
- **Worker**: la richiesta ha `lavoro: { tipo: 'paralume' } | { tipo: 'supporto' }`; c'è un terzo worker, `supporto`, così cambiare lo stelo non annulla il paralume in calcolo. `ClienteGeometria.generaSupporto`.
- **Anteprima**: `useSupportoLampada` + `Anteprima3D` disegnano le parti vere (prima erano cilindri provvisori, che restano finché il worker non risponde) e mettono il paralume a `quotaParalumeMm`.
- **Fonte nuova**: `bambu-a1-specifiche` (volume 256×256×256 mm, ugello 0,4 mm) in `src/data/stampante.json`.

### Regole della base
`src/geometry/supporto/regoleBase.ts` è l'unico elenco delle linee guida della base (compito 14.1): funzioni pure, per geometria, interfaccia e test. `controllaBase(lampada, contesto)` dà per ogni regola `{ id, esito, valore, limite, correzione }`; mancano le regole che non si applicano o senza dati nel contesto. `correzione` si passa così com'è ad `aggiornaSezione('lampada', …)`.

| Regola | Valore e limite | Correzione |
|---|---|---|
| `altezza` | altezza scelta e minima (innesto, canale, sabbia, power bank) | corretta: minima, arrotondata al mm |
| `pareti` | parete più sottile attorno ai vuoti al centro, contando una parete anche sopra e sotto; `PARETE_MINIMA_MM` | corretta: allarga il fianco lì |
| `piano` | larghezza massima in cima e quella che serve all'innesto o al paralume | corretta: allarga la cima, poi il diametro |
| `sbalzi` | sbalzo del fianco nel verso migliore; `SBALZO_MASSIMO_GRADI` | corretta: `limitaFianco` |
| `cavo` (se c'è un cavo) | posto rimasto per la sabbia accanto a centro e canale; > 0 | corretta: senza sabbia |
| `sabbia` (senza cavo) | posto rimasto per la sabbia accanto al centro; > 0 | corretta: senza sabbia |
| `piatto` | misura sul piatto, rilievo della texture compreso; volume della stampante | attenzione: diametro che entra, se regge ancora l'innesto |
| `stabilita` | angolo di ribaltamento dal contesto; 15° | attenzione: diametro minimo, se c'è |
| `batteria` (solo a batteria) | lampadina ricaricabile: apertura del paralume e quella che serve alla mano | attenzione, senza correzione: si cambia il paralume nello step 2 |
| `batteria` (power bank) | larghezza della base e la minima per cui il vano entra; nella lampada da terra, se allargare la base non basta, quella del fondo del paralume | attenzione: diametro minimo; per il paralume nessuna correzione |
| `luce` | alimentazione e quella che vuole la luce scelta | attenzione: un'alimentazione adatta; il power bank solo come `limite`, perché le sue misure le mette `passaA` |

- **Verso di stampa**: `versoDiStampa(fianco, altezza, raggio, versi)`, con `versi` da `versiPossibili(lampada)`. Diritta: il raggio cresce verso l'alto al massimo di 45°; capovolta: verso il basso. Con sabbia o power bank solo capovolta. La lampada da terra solo diritta: capovolta, il gradino su cui poggia il paralume sarebbe uno sbalzo. Se vanno bene tutti e due vince capovolta. Con `raccordo: curva` conta la pendenza vera della curva (`pendenzeEstreme`), che tra due punti può essere più ripida della corda.
- **Le correzioni del fianco lo allargano soltanto** (scelta di progetto): così le pareti non si assottigliano, l'appoggio a terra non si riduce e una regola non disfa l'altra. `limitaFianco` sceglie il verso che sposta meno il punto più spostato e non tocca un fianco già valido.
- **Base diritta con il dado**: il soffitto dell'incasso è un cono a 45° (`cimaIncassoMm`) e `altezzaMinimaMm` ne tiene conto.
- **Lampada da terra**: `pareti` controlla anche che sotto la crociera resti un vuoto largo quanto l'incasso del dado (o quanto il fondo del paralume, se è più piccolo).
- **Sabbia**: `cavo` e `sabbia` stimano il posto dal punto più lontano dal centro, larga con le piante a punte. Se la geometria non trova posto dà l'avviso `sabbia_non_entra`: con `contesto.sabbiaFatta: false` la regola lo dice e propone di toglierla.
- **Basi casuali** (`tests/basi-casuali.test.ts`): 600 lampade a seme fisso, dentro i limiti degli slider dello step 1. `tests/aiuti/montaggioBase.ts` controlla mesh, sbalzi, pareti e che ogni pezzo entri al suo posto. Un caso nuovo che sfugge si aggiunge con il suo seme.
- `correggiBase` applica le correzioni automatiche una alla volta finché ce n'è bisogno. Le regole guardano la base già alzata all'altezza minima.

### Editor della base
Step 1, `src/steps/base/` (compito 14.3).
- **Modelli pronti**: `src/data/presets/basi.json`, letti e validati da `src/store/basiPronte.ts`. Sono basi personalizzate come le altre: quale sia si ricava dal disegno (`modelloDi`, pianta e fianco), non è un campo salvato.
- **Calcoli senza React**: `baseProgetto.ts` (applicare un modello, cambiare tipo di lampada, minimi del fianco); `contestoBase.ts` prepara il contesto di `controllaBase`.
- **`internoBase(lampada, contesto)`** in `regoleBase.ts`: ciò che sta dentro la base e i raggi minimi del fianco, con le stesse misure delle regole. Un punto non può scendere sotto il minimo alla sua quota; se la zona la taglia il tratto fra due punti, lo corregge la regola `pareti`.
- **Controlli di progetto**: leggono `controllaBase` sulla lampada scelta. Per il piatto vince la mesh vera (`datiSupporto.parti[].entraNelPiatto`), e così per la sabbia (`contesto.sabbiaFatta`). Sono l'unico posto degli avvisi sulla base: il pannello «Stabilità» dà numeri e rimedi, senza un secondo avviso.

### Alimentazione: a filo o con lampadina ricaricabile
Compito 14.4a. Il campo è `lampada.alimentazione`; `src/store/alimentazione.ts` è l'unico posto che ne ricava le conseguenze.
- **Base senza cavo**: `conCavo(lampada)` in `regoleBase.ts`. Con `lampadina_ricaricabile` spariscono canale e uscita, restano tubetto e dado; il fianco è chiuso, la texture copre tutto il giro e la sabbia ha più posto. L'uscita del cavo scelta resta salvata. Una sospensione conta sempre come a filo: pende dal cavo.
- **Lumen**: `lampadinaInUso(lampadina, lampada)` dà la lampadina con `lumenABatteria` al posto di `lumen`, solo a batteria e solo se dichiarati. Si chiama prima di `src/physics/`, che non sa nulla di batterie: chi calcola o disegna la luce parte da lì.
- **Cosa alimenta la luce** (14.4b): `alimentazioneLuce(lampadina)` risponde `rete_230V`, `usb_5V` o `batteria` per tutte, kit LED compresi. Un kit a 5 V conta come USB solo senza driver esterno: con il driver, com'è venduto, va alla rete. Una luce USB va solo con `power_bank`.
- **Lampadina adatta**: `alimentazioniLampadina`. Una ricaricabile con `ricarica: 'usb'` va solo a batteria, perché l'attacco non la alimenta; le altre ricaricabili vanno in tutti e due i modi. Se non vanno d'accordo gli step 1 e 3 offrono due uscite, senza cambiare niente da soli.
- **Ricarica a mano** (`src/geometry/apertura.ts`, scelta di progetto): servono **100 mm** (`APERTURA_MANO_MM`), cioè una mano di taglio con il pollice raccolto, oppure il diametro della lampadina più 18 mm per lato per le dita, se è di più. Si misura dal lato opposto all'attacco; se il paralume si sfila conta il lato più largo. Non è una norma né una misura presa: è prudente e dà solo un'attenzione.
- **Istruzioni**: `src/export/alimentazione.ts` scrive «Come si accende», montaggio e precauzioni per lo step 7, per la guida e per i file esportati.

### Vano del power bank
Compito 14.4c. `supporto/postoVano.ts` (misure e posizione, senza manifold), `postoVano` in `regoleBase.ts` (accanto o sotto), `supporto/vanoPowerBank.ts` (solidi). La finestra di ricarica guarda verso `uscitaCavoDeg`.
- **Posizione**: prima **accanto** al centro, poi **sotto** l'innesto con la base più alta (`altezzaMinimaMm` ne tiene conto). Il vano va il più possibile verso il fianco, per arrivare alle prese. Vano, linguette e orecchio della vite stanno a `m.parete` dal contorno più stretto della fascia. Se non entra il vano non si fa: avviso `power_bank_non_entra` e regola `batteria`.
- **Lampada da terra**: si stampa diritta, quindi un soffitto sarebbe un ponte. Il vano è aperto anche sopra e deve stare tutto sotto il paralume; attorno il fondo dello zoccolo è pieno fino alla cima del power bank.
- **Finestra**: più stretta del power bank di 3 mm più il gioco per lato, così non può uscire. Capovolta arriva fino a terra; diritta ha una soglia in basso e il bordo alto a 45°, che se arriva in cima resta aperto sotto il paralume.
- **Cavetto**: dalle prese torna indietro in un solco del soffitto. Con il vano accanto scende e passa sotto fino al centro, in un passaggio largo quanto la spina.
- **Coperchio** (`coperchio_batteria`): rientra di 0,8 mm, due linguette a punta su un lato lungo, una vite svasata sull'altro, feritoie. Linguette, orecchio e sedi sono a 45° sopra e sotto: lo stesso pezzo va bene con la base stampata nei due versi.
- **Parametri** (`PARAMETRI_POWER_BANK`, in `lampada.parametri`): gioco, larghezza e spessore della spina, diametro del cavetto, vite. Sono misure da prendere con il righello, non dati di prodotto.
- **Gioco del coperchio**: segue `giocoMm`, ma tra 0,2 e 0,4 mm; le linguette si allungano con lui e tengono sempre 1 mm. Con meno il coperchio non si chiudeva, con di più cadeva.
- **Regola `batteria`**: prova il vano sulla base già corretta da `correggiBase`, perché allargare il fianco sposta anche la curva. Costa circa 25 ms, fino a 250 quando il vano non entra.
- **Stabilità**: `RisultatoSupporto.powerBank.baricentroMm`, con la massa scritta in `lampada.alimentazione`.

### Power bank: scelta, passaggio della luce e istruzioni
Compito 14.4d.
- **Cambiare alimentazione** passa sempre da `passaA` (`store/alimentazione.ts`): il power bank scelto resta in `lampada.powerBank` e si ritrova tornando indietro. Quel campo non entra nel confronto A/B, perché la lampada non lo usa. La prima volta si parte dal modello più corto dell'elenco.
- **Modello**: nel progetto ci sono solo misure, massa e capacità; `modelloPowerBank` riconosce il modello dell'elenco da questi dati. Corrente massima e spegnimento automatico si dicono solo se il modello è riconosciuto.
- **La spina non passa dal centro della lampada**: è la striscia a salire dal vano, dal capo senza cavo, e la spina resta nel vano. `geometry/passaggioStriscia.ts` controlla i fori (diagonale della sezione più 0,3 mm, scelta di progetto) e propone il passacavo giusto. Il tubetto M10×1 non si usa: il paralume si incolla. Con il power bank il foro della base da tavolo segue il passacavo, se è più largo del tubetto.
- **Regola `luce`**: `limite` è l'alimentazione preferita della luce; il pulsante degli step 1 e 3 la mette con `passaA`, power bank compreso.
- **Istruzioni**: `guidaAlimentazione(progetto, vani)`, con `vani = vaniFatti(parti)`: power bank e sabbia che la geometria ha fatto davvero. Se il vano non è stato fatto lo dice e toglie vite e coperchio; senza cavità non c'è il passo della sabbia.

### Stampabilità e divisione in parti
- **Dati:** `src/data/stampante.json` → volume 256×256×256 mm e ugello 0,4 mm (`bambu-a1-specifiche`, verificata) e limite degli sbalzi 45° dalla verticale (`bambu-wiki-overhang`, **non verificata**: il wiki Bambu Lab risponde HTTP 402 ai programmi; il valore viene dall'estratto del motore di ricerca ed è anche quello richiesto dalla SPECIFICA. Da ricontrollare aprendo la pagina).
- `stampabilita.ts` (funzioni pure): `analizzaStampa(mesh, capovolta)` → ingombro nell'orientamento di stampa con la rotazione migliore intorno a z (ogni 5°: una parte lunga entra in diagonale), `entraNelPiatto`, area degli sbalzi oltre 45° (escluse le facce sul piatto; uno smusso a 45° esatti non conta). Soglie di progetto: sbalzi tollerati fino a 50 mm² (piccoli ponti), parete minima 2 linee (0,8 mm).
- **Orientamento di stampa:** il paralume si stampa capovolto se l'attacco è in alto; base e adattatore del tubo capovolti; il resto dritto (`capovolta` nei risultati).
- **Sbalzi grandi e piccoli:** le facce a sbalzo che si toccano formano una zona. `sbalzi` (servono supporti) solo se una zona supera `AREA_SBALZI_TOLLERATA_MM2`; tante zone piccole, come i bordi alti dei fori, danno `sbalzi_piccoli` (`avvisoSbalzi`).
- **Brim:** un pezzo più alto di 5 volte il suo lato più corto (`altoEStretto`, soglia di progetto) fa comparire il consiglio del brim nella guida di stampa e in `pezzi.txt`.
- **Avvisi:** `sbalzi`, `sbalzi_piccoli`, `parete_troppo_sottile`, `non_entra_nel_piatto` (anche per base, zoccolo, coperchio), `paralume_da_dividere` (anteprima), `paralume_diviso` (export), `giunzioni_omesse`.
- **Divisione** (`divisione.ts`), solo per il paralume e solo se `export.dividiInParti`:
  - `schemaDivisione`: fasce orizzontali se è troppo alto (ognuna più la linguetta entra in altezza), settori verticali 2/3/4/6/8 se è troppo largo (stima sui punti esterni del settore); in anteprima si calcola solo lo schema, i pezzi si tagliano all'export (`OpzioniParalume.costruisciPezzi`).
  - Giunzioni: **linguetta** di 3 linee dentro la parete (tra la superficie interna spostata di 0,2 mm e di 0,2 + 1,2 mm), sovrapposta 10 mm oltre il taglio, attaccata al pezzo sotto (o sopra, se si stampa capovolto) e, nei tagli verticali, alla fine di ogni settore. Il pezzo vicino ci si appoggia e si incolla. Nei tagli orizzontali la linguetta è una parete verticale: niente sbalzi.
  - In vase mode non si divide (solido pieno): avviso `non_entra_nel_piatto`.
  - Tempi a qualità stampa: 400 mm di altezza con fori a nido d'ape 1,5 s; 400 × 320 mm in 6 pezzi 0,1 s.
- **Export** (menu Progetto → «Esporta i pezzi da stampare»): `esportaPezzi` genera paralume (diviso se serve) e parti a qualità stampa e scarica `<nome>-pezzi.zip` con un STL per pezzo, già girato come va stampato e appoggiato su z = 0 (`orientaPerStampa`), i pezzi uguali una volta sola con la quantità nel nome (`-x4`), e `pezzi.txt` (UTF-8 con BOM) con elenco, quantità, lunghezza del tubo da tagliare. ZIP senza compressione scritto da noi (`src/export/zip.ts`, nessuna dipendenza nuova), controllato anche con `python -m zipfile -t`. `scaricaFile` comune in `src/export/scarica.ts`.

### Litofania a livelli
- **Schema (versione 3):** `paralume.parete.rilievo = { attivo, profonditaMm, livelli }`. `livelli` è un elenco (al massimo `MASSIMO_LIVELLI` = 12) di livelli `immagine`, `testo` o `texture` (`livelloRilievoSchema`, unione discriminata su `tipo`, in src/store/schema.ts). **L'ordine è quello dell'elenco** (il primo sta sotto): niente campo `ordine` separato, che potrebbe contraddire l'elenco.
  - Campi comuni a immagini e testi: `id`, `u` (centro lungo il giro, 0–1, da sinistra vista da fuori; 0 e 1 sono la cucitura), `v` (centro in altezza, **0 = bordo basso**, 1 = bordo alto, come le zone colore), `larghezza` (frazione del giro), `altezza` (frazione dell'altezza), entrambe fino a 4; `proporzioniBloccate` (solo per l'editor), `rotazioneDeg` (antioraria vista da fuori, intorno al centro, sulle misure vere in mm), `visibile`.
  - Immagine: `immagineDataUrl` (come prima: solo data URL, altrimenti null). L'immagine è stirata sul rettangolo del livello.
  - Testo: `contenuto` (≤ 500 caratteri, righe separate da `\n`, nessun a capo automatico, ciò che esce dal rettangolo si taglia), `font` (`atkinson` | `bricolage`), `dimensioneMm` (altezza del corpo, 1–300), `grassetto` (peso 700 invece di 400), `allineamento` (`sinistra` | `centro` | `destra`), `interlinea` (0,5–4, multipli della dimensione). Blocco di righe centrato in verticale nel rettangolo.
  - Texture (versione 7, compito 13.6): `id`, `visibile`, `sorgente` (come `lampada.base.texture`), `ripetizioneMm`, `ruotata`, `invertita`. Niente posizione: copre tutto il paralume. La profondità è quella del rilievo.
  - Limiti dell'elenco nello schema: 12 livelli, somma dei data URL delle immagini (anche delle texture proprie) ≤ `PESO_MASSIMO_IMMAGINI_LIVELLI` (6 000 000 caratteri, circa 6 MB), id distinti. Un progetto oltre i limiti non si apre (`dati_non_validi`): per questo le azioni dello store rifiutano prima (vedi la guida).
- **Migrazione 2 → 3** (`fileProgetto.ts`): l'immagine unica diventa `livelloImmagineIntero(url)` (u = v = 0,5, larghezza = altezza = 1, rotazione 0, visibile), senza immagine `livelli: []`. La mappa composta coincide con l'immagine di prima a meno del ricampionamento (scarto < 0,02 di grigio, testato).
- **Paralume sviluppato:** `sviluppoParalume(paralume)` = `π · diametroMm × altezzaMm` (giro del diametro massimo). Per profili che si stringono e sezioni non circolari è un'approssimazione, come per la vecchia immagine unica.
- **Composizione** (`src/geometry/livelli.ts`, funzioni pure): `mappaRilievo(livelli, sviluppo, dipendenze)` salta nascosti, immagini mancanti e testi vuoti; decodifica le immagini, disegna i testi (`rasterizzaTesto`, su un contesto 2D a risoluzione doppia della mappa) e chiama `componiLivelli`: mappa di `dimensioniComposizione(sviluppo)` (2 px/mm, lato lungo al massimo 1024 px), si parte dal bianco e **dove i livelli si sovrappongono vince il più scuro** (quindi l'ordine non cambia il risultato). Ogni pixel si riporta nel livello con la rotazione inversa (lettura bilineare, bordi bloccati); le colonne fuori da 0…L−1 continuano dall'altra parte della **cucitura**. La pipeline riceve la mappa in `immagini.rilievo` come prima: `pipeline.ts` non è cambiato.
- **Texture** (`rasterizzaTexture`): numero intero di ripetizioni sul giro, quindi nessuna giunta; una ripetizione si disegna alla risoluzione della mappa con 4×4 letture per pixel e poi si ripete. Convenzione opposta a quella delle immagini: ciò che sporge è lo **scuro** (parete più spessa verso l'interno, meno luce); l'esterno resta liscio. Se c'è almeno un'immagine o un testo visibile, le texture usano metà della profondità (`QUOTA_TEXTURE_CON_ALTRI`): vincendo il più scuro, a profondità piena un testo sparirebbe sulle parti sporgenti.
- **Luce**: la parete per la fisica legge la stessa mappa, quindi lumen e ombre seguono la profondità senza codice in più (test in `tests/texture-paralume.test.ts`).
- **Worker** (`worker.ts`): compone solo con il rilievo attivo e la parete con spessore; fornisce `decodificaImmagine`, un `OffscreenCanvas` e `famigliaFont` (`fontLivelli.ts`). Avvisi: `immagine_mancante` (nessun livello da disegnare), `immagine_non_leggibile`, **nuovo** `font_non_disponibile` (si scrive con `sans-serif`).
- **Font:** gli stessi woff2 dell'interfaccia (`@fontsource-variable/atkinson-hyperlegible-next` e `bricolage-grotesque`, OFL-1.1, già in Crediti → «Font e icone»), importati con `?url` e caricati nel worker con `FontFace` + `self.fonts` (sottoinsiemi latino e latino esteso, peso variabile 200–800). Nessun font nuovo, nessuna dipendenza nuova.
- **Verifica nel browser** (worker vero, paralume predefinito in anteprima, «LUCE» 40 mm, profondità 2 mm): senza livelli 0 triangoli della parete fisica oltre lo spessore base, con Atkinson grassetto 600, con Bricolage normale 356; nessun avviso (i font si caricano); circa 220 ms per richiesta. Mappa composta disegnata a schermo: testo su due righe ruotato di 20° che attraversa la cucitura e continua a sinistra, quadrato grigio ruotato di 45°.


## Editor dei livelli della litofania
Editor 2D dei livelli (immagini, testi e texture) nello step 2, sezione «Parete». Le texture coprono tutto, quindi non hanno un riquadro sul disegno: si scelgono dall'elenco e si regolano con il pannello passato in `pannelloTexture` (`src/steps/PannelloTextureParalume.tsx`).

**Dati e misure**
- Tipi: `LivelloRilievo`, `LivelloImmagine`, `LivelloTesto`, `LivelloTexture`, `LivelloPosizionato` (immagine o testo) da `src/store/schema.ts`; costanti `MASSIMO_LIVELLI`, `PESO_MASSIMO_IMMAGINI_LIVELLI`, `LUNGHEZZA_MASSIMA_TESTO`, `FONT_LIVELLO`, `ALLINEAMENTI_TESTO`, funzione `pesoImmaginiLivelli`.
- Rettangolo dell'editor: `sviluppoParalume(paralume)` da `src/geometry/livelli.ts` → `{ giroMm, altezzaMm }` (proporzioni vere). Conversioni, con L × A il rettangolo in px: x = u · L, y = (1 − v) · A (**v è dal basso**); larghezza_px = larghezza · L, altezza_px = altezza · A. La rotazione è antioraria: in un canvas o SVG con y verso il basso si disegna con `rotate(-rotazioneDeg)`. Cucitura ai bordi sinistro e destro: un livello che esce da un lato va disegnato anche dall'altra parte (traslato di ± L).
- «Proporzioni bloccate»: larghezza e altezza sono frazioni di misure diverse, quindi il rapporto da conservare è quello in mm, `larghezza · giroMm / (altezza · altezzaMm)`.
- Testi: ridimensionando con le proporzioni bloccate conviene scalare anche `dimensioneMm` dello stesso fattore dell'altezza; altrimenti cambia solo il rettangolo in cui il testo si taglia. Per adattare il rettangolo al testo si misura nel thread principale con un canvas (`measureText`) e le famiglie CSS dell'interfaccia (`'Atkinson Hyperlegible Next Variable'`, `'Bricolage Grotesque Variable'`), già caricate da `main.tsx`.
- Anteprima in scala di grigi: `mappaRilievo(livelli, sviluppo, { decodifica, creaContesto, famigliaFont })` gira anche nel thread principale, con `creaContesto = (l, a) => new OffscreenCanvas(l, a).getContext('2d')`, una `decodifica` con `createImageBitmap` (come `decodificaImmagine.ts`) e `famigliaFont` che restituisce le famiglie CSS sopra dopo `document.fonts.load`. È la stessa funzione del worker: l'anteprima coincide con quello che si stampa. La mappa ha valori 0–1 e la riga 0 è il bordo alto. Provato così nel browser durante 2.12a.

**Azioni dello store** (`src/store/azioniLivelli.ts`; le funzioni pure `conLivello…` corrispondenti sono testate in `tests/livelli.test.ts`)
- `aggiungiLivello(livello)` → `EsitoLivelli`: `{ ok: true, livelli }` oppure `{ ok: false, motivo: 'troppi_livelli' | 'immagini_troppo_pesanti' }` (mostrare `passoForma.parete.livelli.esiti.<motivo>`). Livelli nuovi con `livelloImmagineIntero(dataUrl)` e `nuovoLivelloTesto(testo)` da `src/store/predefiniti.ts` (il secondo: al centro, un terzo del giro × un terzo dell'altezza, Atkinson grassetto 20 mm, centrato, interlinea 1,2).
- `modificaLivello(id, modifiche)` → `EsitoLivelli`: qualsiasi campo tranne `id` e `tipo`; i campi dell'altro tipo si ignorano. Tiene i valori nei limiti (`limitaLivello`: `u` fa il giro, la rotazione torna in −180…180, il resto si blocca ai limiti di `LIMITI_LIVELLO`, che danno anche min, max e passo per i campi numerici).
- `spostaLivello(id, indice)` (0 = sotto tutti), `duplicaLivello(id)` → `EsitoLivelli` (copia subito sopra, spostata di 0,02), `eliminaLivello(id)`.
- **Anteprima 3D alla fine del gesto:** durante il trascinamento tenere posizione, misure e rotazione in uno stato locale del componente e chiamare `modificaLivello` solo al rilascio (come `EditorCurva` con `onCambia` / `onCambiaFine`). Ogni modifica dello store fa ripartire la geometria.

## Stanza: stato e azioni
Lo step 5 (`src/steps/Step5Stanza.tsx`) cambia la stanza solo con le azioni di `src/store/azioniStanza.ts`.

### Come leggere lo stato e chiamare le azioni
```tsx
import testi from '../i18n/it.json';
import { formatta } from '../i18n/formatta.ts';
import { useApp } from '../store/progetto.ts';
import { applicaPreset, impostaMisure, LIMITI_STANZA /* … */ } from '../store/azioniStanza.ts';

const t = testi.passoStanza;
const stanza = useApp((s) => s.progetto.stanza); // leggere solo la stanza
```
**Non usare `aggiornaSezione('stanza', …)` direttamente**: le azioni qui sotto tengono aperture, mobili e lampada dentro la stanza e ricalcolano la quota della lampada.

### Azioni (`src/store/azioniStanza.ts`)
| Azione | Quando | Note |
|---|---|---|
| `applicaPreset(id)` | scelta del tipo di stanza | `id`: `'camera' \| 'soggiorno' \| 'studio' \| 'corridoio'`. Sostituisce misure, superfici, aperture, mobili e posizione della lampada; la posizione geografica resta |
| `impostaMisure({ larghezzaM?, profonditaM?, altezzaM? })` | slider delle misure | Una chiave alla volta va bene. Riporta dentro aperture, mobili e lampada |
| `impostaSuperficie(superficie, { presetId })` | tendina del materiale | `superficie`: `'pareti' \| 'soffitto' \| 'pavimento'`. Imposta colore e riflettanza del preset |
| `impostaSuperficie(superficie, { riflettanza })` | slider della riflettanza | `presetId` torna `null` (= «Personalizzato») |
| `impostaSuperficie(superficie, { colore: '#rrggbb' })` | ruota dei colori | Con `hexDaHsv(c)`; `presetId` torna `null` |
| `aggiungiApertura('finestra' \| 'porta', parete?)` | pulsanti «Aggiungi finestra/porta» | Parete predefinita: `'posteriore'`; l'apertura nasce al centro |
| `aggiornaApertura(id, modifica)` | ogni campo di un'apertura | `modifica`: `parete`, `posizioneM`, `larghezzaM`, `altezzaM`, `altezzaDalPavimentoM`, `vetro`, `aperta`, `oscurante: { tipo?, apertura? }` (anche solo una chiave) |
| `rimuoviApertura(id)` | pulsante «Rimuovi» | |
| `aggiungiArredo(tipo)` | pulsante «Aggiungi mobile» | `tipo`: `'tavolo' \| 'scrivania' \| 'divano' \| 'letto' \| 'blocco'`; nasce al centro |

### Convenzioni
- **Orientamento** (`geo.orientamentoNordDeg`): direzione verso cui guarda la parete frontale verso l'esterno, dal nord in senso orario (0 = nord, 90 = est). Bussola: cerchio con le lettere N/E/S/O e la parete frontale disegnata come un segmento; la freccia del nord è ruotata di `−orientamentoNordDeg` rispetto alla parete. `role="img"` e `aria-label` con `geo.bussola.etichetta`.
- **Posizioni** delle aperture: dal bordo sinistro della parete vista **dall'interno**. La parete «posteriore» si mostra come «di fondo».
- Numeri in italiano: lo `Slider` accetta già la virgola; per mostrare valori usare `formattaNumero` di `src/ui/numeri.ts`.
- Layout: una colonna su smartphone; nessun testo scritto nel componente; ogni sezione con un `<h3>` (le intestazioni degli step usano `<h2>`).
- Gli id delle aperture e dei mobili vanno usati come `key` di React.

## Stabilità della lampada
`src/geometry/stabilita.ts` calcola l'angolo di ribaltamento dalla massa e dal baricentro dei pezzi (paralume, base, stelo, eventuale sabbia).

- **Soglie**: giallo sotto **15°**, rosso sotto **8°**. 8° è un margine minimo per gli urti leggeri e i pavimenti non piani (tappeto sotto un lato, soglie); 15° lascia margine per l'incertezza del calcolo: le masse sono stime (±20–30%, come le altre stime dell'app) e un errore del 30% sull'altezza del baricentro sposta l'angolo di qualche grado. Non sono valori di una norma (le norme sugli apparecchi d'illuminazione non sono state consultate): sono scelte prudenti dell'app, in `SOGLIA_ATTENZIONE_GRADI` e `SOGLIA_PROBLEMA_GRADI`.
- **Riempimento della base predefinito 40%** (`RIEMPIMENTO_BASE_PREDEFINITO`): non è un dato di prodotto. Contare la base piena al 100% (come il peso massimo del 4.5) darebbe una lampada più stabile del vero; una base più leggera è il caso peggiore. Il valore giusto lo dà lo slicer (l'aiuto spiega il conto). Stelo e adattatore restano pieni: più peso in alto è anch'esso il caso prudente.
- **Peso della lampadina**: quello scelto a mano; altrimenti `ricaricabile.massaG` con la sua fonte; altrimenti il predefinito, e per una ricaricabile l'app avverte che può pesare di più. Senza cavo il suo peso non si conta.
- Il suggerimento di diametro e di sabbia punta alla soglia gialla (15°).

## Rendering realistico

Fisica e approssimazioni della scena: docs/fisica.md, sezione 14. Qui le scelte di progetto e le misure.

### Libreria
- **three-gpu-pathtracer 0.0.27** (MIT), già installata: chiede `three >= 0.185.0` e `three-mesh-bvh >= 0.9.15`, quindi va con three 0.186.1 e three-mesh-bvh 0.9.17. La 0.0.28 vorrebbe three 0.187: **non** aggiornarla senza aggiornare three. Nessuna dipendenza nuova, `package.json` invariato; `npm run licenses` rieseguito dalla build (prebuild).
- Particolarità della 0.0.27: `WebGLPathTracer` è segnato «deprecated» (consiglia la versione WebGPU) e scrive un avviso in console a ogni avvio; `setSceneAsync` vuole un worker del BVH (si usa `setScene`, sincrono: 0,0–0,1 s con le scene di prova); `dispose()` non libera BVH, attributi, materiali e il renderer a bassa risoluzione (lo fa `liberaPathTracer`); i tipi dicono `iesTexture` ma il codice legge `iesMap`.
- `vite.config.ts`: three-gpu-pathtracer in `optimizeDeps.include`, altrimenti al primo clic Vite la ottimizza e ricarica la pagina.

### Soglie del dispositivo (scelte di progetto, `src/render/realistica/capacita.ts`)
- **WebGL2** e **EXT_color_buffer_float** obbligatori: i campioni si sommano in texture float a 32 bit.
- **Texture ≥ 4096 px**: i dati della scena (BVH, attributi) vanno in texture grandi.
- **Memoria ≥ 4 GB** (`navigator.deviceMemory`, che Chrome arrotonda e limita a 8; Firefox e Safari non lo danno, e allora non si blocca): sotto, un render da più di 100 MB di memoria video rischia di far chiudere la scheda.
- **4K solo su desktop** (schermo non touch); su telefoni e tablet al massimo Full HD.
- Il pulsante disattivato mostra il motivo sotto i pulsanti dell'anteprima (`anteprima.realistica.nonDisponibile.*`).

### Misure (2026-11-07, Chrome, NVIDIA RTX 5070 Ti, Windows 11)
| Scena | Pixel | 100 campioni | Memoria stimata | Preparazione |
|---|---|---|---|---|
| Lampada a terra, PLA bianco + PETG rosso, senza fori | 703 × 594 | 1,1 s | 14 MB | 0,0 s |
| Stessa, fori «Nido d'ape» | 703 × 594 | 1,7 s | 26 MB | 0,1 s |
| Stessa senza lampadina (stanza buia) | 522 × 220 | 0,6 s | 4 MB | 0,0 s |
| Fori «Nido d'ape», Full HD | 1920 × 1624 | non misurato | 108 MB | 0,1 s |
| Fori «Nido d'ape», 4K | 3840 × 3248 | non misurato | 394 MB | 0,1 s |

- «Memoria stimata» = accumulo dei campioni (RGBA float × 2) + dati della scena (circa 304 byte per triangolo): è una **stima**, non letta dalla GPU (il browser non lo permette).
- Full HD e 4K: durante quelle prove il pannello del browser era rallentato dal sistema (anche la vista veloce andava a 3 fotogrammi al secondo), quindi i tempi non sono rappresentativi. Si calcola **un campione per fotogramma**: con il browser in secondo piano il calcolo rallenta.
- Grana: a 500 campioni si vede ancora sulle pareti illuminate attraverso i fori (differenza tra pixel vicini ≈ 20% della media; 15% a 2000 campioni). Viene soprattutto dalla sorgente estesa vista attraverso i fori e dalla parete traslucida (il raggio passa o non passa, a caso). Non misurato su telefono.


### Preparazione della scena
Il BVH si costruisce nel thread principale con `setScene` (sincrono): `setSceneAsync` vorrebbe un worker del BVH che il pre-bundling di Vite non sa servire. Con le scene di prova la pausa è di 0,0–0,1 s, una sola volta all'avvio del rendering.

## Confronto A/B

### Modello dei dati
- A è **sempre il progetto aperto nel wizard**; B è un altro progetto dell'archivio, di solito creato con «Duplica come variante B» (`creaVarianteB`: copia intera, id nuovo, nome «<nome> – B» da it.json → `confronto.nomeVariante`, entro i 120 caratteri dello schema, `meta.variante = { di: idA }`). B si modifica, si salva e si esporta come qualsiasi progetto.
- Prima di duplicare o scambiare, il progetto aperto si salva **anche se è nuovo e non modificato** (`salvaAperto` in `src/store/confronto.ts`): «Tieni A / Tieni B» lavorano su progetti dell'archivio. `salvaProgetto(B)` ricorda B come ultimo progetto: subito dopo si rimette A (`ricordaUltimoProgetto`), perché A resta aperto.

### Calcolo (`src/confronto/`)
| File | Ruolo |
|---|---|
| `calcolaRisultati.ts` | `calcolaRisultatiProgetto(p, calcolatori, segnale, alProgresso?)` → `RisultatiProgetto`. Passi condivisi con gli hook: `datiDaParalume` (useGeometriaParalume), `datiDaSupporto` (useSupportoLampada), `preparaLux` (useIlluminamentoStanza). Il resto sono le funzioni pure già usate dai pannelli: `motivoSenzaLuce`, `progettoLuce`, `lampadinaScelta`, `risultatiSenzaLuce`, `riepilogoIlluminamento`, `luxMediSeparati`, `statisticheFattoreLuceDiurna`, `calcolaStabilita`, `datiTermici` |
| `calcolatoriWorker.ts` | `calcolatoriWorker()` / `terminaCalcolatori()`: istanze **proprie** degli stessi script dei worker (geometria, luce del paralume, cubemap, illuminamento), condivise da A e B |
| `codaWorker.ts` | `ClienteCoda` (FIFO, annullabile con `AbortSignal`), `Semaforo` (al massimo N lavori), `erroreAnnullato` / `eAnnullato` |
| `differenze.ts` | `differenzeParametri`, `differenzeRisultati`, `versoNumerico`, `impronta`, tabelle `CAMPI_PARAMETRI`, `GRANDEZZE`, `CATEGORIE` |

- **Passi di un progetto** (`PASSI_CALCOLO` = 6): paralume e supporto in parallelo (qualità «anteprima», solo lo schema dei pezzi, più le isole sospese nella stessa richiesta del paralume, come il worker «controlli»); luce del paralume e cubemap (`LATO_GOBO`) in parallelo; lux **di notte** (solo lampada) e **di giorno all'ora del progetto** (`ingressoGiorno` con `modalita: 'giorno'`, qualunque sia la modalità salvata) in parallelo; poi i calcoli veloci. Un errore di un worker non ferma gli altri: diventa un esito (`stampa.errore`, `luce: { ok: false, motivo: 'geometria' }` come negli hook, `notte/giorno: { ok: false, motivo: 'errore' }`).
- **Worker propri, non quelli della scena.** I clienti dell'anteprima tengono solo l'ultima richiesta: un calcolo del confronto farebbe «superare» quello della scena (che resterebbe vecchio) e viceversa. Il confronto usa quindi una coda FIFO per tipo di worker, condivisa da A e B. Partono alla prima richiesta e si fermano con `chiudiConfronto()`. Costo: fino a 4 worker in più mentre il confronto è aperto (quello della geometria ricarica `manifold.wasm`, già in cache).
- **Due calcoli alla volta al massimo** (`Semaforo(2)` nello store): A e B insieme; un terzo aspetta. **Annullamento**: ogni calcolo ha il suo `AbortController`; annullare toglie le richieste in coda e ferma il worker di quella in corso (`terminate`, il worker si ricrea alla richiesta dopo), perché un worker non si interrompe a metà. Lo store annulla il calcolo di B quando si sceglie un altro B, e quello di A quando A cambia.
- Misura del 2026-12-13 (server di sviluppo, Chrome del pannello dell'app, progetto da terra predefinito con lampadina E27 e filamento): A e B insieme **≈ 0,9 s** con i worker veri.

### Differenze dei parametri
- Un campo di `CAMPI_PARAMETRI` (= chiavi di it.json → `confronto.campi`) è **una riga**: parametri liberi, elenchi (decorazioni, finestre, arredi, zone, livelli, lampadine e materiali dell'utente), colori, superfici e stampante cambiano insieme e si mostrano come gruppo. Un campo nuovo dello schema non ancora elencato compare lo stesso con il nome della sezione; il test `percorsiParametri` controlla che oggi siano elencati tutti (progetto predefinito e tutti gli esempi).
- **Esclusi**: `meta` (id, nome, date, variante sono diversi per forza) e `simulazione.modalita`, `rendering`, `heatmap` (modi di guardare la scena: il confronto calcola sia notte sia giorno).
- **Immagini e modelli** (`immagineDataUrl`, `posizioni`, `indici`, a qualsiasi profondità): confrontati per **impronta** cyrb53 (53 bit, esadecimale), mai per contenuto; nell'elenco compaiono come `{ tipo: 'immagine', impronta }` o `{ tipo: 'modello', nomeFile, triangoli, impronta }`. Le chiavi degli oggetti si confrontano in ordine alfabetico (i parametri liberi possono averle in ordine diverso).
- Unità dal suffisso del nome: `Mm` mm, `M` m, `Deg` °, `K` K, `G` g, `Percento` %, `EuroKwh` €/kWh, `EuroKg` €/kg.

### Tabella dei versi (`differenze.ts` → `GRANDEZZE`, `CATEGORIE`)
Il verso dice se B è meglio o peggio di A. **Sotto il 5% di differenza relativa** (`SOGLIA_PRATICAMENTE_UGUALI`) la riga è «praticamente uguali», qualunque sia il verso: le stime dell'app hanno un'incertezza del 20–30% (modello di trasmissione del paralume, riflettanze, TD dei filamenti, cielo CIE), quindi una differenza di pochi punti non dice niente. Valore mancante in A o in B → «non confrontabile» (la vista mostra il motivo).

| Grandezza | Verso | Perché |
|---|---|---|
| Lumen emessi dalla lampadina | neutro | È la lampadina scelta: conta la luce che esce dal paralume |
| Lumen in uscita dal paralume | più = meglio | Stessa energia, più luce utile; si può sempre abbassare l'intensità, non alzarla oltre il massimo |
| Luce persa nel paralume (%) | meno = meglio | Luce pagata e non usata, che scalda il paralume |
| Luminanza media del paralume | neutro | Un paralume più o meno luminoso è una scelta d'aspetto |
| Luminanza nel punto più luminoso (abbagliamento) | meno = meglio | Il punto più brillante è quello che abbaglia (glossario `abbagliamento`) |
| CCT, colore della luce | neutro | Gusto e uso (sera, lavoro): nessuno dei due è migliore |
| Lux medi (pavimento, piano di lavoro, pareti) di notte e di giorno | più = meglio | Come i lumen: con più luce si può sempre abbassare |
| Uniformità sul piano di lavoro | più = meglio | Meno contrasti tra zone luminose e buie (glossario `uniformita`) |
| Lumen persi da finestre e porte | meno = meglio | Luce che esce dalla stanza |
| Fattore di luce diurna medio | più = meglio | Più luce naturale (dipende dalla stanza, non dalla lampada) |
| Pezzi da stampare, avvisi, superfici a sbalzo, isole sospese | meno = meglio | Stampa più semplice e sicura; un'isola blocca l'STL |
| Entra nel piatto | sì > no | |
| Angolo di ribaltamento | più = meglio | Lampada più stabile |
| Stabilità (stabile > attenzione > problema) | ordine | |
| Peso della lampada montata | neutro | Più pesante è più stabile ma usa più materiale |
| Temperatura della parete | meno = meglio | Più margine dalla Tg. La percentuale si calcola sull'**aumento rispetto all'ambiente** (`TEMPERATURA_AMBIENTE_C`, 25 °C): i gradi Celsius hanno lo zero arbitrario, e 45 → 47 °C è +10% di riscaldamento, non +4,4% |
| Controllo termico (ok > attenzione > problema) | ordine | «sconosciuto» (Tg non dichiarata) non si confronta |
| Grammi (paralume, base e stelo, per filamento), costi del filamento, potenza, kWh e costo dell'energia | meno = meglio | Meno materiale, tempo di stampa ed energia |

- **Duv escluso**: oscilla intorno a zero (la percentuale esplode: visto nel browser, −0,00 → −0,00 = «−3·10¹⁴ %») e una soglia assoluta andrebbe presa da una fonte; colore e CCT dicono già se la luce cambia tinta.
- Le righe per filamento (zone colore) si allineano sull'id del filamento, non sull'ordine delle zone.


### Desktop e smartphone
- **Desktop** (≥ 768 px): in alto A e B affiancate in **un solo `Canvas`** con due `View` di drei (non due contesti WebGL), camere sincronizzate (un solo stato di `OrbitControls` copiato sull'altra camera a ogni `change`); sotto la tabella dei risultati con le colonne A, B, Differenza e «Cosa cambia» accanto o sotto; i pulsanti in una barra fissa.
- **Smartphone** (< 768 px): una sola anteprima con l'interruttore A/B; tabella a righe impilate (nome, poi A → B e il verso), senza scorrimento orizzontale a 375 px; pulsanti in fondo.
- Mentre `calcoloA/B` è `in_corso`: barra di avanzamento con `role="progressbar"` e `aria-valuenow`, le colonne già pronte restano visibili; annuncio a fine calcolo con `aria-live="polite"`.

## App installabile e offline
- `vite.config.ts`: `VitePWA` con `registerType: 'prompt'` (gli aggiornamenti aspettano «Aggiorna») e `clientsClaim: true` (alla prima apertura la pagina è già controllata dal service worker, così i chunk pigri arrivano dalla cache anche offline). Precache di tutti i file di `dist/` (`html, js, css, wasm, woff2, txt, webp` più icone e manifest), nessuna cache a runtime, nessuna risorsa esterna.
- `src/app/pwa.ts` → `avviaPwa()`: registra il service worker (solo in produzione e non nel programma per Windows), trattiene `beforeinstallprompt`, ascolta `appinstalled`. Cerca una nuova versione all'apertura, quando si torna sulla scheda, quando torna la rete e ogni dieci minuti.
- **Misure della precache** (build del 2026-11-12): 47 voci, 4,39 MiB. File più grandi: `three-*.js` 737 278 byte, `manifold-*.wasm` 541 470, `index-*.js` 430 555, `Crediti-*.js` 260 197. Nessuno supera i 2 MiB predefiniti di `maximumFileSizeToCacheInBytes`, che quindi non è stato alzato. Con la versione per Windows (fase 11) la precache è di 57 voci, circa 4,8 MiB. Con il catalogo delle texture (13.1a, build del 2026-12-22) era di 73 voci, 5,70 MiB; a fine fase 13 (R13, build del 2026-12-22) è di **78 voci, 5,91 MiB**, di cui 0,96 MiB le 16 immagini.

## App web online

La stessa build dell'app web, pubblicata su GitHub Pages all'indirizzo **https://samuzan.github.io/LampaLux/** (decisioni nel compito 12.0 di `docs/PROGRESSI.md`).

- **Base**: `/LampaLux/`, con le maiuscole del nome del repository (il percorso è sensibile alle maiuscole: `/lampalux/` dà 404). `vite.config.ts` la legge dalla variabile `LAMPALUX_BASE`; `src/app/baseSito.ts` la normalizza e ne ricava `id`, `start_url` e `scope` del manifest. Senza variabile la base resta `/`: `npm run build` e il programma per Windows non cambiano. In `index.html` i `<meta>` delle immagini usano `%LAMPALUX_SITO%`: con `LAMPALUX_ORIGINE` (impostata solo dalla build per Pages) diventa l'indirizzo assoluto `https://samuzan.github.io/LampaLux/` e il plugin in `vite.config.ts` aggiunge `og:url`; senza resta la base (`indirizzoSito` in `baseSito.ts`).
- **Comando**: `npm run build:pages` = licenze + typecheck + `scripts/build-pages.mjs` (imposta `LAMPALUX_BASE=/LampaLux/` e `LAMPALUX_ORIGINE=https://samuzan.github.io`, poi chiama `build()` di Vite; uguale in PowerShell e Linux). Prova in locale: `npx vite preview --base /LampaLux/`, poi `http://localhost:4173/LampaLux/` (togli prima un eventuale service worker con scope `/` rimasto sulla stessa porta).
- **Workflow**: `.github/workflows/pages.yml`, eventi `release: published` e `workflow_dispatch` (niente `push`). Job `build` su `windows-latest` con Node 26: `npm ci`, binario di Electron (serve alla voce Chromium dei Crediti), `npm run licenses`, typecheck, test (limite di 60 s per test), `npm run build:pages`, caricamento di `dist/`. Job `deploy` (`actions/deploy-pages`) solo se `build` riesce: se un passo fallisce il sito resta com'era. Permessi minimi (`pages: write` e `id-token: write` solo in `deploy`), nessun segreto, una pubblicazione alla volta.
- **Pubblicare una nuova versione**: pubblica una Release su GitHub (anche una pre-release; le bozze non contano), oppure Actions → «Pubblica su GitHub Pages» → «Run workflow» sul ramo `main`. In pochi minuti il sito è aggiornato; chi ha l'app aperta o installata vede «Nuova versione disponibile» e aggiorna con «Aggiorna» (`registerType: 'prompt'`). Nelle Impostazioni del repository, Pages → Source deve restare «GitHub Actions».
- **Rete**: tutte le richieste vanno a `samuzan.github.io` (provato in 12.2). GitHub Pages registra le visite, indirizzo IP compreso ([raccolta dei dati](https://docs.github.com/en/pages/getting-started-with-github-pages/what-is-github-pages#data-collection)); l'app non manda dati.

## Versione per Windows

Un guscio [Electron](https://www.electronjs.org/) attorno ai file di `dist/`: l'app è la stessa del browser. Come si installa e come si ricompila: [WINDOWS.md](WINDOWS.md).

### Scelte
| Domanda | Scelta | Conseguenza |
|---|---|---|
| Guscio | **Electron + electron-builder** | Motore Chromium fissato dalla versione di Electron (uguale a quello delle prove); download con la finestra «Salva con nome» del sistema senza toccare il codice dell'app. Tauri 2 farebbe un pacchetto di ~10 MB invece di ~100, ma usa WebView2 di Windows, che cambia versione da solo, e chiede Rust e i Build Tools C++ a chi ricompila |
| Pacchetti | Installatore NSIS «a un clic» per l'utente corrente (senza amministratore) + `.zip` portatile | Target `nsis` e `zip` in `electron-builder.yml` |
| Dati | `%APPDATA%\Lampalux` (`productName: Lampalux`), uguale per installata e portatile | La disinstallazione **tiene** i progetti (`deleteAppDataOnUninstall: false`) |
| Link del progetto e realtà aumentata | Nascosti | `app://lampalux/…` non si apre su un altro PC; su PC Windows WebXR non c'è |
| Service worker, «Installa l'app» | Non usati | I file sono già sul disco (`avviaPwa` esce subito, `inDesktop()` in `src/app/desktop.ts`) |
| Aggiornamenti | Nessun aggiornamento automatico | `publish: null`; si installa sopra una versione più alta |

### Guscio (`desktop/`)
- `main.ts`: finestra unica; **nessun preload e nessuna API di Node nella pagina** (`contextIsolation`, `sandbox`, niente `nodeIntegration`); CSP stretta; navigazione fuori da `app://` bloccata, link `https:` aperti nel browser predefinito con `shell.openExternal`, `window.open` negato; tutti i permessi (fotocamera, microfono, posizione, notifiche, appunti) negati; `no-proxy-server` (nessuna ricerca WPAD all'avvio: l'app non usa la rete); nel programma installato niente DevTools da remoto.
- Protocollo `app://lampalux/` (`protocol.registerSchemesAsPrivileged` con `standard`, `secure`, `supportFetchAPI`, `codeCache`, poi `protocol.handle`). Pagina, worker e `.wasm` hanno la stessa origine, quindi `corsEnabled` non serve; niente `allowServiceWorkers`, niente `bypassCSP`.
- `percorsi.ts` (funzioni pure, provate in `tests/desktopPercorsi.test.ts`): da URL a file dentro `dist/`; `..` → 404, percorsi codificati o con unità → 400, metodi diversi da GET/HEAD → 405.
- **L'origine `app://lampalux` non deve cambiare mai**: IndexedDB e localStorage (progetti, lingua, tema) sono legati a schema e host. Per la stessa ragione non vanno cambiati `appId` e `productName` dopo la prima distribuzione.

### Pacchetto (`npm run dist:win`)
- `electron-builder.yml`: dentro `app.asar` solo `dist/`, `desktop/dist/` e `package.json`; accanto all'exe la cartella `licenze/` (LICENSE, THIRD_PARTY_LICENSES.txt, tabelle CIE con `LEGGIMI-CIE.txt`, `LEGGIMI-LGPL.txt`); fuse: `runAsNode`, `NODE_OPTIONS`, `--inspect` e privilegi extra di `file://` spenti, integrità di `app.asar` attiva.
- `scripts/pacchetto-windows.mjs`: avvisa se manca `LICENSE`, si ferma se `LEGGIMI-LGPL.txt` non nomina le versioni di Electron e Chromium installate, poi scrive `release/SHA256SUMS.txt`.
- Senza WebGL (driver assente o scheda video che non si avvia, come a volte in Windows Sandbox) le anteprime 3D mostrano un messaggio o la sagoma (`src/render/Protezione3D.tsx`): il resto dell'app funziona.

