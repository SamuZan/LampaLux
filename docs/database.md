<a href="database.en.md"><img src="immagini/bandiera-gb.svg" alt="" height="12" /> English</a> &nbsp;|&nbsp; <img src="immagini/bandiera-it.svg" alt="" height="12" /> <b>Italiano</b>

# Database dei dati tecnici

I dati tecnici di Lampalux stanno in file JSON in `src/data`. Ogni voce cita le sue fonti (`sourceIds` → `src/data/sources.json`) e dice se è verificata (`verified`) e quando è stata controllata (`checkedOn`). Regole generali: [CONTRIBUTING.it.md](../CONTRIBUTING.it.md), «Dati tecnici: mai senza fonte».

## Lampadine (`src/data/bulbs`)

- Un file per produttore o gruppo: `philips.json` (Philips e Philips Hue), `ledvance.json` (LEDVANCE e OSRAM), `ikea.json`, `tapo.json`, `shelly.json`, `nanoleaf.json`, `govee.json`, `xiaomi-yeelight.json`, `newgarden.json`, `paulmann.json`, `parmida.json`, `generiche.json`.
- Ogni file ha la forma `{ "descrizione": "…", "lampadine": [ … ] }`.
- Validazione:
  - `src/data/schemaLampadina.ts`: `lampadinaDbSchema` valida una voce del database, `lampadinaUtenteSchema` una lampadina inserita dall'utente. Le regole di coerenza sono le stesse. Il modulo non dipende dal resto dell'app, così lo usa anche lo schema del progetto.
  - `src/data/lampadine.ts`:
    - `caricaLampadine()` valida tutti i file e controlla che gli id siano unici tra i file.
    - `LAMPADINE` è l'elenco pronto per l'interfaccia (step 3).
- Test: `tests/lampadine.test.ts` (schema, copertura dei produttori e degli attacchi, efficienze plausibili). `tests/fonti.test.ts` controlla che ogni `sourceIds` esista e che le voci `verified: true` abbiano una fonte primaria.

### Campi

| Campo | Tipo | Significato |
| --- | --- | --- |
| `id` | stringa kebab-case | Unico in tutto il database. È quello salvato nel progetto (`lampadina.bulbId`). |
| `brand` | stringa | Marchio come appare sul prodotto (es. «Philips Hue», «TP-Link Tapo»). |
| `model` | stringa | Nome commerciale. Se il produttore usa solo un codice (Tapo, Nanoleaf, Govee, Yeelight), è quel codice. |
| `code` | stringa o null | Codice del produttore: identificativo del modello in EPREL, «model number» della scheda o EAN se è l'unico dichiarato. |
| `base` | `E27` \| `E14` \| `GU10` \| `G9` \| `LED_STRIP` \| `MODULO_LED` | `ATTACCHI` in `src/data/schemaLampadina.ts`. `MODULO_LED` è un kit LED circolare piatto (vedi «Kit LED piatti»). Lo step 2 li stampa tutti: per `MODULO_LED` l'anello d'appoggio nel paralume e l'inserto a parte (compito 9.1b), con le misure prese dal campo `modulo`. |
| `technology` | `led` \| `led_filament` \| `halogen` \| `incandescent` | `led_filament` solo se il produttore lo dichiara (es. «Filament»). |
| `watt` | numero > 0 | Potenza nominale (W). Da EPREL: potenza in modo acceso. |
| `lumen` | numero > 0 | Flusso nominale (lm). Per le strisce LED: di tutta la striscia lunga `lengthM`. |
| `control` | vedi sotto | Come si regola la luce. |
| `smart` | booleano | Lampadina connessa (Wi‑Fi, Zigbee, Bluetooth, Thread…). Da EPREL: campo «sorgente luminosa connessa» (`connectedLightSource`); senza EPREL, dalla scheda del produttore. |
| `cctK` | intero o null | Temperatura di colore fissa (K). |
| `cctRangeK` | `[min, max]` o null | Intervallo di temperatura di colore (K), con min < max. |
| `cri` | 0–100 o null | Indice di resa cromatica Ra. «≥ 80» si scrive 80. |
| `beamAngleDeg` | 0–360 o null | Angolo del fascio. EPREL lo dà solo per le lampade direzionali (faretti). Altrimenti si prende dalla scheda del produttore, oppure resta null. Sempre null per le strisce LED: il valore della scheda vale per ogni tratto e la simulazione lo leggerebbe come il fascio di un faretto, quindi va nella `note`. |
| `sizeMm` | `{ d, h }` o null | Diametro massimo e altezza (con l'attacco) in mm. Per le strisce: `d` = larghezza, `h` = spessore (null se non dichiarato). |
| `lengthM` | numero o null | Lunghezza della striscia (m). È obbligatoria per `LED_STRIP` e null per tutte le altre lampadine. |
| `alimentazione` | `{ tipo: "rete_230V" }`, `{ tipo: "usb_5V", correnteMa, comando }` o null | Cosa alimenta la luce (compito 14.4b). `usb_5V` solo per le strisce LED: `correnteMa` è la corrente richiesta, `comando` è `telecomando`, `cavo` (tasti sul cavo) o `nessuno`; null = non dichiarato. Null per i kit LED (lo dice `modulo.alimentazione`) e per le ricaricabili solo USB (lo dice `ricaricabile`); in ogni altra voce del database è obbligatoria. Nel codice si legge sempre con `alimentazioneLuce(lampadina)` (`src/store/alimentazione.ts`). In EPREL è il campo `mains` (`MLS` = tensione di rete), controllato per tutte le voci il 2026-12-29. |
| `modulo` | oggetto o null | Disco, fissaggio, driver, alimentazione e marcatura CE del kit LED piatto. È obbligatorio per `MODULO_LED` e null per tutte le altre lampadine. |
| `ricaricabile` | `{ autonomiaH, lumenABatteria, ricarica, telecomando, massaG, sourceIds }` o null | Lampadina con la batteria dentro (compito 14.4a). Null anche se il campo manca. `ricarica`: `usb` (l'attacco la regge soltanto), `nel_portalampada` o `entrambe`. Dentro l'oggetto, null = la scheda non lo dichiara. `lumenABatteria` è il flusso alimentata dalla batteria, spesso più basso di `lumen`: lo usa solo la lampada a batteria. Mai per strisce e kit LED. Le lampade «di emergenza» entrano solo se la scheda dice che si accendono anche fuori da un portalampada alimentato. |
| `maxTempC` | numero o null | Temperatura massima dichiarata dal produttore (°C). Le schede LEDVANCE danno la temperatura al punto di prova *tc*. Quasi sempre è null: la stima termica è compito della fase 4. |
| `note` | stringa, facoltativa | Precisazioni: variante, valori in conflitto tra fonti, campi non dichiarati. |
| `sourceIds` | stringhe (almeno una) | Fonti in `sources.json`. |
| `verified` | booleano | `true` solo se ogni valore non nullo è letto da una fonte ufficiale (scheda o pagina del produttore, scheda EPREL). |
| `checkedOn` | `AAAA-MM-GG` | Data del controllo. |

**Regole di coerenza** (controllate dallo schema):
- `lengthM` solo e sempre per `LED_STRIP`, `modulo` solo e sempre per `MODULO_LED`;
- c'è `cctK` oppure `cctRangeK`, mai entrambi;
- `fixed` e `dimmable` richiedono `cctK`;
- `dim_to_warm`, `tunable_white` e `rgbcct` richiedono `cctRangeK`;
- `rgb` e `rgbw` possono non avere un bianco dichiarato.

### Kit LED piatti (`base: "MODULO_LED"`)

Un disco con i LED che si monta al posto della lampadina, fissato con magneti, viti, clip o biadesivo, con il driver sul disco o in una scatola a parte. Watt, lumen, CCT, CRI, controllo, `beamAngleDeg` e `maxTempC` sono i campi di sempre; `sizeMm` è l'ingombro (`d` diametro, `h` spessore). Il campo `modulo` (schema `moduloDbSchema`) aggiunge, **tutte le misure in mm**:

| Campo | Valori | Significato |
| --- | --- | --- |
| `discoMm` | `{ d, spessore }` | Diametro e spessore del disco, magneti e driver sul disco compresi. |
| `fissaggio` | `{ tipo: "viti", fori, interasseMm, diametroForoMm }` | Numero dei fori, distanza tra i centri di due fori opposti (diametro del cerchio dei fori), diametro del foro passante. Ognuno può essere null se la scheda non lo dice. |
| | `{ tipo: "magneti", numero, diametroMm, piastrinaFornita }` | Numero e diametro dei magneti; `piastrinaFornita` = la piastrina d'acciaio è nel kit (true/false), null se non dichiarato. |
| | `{ tipo: "clip" }` \| `{ tipo: "adesivo" }` | Nessuna misura. |
| `driver` | `{ tipo: "integrato" }` | Driver sul disco: all'inserto basta il foro del cavo. |
| | `{ tipo: "esterno", dimensioniMm: { l, w, h }, cavoMm }` | Scatola del driver (obbligatoria) e cavo tra driver e disco (null se non dichiarato). |
| `alimentazione` | `{ tipo: "rete_230V" }` \| `{ tipo: "bassa_tensione", volt }` | Cosa arriva al disco. `volt` ≤ 120. |
| `latoEmissione` | `"opposta_al_fissaggio"` | Il disco emette da una sola faccia, quella opposta a magneti o viti. |
| `ce` | `{ dichiarata: true, sourceIds }` | Nel database la marcatura CE è **obbligatoria** e scritta in almeno una fonte (meglio la dichiarazione UE di conformità). Un kit senza CE in una fonte non entra. |
| `limiti` | `{ nonCoprire, nonSuSuperficiInfiammabili, distanzaMinimaOggettiM, nonVersoAlto, sourceIds }` | Limiti d'installazione scritti nelle istruzioni del kit (avvertenze e pittogrammi), revisione R9. Nel database **obbligatori** con almeno una fonte: chi aggiunge un kit legge le istruzioni. `false`/`null` = «le istruzioni non lo dicono», non «è permesso». Se uno è presente, step 2, step 3 e guida di stampa mostrano un **problema** («le istruzioni del kit non permettono questo uso»). `nonVersoAlto` = solo a soffitto o a parete: è un problema solo se nella lampada il disco guarda in alto, altrimenti un'attenzione (LEDVANCE MAG LED RING P). I kit Kanlux MODv2, con gli altri tre limiti, sono stati tolti il 2026-12-22. |

La marcatura CE vale per il kit come lo vende il produttore, non per la lampada finita (voce `marcatura-ce` del glossario). Le fonti del campo `ce.sourceIds` sono controllate da `tests/fonti.test.ts` come le altre.

### Tipi di controllo (`control`)

| Valore | Significato | Come si riconosce |
| --- | --- | --- |
| `fixed` | Luce fissa, non dimmerabile | EPREL: dimmerabile «NO» |
| `dimmable` | Solo intensità | Bianco fisso, dimmerabile |
| `dim_to_warm` | Abbassando l'intensità la luce diventa più calda (es. Philips WarmGlow) | Intervallo CCT, lampadina **non** connessa |
| `tunable_white` | Bianco regolabile da caldo a freddo | Intervallo CCT, lampadina connessa, senza colori |
| `rgb` | Solo colori | Colori senza bianco dedicato |
| `rgbw` | Colori più un bianco fisso | Colori e una sola CCT |
| `rgbcct` | Colori più bianco regolabile | Colori e intervallo CCT (quasi tutte le lampadine «smart» a colori) |

Il controllo si sceglie leggendo la descrizione del produttore, cioè il nome del prodotto o la pagina ufficiale. Lo script di raccolta lo confronta anche con i campi EPREL `colourTuneableLightSource`, `connectedLightSource` e `dimmable`, e segnala le differenze. Le differenze trovate finora sono due, ognuna spiegata nella `note` della voce:
- **IKEA KAJPLATS «colore e spettro bianco»:** EPREL non le dichiara a colori.
- **Shelly Duo Bulb Gen3:** EPREL la dichiara a colori, ma Shelly la descrive a bianco regolabile.

### Da dove vengono i valori

1. **Scheda informativa EPREL.** È la fonte principale. Ogni lampadina venduta nell'UE ha una scheda nella banca dati europea [EPREL](https://eprel.ec.europa.eu), compilata dal fornitore ai sensi del Reg. (UE) 2019/2015. La scheda riporta:
   - flusso, potenza, CCT, CRI;
   - dimensioni, attacco, dimmerabilità;
   - angolo del fascio, per i faretti.

   Ogni scheda consultata è una fonte `eprel-<numero>`, con l'URL del PDF in italiano. I valori sono letti dall'API pubblica `https://eprel.ec.europa.eu/api/products/lightsources/<numero>`. Le dimensioni EPREL non hanno un ordine fisso: si prende il lato minore come diametro e il maggiore come altezza.
2. **Pagina o scheda del produttore.** È una seconda fonte, quando serve, per tre cose:
   - il nome commerciale (Hue, IKEA, Philips);
   - il tipo di controllo;
   - il collegamento tra prodotto e numero EPREL: le pagine Hue, IKEA e i fogli Philips lo riportano.

   Le schede LEDVANCE/OSRAM in PDF contengono già tutti i valori. Il sito LEDVANCE blocca l'accesso automatico, quindi i PDF sono quelli ufficiali distribuiti dai rivenditori, che nella fonte sono indicati come tali.
3. **Conflitti tra fonti.**
   - Si usa il valore EPREL e si annota l'altro nella `note`. Per esempio, la pagina Hue della White Filament indica 550 lm, EPREL 580 lm.
   - Se il conflitto riguarda la natura del prodotto, la lampadina si esclude. Per esempio, la SOLHETTA E27 806 lm «regolabile» è dichiarata non dimmerabile in EPREL.

### Aggiungere una lampadina

1. Trova il numero EPREL: è sulla confezione, nel QR code dell'etichetta energetica o nella pagina del produttore.
2. Leggi la scheda (`https://eprel.ec.europa.eu/screen/product/lightsources/<numero>`) e, se il nome o il controllo non sono chiari, la pagina del produttore.
3. Aggiungi le fonti in `src/data/sources.json`: `eprel-<numero>` e, se usata, la pagina del produttore. Poi esegui `npm run sources`.
4. Aggiungi la voce nel file del produttore con `verified: true` solo se ogni valore viene da quelle fonti. Altrimenti metti `verified: false` e spiega nella `note`.
5. Esegui `npm test`.

### Lampadine dell'utente

Le lampadine aggiunte con il form dello step 3 si salvano nel progetto, in `lampadina.personalizzate`. Restano quindi nel browser dell'utente e nel file `.json` esportato, mai altrove.
- Hanno gli stessi campi e le stesse regole delle lampadine del database. Al posto di `sourceIds` e `verified` hanno `origine: "misura_utente"`, cioè non sono mai verificate, e `fotometria`: il file IES o EULUMDAT caricato, con il nome e la distribuzione letta, oppure null.
- Il loro id inizia con `utente-`, quindi non coincide mai con quello di una lampadina del database.
- Anche un kit LED piatto si può inserire a mano: il form chiede disco, fissaggio (con le misure del tipo scelto), driver, alimentazione e un interruttore «Marcatura CE sul kit». Per l'utente lo schema è `moduloUtenteSchema`: `ce` è `{ dichiarata: true | false, sourceIds: [] }`, cioè quello che dice lui, mai verificato; `limiti` ha il predefinito «non dichiarati» (`LIMITI_NON_DICHIARATI`: il form non li chiede, valgono le istruzioni del kit). Il campo `modulo` ha il predefinito null, così le lampadine salvate prima del compito 9.1a restano valide senza migrazione (`VERSIONE_SCHEMA` invariata).
- `ricaricabile` ha gli stessi campi del database, con `sourceIds` vuoto; i campi lasciati vuoti restano null, cioè non dichiarati. Il predefinito è null: i progetti vecchi restano validi senza migrazione.
- `checkedOn` è la data di inserimento.
- Logica del form: `src/store/lampadineUtente.ts`, test in `tests/lampadine-utente.test.ts`.
  - `creaLampadina` valida la bozza con lo schema e restituisce i campi sbagliati.
  - `bozzaConFotometria` compila flusso, potenza e angolo del fascio dal file.
- I progetti salvati prima di questo campo si aprono con l'elenco vuoto: lo schema ha un valore predefinito, quindi non serve una migrazione.

## Filamenti (`src/data/filaments`)

- Un file per marca: `prusament.json`, `bambu-lab.json`, `polymaker.json`, nella forma `{ "descrizione": "…", "filamenti": [ … ] }`.
- Validazione e caricamento: `src/data/filamenti.ts` (`filamentoSchema`, `caricaFilamenti()` con id unici tra i file, `FILAMENTI` per l'interfaccia).
- `tdPerCalcolo(filamento)`: il TD del filamento o, se manca, la **mediana dei TD dichiarati per lo stesso tipo e la stessa limpidezza**, con `stimato: true` e il numero di campioni. È null se non c'è nessun filamento simile con un TD (oggi: PLA e PETG traslucidi): allora serve la calibrazione (compito 4.4).
- `riflettanzaPerCalcolo(filamento)`: la riflettanza R∞ per banda del modello di Kubelka-Munk. Per i filamenti coprenti viene dal colore HEX (stima interna `lampalux-stima-diffusione-hex`), per traslucidi e trasparenti è 0 (materiale che non diffonde).
- La conversione TD → α per banda è in `src/physics/filamento.ts` ed è spiegata in docs/fisica.md, «Dal TD al coefficiente di assorbimento».
- Test: `tests/filamenti.test.ts` (schema, contenuto, limpidezza coerente col nome, TD stimato, conversione). `tests/fonti.test.ts` controlla le fonti come per le lampadine.

### Campi

| Campo | Tipo | Significato |
| --- | --- | --- |
| `id` | stringa kebab-case | Unico in tutto il database: marca, linea e colore (es. `bambu-pla-matte-ice-blue`). È quello salvato nel progetto (`materiale.filamentId`). |
| `brand` | stringa | Marca come appare sulla bobina («Prusament», «Bambu Lab», «Polymaker»). |
| `line` | stringa | Linea del produttore («PLA Blend», «PETG Translucent», «Panchroma Matte»). |
| `type` | `PLA` \| `PETG` \| `ASA` \| `PC` \| `PVB` \| `PA` \| `PP` \| `TPU` \| `PEI` | Famiglia del polimero. I compositi (fibra di carbonio, Woodfill) stanno nella famiglia della matrice e la linea lo dice. |
| `clarity` | `opaque` \| `translucent` \| `transparent` | Dal nome dichiarato: «Translucent» → `translucent`; «Transparent» o «Clear» → `transparent`; altrimenti `opaque`. Un test controlla la regola. |
| `colorName` | stringa | Nome del colore del produttore. |
| `hex` | `#RRGGBB` maiuscolo | Colore di riferimento del produttore. Gli HEX a 8 cifre della pagina Prusa (con la trasparenza) si accorciano a 6, con una nota. |
| `td` | 0,1–100 o null | Transmission Distance di HueForge (mm), come pubblicato. Null se la fonte non lo dà. |
| `alphaPerMm` | 8 numeri o null | Coefficiente di assorbimento per banda (1/mm) **solo se misurato**. Oggi sempre null: si ricava dal TD. |
| `tgC` | °C o null | Temperatura di transizione vetrosa (DSC) dalla scheda tecnica. |
| `vicatC` | °C o null | Temperatura di rammollimento Vicat (ISO 306). Polymaker dichiara solo questa. Serve al controllo termico (4.4) insieme a `tgC`. |
| `densityGcm3` | g/cm³ o null | Densità (ISO 1183), per peso e grammi di filamento. |
| `note` | stringa, facoltativa | Valori mancanti, colori incoerenti tra lotti, HEX accorciati. |
| `sourceIds` | stringhe (almeno una) | Fonti in `sources.json`, categoria `filamenti`. |
| `verified` | booleano | `true` solo se ogni valore non nullo viene da una fonte del produttore. |
| `checkedOn` | `AAAA-MM-GG` | Data del controllo. |

### Da dove vengono i valori (2026-11-03)

| Marca | Voci | TD | HEX | Tg, Vicat, densità |
| --- | --- | --- | --- | --- |
| Prusament | 101 (PLA, rPLA, PETG, PVB, ASA, PC, PA11, PP, TPU, Woodfill, PEI) | 78 voci, dalla tabella Prusa per HueForge (`prusa-td-hueforge`) | stessa tabella | non raccolti: le schede tecniche Prusament non erano raggiungibili (404) |
| Bambu Lab | 86 (PLA Basic, PLA Matte, PLA Translucent, PETG Basic, PETG Translucent) | Bambu Lab non lo pubblica | tabelle «Hex Code» ufficiali (`bambu-hex-*`) | schede tecniche ufficiali (`bambu-tds-*`) |
| Polymaker | 2 (Panchroma Matte Charcoal Black e Army Brown) | wiki Polymaker (`polymaker-wiki-hueforge`) | wiki | densità e Vicat dalla scheda Panchroma V2.1 (`polymaker-tds-panchroma`), Tg non dichiarata |
| eSun (2026-11-07) | 54 (PLA-Matte, PETG-Matte, PLA-Clear, PETG traslucido e Clear) | non pubblicato | selettore colori dello store esun3d.com (`esun-store-*`, affidabilità bassa) | densità dalle TDS eSun (`esun-tds-*`); Tg «N/A», Vicat non dichiarato |
| Elegoo (2026-11-07) | 31 (PLA Translucent, PETG Translucent, PLA Matte) | non pubblicato | selettore colori dello store us.elegoo.com (`elegoo-store-*`, affidabilità bassa) | nessuna scheda tecnica pubblicata |

Le voci Prusament, Bambu Lab e Polymaker sono `verified: true`; quelle eSun ed Elegoo sono `verified: false`, perché l'HEX è il colore d'interfaccia dello store e non una tabella di codici del produttore. Note:
- Sullo store Bambu Lab la pagina «PETG HF» non esiste più: c'è **PETG Basic**, che è stata raccolta al suo posto.
- I documenti Bambu Lab si scaricano dallo store EU (le pagine prodotto collegano «Filament TDS» e «Hex Code»); il sito e la wiki rispondono 402 agli accessi automatici, lo store si legge nel browser integrato.
- La wiki Polymaker dà un TD numerico solo per due colori; le pagine delle linee Panchroma rispondevano con errore 500.
- eSun, Sunlu, Elegoo e Creality non pubblicano il TD né una tabella HEX (controllato il 2026-11-07). Sunlu e Creality non sono nel database: i loro store mostrano i colori come immagini, senza HEX, e non hanno una scheda tecnica ufficiale raggiungibile. La trasmissione dei filamenti eSun ed Elegoo va calibrata.

### Aggiungere un filamento

1. Cerca la scheda tecnica del produttore (Tg, Vicat, densità), la tabella dei colori (HEX) e, se esiste, il TD pubblicato dal produttore.
2. Registra ogni documento in `src/data/sources.json` (categoria `filamenti`) ed esegui `npm run sources`.
3. Aggiungi la voce nel file della marca (creandolo se serve). Valori non dichiarati: `null`, con una `note`.
4. Esegui `npm test`.

### Materiali personali calibrati

Schema `materialePersonaleSchema` in `src/data/materialePersonale.ts`; si salvano nel progetto (`materiale.personalizzati`, `.default([])`: i progetti vecchi restano validi), come le lampadine dell'utente, quindi restano nel browser. Si creano nello step 4 con la calibrazione (docs/fisica.md, «Calibrazione»).

| Campo | Tipo | Note |
|---|---|---|
| `id` | `personale-xxxxxxxx` | Il prefisso evita collisioni con gli id del database; `materiale.filamentId` può puntare a un materiale personale |
| `nome` | testo 1–80 | Predefinito «<colore> calibrato» |
| `filamentoBaseId` | id o null | Filamento del database con cui è stato stampato il campione |
| `type`, `hex`, `tgC` | | Copiati dal filamento base (non dipendono da modifiche future del database) |
| `alphaPerMm` | 8 numeri ≥ 0 | α per banda, da usare al posto del TD |
| `riflettanzaInfinita` | 8 numeri 0–1 | R∞ per banda usata nel calcolo (Kubelka-Munk, docs/fisica.md). Predefinito tutto 0: i materiali salvati prima della revisione R4 erano calcolati senza diffusione |
| `alphaLuminosoPerMm`, `tdEquivalenteMm` | | Pendenza misurata e TD equivalente (null se nessun TD tra 0,05 mm e 1 m riproduce le misure) |
| `trasmissioneSpessoreZero`, `r2` | | Intercetta e bontà della retta |
| `misure` | `{ riferimentoLux, gradini: [{ spessoreMm, lux }] }` | Le letture da cui viene il materiale |
| `altezzaStratoMm`, `calibratoIl`, `origine: 'misura_utente'` | | |

## File fotometrici (`src/import`)

Per una lampadina personalizzata l'utente può caricare il file fotometrico del produttore: IES (`.ies`, ANSI/IES LM-63) o EULUMDAT (`.ldt`). Il file descrive l'intensità luminosa direzione per direzione e sostituisce la distribuzione stimata.

- `leggiFileFotometrico(file)` (`fileFotometrico.ts`) legge il file scelto dall'utente:
  - rifiuta i file oltre 2 MB;
  - decodifica il testo in UTF-8 o, se non è valido, in Windows-1252;
  - sceglie il lettore dall'estensione o, senza estensione, dal contenuto.
- `leggiIes(testo)` (`ies.ts`, adattato da IESLoader di three.js) e `leggiLdt(testo)` (`ldt.ts`) restituiscono un esito come quello dei file di progetto: `{ ok: true, fotometria, avvisi }` oppure `{ ok: false, errore, dettagli }`. I testi per l'utente sono in `it.json`, in `passoLampadina.fotometria.errori` e `passoLampadina.fotometria.avvisi`.
- `intensita(f, C, γ)`, `flussoLm(f)` e `riassunto(f)` (`fotometria.ts`) danno l'intensità in una direzione qualsiasi, il flusso totale e l'angolo del fascio. Servono a precompilare il form della lampadina e, nella fase 4, alla simulazione.

### Modello comune (`fotometriaSchema`)

| Campo | Significato |
| --- | --- |
| `formato` | `ies` o `ldt` |
| `produttore`, `apparecchio`, `lampada` | Testi del file: per IES le parole chiave `[MANUFAC]`, `[LUMINAIRE]`/`[LUMCAT]` e `[LAMP]`/`[LAMPCAT]`; per LDT le righe 1, 9 e 26b. null se mancano. |
| `simmetria` | `rotazionale`, `quadranti` (C0–C90), `c0_c180`, `c90_c270`, `nessuna`. I piani non memorizzati si ricavano per riflessione. |
| `pianiCDeg` | Angoli dei piani C memorizzati, crescenti. |
| `gammaDeg` | Angoli γ crescenti: 0° verso il basso, 180° verso l'alto. Fuori dall'intervallo misurato (es. un faretto misurato solo tra 0° e 90°) l'intensità vale 0. |
| `candela` | `candela[piano][γ]` in candele assolute. |
| `flussoLampadeLm` | Flusso nominale delle lampade dichiarato nel file; null in fotometria assoluta. |
| `potenzaW` | Potenza dichiarata; null se manca. |

### Convenzioni dei due formati

- **IES.**
  - I numeri si leggono come un flusso unico, separati da spazi, a capo o virgole. Così vanno bene anche i file che spezzano i blocchi su più righe.
  - `TILT=INCLUDE` si salta, perché riguarda le lampade a scarica. `TILT=<file>` si ignora con un avviso.
  - Le candele finali sono i valori del file × moltiplicatore × fattore del reattore. Il secondo fattore non si applica: LM-63-2019 lo usa per indicare il tipo di file.
  - Lumen per lampada = −1 indica la fotometria assoluta.
  - È supportato solo il tipo fotometrico C (1). Gli angoli orizzontali determinano la simmetria: un solo angolo, 0–90, 0–180, 90–270, oppure da 0 fino a oltre 180 (nessuna simmetria).
- **EULUMDAT.**
  - Le righe 1–25 sono fisse. Seguono i set di lampade (6 righe per set, si usa il primo) e poi, come flusso di numeri, i 10 rapporti diretti, gli Mc angoli C, gli Ng angoli γ e le intensità in cd/1000 lm.
  - La virgola decimale è ammessa.
  - Le intensità si convertono in candele assolute con il flusso del set di lampade (riga 26c). Se il numero di lampade è negativo (fotometria assoluta), quel flusso è già quello dell'apparecchio.
  - Piani memorizzati in base a Isym:
    - 0: tutti;
    - 1: uno;
    - 2: da C0 a C180;
    - 3: da C270 a C90 passando per C0, riflessi su C90–C270;
    - 4: da C0 a C90.
  - Il fattore di conversione della riga 24 non si applica, perché il formato non dice come usarlo. Se è diverso da 1 compare un avviso.
- **Controllo di coerenza.** Per i file LDT il flusso calcolato dalle intensità si confronta con LORL × flusso delle lampade. Se lo scarto supera il 10% compare l'avviso `flusso_diverso`.

Fonti del formato: `credits.manual.json`, voci `three-iesloader`, `dialux-eulumdat`, `agi32-formati-fotometrici` ed `eulumdat-rs` (quest'ultima solo consultata, è AGPL). I file di prova in `tests/fixtures/fotometria` sono sintetici e hanno un flusso noto analiticamente.

### Contenuto attuale (2026-10-31)

Il database contiene 46 lampadine, tutte con `verified: true` (aggiornato il 2026-12-22: 6 voci di kit LED LEDVANCE al posto dei 4 Kanlux; il 2026-12-29: la prima ricaricabile e 4 luci USB a 5 V). 25 sono smart. Un dubbio è annotato: la Nanoleaf NL67E200 è a colori, ma EPREL la dichiara non connessa; senza una pagina Nanoleaf che lo smentisca, vale il valore EPREL.

| Gruppo | N. | Prodotti |
| --- | --- | --- |
| Philips Hue | 7 | White and Color Ambiance A60, GU10 ed E14; White Ambiance A60 e Filament ST72; White A67; White Filament A60 |
| Philips | 2 | WarmGlow GU10 (dim to warm); LED classic G93 |
| IKEA | 6 | KAJPLATS: 3 a colori e 2 a bianco regolabile; SOLHETTA 4000 K |
| LEDVANCE / OSRAM | 12 | Classic A60; PAR16 GU10; SMART+ WiFi Multicolour; HALOPIN PRO alogena G9, riferimento per i controlli termici; kit LED piatti MAG LED RING P 12, 16 e 22 W (Ø 130, 180 e 230 × 31 mm), ognuno a 3000 e 4000 K: viti o magneti, driver integrato, 230 V, classe II, dichiarazione UE 2026 / 9C1-4417229-EN-00; strisce USB a 5 V Flex COB (80 lm) e FLEX TV Mood Light (110 lm) |
| TP-Link Tapo | 3 | L530E, L510E, L630 |
| Shelly | 2 | Duo Bulb Gen3, Multicolor Bulb Gen3 |
| Nanoleaf | 4 | 3 lampadine e la striscia Essentials da 2 m |
| Govee | 2 | H6008, H6006 |
| Xiaomi / Yeelight | 2 | Xiaomi MJDPL04YL, Yeelight YLQPD-0011 |
| New Garden | 1 | Lapera E27: ricaricabile via USB, 350 lm, telecomando |
| Paulmann | 1 | Function USB-Strip 30 cm: USB a 5 V, 60 lm |
| Parmida | 1 | Striscia COB USB a 5 V da 2 m: 600 lm, tasti sul cavo, senza CE dichiarata |
| Generiche (V-TAC) | 3 | E27, GU10 con CRI 95, G9 |

I dati delle strisce LED nelle schede EPREL si riferiscono a un tratto campione (per esempio 0,5 m per Govee e 1 m per Tapo), non alla striscia venduta. Per questo l'unica striscia del database (Nanoleaf) viene dalla scheda del produttore.

## Power bank (`src/data/powerbank.json`)

Modelli comuni e piatti per la base a batteria (compito 14.4b). Schema e autonomia in `src/data/powerbank.ts`, test in `tests/powerbank.test.ts`.

| Campo | Significato |
| --- | --- |
| `misureMm` | `{ l, w, h }`: lunghezza, larghezza, spessore, in ordine decrescente. |
| `massaG` | Massa (g). |
| `capacitaNominaleMah` | Capacità **in uscita a 5 V**, o null se non dichiarata. Non è il numero grande sulla scatola, che è quello delle celle a 3,7 V. |
| `correnteMaxMa` | Corrente massima a 5 V da una sola presa, o null. |
| `bassoConsumo` | `{ modo, sourceIds }` o null. `si_spegne`: il produttore dichiara che si spegne da solo con un consumo piccolo. `modalita_dedicata`: ha una modalità per i piccoli consumi, da attivare a mano. Null = non dichiarato: va provato. |

- **Autonomia**: `autonomiaPowerBankH(capacitaNominaleMah, watt)` = mAh × 5 V ÷ 1000 ÷ watt. Senza capacità nominale è null, nessuna stima.
- Le misure proprie dell'utente stanno nel progetto, in `lampada.alimentazione` (`energia` = capacità nominale).
- **Contenuto (2026-12-29)**: Varta Energy 5000, 10000 e 15000; Xiaomi 22.5W Lite e Mi Power Bank 3 Ultra Compact; TP-Link TL-PB10000 (senza capacità nominale). Nessuno dichiara `si_spegne`.

## Stampanti (`src/data/stampante.json`)

- Ogni voce ha `id`, `marca`, `modello`, `volumeMm` {x, y, z}, `ugelloMm` (null se il produttore non dichiara l'ugello di serie), `sourceIds`, `verified` e `checkedOn`. Schema e funzioni sono in `src/data/stampante.ts`.
- `predefinita` è la stampante di riferimento (Bambu Lab A1, vedi CONTRIBUTING.it.md).
- Il progetto salva la scelta in `export.stampante`: un `id` dell'elenco, oppure `personalizzata` con le misure scritte dall'utente. `profiloStampa()` la trasforma nel `ProfiloStampa` che usa la geometria; se l'`id` non esiste più, si usa la predefinita.
- Per aggiungere una stampante:
  1. leggi volume di stampa e ugello di serie sulla pagina ufficiale;
  2. registra la fonte in `sources.json` (categoria `componenti_stampa`) ed esegui `npm run sources`;
  3. aggiungi la voce all'elenco ed esegui `npm test`.

## Modelli importati (`paralume.modello`)

Un paralume può essere un modello STL fatto con un altro programma (`src/import/stl.ts`). La mesh si salva nel progetto già indicizzata, centrata sull'asse e con la base a z = 0, come testo base64: `posizioni` in Float32 e `indici` in Uint32, little-endian. Non ha fonti: è un dato dell'utente.
