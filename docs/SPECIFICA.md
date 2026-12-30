<a href="SPECIFICA.en.md"><img src="immagini/bandiera-gb.svg" alt="" height="12" /> English</a> &nbsp;|&nbsp; <img src="immagini/bandiera-it.svg" alt="" height="12" /> <b>Italiano</b>

# Specifica: Lampalux – generatore parametrico di lampade con simulazione della luce

> Specifica completa del progetto: cosa deve fare Lampalux. È il riferimento per tutte le fasi. Le regole per contribuire sono in [CONTRIBUTING.it.md](../CONTRIBUTING.it.md), l'architettura in [architettura.md](architettura.md).

---

## Ruolo e obiettivo

Sei uno sviluppatore senior esperto di grafica 3D web (Three.js), fotometria e stampa 3D. Devi realizzare **Lampalux**: un'app web, in italiano, per progettare lampade parametriche stampabili in 3D (STL/3MF) che **simula la luce prodotta** dalla lampada. La simulazione tiene conto della lampadina, del materiale e dello spessore del paralume, e mostra come la lampada illumina una stanza di giorno e di notte.

L'utente finale è un maker, non un ingegnere illuminotecnico. Possiede una stampante Bambu Lab A1 con AMS Lite. Ogni passaggio deve essere spiegato in modo semplice.

**Prima di scrivere codice**: leggi tutto il documento, proponi un piano di lavoro diviso in fasi e una struttura di cartelle, fammi le domande su ciò che è ambiguo e aspetta la mia conferma. Poi procedi una fase alla volta. A fine fase mostra cosa funziona e come provarlo, poi esegui i test.

---

## Stack tecnico (proposto, puoi motivare alternative)

- Vite + TypeScript (strict) + React
- Three.js tramite React Three Fiber + drei
- `three-gpu-pathtracer` per la modalità di rendering realistica
- `manifold-3d` (WASM) per booleane robuste e mesh sempre "manifold" (stampabili)
- `suncalc` per la posizione del sole
- Zustand per lo stato, Vitest per i test
- Funzionamento interamente locale, nel browser, senza backend. Progetti salvati in IndexedDB ed esportabili/importabili come file `.json`
- Interfaccia responsive: deve funzionare anche da smartphone (con qualità grafica ridotta)

---

## Struttura dell'app: procedura guidata a step

L'app è un **wizard** con barra di avanzamento. Si può tornare indietro in qualsiasi momento, e l'anteprima 3D resta sempre visibile accanto (o sopra, su mobile). I pulsanti Indietro e Avanti restano visibili mentre il pannello scorre. Un progetto nuovo ha già una lampadina e un filamento, quindi i risultati ci sono da subito; se in uno step superato manca una scelta necessaria, la barra lo segna con «!» invece di ✓.

Ogni step contiene:
- un titolo e una spiegazione breve (2-3 frasi) di cosa si sta decidendo e perché conta;
- per ogni parametro: etichetta, valore di default sensato, unità di misura, range consentito e un'icona **(?)** con tooltip;
- le **parole difficili** (es. lumen, lux, CCT, CRI, Beer-Lambert, manifold, vase mode, UGR, fattore di luce diurna) evidenziate e cliccabili: aprono un **glossario** laterale con definizione semplice, un esempio pratico e, se utile, un piccolo schema;
- avvisi chiari (giallo = attenzione, rosso = problema) quando una scelta è rischiosa, per esempio "parete troppo sottile per la A1" o "lampadina alogena in un paralume in PLA: rischio deformazione".

### Step 1 – Tipo di lampada
- **Da terra**: il paralume appoggia direttamente sul pavimento, con piedini o base integrata.
- **Con piantana / stelo**: altezza dello stelo regolabile, diametro e forma della base. Lo stelo può essere stampato a segmenti con incastro filettato o a baionetta, oppure essere un tubo commerciale con diametro a scelta.
- (extra) **Da tavolo** e **a sospensione** (altezza dal soffitto, lunghezza del cavo).
- Controllo di **stabilità**: calcolo del baricentro (considerando il peso stimato di filamento, portalampada e lampadina) e avviso di ribaltamento. Se la base è troppo leggera, suggerisci di aumentarne il diametro o di aggiungere zavorra (per esempio una cavità da riempire di sabbia).
- **Base** in due modi. **Base pronta**: modello, misure e zavorra. **Crea la tua**: pianta, fianco disegnato a punti, altezza, uscita del cavo. Per la lampada da terra la pianta può seguire il paralume.
  - Linee guida sempre visibili («Controlli di progetto»): altezza, pareti, cima, sbalzi, cavo, piatto, stabilità. Ciò che si può correggere si corregge da solo in anteprima e nei file; «Sistema» lo scrive nel disegno.
- **Alimentazione**: a filo; con una **lampadina ricaricabile** (base chiusa, senza parti elettriche: la scelta consigliata); con un **power bank** in un vano sotto la base, solo per luci USB a 5 V. L'app non progetta circuiti.
- **Texture a rilievo** sul **fianco** della base (tavolo, piantana) o dello zoccolo (terra); faccia superiore e stelo restano lisci.
  - Catalogo incluso nell'app: motivi geometrici disegnati dal codice e mappe di altezza **solo CC0** (Poly Haven, ambientCG), con autore e licenza accanto alla scelta e nei crediti. Nessuna richiesta di rete.
  - Regolazioni: profondità (0,2-2 mm), larghezza della ripetizione (5-100 mm, adattata a un numero intero sul giro: nessuna giunta), quarto di giro, inversione, parametri del motivo.
  - **Texture proprie**: un editor trasforma una foto o un logo in un disegno ripetibile (ritaglio, luce uniforme, livelli, gradini, «rendi ripetibile»). Restano nel browser, in una raccolta di 30 al massimo, e il progetto ne tiene una copia; i metadati della foto, posizione compresa, si perdono.
  - Stampabilità: il rilievo sporge soltanto (le pareti non si assottigliano), cresce al massimo a 45° nel verso di stampa, lascia 1 mm liscio in alto e in basso e l'uscita del cavo libera. Peso, costo, stabilità e ingombro ne tengono conto.

### Step 2 – Forma del paralume (generatore parametrico)
- Profilo: cilindro, cono, sfera, botte, a clessidra, oppure **curva libera** con punti di controllo trascinabili (spline).
- Sezione: cerchio, poligono a N lati, stella, superellisse.
- Modificatori combinabili: torsione, onde verticali e orizzontali, nervature, sfaccettature, rumore organico.
- **Pattern di fori/trafori**: griglia, esagoni, Voronoi, spirali, motivi da immagine in scala di grigi, con densità e dimensione variabili lungo l'altezza.
- **Spessore variabile** (litofania): livelli di immagini, testi e texture (lo stesso catalogo della base) sulla superficie **interna**; l'esterno resta liscio. Più spessore significa meno luce.
- Modalità **vase mode** (parete singola) oppure parete con spessore impostato.
- **Attacco portalampada** integrato: E27, E14, GU10, G9, striscia LED, **modulo LED circolare piatto** (kit con marcatura CE, vedi step 3). Include passacavo, aerazione e distanza minima tra lampadina e parete. Per il modulo LED l'attacco è un **inserto** stampato: sede del disco con gioco, fissaggio come previsto dal kit (viti, magneti su piastrina d'acciaio, clip), spazio e uscita per il driver se è esterno, aerazione dietro il circuito, lato di emissione verso il basso o verso l'alto.
- **Diffusore** (facoltativo): cilindro cavo stampato a parte, aperto o chiuso in cima, che si incastra su una **guida circolare** ricavata sull'attacco o sull'inserto del modulo LED. Ammorbidisce la luce e le ombre del paralume. Parametri: diametro, altezza, spessore (vase mode consigliato), chiusura in cima, gioco dell'incastro, filamento proprio (di solito traslucido). Controlli: il diffusore sta tra lampadina e paralume con la distanza minima da entrambi, entra nel piatto della A1, la temperatura stimata alla sua parete resta sotto la Tg del suo filamento.
- Controlli di stampabilità sulla Bambu A1 (volume 256×256×256 mm): sbalzi oltre 45°, spessore minimo rispetto all'ugello, dimensioni massime. Se l'oggetto non entra nel piatto, proponi la divisione in parti con incastri.

### Step 3 – Lampadina (database)
- **Database di lampadine per produttore** (in stile DIALux): Philips (incluso Hue), Osram/Ledvance, IKEA (TRÅDFRI / DIRIGERA), Xiaomi/Yeelight, Govee, Nanoleaf, TP-Link Tapo, Shelly, e lampadine generiche.
- Campi per ogni lampadina: produttore, modello, codice, attacco, tipologia, potenza (W), flusso (lm), CCT o range CCT, CRI, angolo del fascio, dimmerabile sì/no, tipo di controllo, dimensioni (per verificare l'ingombro nel paralume), temperatura di esercizio stimata, link alla scheda tecnica e **data di verifica**.
- **IMPORTANTE – nessun dato inventato**: i valori vanno presi dalle schede tecniche ufficiali, con l'URL della fonte. Se non riesci a verificare un dato, segnalo come "stimato" e mostralo così anche nell'interfaccia. È meglio un database iniziale piccolo (circa 30-50 lampadine) ma corretto. Il database è un file JSON separato e documentato, facile da estendere.
- L'utente può aggiungere **lampadine personalizzate** e **importare file IES (.ies) e EULUMDAT (.ldt)** forniti dai produttori.
- Filtri: produttore, attacco, lumen, smart sì/no, tipo di controllo.
- **Kit LED circolari piatti con marcatura CE**: moduli a disco (circuito LED con o senza driver integrato) da montare al posto della lampadina. Campi in più rispetto alle lampadine: diametro e spessore del disco, tipo di fissaggio e sue misure (interasse e diametro delle viti, magneti), driver integrato o esterno con le dimensioni, alimentazione (rete 230 V o bassa tensione), lato e angolo di emissione, **marcatura CE dichiarata dal produttore** con la fonte (scheda o dichiarazione di conformità). Entrano nel database solo kit con la marcatura CE scritta in una fonte consultabile. L'interfaccia spiega che la marcatura vale per il kit, **non** per la lampada finita costruita dall'utente, e che il collegamento alla rete elettrica va fatto secondo le istruzioni del kit o da una persona competente.
- Nella simulazione il modulo è una **sorgente piatta estesa** (disco che emette da un solo lato), non un punto: ombre più morbide e distribuzione diversa da una lampadina a bulbo.

#### Controlli in base al tipo di lampadina
- **Non dimmerabile**: solo acceso/spento, con valori fissi.
- **Dimmerabile (solo intensità)**: slider di intensità dallo 0 al 100%. Nel caso dei LED "dim-to-warm", la luce diventa anche più calda quando si abbassa l'intensità.
- **Tunable white**: slider dalla luce calda alla luce fredda, entro il range CCT dichiarato (es. 2200K–6500K), più lo slider di intensità.
- **RGB / RGBW / RGBCCT**: **ruota dei colori** (tonalità e saturazione) più slider di luminosità. Per le RGBW anche il passaggio al bianco. Mostra un avviso se il colore scelto riduce molto i lumen reali (un LED blu saturo emette molti meno lumen percepiti rispetto al bianco).
- Predefiniti rapidi: "lettura", "relax", "cena", "notte".

### Step 4 – Materiale (database filamenti)
- **Database filamenti** per marca e linea: Bambu Lab (PLA Basic, PLA Matte, PLA Translucent, PETG HF, PETG Translucent…), Prusament, Polymaker, eSun, Sunlu, Elegoo, più voci generiche per tipo.
- Campi: marca, linea, tipo, colore (nome + hex), **trasmissione della luce**, temperatura di transizione vetrosa (Tg) o di deformazione, densità (per stimare peso e costo), link alla fonte.
- Per la trasmissione usa come punto di partenza il valore **TD (Transmission Distance)** della community HueForge, se disponibile e se la licenza lo consente (verifica e cita la fonte), convertito in un coefficiente di assorbimento. Altrimenti usa valori tipici per tipo e colore, segnati come "stima".
- Più colori per zona (es. fasce o sfumature) con il **sistema multimateriale** della stampante scelta (AMS e AMS lite di Bambu Lab, MMU3 o INDX di Prusa, CFS di Creality, ACE Pro di Anycubic, CANVAS di Elegoo, IFS di Flashforge, QIDI Box, stampanti a cambio utensile) o, senza sistema automatico, con il **cambio colore a quota** (la stampante si ferma e si cambia bobina a mano). Elenco con le fonti in `src/data/multimateriale.json`; export 3MF con i colori già assegnati.
- **Calibrazione del materiale**:
  1. l'app genera un campione STL a gradini (es. 0,4 / 0,8 / 1,2 / 1,6 / 2,0 mm);
  2. l'utente lo stampa con il proprio filamento e misura i lux attraverso ogni gradino con un'app luxmetro sullo smartphone (fornisci istruzioni passo-passo: stessa lampada, stessa distanza, stanza buia, misura senza campione come riferimento);
  3. l'app calcola i coefficienti reali e li salva come "materiale personale calibrato".
- Spiega che altezza dello strato, riempimento, numero di pareti e orientamento cambiano la trasmissione. Indica il vase mode come il caso più prevedibile.
- **Controllo termico**: confronta la temperatura stimata della lampadina con la Tg del materiale (PLA ~55-60 °C, PETG ~80 °C, ASA ~100 °C) tenendo conto della distanza dalla parete e dell'aerazione. Blocca o avvisa nei casi rischiosi, per esempio una lampadina alogena o a incandescenza in PLA.

### Step 5 – Stanza
- Dimensioni (larghezza, profondità, altezza) e preset: camera, soggiorno, studio, corridoio.
- Colore o riflettanza di pareti, soffitto e pavimento, con preset (bianco ~80%, legno chiaro ~40%, cemento ~30%…).
- **Finestre e porte**: numero libero; per ognuna parete, posizione, larghezza, altezza, altezza dal pavimento, tipo di vetro (singolo/doppio, trasmissione), tende o tapparelle (aperte, chiuse o parziali). Le porte possono essere aperte o chiuse.
- Posizione della lampada nella stanza, trascinabile, e rotazione.
- Arredi semplici opzionali (tavolo, divano, letto come blocchi) per vedere le ombre e i lux sui piani di lavoro.
- **Posizione geografica e orientamento** della stanza (bussola, città o coordinate), utili per il sole.

### Step 6 – Simulazione e risultati
#### Modalità notte
- Luce della lampada nella stanza buia.
- **Proiezione delle ombre del paralume** su pareti, soffitto e pavimento. Dal centro della lampadina si genera una **cubemap di trasmissione del paralume** (trasparente nei fori, attenuata secondo spessore e materiale, colorata secondo il filtro), usata come "gobo" per la luce puntiforme in uno shader personalizzato.
- Le **finestre di notte** si comportano come specchi deboli (circa 4% per ogni superficie del vetro, considerando singolo o doppio vetro): si vede il riflesso della lampada.
- **Quanta luce esce dalle finestre**: lumen persi verso l'esterno, con un'anteprima "vista da fuori" della finestra illuminata.

#### Modalità giorno
- Sole calcolato con `suncalc` per data, ora e posizione. Cielo con un modello semplificato (es. CIE sereno/coperto).
- **Luce che entra da finestre e porte**: mappa dei lux e **fattore di luce diurna** (spiegato nel glossario).
- **Ombra della lampada proiettata dal sole**: i raggi che passano dalla finestra colpiscono il paralume e ne proiettano il motivo (fori e trasparenze) sul pavimento o sulle pareti.
- **Slider temporale** per animare l'ora del giorno e la data, e vedere come cambiano luce e ombre.

#### Indicatori numerici (pannello risultati)
- Lumen emessi dalla lampadina e **lumen effettivi in uscita** dal paralume, con % di perdita.
- **Lux** medi, minimi e massimi su pavimento e piano di lavoro, con mappa a falsi colori (heatmap) attivabile.
- **Luminanza della superficie del paralume** (cd/m²) e una stima dell'abbagliamento, in forma semplice: "abbaglia / ok / soft".
- **Colore finale percepito** (swatch + CCT approssimata) dopo il filtro del materiale.
- Confronto con i livelli consigliati (es. lettura ~300-500 lux, soggiorno ~100-200 lux), presentati come indicazioni, non come norme.
- Consumo (W) e costo annuo stimato in base a ore d'uso e prezzo dell'energia, impostabili.
- Peso, filamento (g) e costo del filamento.

#### Modalità di rendering
- **Veloce** (tempo reale, rasterizzazione con il gobo): per modificare i parametri.
- **Realistica** (path tracing progressivo con rimbalzi sulle pareti): per una vista "fotografica", avviabile con un pulsante.

### Step 7 – Export
I file da stampare (3MF e STL) sono in evidenza in cima; sotto, le impostazioni di stampa, gli altri file e le istruzioni per lo slicer.
- **STL** e **3MF** per la famiglia di slicer scelta (Bambu Studio/OrcaSlicer e derivati, PrusaSlicer, 3MF standard per Cura e altri): colori e filamenti per zona o cambi colore alle quote dei confini e, se il formato lo permette, impostazioni consigliate (vase mode, altezza strato, strati di fondo e di coperchio).
- Parti separate se necessario: paralume, base, segmenti dello stelo, adattatore del portalampada, inserto del modulo LED, diffusore (con il suo filamento e le impostazioni consigliate, es. vase mode).
- **File IES** (formato LM-63) generato dalla simulazione, da usare in DIALux evo o Blender. Spiega nel glossario cos'è e a cosa serve.
- Screenshot e render PNG della stanza e della lampada.
- Progetto `.json` salvabile e ricaricabile.
- Scheda riepilogativa stampabile (PDF o pagina di stampa): misure, materiale, lampadina, risultati, elenco componenti da comprare (portalampada, cavo, interruttore, zavorra).

---

## Modello fisico (da implementare e documentare in `docs/fisica.md`)

1. **Sorgente**: lampadina come sorgente puntiforme (o sferica piccola) con flusso Φ in lumen. Distribuzione isotropa, dal fascio dichiarato o da un file IES importato.
2. **Colore**: spettro approssimato della lampadina (corpo nero per la CCT; per RGB, primarie tipiche dei LED). Moltiplicazione per la trasmissione spettrale del materiale, in almeno 3 bande RGB, idealmente circa 8 bande nel visibile. Conversione in colore visualizzato e in lumen tramite la curva di sensibilità dell'occhio V(λ).
3. **Parete del paralume**: trasmissione T = (1 − R)² · e^(−α·d), dove d è lo spessore attraversato (tenendo conto dell'angolo di incidenza) e α viene dal database o dalla calibrazione. Il PLA diffonde molto: la luce trasmessa va trattata come diffusa (lambertiana).
4. **Fori**: frazione dell'angolo solido aperta vista dalla lampadina, cioè luce diretta non attenuata.
5. **Rimbalzi interni**: modello di cavità integrante. La luce riflessa all'interno ha più occasioni di uscire. Restituisci il flusso totale uscente.
6. **Stanza**: illuminamento diretto (legge dell'inverso del quadrato × coseno) più interriflessioni (metodo radiosity semplificato o path tracing).
7. **Giorno**: radiazione solare diretta e diffusa del cielo, trasmissione dei vetri, calcolo del fattore di luce diurna.

**Precisione**: dichiara nell'interfaccia che si tratta di stime (indicativamente ±20-30% senza calibrazione), non di calcoli certificati.

**Test**: verifica con casi analitici. Esempi: sfera chiusa con spessore uniforme e risultato atteso secondo Beer-Lambert; paralume senza materiale, quindi 100% del flusso; lux a distanza nota da una sorgente isotropa; conservazione dell'energia (la luce in uscita non può mai superare quella in ingresso).

---

## Pagine informative: "Crediti e licenze" e "Fonti dei dati"

Sono due pagine raggiungibili in ogni momento dal menu **Info** (icona ⓘ nell'intestazione) e da un link nel piè di pagina. Non fanno parte del wizard.

### A. Pagina "Crediti e licenze"

**Scopo**: riconoscere il lavoro altrui e rispettare gli obblighi delle licenze open source (MIT, BSD e Apache-2.0 chiedono di riportare l'avviso di copyright e il testo della licenza quando l'app viene distribuita).

**Contenuto, in quest'ordine:**
1. **Lampalux**: nome, versione (da `package.json`), hash del commit git e data della build, licenza dell'app (file `LICENSE` nella radice, testo completo apribile). Se il file `LICENSE` non c'è, mostra "Licenza da definire".
2. **Librerie usate dall'app** (generate in automatico): una scheda per ogni dipendenza di produzione, comprese le dipendenze indirette, con:
   - nome e versione;
   - licenza (identificativo SPDX, es. `MIT`, `Apache-2.0`, `MPL-2.0`) con badge colorato;
   - autore o titolare del copyright;
   - link al repository e alla homepage;
   - testo completo della licenza in un pannello richiudibile;
   - per le licenze Apache-2.0, anche il contenuto del file `NOTICE`, se presente.
   - Le dipendenze dirette (quelle in `package.json`) vanno in cima; quelle indirette in una sezione richiudibile "Dipendenze indirette (N)".
   - In alto, una casella di ricerca e un filtro per tipo di licenza.
3. **Strumenti di sviluppo e dati precalcolati**: strumenti usati solo per generare file inclusi nell'app, per esempio la libreria Python colour-science per le tabelle CIE. Indica nome, licenza, link e cosa è stato generato.
4. **Progetti di riferimento e ispirazione**: progetti consultati per idee (vasemaker, LumaForge, campione di calibrazione TD su Printables). Per ciascuno: autore, link, licenza se nota, e la dicitura esatta **"Consultato come riferimento, nessun codice copiato"** oppure **"Codice adattato in: `percorso/file.ts`"**.
5. **Font e icone**, se ce ne sono: nome, autore, licenza (es. SIL OFL per i font Google), link.
6. Un pulsante **"Scarica tutte le licenze (.txt)"** che scarica `THIRD_PARTY_LICENSES.txt`.

**Implementazione:**
- Script `scripts/genera-licenze.mjs`, che usa `license-checker-rseidelsohn` (oppure `rollup-plugin-license` dentro Vite: valuta tu e motiva la scelta) **solo sulle dipendenze di produzione**. Produce:
  - `src/data/generated/licenses.json` (dati per la pagina);
  - `public/THIRD_PARTY_LICENSES.txt` (testo completo di tutte le licenze).
- Lo script parte in automatico prima di `dev` e di `build` (script npm `predev` e `prebuild`) ed è eseguibile a mano con `npm run licenses`.
- Le voci non npm (punti 3, 4 e 5) stanno in `src/data/credits.manual.json`, modificato a mano.
- **Regola sul codice copiato o adattato**: se un file contiene codice preso o adattato da un altro progetto, deve avere in testa un commento con URL di origine, licenza, autore e commit o versione. Inoltre va aggiunta una voce in `credits.manual.json`. Prima di copiare, verifica che la licenza sia compatibile:
  - ammesse: MIT, BSD-2/3, ISC, Apache-2.0, MPL-2.0 (MPL-2.0 solo senza modificarne i file originali, oppure pubblicando le modifiche a quei file), CC0, Unlicense, SIL OFL per i font;
  - **vietate salvo eccezione approvata dall'autore**: GPL, LGPL, AGPL, CC-BY-NC, CC-BY-SA, licenze proprietarie, licenza assente o sconosciuta.
- **Test automatico** (`tests/licenze.test.ts`): fallisce se una dipendenza di produzione
  - non ha una licenza riconosciuta (`UNKNOWN`, `UNLICENSED`, vuota);
  - ha una licenza nell'elenco dei vietati;
  - non compare in `licenses.json` (cioè lo script non è stato rieseguito).

### B. Pagina "Fonti dei dati"

**Scopo**: trasparenza. Per ogni numero che l'app usa (lumen di una lampadina, TD di un filamento, tabelle CIE, livelli di lux consigliati) l'utente deve poter vedere **da dove viene, quando è stato verificato e quanto è affidabile**.

**Registro unico delle fonti**: `src/data/sources.json`. Ogni fonte ha:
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
- `tipo` può essere: `scheda_tecnica_produttore`, `documentazione_produttore`, `database_community`, `norma_o_standard`, `pubblicazione_scientifica`, `tabella_ufficiale` (es. CIE), `misura_utente` (calibrazione), `stima_interna` (valore calcolato o tipico, con il metodo spiegato nel campo `note`).
- `affidabilita`: `alta` (dato ufficiale), `media` (community o valori tipici), `bassa` (stima).

**Collegamento dati ↔ fonti:**
- Ogni lampadina, filamento, preset di stanza (riflettanze) e tabella fisica ha il campo `sourceIds: string[]` che punta agli `id` del registro, più `verified: boolean` e `checkedOn: "AAAA-MM-GG"`.
- Le costanti fisiche nel codice (es. indice di rifrazione del PLA, riflettanza tipica dei vetri, Tg tipiche) stanno in `src/physics/constants.ts`. Ognuna ha un commento con `sourceId` e viene elencata nella pagina.
- **Norme tecniche** (es. UNI EN 12464-1 per i lux consigliati): sono protette da copyright. Si citano soltanto come riferimento, con valori indicativi arrotondati, senza riprodurne le tabelle. Nell'app va scritto "valori indicativi, non sostituiscono la norma".
- I dati inseriti dall'utente (lampadine personalizzate, materiali calibrati) sono marcati come `misura_utente` e restano solo nel suo browser.

**Contenuto della pagina:**
1. Un'introduzione breve: come leggere le fonti e cosa significano verificato, stimato e affidabilità.
2. Un riepilogo numerico: numero di lampadine e filamenti, quanti verificati e quanti stimati, data del controllo più vecchio.
3. Le fonti raggruppate per categoria (Lampadine, Filamenti, Fisica e colore, Sole e cielo, Stanza e livelli di luce, Misure dell'utente). Per ciascuna: titolo, editore, link, data di consultazione, tipo, affidabilità, licenza o termini, cosa viene usato e **quante voci la usano** (cliccabile: apre l'elenco delle voci).
4. Una sezione **"Limiti e precisione"**: le simulazioni sono stime (circa ±20-30% senza calibrazione); i dati dei produttori possono cambiare; come segnalare un errore.
5. Ricerca e filtri per categoria e affidabilità.

**Collegamenti dal resto dell'app**: ovunque compaia un dato preso da una fonte (scheda lampadina, scheda filamento, pannello risultati), c'è una piccola icona "fonte" che apre la pagina Fonti già posizionata sulla fonte giusta (ancora `#fonte-<id>`).

**Implementazione e controlli:**
- Validatore (zod) con test (`tests/fonti.test.ts`) che fallisce se:
  - una voce usa un `sourceId` che non esiste nel registro;
  - una voce con `verified: true` non ha almeno una fonte di tipo `scheda_tecnica_produttore`, `documentazione_produttore` o `tabella_ufficiale`;
  - una fonte nel registro non è usata da nessuna voce (va segnalata come avviso, non come errore);
  - manca `consultatoIl` o l'URL non è valido.
- Script `scripts/genera-fonti-md.mjs` che genera `docs/FONTI_DATI.md` (versione leggibile su GitHub) a partire da `sources.json`. Esecuzione: `npm run sources`.

## Requisiti generali
- Interfaccia **in italiano**, con testi e glossario in file separati (pronti per tradurre in altre lingue).
- Tema chiaro/scuro, accessibilità di base (contrasto, navigazione da tastiera).
- Prestazioni: rigenerazione della mesh in un Web Worker, anteprima a bassa risoluzione mentre si trascinano gli slider e alta risoluzione al rilascio.
- Il PC di sviluppo ha una RTX 5070 Ti, ma l'app deve degradare in modo accettabile anche su un portatile o uno smartphone.
- Codice commentato nelle parti fisiche e un `README.md` con istruzioni di avvio, struttura del progetto e come aggiungere lampadine e filamenti ai database.

## Fasi suggerite
1. Scheletro dell'app, wizard, glossario, salvataggio dei progetti.
2. Generatore del paralume più base/piantana, controlli di stampabilità, export STL/3MF.
3. Database delle lampadine e controlli (dimmer, tunable white, ruota RGB).
4. Database dei filamenti, modello di trasmissione, calibrazione, controllo termico.
5. Stanza con finestre e porte, simulazione notturna con ombre del paralume, indicatori.
6. Simulazione diurna (sole, cielo, ombre dalla finestra, slider dell'ora).
7. Path tracing, export IES, scheda riepilogativa, rifinitura e test.

## Idee extra (da proporre dopo il nucleo principale)
- **Confronto A/B** tra due progetti affiancati (es. due materiali o due pattern).
- **Indicatore "luce serale/circadiana"**: quanta componente blu c'è, con un consiglio per la sera.
- **Galleria di preset** di lampade pronte da cui partire.
- **Litofania da foto** sul paralume, con l'anteprima di come appare accesa.
- **Modalità "ricrea l'ombra"**: carichi un'immagine e l'app genera i fori in modo che la proiezione sul muro la riproduca.
- **App installabile e offline (PWA)**: si installa su PC e telefono e funziona senza internet.
- **Condivisione tramite link**: il progetto compresso nell'indirizzo, senza passare da un server.
- **Prova in realtà aumentata (WebXR)**: la lampada a grandezza reale nella stanza vera, ripresa dalla fotocamera del telefono.
- **Video del giorno**: registrazione dell'animazione dalla mattina alla sera in un file WebM.

Le idee extra sono state sviluppate nella fase 8, kit LED circolari e diffusore nella fase 9.
