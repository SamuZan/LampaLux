<a href="fisica.en.md"><img src="immagini/bandiera-gb.svg" alt="" height="12" /> English</a> &nbsp;|&nbsp; <img src="immagini/bandiera-it.svg" alt="" height="12" /> <b>Italiano</b>

# Modello fisico della luce

Come Lampalux calcola quanta luce esce dal paralume, di che colore è e quanto è luminosa la sua superficie (SPECIFICA, «Modello fisico», punti 1–5). Il codice è in `src/physics`, i test in `tests/fisica.test.ts`. Il gobo per la stanza è nella sezione 7, l'illuminamento della stanza (punto 6) nella sezione 8; il sole del giorno (punto 7) nella sezione 11 (il cielo arriverà con il compito 6.1b).

**Precisione.** Sono stime: indicativamente ±20–30% senza calibrazione del materiale. L'interfaccia deve dirlo.

## Organizzazione

| File | Contenuto |
| --- | --- |
| `constants.ts` | Costanti fisiche e dati di riferimento, ognuno con `sourceId` |
| `osservatore.ts` | Funzioni CIE 1931 x̄, ȳ, z̄ e curva V(λ) |
| `spettro.ts` | Campionamento del visibile, bande del materiale, corpo nero, primarie LED |
| `colore.ts` | XYZ, cromaticità, CCT, colore sullo schermo, lumen per banda, spettro delle lampadine |
| `parete.ts` | Fresnel e Beer-Lambert con l'angolo di incidenza, per luce diretta e diffusa |
| `distribuzione.ts` | Distribuzione della luce della lampadina (isotropa, fascio, file IES/LDT), illuminamento puntiforme |
| `paralume.ts` | Angolo solido, fori, cavità integrante, bilancio completo, colore e luminanza in uscita |
| `gobo.ts` | Cubemap di trasmissione del paralume vista dalla lampadina (gobo della luce della stanza), penombra della sorgente estesa |
| `raggi.ts` | Raggi dalla lampadina contro i triangoli di una parete (gobo e diffusore) |
| `sole.ts` | Posizione del sole (suncalc), direzione nella stanza, illuminamento con cielo sereno, luce diretta da finestre e porte |
| `ombraSole.ts` | Ombra colorata del paralume proiettata dal sole (mappa ortogonale di trasmissione) |
| `illuminamento.ts` | Lux nella stanza: luce diretta e interriflessioni (radiosity), griglie, lumen dalle aperture; gira in `illuminamento.worker.ts` (`clienteIlluminamento.ts`) |
| `filamento.ts` | Dal TD di HueForge e dal colore HEX del filamento all'α per banda |
| `calibrazione.ts` | Dai lux misurati sul campione a gradini all'α (calibrazione del materiale) |
| `termico.ts` | Temperatura stimata della parete (e del diffusore) contro la Tg del materiale |

Regole ([CONTRIBUTING.it.md](../CONTRIBUTING.it.md)): funzioni pure, senza React né Three.js; unità interne mm per la lampada, lm, cd, lux, K per la luce; ogni dato con la sua fonte in `src/data/sources.json` (il test delle fonti legge i `sourceId:` scritti nei file di `src/physics`).

Per la conversione dei colori si usa `culori` (già dipendenza del progetto, MIT): sRGB ↔ XYZ con il bianco D65.

## 1. Sorgente

La lampadina è una **sorgente puntiforme** al centro del bulbo (`posizioneMm`), con flusso Φ in lumen. Il flusso arriva dallo step 3: lumen dichiarati × intensità × frazione dovuta al colore (`lumenStimati` in `src/store/luce.ts`).

Come la luce si distribuisce nelle direzioni (`Distribuzione`: intensità per lumen, in cd/lm = 1/sr, con integrale 1 sulla sfera):

- **isotropa**: I = Φ / 4π, per le lampadine non direzionali;
- **dal fascio dichiarato** (`distribuzioneDaFascio`, 0–360°): lobo I(θ) ∝ ((1 + cos θ)/2)ᵖ attorno all'asse (predefinito: verso il basso), con p scelto perché a metà dell'angolo del fascio l'intensità sia metà di quella sull'asse: p = ln ½ / ln((1 + cos(fascio/2))/2). Normalizzazione 4π/(p + 1). La stessa formula copre faretti stretti, lampadine a 150–300° (con un po' di luce all'indietro) e 360° (p = 0, isotropa), senza salti. Fino alla revisione R4 si usava cosᵐ θ, che non manda luce all'indietro e saltava di colpo a isotropa a 180°;
- **da un file IES o LDT** (`distribuzioneDaFotometria`): intensità del file divise per il suo flusso. Assi: γ = 0° verso −z (basso), piano C0 verso +x, C90 verso +y.

**Illuminamento** di una sorgente puntiforme (`illuminamentoPuntiformeLux`): E = I · cos θ / d² (lux, con d in metri). Servirà alla stanza (fase 5).

## 2. Spettro e colore

### Spettro della sorgente

- Campioni da **380 a 780 nm ogni 5 nm** (81 valori), relativi: la scala la dà Φ.
- **Luce bianca**: corpo nero alla CCT (legge di Planck), M(λ) ∝ λ⁻⁵ / (e^(c₂/λT) − 1), con c₂ = hc/k esatta (`nist-codata-2022-c2`).
- **LED a colori**: tre primarie gaussiane, con picco e larghezza a metà altezza dei LED colorati Lumileds LUXEON C (`lumileds-luxeon-c-color-ds144`): rosso 629 nm / 20 nm, verde 530 nm / 30 nm, blu 450 nm / 20 nm. Le lampadine non dichiarano lo spettro: sono «primarie tipiche», come chiede la SPECIFICA.
- Per un colore sRGB scelto con la ruota (`spettroColoreLed`) si cercano i pesi delle tre primarie che danno **lo stesso XYZ** del colore (sistema 3×3). Se servirebbe un peso negativo il colore è fuori dalla gamma dei LED: il peso va a zero e `fuoriGamut` è vero.
  - Conseguenza: la frazione dei lumen di un colore è la sua luminanza relativa sRGB (Y), la stessa stima già usata nello step 3 (`frazioneLumenColore`). Il modello spettrale non cambia i lumen della lampadina nuda, ma cambia quanto passa attraverso un filamento colorato: uno spettro a righe e un corpo nero dello stesso colore vengono filtrati in modo diverso.
- RGBW/RGBCCT (`spettroLampadina`): bianco e colore si mescolano **in proporzione ai lumen**, come in `frazioneDaColore`. Senza CCT dichiarata il bianco è (1, 1, 1) dei LED RGB. Lo spettro restituito ha Y = 1.

### Occhio e colore

- Funzioni dell'osservatore CIE 1931 2° con l'approssimazione analitica «multi-lobe» di Wyman, Sloan e Shirley (`wyman-2013-cmf-analitiche`): somma di gaussiane con due pendenze. **Scelta al posto delle tabelle CIE**: niente righe ricopiate a mano (rischio di refusi) e nessun dubbio di licenza, perché i file CIE non la dichiarano. L'errore rispetto alle tabelle a 1 nm è sotto la variabilità tra osservatori umani. Per questo `src/physics/data/` resta vuota.
- **V(λ) = ȳ(λ)** per costruzione dell'osservatore 1931 (`tannous-2013-v-lambda`).
- **Lumen**: Φᵥ = Kcd ∫ S(λ) V(λ) dλ con Kcd = 683 lm/W (`bipm-candela-kcd`). Kcd è definita a 540 THz (≈ 555 nm), dove V vale circa 1: la differenza con il «Km» della V(λ) è trascurabile qui. In pratica i lumen si conservano come rapporti: `quotaLumenPerBanda` dice quanta parte dei lumen della lampadina cade in ogni banda del materiale.
- **Colore**: XYZ = ∫ S x̄, ∫ S ȳ, ∫ S z̄ (somma ogni 5 nm), poi cromaticità (x, y).
- **CCT** (`temperaturaColore`): temperatura del corpo nero più vicino nel diagramma CIE 1960 (u, v). Si parte dalla formula di McCamy (`mccamy-1992-cct`) e si affina cercando il punto più vicino sul luogo del corpo nero calcolato con le stesse funzioni (sezione aurea su log T, tra 1000 e 25 000 K). Così un corpo nero ritrova esattamente la sua temperatura; McCamy da sola, con queste funzioni approssimate, sbaglia di circa l'1%.
  - `duv`: distanza firmata dal luogo (positiva verso il verde). Più è grande, meno la CCT ha senso. La **soglia** oltre cui non mostrare la CCT va decisa nel compito 4.5, con una fonte.
- **Colore sullo schermo** (`coloreSchermo`): XYZ → sRGB lineare, canale più forte portato a 1 (il riquadro mostra la tinta, non la quantità di luce), canali negativi a 0 (`fuoriGamut`), poi codifica sRGB.

## 3. Parete del paralume

Per ogni banda di 50 nm (8 bande: 380–430, …, 730–780) il materiale ha un'**attenuazione** α (1/mm), una **riflettanza R∞** (0–1) e un indice di rifrazione n. Oggi il PLA ha n = 1,459 (`refractiveindex-pla-bodurov`, formula di Sellmeier a 589 nm). Gli α per banda si ricavano dal TD del database dei filamenti (vedi sotto, «Dal TD al coefficiente di assorbimento») o arriveranno dalla calibrazione (4.4).

**Bilancio a un angolo θ** (`bilancioParete`), con R(θ) la riflettanza di Fresnel non polarizzata (media delle componenti s e p) e θₜ l'angolo di rifrazione (legge di Snell, sin θₜ = sin θ / n):

- percorso nel materiale: d′ = d / cos θₜ;
- **corpo della lastra** (`corpoKubelkaMunk`, fonte `kubelka-1948-josa`): il PLA non solo assorbe ma **diffonde** la luce, e una parte di quella diffusa torna indietro. Con il modello a due flussi di Kubelka-Munk, x = α·d′ e
  a = (1 + R∞²)/(2R∞), b = (1 − R∞²)/(2R∞) (cioè K/S = (1 − R∞)²/(2R∞), a = 1 + K/S, b = √(a² − 1)):
  T_KM = b / (a·sinh x + b·cosh x), R_KM = sinh x / (a·sinh x + b·cosh x).
  α è l'attenuazione degli strati spessi (α = b·S, la pendenza di ln T che danno TD e calibrazione); R∞ è la riflettanza di uno strato così spesso da non far passare nulla. Con R∞ = 0 (materiale che non diffonde) T_KM = e^(−x) e R_KM = 0: Beer-Lambert;
- **trasmessa** (SPECIFICA): T = (1 − R)² · T_KM, che senza diffusione è (1 − R)² · e^(−α·d′);
- **riflessa** verso l'interno: ρ = R + (1 − R)² · (R_KM + R · T_KM²) (prima faccia, luce rimandata dal corpo, luce riflessa dalla seconda faccia che torna indietro);
- **assorbita**: 1 − T − ρ, sempre ≥ 0. Le riflessioni successive (fattore R², circa 0,1% per il PLA) si contano come assorbite: il bilancio è prudente.

**Perché serve la diffusione** (revisione R4). Prima la parete rifletteva solo con Fresnel (circa 3,5%) e tutto il resto risultava assorbito. Con un α ricavato dal TD, per un filamento chiaro e coprente quella luce è quasi tutta diffusa all'indietro, non assorbita: un cilindro aperto di Prusament Pristine White (TD 5,1 mm, 160 × 220 mm, 1,6 mm) perdeva il 43% della luce. Ora la luce rimandata indietro rientra nella cavità e in buona parte esce.

**Da dove viene R∞** (`riflettanzaPerCalcolo` in src/data/filamenti.ts, fonte `lampalux-stima-diffusione-hex`, stima interna): per i filamenti **coprenti** è il colore HEX, cioè la luce che un pezzo spesso rimanda indietro, sulle 8 bande come in `formaBandeDaHex` (`riflettanzaDaHex`), al massimo 0,999 (limite numerico: con R∞ = 1 la formula non è definita). Per **traslucidi e trasparenti** R∞ = 0: il loro HEX non è il colore di uno strato spesso visto in riflessione, e la loro diffusione resta trattata come assorbimento.

**Luce diffusa** (`bilancioPareteDiffusa`), per i rimbalzi interni: media sugli angoli pesata con cos θ sin θ, cioè ∫ B(θ) sin 2θ dθ su 0–90° (90 passi, normalizzati perché la somma dei pesi faccia esattamente 1).

La luce trasmessa dal PLA è **diffusa (lambertiana)**: in uscita non conserva la direzione.

### Dal TD al coefficiente di assorbimento

`alphaDaTd(td, hex, n, riflettanzaInfinita)` in `filamento.ts`. Il **TD** (Transmission Distance di HueForge, in mm, scala 0,1–100) è l'unico dato di trasparenza che i produttori pubblicano (Prusament, alcuni Polymaker). Nessuna fonte ne dà una definizione numerica: Prusa dice che indica «quanta luce lascia passare il filamento», Polymaker che è lo spessore a cui la luce riesce ancora ad attraversarlo.

**Approssimazione usata** (fonte `lampalux-stima-soglia-td`, tipo `stima_interna`, affidabilità bassa):

1. **Livello.** Allo spessore TD, a incidenza normale, la lastra trasmette il 10% della luce (`SOGLIA_TRASMISSIONE_TD`, assorbanza 1), riflessioni di Fresnel comprese. È la stessa soglia del modello di trasmissione di Kromacut, T = 10^−(t/HD), con esponente 1 (consultato come riferimento, codice AGPL non copiato). Con T = (1 − R)² e^(−α·d) (sezione 3) un materiale neutro ha
   α = ln((1 − R)² / 0,1) / TD ≈ 2,23 / TD per il PLA (R = 3,5%).
2. **Rapporti tra le bande.** Il TD è un numero solo, ma un filamento colorato assorbe di più dove il suo colore è scuro. Dal codice HEX si ricavano i canali lineari R, G, B (sRGB → luce, con `culori`) e la forma s sulle 8 bande: B in 380–480 nm, (B + G)/2 in 480–530, G in 530–580, (G + R)/2 in 580–630, R da 630 nm in su. Nessun canale scende sotto mezzo gradino del codice HEX (0,5/255, circa 1,5·10⁻⁴ in luce lineare), così nessuna banda diventa opaca del tutto.
3. Per ogni banda **T_b = 0,1 · s_b / s̄**, con s̄ la media di s pesata con V(λ) su uno spettro piatto: la trasmissione luminosa al TD resta 0,1. Poi α_b è l'attenuazione per cui (1 − R)² · T_KM(α_b · TD) = T_b, in forma chiusa: con t = T_b / (1 − R)², e^(α_b·TD) = (b/t + √((b/t)² + 1)) / (a + b). Senza diffusione (R∞ = 0) α_b = ln((1 − R)² / T_b) / TD. Se una banda dovrebbe passare più di (1 − R)² (colori molto saturi, es. un blu acceso nella banda blu), il suo α è 0 e la trasmissione luminosa al TD resta un po' sotto 0,1.

Proprietà controllate dai test: un grigio dà lo stesso α in tutte le bande; per un materiale neutro T(TD) = 0,1 esatto, anche quando diffonde; nessun colore supera 0,1 al TD; α finito e mai negativo; un filamento rosso assorbe più blu che rosso.

**Limiti.** La soglia del 10% è un'ipotesi: con una soglia del 5% gli α crescerebbero di circa il 30%. Il TD misura anche la diffusione, non solo l'assorbimento (vedi «Limiti noti»), e il codice HEX è il colore visto in riflessione, non uno spettro di trasmissione. Per i filamenti senza TD dichiarato `tdPerCalcolo` (src/data/filamenti.ts) usa la mediana dei TD dello stesso tipo e limpidezza, segnata come stima; se non c'è nessun filamento simile (oggi il PLA traslucido) serve la calibrazione (4.4). L'indice di rifrazione n è quello del PLA anche per gli altri polimeri (l'unico registrato con una fonte): con un altro n cambia solo il fattore (1 − R)², che per indici tra 1,4 e 1,6 varia tra 0,95 e 0,90.

### Calibrazione

`calibra(misure, hex, n, riflettanzaInfinita)` in `calibrazione.ts`. R∞ è quella del filamento con cui è stato stampato il campione (`riflettanzaPerCalcolo`), e si salva con il materiale personale. L'utente stampa il campione a gradini (`src/geometry/campioneCalibrazione.ts`: 5 piastrine piene da 25 × 40 mm, spesse 0,4 / 0,8 / 1,2 / 1,6 / 2,0 mm) e misura i lux con il luxmetro del telefono: una volta senza campione (riferimento E₀), poi con ogni gradino appoggiato sul sensore (Eᵢ). La procedura passo-passo è nello step 4 (`src/steps/CalibrazioneMateriale.tsx`, testi in it.json → `passoMateriale.calibrazione`).

1. **Trasmissione** di ogni gradino: Tᵢ = Eᵢ / E₀. I gradini senza lettura (lux = 0) si scartano.
2. **Retta ai minimi quadrati** di ln T contro lo spessore: ln T = b − α·d. La pendenza è α (luminoso, 1/mm). L'intercetta b raccoglie le perdite che non dipendono dallo spessore: riflessioni sulle facce e luce diffusa che non raggiunge il sensore. Per questo α non dipende dalla distanza della lampada né dalla risposta assoluta del sensore, solo dal rapporto tra i gradini. e^b si mostra all'utente e si salva (`trasmissioneSpessoreZero`), ma non entra nella simulazione.
3. **Bande.** Il luxmetro misura solo la luce «vista dall'occhio». Per avere le 8 bande si cerca il **TD equivalente**: il TD per cui `alphaDaTd(TD, hex)` (sezione precedente), sugli stessi spessori, dà una retta di ln T con la stessa pendenza (bisezione sul logaritmo del TD, `pendenzaLuminosa`). Per un materiale neutro il risultato non dipende dalla soglia del 10%: α_b = α in tutte le bande. Se nessun TD tra 0,05 mm e 1 m riproduce la pendenza misurata (limiti della ricerca, non dati: sotto 0,05 mm le trasmissioni calcolate vanno sotto il più piccolo numero rappresentabile), α si applica uguale a tutte le bande (avviso `td_non_trovato`). Fino alla revisione R4 la ricerca partiva da 0,001 mm: lì la pendenza non era più un numero e la bisezione finiva su un TD assurdo invece di segnalarlo; l'avviso si chiamava `colore_neutro` e non scattava mai.

Errori: riferimento mancante, meno di due gradini di spessore diverso, trasmissione che cresce con lo spessore. Avvisi dell'interfaccia (soglie dell'app, non dati tecnici): una lettura sotto 10 lux (`LUX_MINIMI_AFFIDABILI`: i luxmetri dei telefoni mostrano di solito numeri interi, quindi sotto 10 lux l'errore supera il 10%), un gradino sopra il riferimento, r² < 0,95 (`R2_MINIMO`).

Il materiale calibrato si salva nel progetto (`materiale.personalizzati`, schema in `src/data/materialePersonale.ts`, docs/database.md).

**Limiti.** Lo spettro di pesatura è piatto, come in `alphaDaTd`; la lampada vera e la risposta del sensore del telefono non lo sono. Il campione vale per le impostazioni di stampa con cui è stato fatto (altezza dello strato, riempimento al 100%, orientamento). Un materiale molto diffondente sul sensore appoggiato può dare un'intercetta sopra 1: la pendenza resta valida, ma conviene ripetere le misure.

### Controllo termico

`controlloTermico(ingresso)` in `termico.ts`; i dati del progetto li prepara `datiTermici` (`src/steps/termicoProgetto.ts`). Fonti: `lampalux-stima-termica` (stima interna, affidabilità bassa) e `solidworks-coefficiente-convezione`.

Modello volutamente **prudente**: ogni ipotesi fa salire la temperatura stimata.
1. Tutta la potenza elettrica dichiarata P diventa calore (anche la luce, che il paralume in parte assorbe) ed esce dal centro della lampadina, uguale in tutte le direzioni. Sulla parete a distanza r arriva q = P / (4π r²).
2. La parete assorbe tutto e lo cede all'aria della stanza per convezione naturale.
   - **Senza aerazione** l'aria dentro il paralume non si rinnova: a regime il calore esce solo dalla faccia esterna, q = h (T − T_amb), quindi **T = T_amb + q / h**. Per una sfera chiusa è il bilancio esatto h · ΔT · 4πr² = P.
   - **Con l'aerazione** l'aria della stanza passa anche dentro e raffredda le due facce: **T = T_amb + q / (2h)**.
   - L'irraggiamento della parete verso la stanza, che porterebbe via altro calore, è ignorato.
   Fino alla revisione R4 si usavano le due facce anche senza aerazione: per i paralumi chiusi la sovratemperatura risultava la metà, e il modello era «prudente» solo perché ignora l'irraggiamento.
3. r = raggio della lampadina (`sizeMm.d / 2`, 0 se non dichiarato) + distanza minima lampadina–parete dello step 2 (`paralume.attacco.distanzaMinimaMm`). Potenza piena (la lampadina si può portare al 100%).

Costanti in `constants.ts`: h = 5 W/(m²·K) senza aerazione, 10 con l'aerazione (parte bassa dell'intervallo 5–25 per l'aria in convezione naturale); T_amb = 25 °C; margine 10 K.

Livelli: **problema** se T ≥ Tg; **attenzione** se T ≥ Tg − 10 K, se la lampadina è alogena o a incandescenza (SPECIFICA) o se la temperatura dichiarata dal produttore (`maxTempC`, es. il punto tc delle schede LEDVANCE) supera la Tg; **sconosciuto** se la Tg non è nota. Tg: quella del filamento o, se manca, la mediana dello stesso tipo nel database (`tgPerControllo`, segnata come stima); i materiali personali usano la Tg del filamento con cui è stato stampato il campione.

Esempi (aerazione sì, PLA con Tg 60 °C): LED da 8,5 W a 60 mm → circa 34 °C; alogena G9 da 33 W a 37 mm → circa 121 °C, problema. Senza aerazione (h = 5 e una faccia sola) lo stesso LED → circa 63 °C, sopra la Tg: problema (prima della revisione R4 risultava circa 44 °C).

Kit LED piatto: temperatura del disco a contatto con l'inserto e driver nel vano chiuso, sezione 17. Diffusore: sezione 18.

**Limiti.** Non è stato confrontato con misure. Ignora la geometria reale (la distanza è quella minima dichiarata nello step 2, non quella calcolata sulla forma), il calore che sale e si accumula in alto nei paralumi chiusi, e la conduzione dal portalampada alla crociera. Nei LED il calore si concentra nel collo e nel driver, non nel centro del bulbo. Per le strisce LED si usa la potenza dichiarata come se fosse in un punto.

## 4. Fori

Il paralume si passa come **triangoli visti dalla lampadina**: una sola superficie per la parete (per esempio quella interna) con il suo spessore, non la mesh chiusa con faccia interna ed esterna. Ogni triangolo ha `aperto`, `spessoreMm` e l'indice del materiale (le fasce AMS possono avere materiali diversi).

- **Angolo solido** di ogni triangolo: formula di Van Oosterom e Strackee, tan(Ω/2) = |a·(b×c)| / (|a||b||c| + (a·b)|c| + (a·c)|b| + (b·c)|a|), esatta per qualsiasi triangolo.
- **Frazione aperta** (`frazioneAperta`): ciò che non è coperto da triangoli pieni. Due numeri:
  - geometrica, 1 − Ω_parete / 4π (`frazioneAngoloSolidoAperta`): solo informativa;
  - pesata con la distribuzione della lampadina: la luce che esce **subito e senza attenuazione**. Un faretto rivolto alla bocca di un cilindro esce quasi tutto, anche se la bocca è una piccola parte dell'angolo solido.
- Le direzioni non coperte (le bocche in alto e in basso, i fori senza triangoli) contano come aperte, come i triangoli `aperto`.
- Dal paralume del progetto la parete arriva già con i fori del pattern come triangoli `aperto`, lo spessore del rilievo per triangolo e la crociera dell'attacco (sezione 10).
- Se la parete si sovrappone a se stessa vista dalla lampadina (pieghe, nervature profonde) la somma dei pesi supera 1: si riscala a 1, perché ogni raggio attraversa la parete una volta sola (approssimazione).

## 5. Rimbalzi interni: cavità integrante

Per ogni banda (`simulaParalume`):

1. **Diretta**: la frazione di flusso che vede un'apertura esce subito.
2. **Primo impatto**: su ogni triangolo, all'angolo di incidenza vero, una parte T attraversa, una parte ρ torna dentro, il resto è assorbito.
3. **Cavità**: la luce tornata dentro (r₁) diventa diffusa e uniforme, come in una sfera integratrice. A ogni rimbalzo una frazione fₐ trova un'apertura; il resto colpisce la parete, dove vale il bilancio diffuso medio sull'area (T_d, ρ_d).
   - **fₐ è la quota d'area delle aperture** sulla superficie della cavità (`frazioneAperturaCavita`), come la frazione delle porte nella sfera integratrice (fonte `goebel-1967-sfera`): fₐ = (A_fori + A_bocche) / (A_fori + A_bocche + A_parete). La luce dei rimbalzi parte dalla parete, non dalla lampadina: per questo non si usa l'angolo solido visto dalla lampadina, che si usava fino alla revisione R4. In un cilindro aperto 160 × 220 mm l'angolo solido aperto è 0,19, la quota d'area 0,27 e il fattore di vista esatto dalla parete alle bocche 0,33: l'area è molto più vicina.
   - **Bocche** (`areaBocche`): gli spigoli usati da un solo triangolo sono il bordo libero della superficie; ogni anello di spigoli è una bocca, e la sua area è il modulo dell'area vettoriale ½ Σ p × q (esatta per un anello piano). Per questo i triangoli devono essere orientati in modo coerente e condividere i vertici. I fori sono i triangoli `aperto`.
   Sommando la serie geometrica:

   uscita dai rimbalzi = r₁ · (fₐ + (1 − fₐ)·T_d) / (1 − (1 − fₐ)·ρ_d)

**Conservazione dell'energia.** Poiché T_d + ρ_d ≤ 1, il fattore (fₐ + (1 − fₐ)T_d) / (1 − (1 − fₐ)ρ_d) non supera 1; poiché T + ρ ≤ 1 su ogni triangolo, il totale non supera il flusso in ingresso. Il test lo controlla su 200 paralumi casuali.

## 6. Risultati

`simulaParalume(sorgente, triangoli, materiali)` restituisce:

- `flussoIngressoLm`, `flussoUscitaLm`, `perdita` (0–1);
- `ripartizioneLm`: diretta, trasmessa al primo passaggio, uscita dopo i rimbalzi, assorbita (la somma è il flusso in ingresso);
- `frazioneAngoloSolidoAperta`, `frazioneFlussoAperta`, `frazioneAperturaCavita` (fₐ della cavità);
- `fattorePerBanda`: uscita / ingresso in ogni banda;
- `cavita`: riscalatura dei pesi e, per banda, luce diffusa che colpisce la parete e luce che esce dalle aperture dopo i rimbalzi (frazioni dell'ingresso), per il gobo (sezione 7);
- `colore`: XYZ dello spettro filtrato (spettro × fattore della sua banda), cromaticità, CCT con Δuv, colore per lo schermo;
- **luminanza** della superficie esterna (cd/m²), trattata come lambertiana: L = flusso trasmesso / (π · area). Media su tutta la parete e massimo sul triangolo più luminoso. Il flusso trasmesso di un triangolo è il suo primo passaggio più la sua parte (per area) della luce dei rimbalzi. I fori non contano: lì si vede la lampadina.
  - La valutazione dell'abbagliamento («abbaglia / ok / soft») richiede soglie con una fonte: compito 4.5.

Esempio d'uso (le mesh vengono dal worker della geometria):

```ts
const spettro = spettroLampadina({ cctK: 2700, coloreRgb: null, bianco: 0 });
const r = simulaParalume(
  { flussoLm: 806, spettro, posizioneMm: [0, 0, 60], distribuzione: distribuzioneIsotropa },
  triangoli, // TriangoloParalume[]
  [
    {
      indiceRifrazione: INDICE_RIFRAZIONE_PLA,
      alphaPerMm: bandeUniformi(0.5),
      riflettanzaInfinita: bandeUniformi(0.8),
    },
  ],
);
```

## 7. Gobo: cubemap di trasmissione

Le ombre e i colori che il paralume proietta nella stanza (SPECIFICA, «Proiezione delle ombre del paralume») vengono da una **cubemap vista dal centro della lampadina**, usata come gobo della luce puntiforme della scena. Codice: `mappaTrasmissione` e `filtroRgbMappa` in `src/physics/gobo.ts` (funzioni pure), shader in `src/render/shaders/gobo.glsl`, collegamento alla scena in `src/render/{goboParalume.ts, useGoboParalume.ts, MaterialeGobo.tsx}`. Test in `tests/gobo.test.ts`.

**Cosa contiene un texel.** Per la direzione d del texel e ogni banda, l'intensità che esce dal paralume divisa per quella di una lampadina **isotropa** con lo stesso flusso (Φ/4π). Vale 1 ovunque per una lampadina isotropa senza paralume; per una lampadina nuda con distribuzione D vale 4π·D(d): il fascio della lampadina è già dentro la mappa.

**Come si calcola** (stessi ingressi del pannello dei risultati, `ingressoLuce` in src/steps/risultatiProgetto.ts):

1. Dal centro della lampadina si lancia un raggio per texel e si cerca il triangolo pieno più vicino (test del segno dei tre prodotti misti; per non provare tutti i triangoli, prima si distribuiscono in una cubemap grossolana 8 × 8 per faccia secondo il loro cono angolare).
2. **Nessun triangolo** (bocche, triangoli `aperto`): G = 4π·D(d), luce diretta senza ostacoli.
3. **Parete**: G = 4π·D(d)·T(θ) del primo passaggio, con T dal bilancio della parete (`bilancioParete`, Fresnel + Kubelka-Munk, sezione 3) all'angolo d'incidenza vero tra d e il triangolo colpito; con la stessa riscalatura dei pesi di `simulaParalume` se la parete si sovrappone a se stessa.
4. **Rimbalzi** (sezione 5): i totali per banda vengono da `simulaParalume` (campo `cavita`: luce diffusa che colpisce la parete e luce che esce dalle aperture dopo i rimbalzi). Quella che esce da fori e bocche si distribuisce uniformemente sull'angolo solido delle aperture; quella che attraversa la parete si distribuisce sulle direzioni della parete in proporzione alla trasmissione diffusa T_d del triangolo colpito (una fascia AMS più scura brilla meno). Le somme usano l'angolo solido esatto di ogni texel (∫ ds dt / (1 + s² + t²)^(3/2), che sulla cubemap dà 4π): l'energia dei rimbalzi torna esatta.
5. **Conservazione.** La media della mappa sulla sfera, pesata con l'angolo solido, è il fattore di uscita del paralume (`fattorePerBanda`), a meno della discretizzazione della luce diretta: il test lo controlla entro il 3% su cilindri, cubo e un fascio da 120°.

**Colore** (`filtroRgbMappa`). Le 8 bande diventano RGB lineari (primarie sRGB, bianco D65, con `culori` come in `coloreSchermo`): lo spettro della lampadina filtrato texel per texel, diviso canale per canale per quello della lampadina isotropa nuda. Il risultato è un **filtro**: la luce della scena conserva il colore della lampadina (step 3) e viene moltiplicata per il filtro, che vale 1 senza paralume. Un canale che la lampadina quasi non emette (sotto 10⁻⁴ del più forte) prende il rapporto delle luminanze Y.

**Nella scena.** La cubemap (64 × 64 per faccia, half float, filtro lineare; facce e orientamento dei texel secondo la convenzione delle cubemap di WebGL, controllata anche sulla GPU) viene iniettata nei `MeshStandardMaterial` della stanza con `onBeforeCompile`: nel ciclo delle luci puntiformi di three.js il colore della luce si moltiplica per il texel nella direzione lampadina → punto, portata nel sistema del paralume (si toglie la rotazione della lampada; la scena porta il paralume con (x, y, z) → (x, z, −y)). Poi three.js applica l'ombra della shadow map della luce puntiforme: **arredi**, base e stelo fanno ombra; il paralume non la fa, perché la sua ombra è il gobo.

**Quando si aggiorna.** Solo quando cambiano la parete del paralume (dal worker), il materiale o la lampadina con le sue regolazioni. Spostare o ruotare la lampada cambia soltanto le uniformi dello shader. Senza lampadina, senza materiale con TD o con un modello importato non c'è gobo e la luce resta quella semplice.

**Limiti.**
- La parete trasmette in modo diffuso (sezione 3), ma il gobo manda la luce trasmessa da ogni punto nella direzione lampadina → punto: le ombre risultano più nette del vero. Va bene a distanza dal paralume (la stanza), meno vicino alla lampada.
- Fori del pattern, rilievo e crociera dell'attacco sono nella parete fisica dal compito 5.3e (sezione 10): il gobo mostra il disegno dei fori.
- Un raggio attraversa la parete una volta sola (il triangolo più vicino), come nel bilancio.
- 64 texel per faccia: circa 1,4° per texel al centro di una faccia; dettagli più piccoli si perdono (a 2 m circa 5 cm per texel).
- La mappa si calcola in un Web Worker (sezione 10, «Cubemap nel Web Worker»).
- Le intensità della scena restano una scala di visualizzazione: i lux veri sono quelli della sezione 8.
- Sorgente puntiforme anche per il kit LED piatto, che è largo come il disco (sezione 17): le sue ombre vere sono molto più sfumate. Con il diffusore la luce che viene da lui si sfoca (sezione 18).

## 8. Illuminamento della stanza

Codice: `calcolaIlluminamento` in `src/physics/illuminamento.ts` (funzione pura), eseguita nel Web Worker `illuminamento.worker.ts` tramite `clienteIlluminamento()` (`clienteIlluminamento.ts`: un calcolo alla volta, le richieste intermedie finiscono `superata`, come per la geometria). Test in `tests/illuminamento.test.ts`.

**Stanza.** Una scatola vuota nel sistema di src/render/stanza.ts (m; origine nell'angolo frontale-sinistro del pavimento, x verso destra, y verso il fondo, z in alto). Superfici lambertiane con la riflettanza luminosa del progetto (pareti, soffitto, pavimento). Coordinate (u, v) **assolute** di ogni superficie: pavimento, soffitto e piano di lavoro (x, y); pareti frontale e posteriore (x, z); sinistra e destra (y, z). Non sono le coordinate «viste dall'interno» dello step 5: la conversione si fa al confine.

**Sorgente.** Centro della lampadina nella stanza, rotazione della lampada attorno alla verticale (`stanza.lampada.rotazioneDeg`: la stanza vede il paralume ruotato di +a, antiorario visto dall'alto), lumen della lampadina Φ e cubemap G (sezione 7). Intensità nella direzione d del paralume: I(d) = Φ/4π · Σ_b q_b G_b(d), con q_b le quote dei lumen per banda (`quotaLumenPerBanda`). La cubemap contiene già la distribuzione della lampadina (distribuzione.ts) e le perdite del paralume; per una lampadina senza paralume `mappaDaDistribuzione(D, lato)` dà G = 4π·D. Si legge il texel più vicino.

**Aperture.** Finestre e porte aperte sono rettangoli di parete con una `riflettanza`: quella parte della luce arrivata torna nella stanza, il resto esce (`lumenUsciti`). Una porta chiusa è parete. Quale riflettanza dare a vetri, tende e tapparelle lo decide chi prepara l'ingresso, con dati che abbiano una fonte: finché mancano, 0, cioè tutta la luce arrivata esce.

**Calcolo.**
1. **Celle**: ogni superficie è divisa in celle di circa `latoCellaM` (predefinito: circa 1200 celle in tutto, minimo 5 cm), con i bordi delle aperture tra i bordi delle celle: l'area delle aperture è esatta.
2. **Diretta sulle celle**: la luce si manda lungo le direzioni di una cubemap fine (ogni texel della mappa suddiviso fino ad almeno 128 per lato), ognuna con il suo angolo solido esatto, e si somma sulla cella dove il raggio esce dalla scatola. La somma sulle celle è esattamente Φ·Σ q_b·(media di G_b sulla sfera), cioè la luce uscita dal paralume.
3. **Interriflessioni** (radiosity semplificata): fattori di vista dal centro di ogni cella con 32 × 32 raggi distribuiti come cos θ (celle uguali in r² e φ, un raggio al centro): il fattore verso una cella è la frazione di raggi che la colpisce. Ogni riga somma a 1 (stanza chiusa), quindi la luce riflessa si ridistribuisce tutta. Si «spara» la luce riflessa (ρ·H) rimbalzo dopo rimbalzo finché un rimbalzo porta meno di 10⁻⁷ della luce emessa (al massimo 500 rimbalzi).
4. **Griglie** (passo `passoGrigliaM`, predefinito 0,1 m; punti al centro di celle uguali): pavimento, piano di lavoro ad `altezzaPianoLavoroM` (rivolto in alto e trasparente: non fa ombra al pavimento) e le quattro pareti. La maschera `escluso` segna i punti da non usare: sulle pareti quelli sulle aperture; sul pavimento e sul piano di lavoro quelli dentro gli `ingombri` della lampada (cilindri verticali di base e paralume preparati da `ingombriLampada` in src/render/ingressoStanza.ts; un piano conta se la sua quota taglia il cilindro, con 5 mm di tolleranza). Sotto il corpo della lampada la luce non arriva e la sorgente è a pochi centimetri, dove la legge dell'inverso del quadrato non vale (revisione R5: con la lampada da terra il «massimo» del pavimento era 3072 lx in un punto dentro la base).
   - **diretto**: E = I(d)·cos θ / r² (`illuminamentoPuntiformeLux`), zero se la lampada è dietro la superficie;
   - **indiretto**: media, su 16 × 16 raggi dell'emisfero distribuiti come cos θ, dell'exitanza M = ρH/A delle celle viste. Per una superficie lambertiana L = M/π ed E = ∫ L cos θ dω, che con raggi distribuiti come cos θ è la media di M.

**Bilancio** (`bilancio`): emessi = assorbiti + usciti + non distribuiti, esatto per costruzione (Σ D = Σ (1 − ρ)·H + Σ ρ·ultimo rimbalzo). `superfici` dà il flusso diretto e totale arrivato su ogni superficie, utile per i riepiloghi.

Tempo (Node, stanza 5 × 4 × 2,7 m, passo 0,1 m, cubemap 64): circa 0,2 s.

**Limiti.**
- Gli **arredi** non fanno ombra e non riflettono; la lampada (paralume, base, stelo) non blocca la luce riflessa.
- **Campo vicino**: la luce diretta tratta la lampada come un punto. Vale bene a distanze di almeno circa 5 volte la misura del paralume; più vicino (es. il pavimento appena fuori da una lampada da terra) i lux sono solo indicativi. I punti dentro l'ingombro della lampada sono esclusi.
- Fattori di vista dal centro delle celle: vicino agli spigoli sono approssimati; la reciprocità A_i F_ij = A_j F_ji non è imposta (la conservazione dell'energia sì).
- Riflessione grigia: un solo numero di riflettanza per superficie, il colore delle pareti non tinge la luce riflessa.
- Il vetro delle finestre riflette in parte la luce: nell'app la `riflettanza` delle aperture la dà `src/render/ingressoStanza.ts` (sezione 9); tende e tapparelle non sono ancora considerate.
- La cubemap ha una risoluzione finita (texel più vicino): con 64 texel per faccia, sull'asse di un fascio da 60° l'errore è sotto lo 0,2%.

Test (`tests/illuminamento.test.ts`):

| Caso | Atteso |
| --- | --- |
| Stanza nera, sorgente isotropa | in ogni punto di pavimento, piano di lavoro e pareti Φ/4π · cos θ / d² (legge dell'inverso del quadrato), nessun indiretto; sotto la lampada Φ/(4π h²); tutta la luce arriva sulle superfici ed è assorbita |
| Griglia e celle | media dei lux × area del pavimento = flusso diretto sulle celle entro il 2% |
| Fascio da 60° | sull'asse E = Φ·D(asse)/h² entro lo 0,2%; soffitto quasi al buio |
| Cubemap casuale con quote per banda | luce emessa = Φ·Σ q_b·media_b |
| Rotazione | +90° porta la luce da +x a +y |
| Finestra in stanza nera | lumen usciti = Φ·Ω/4π (Ω esatto, Van Oosterom) entro l'1%; riflettanza 1 → nessuna uscita; con pareti chiare esce più luce |
| Stanza chiusa con ρ uniforme | luce arrivata in totale Φ/(1 − ρ) (serie dei rimbalzi); indiretto sul pavimento entro il 15% della media della stanza |
| Piano di lavoro sopra la lampada | diretto nullo, indiretto dal soffitto e dalle pareti |
| **Conservazione** | 12 stanze casuali (misure, riflettanze, aperture, fasci, rotazioni): emessi = assorbiti + usciti + non distribuiti, diretto totale = emessi, lux finiti e ≥ diretto |
| Cliente del worker | solo l'ultima richiesta in attesa, errori riportati |

## 9. Vetri, riepilogo dei lux e heatmap (compito 5.3c)

### Vetri

Codice: `src/physics/vetro.ts`. Dato: indice di rifrazione del vetro da finestra sodocalcico chiaro n = 1,523 a 589 nm (`INDICE_RIFRAZIONE_VETRO`, fonte `refractiveindex-vetro-sodocalcico-rubin`).

- **Una faccia** (Fresnel, luce non polarizzata = media di s e p): r = ((n − 1)/(n + 1))² ≈ 4,3% a incidenza normale, di più di sbieco, 100% a incidenza radente.
- **Più facce**: le lastre sono molto più spesse della lunghezza di coerenza della luce, quindi le riflessioni multiple si sommano in intensità. Senza assorbimento, m facce uguali riflettono R = m·r / (1 + (m − 1)·r) (Stokes), calcolata a parte per s e p. Vetro singolo = 2 facce, doppio = 4, triplo = 6.
- **Luce diffusa** (quella che arriva sulla finestra dalle pareti, da tutte le direzioni): media sull'emisfero pesata con cos θ, R_d = ∫ R(θ) d(sin² θ). È quella che entra nel calcolo dei lux come `riflettanza` dell'apertura.

| Vetro | Lastre | R a incidenza normale | R per luce diffusa |
| --- | --- | --- | --- |
| singolo | 1 | ≈ 8,2% | ≈ 15% |
| doppio | 2 | ≈ 15% | ≈ 24% |
| triplo | 3 | ≈ 21% | ≈ 29% |

(Valori calcolati con le formule sopra, arrotondati.) **Limiti**: assorbimento del vetro trascurato (il vetro chiaro assorbe poco); i doppi e tripli vetri moderni hanno spesso rivestimenti basso-emissivi che cambiano riflessione e trasmissione, non considerati; tende e tapparelle non hanno ancora una riflettanza con fonte: la luce che le colpisce conta come uscita.

**Riflesso della lampada** (`src/render/RiflessiVetri.tsx`): di notte fuori è buio e il vetro fa da specchio debole. La scena disegna una copia speculare del paralume acceso dietro il piano di ogni vetro (finestre con vetro e porte chiuse con vetro), con il colore del bagliore × R a incidenza normale × un guadagno di visualizzazione (4: lo schermo non mostra quanto il paralume sia più luminoso della stanza). Il riflesso è ritagliato dalla piramide occhio → bordi del vetro, quindi si vede solo attraverso il vetro e solo da dentro; tende e tapparelle, che stanno davanti, lo coprono.

### Ingresso dal progetto

`src/render/ingressoStanza.ts`: centro della lampadina = posizione e quota della lampada (`posizioneLampada`) + quota del paralume + metà della sua altezza, come la luce puntiforme della scena; cubemap e lumen dal gobo (`useMappaParalume`, calcolata una sola volta per gobo e lux); aperture riportate dentro le pareti (`limitaApertura`) e convertite in coordinate assolute; porte chiuse escluse. Il calcolo gira nello step 6 (`src/render/useIlluminamentoStanza.ts`) e il risultato va nello store `useIlluminamento`.

### Riepilogo dei lux

Codice: `src/physics/riepilogoLux.ts`.

- `statisticheLux(griglie)`: lux **medio** (media pesata con l'area delle celle, così si possono unire griglie diverse come le quattro pareti), **minimo**, **massimo** e **uniformità** U₀ = minimo / medio. I punti `escluso` (aperture, sotto la lampada) non contano; nella heatmap restano trasparenti e i loro valori non entrano nell'interpolazione dei pixel vicini.
- `riepilogoIlluminamento(risultato, tipi)`: statistiche di pavimento, piano di lavoro, pareti (insieme e una per una), lumen persi da ogni apertura e in totale da finestre e porte, con la quota sui lumen usciti dal paralume.

### Heatmap a falsi colori

Codice: `src/render/scalaLux.ts`, `src/render/HeatmapStanza.tsx`, legenda `src/ui/LegendaLux.tsx`. Scala **fissa** a 9 fasce con limiti 2, 5, 10, 20, 50, 100, 200, 500 lx (serie 1–2–5, quasi uniforme in scala logaritmica). Colori: 9 campioni della mappa **viridis** (CC0, credito in `credits.manual.json`), con luminosità sempre crescente: leggibile da chi distingue male i colori e anche in bianco e nero. I lux sono interpolati in modo bilineare tra i punti della griglia (4 pixel per cella), poi ogni pixel prende il colore della sua fascia. Il soffitto non ha una griglia (5.3b) e non ha heatmap.

Test (`tests/notte.test.ts`):

| Caso | Atteso |
| --- | --- |
| Faccia a incidenza normale | ((n − 1)/(n + 1))²: 4% con n = 1,5, 4,3% con il vetro sodocalcico; n = 1 → 0; radente → 1 |
| Pila di lastre | formula di Stokes; più lastre riflettono di più; luce diffusa più di quella normale |
| Media emisferica di una faccia, n = 1,5 | 0,0918 (valore noto) |
| Statistiche | media pesata, minimo, massimo, U₀; aperture escluse; griglie di area diversa; buio → U₀ nullo |
| Riepilogo di un calcolo vero | lumen persi da finestre + porte = usciti del bilancio |
| Scala | fasce contigue, estremi #440154 e #fde725, luminanza crescente, limiti compresi in basso |
| Ingresso | conversione delle aperture per ogni parete, porte chiuse escluse, sorgente dentro la stanza |
| Geometria | heatmap rivolta verso l'interno, specchio simmetrico, ritaglio del riflesso solo attraverso il vetro e solo da dentro |

## 10. Parete fisica: fori, rilievo e attacco (compito 5.3e)

Fino al compito 5.3c la parete passata alla fisica era la superficie interna **prima** di sottrarre i fori: gobo, lux e pannello dei risultati vedevano una parete piena, di spessore uniforme e senza crociera. Ora il worker della geometria costruisce una parete fisica completa (`src/geometry/pareteFisica.ts`, chiamata da `pipeline.ts`) e la manda come triangoli: `posizioni` (9 numeri per triangolo), `spessoriMm` e `aperti` per triangolo (`PareteFisica` in src/geometry/tipi.ts). `triangoliParete` (src/steps/risultatiProgetto.ts) li converte nei `TriangoloParalume` della sezione 4, con il materiale della fascia AMS dalla quota del baricentro. La fisica (sezioni 4–7) non cambia: riceve semplicemente più triangoli, alcuni `aperto`.

**Fori del pattern: ritaglio esatto.** Sulla griglia della superficie (coordinate s = indice del punto lungo il giro, t = indice dell'anello) ogni foro è un **poligono convesso**: è il contorno del pattern in mm diviso per il giro esterno all'altezza del foro e per l'altezza, come lo porta sulla parete `src/geometry/fori.ts` (`foriSullaGriglia`). Ogni quadrilatero della griglia si divide nei due triangoli di sempre; in ciascuno la mappa verso il 3D è lineare, quindi i bordi dei fori restano dritti. Ogni triangolo toccato da un foro si taglia con i lati del foro (Sutherland–Hodgman): il pezzo dentro diventa `aperto`, il resto si divide in pezzi convessi, uno per lato. Un triangolo che non tocca nessun foro resta intero, quindi la parete cresce solo lungo i bordi dei fori.

- **Area**: il ritaglio è esatto, quindi l'area aperta è quella dei fori portata sulla superficie interna. Sulla superficie interna un foro è più stretto che sull'esterna nella proporzione dei raggi (il prisma del foro segue la normale): per il cilindro predefinito (raggio 80 mm, parete 1,6 mm) il 2% in meno.
- **Vertici condivisi**: le bocche (sezione 5) si riconoscono dai bordi liberi, quindi i punti in comune tra due triangoli devono avere le stesse coordinate. Ogni punto si calcola con i pesi dei quattro vertici del quadrilatero sommati sempre nello stesso ordine, e l'incrocio di un lato con il bordo di un foro sempre dallo stesso estremo: i due triangoli ai lati di uno spigolo trovano lo stesso punto. Dove un pezzo ha un vertice in mezzo al lato di un altro (vertice a T) restano «bordi liberi» allineati, con area vettoriale zero: non cambiano le bocche.
- **Cucitura**: un foro che attraversa la cucitura del giro si usa anche spostato di ± un giro.
- I fori si mettono sulla griglia della superficie interna con le stesse coordinate s, t che il prisma del foro usa sull'esterna: per le forme rotonde è la stessa direzione (radiale); su sezioni molto spigolose lo scarto è di una frazione dello spessore.

**Rilievo.** Lo spessore di ogni triangolo è quello della parete nel suo baricentro, interpolato dai punti della griglia (gli stessi della superficie interna) e arrotondato a 0,01 mm (`PASSO_SPESSORE_MM`): i bilanci per luce diffusa si calcolano una volta per spessore diverso, e 0,01 mm è molto sotto la precisione di stampa.

**Attacco.** La crociera (misure da `pianoCrociera` in src/geometry/attacco.ts, le stesse del solido) è un **disco piano nel piano dell'anello basso** (o alto, per le sospensioni) della superficie interna, fatto di triangoli a ventaglio dal centro ai punti dell'anello, nel verso opposto ai triangoli della parete sullo stesso spigolo. Le forme convesse si applicano in ordine: con l'aerazione il disco parte aperto e razze (rettangoli) e mozzo (poligono a 64 lati) lo chiudono; senza aerazione parte pieno; il foro centrale del filetto o del passacavo lo riapre. Spessore: quello della crociera. Siccome il disco usa i punti dell'anello, la bocca coperta non è più un bordo libero: la luce passa solo dalle aperture vere.

- **Limiti**: il disco sta alla quota dell'anello, non a quella della faccia superiore della crociera (4 mm più in alto di solito). Il foro centrale è aperto, ma nella realtà lo occupano il portalampada e lo zoccolo della lampadina. La colonna della striscia LED non c'è: per le strisce la sorgente è comunque un punto sull'asse (sezione 1).

**Cubemap nel Web Worker.** Con fori e rilievo la parete ha da migliaia a decine di migliaia di triangoli. `useMappaParalume` (src/render/useGoboParalume.ts) controlla subito se la luce si può calcolare (`motivoSenzaLuce`) e manda il calcolo (`ingressoLuce` + `mappaTrasmissione`) al worker `src/render/mappaParalume.worker.ts` attraverso `clienteMappaParalume.ts`: un calcolo alla volta, le richieste intermedie finiscono `superata`, la mappa torna trasferendo il buffer. Mentre il worker lavora resta la mappa precedente; la prima volta il motivo è `geometria`. Chi usa la mappa (gobo e lux) riceve lo stesso `MappaParalume` di prima. Il pannello dei risultati fa ancora `simulaParalume` nel thread principale (senza la cubemap).

**Tempi** (Node, cubemap 64 × 64 per faccia, compresi la conversione dei triangoli e `simulaParalume`; `tests/parete-fisica.test.ts`):

| Paralume (predefinito, qualità anteprima) | Triangoli | Cubemap |
| --- | --- | --- |
| Voronoi, 80 fori | 7 223 | 86 ms |
| Voronoi + rilievo (passo 2 mm) | 82 408 | 457 ms |

La pipeline della geometria con il Voronoi impiega circa 0,54 s in anteprima, costruzione della parete fisica compresa (misura in Node; non c'è una misura di confronto di prima).

Test (`tests/parete-fisica.test.ts`):

| Caso | Atteso |
| --- | --- |
| Cilindro con un rettangolo e un rombo (lati a metà delle celle e obliqui) | area aperta = area dei fori (6 cifre); foro sulla cucitura; aperta + piena = parete senza fori |
| Stesso cilindro | bocche = i due anelli estremi: i vertici dei pezzi combaciano |
| **Cubemap con fori noti**, parete quasi nera | ogni texel non a cavallo di un bordo è aperto esattamente se il suo raggio (calcolato a mano sul cilindro a 48 lati) passa da un foro o da una bocca; oltre il 90% dei texel controllati |
| Voronoi, griglia, esagoni dalla pipeline | area aperta = Σ area dei fori × raggio interno / raggio esterno, entro l'1% |
| Voronoi contro paralume pieno | più lumen in uscita (oltre il 5%) e più angolo solido aperto |
| Rilievo con un'immagine metà nera e metà bianca | spessori tra 1,6 e 3,6 mm, arrotondati a 0,01 mm, che cambiano lungo il giro |
| Crociera E27 con e senza aerazione | disco = area dell'anello; resta solo la bocca in alto; spessore 4 mm; senza aerazione aperto solo il foro del filetto; con il disco pieno esce meno luce |
| Cubemap nel worker | tempi sopra; il cliente tiene solo l'ultima richiesta |

## 11. Sole (compito 6.1a)

Codice: `src/physics/sole.ts`, `src/physics/ombraSole.ts`, trasmissione dei vetri in `src/physics/vetro.ts`; scena in `src/render/{useSole.ts, luceSole.ts, shaders/sole.glsl, clienteOmbraSole.ts, ombraSole.worker.ts}`. Test in `tests/sole.test.ts`.

### Dove è il sole

- **Posizione**: `suncalc` (MIT, già dipendenza) dà altezza (gradi, con la rifrazione dell'atmosfera) e azimut (gradi dal nord in senso orario) per un istante e una posizione (`posizioneSole`).
- **Ora**: la simulazione salva data e minuti dalla mezzanotte in ora locale; `istanteLocale` li legge nel **fuso orario del dispositivo**, perché il progetto non conosce il fuso del luogo (nessun database dei fusi). Per una stanza in un altro fuso l'ora è quella del dispositivo.
- **Direzione nella stanza** (`direzioneSoleStanza`): la parete frontale guarda fuori (−y) con l'azimut `orientamentoNordDeg`; un azimut più grande è più in senso orario visto dall'alto. Con a = orientamento − azimut e h l'altezza: d = (sin a · cos h, −cos a · cos h, sin h). Sul pavimento coincide con `direzioneAzimut` della bussola dello step 5 (test).

**Controllo** (sourceId `noaa-gml-posizione-sole`): a Roma (41°54′ N, 12°29′ E) il calcolatore solare della NOAA dà 71,54° il 21 giugno 2026 alle 13:11 (ora legale; mezzogiorno solare secondo `timeanddate-roma-mezzogiorno-solare`) e 24,69° il 21 dicembre 2026 alle 12:08. suncalc dà gli stessi valori entro 0,1° (azimut entro 0,5°).

### Quanta luce porta

- **Illuminamento normale con cielo sereno** (`illuminamentoSoleNormale`): E = E0 · e^(−K0·m), con E0 = 136 700 lx e K0 = 0,2302 (Nurick 2014, `nurick-2014-illuminamento-sereno`) e la massa d'aria m di Kasten e Young (1989), m = 1 / (cos z + 0,50572 · (96,07995° − z)^(−1,6364)) (`kasten-young-1989-massa-aria`). Allo zenit circa 108 000 lx. Con **cielo coperto** la luce diretta è zero (il sole non si vede); la luce del cielo è del compito 6.1b.
- **Vetri** (`trasmissioneVetro`): una lastra float chiara da 4 mm trasmette il 91% a incidenza normale (`glastroesch-eurofloat-dati`); tolte le due riflessioni di Fresnel (≈ 8,2%; la fonte dice 8%) resta l'assorbimento interno τ ≈ 0,991 per lastra. Per un vetro di k lastre all'angolo θ: T(θ) = (1 − R_pila(θ)) · τ^k, con R_pila la riflessione di Stokes della sezione 9. A incidenza normale: singolo 91%, doppio ≈ 83%, triplo ≈ 77% (calcolati); di sbieco meno, radente zero. Doppi e tripli sono lastre chiare uguali: **nessun dato di vetrocamera letto**, rivestimenti basso-emissivi non considerati.
- **Aperture** (`apertureSole` in src/render/ingressoStanza.ts): finestre con il loro vetro, porte aperte (vano libero, T = 1), porte chiuse con il vetro. Solo la parte non coperta dall'oscurante (`parteLiberaOscurante` in src/render/stanza.ts: la striscia tra i teli della tenda, la parte sotto la tapparella): **tende e tapparelle chiuse sono opache**, perché manca un dato con fonte sulla trasmissione dei tessuti. Le porte chiuse senza vetro sono parete. `passaggiSole` dà a ogni apertura la trasmissione all'angolo attuale, zero se il sole è dall'altra parte della parete.
- **Luce diretta in un punto** (`luxSoleDiretto`): dal punto si segue il raggio verso il sole fino al bordo della scatola; se esce da un'apertura, E = En · T · cos θ (θ tra raggio e normale della superficie), altrimenti zero (parete piena o soffitto). `lumenSoleEntranti` = Σ En · T · area · cos θ_apertura: il test controlla che i lux integrati sul pavimento diano questi lumen entro l'1%.

### Ombra del paralume

Il sole è una luce direzionale: per l'ombra del paralume non serve la cubemap (che guarda dal centro della lampadina) ma una **mappa ortogonale** (`mappaOmbraSole`). Si proietta la parete del paralume su un piano perpendicolare ai raggi che passa per il centro della lampadina, in un quadrato di semilato pari all'ingombro proiettato (+1%), con 128 × 128 texel. Ogni triangolo pieno si rasterizza sui texel che copre (regola dei lati, per non contare due volte i texel sui lati comuni) e moltiplica il texel per la trasmissione del primo passaggio T(θ) per banda (`bilancioParete`, sezione 3), con θ l'angolo tra i raggi e il triangolo: un raggio che attraversa due pareti prende T₁·T₂. Fori e bocche lasciano passare tutto. Le 8 bande diventano un filtro RGB con `filtroRgbMappa` (sezione 7) e uno spettro uniforme (illuminante «E»): il filtro dice solo come il paralume tinge la luce. La mappa si calcola nel Web Worker `ombraSole.worker.ts` (13 ms con 2 679 triangoli, nel browser) a ogni cambio della direzione del sole vista dal paralume o della parete; c'è anche a lampada spenta (`pareteLuce` in src/steps/risultatiProgetto.ts non chiede la lampadina).

### Nella scena

Nello step 6, in modalità «giorno», con latitudine e longitudine impostate e il sole sopra l'orizzonte (`useSoleStanza`):
- una **luce direzionale** dal sole verso il centro del pavimento, con intensità di visualizzazione 3 per 100 000 lx e la shadow map per arredi, base e stelo; la luce ambiente usa la tavolozza chiara (`ambienteScena`);
- lo **shader** `sole.glsl`, iniettato nei materiali della stanza (`MaterialeGobo`, insieme al gobo), moltiplica la luce direzionale per la trasmissione dell'apertura da cui il raggio punto → sole esce dalla stanza (al massimo 16 aperture) e, per i punti dietro la lampada rispetto al sole, per la mappa dell'ombra del paralume. Pareti e soffitto non entrano nella shadow map: quello che il sole raggiunge lo decide lo shader con le misure della stanza.

Verificato nel browser (Roma, frontale a sud, finestra 1,6 × 1,6 m a 0,6 m dal pavimento, doppio vetro): il 21 dicembre alle 12:08 la macchia di sole è larga quanto la finestra e va da circa 1,3 m dalla finestra fino alla parete di fondo, con l'ombra rossastra del paralume verso nord; il 21 giugno alle 13:11, con la tapparella a metà, è una striscia tra circa 0,2 e 0,47 m dalla finestra; con la frontale a nord non c'è sole.

**Limiti.**
- Dal compito 6.1b la luce diretta del sole è nei lux delle griglie e nelle interriflessioni: vedi la sezione 12.
- Arredi e lampada non fanno ombra in `luxSoleDiretto` (solo nella scena, con la shadow map).
- Il sole è un punto: niente penombra (il disco del sole è largo circa 0,5°).
- Ombra del paralume: si conta solo la luce rimasta nel raggio; quella che la parete diffonde dopo averla attraversata non si aggiunge. Il paralume stesso, nella scena, è illuminato dal sole anche quando è all'ombra delle pareti (il suo materiale non riceve lo shader del sole).
- Fuso orario del dispositivo, non del luogo; distanza Terra-Sole (±3,4%) non considerata; atmosfera limpida del modello di Nurick: in città l'illuminamento vero può essere più basso.

Test (`tests/sole.test.ts`):

| Caso | Atteso |
| --- | --- |
| Roma, 21 giugno e 21 dicembre 2026 a mezzogiorno solare | altezza 71,54° e 24,69° (NOAA) entro 0,1°, azimut entro 0,5° |
| Direzione | sole davanti alla frontale → −y; zenit → +z; sul pavimento uguale alla bussola dello step 5 |
| Massa d'aria e illuminamento | ≈ 1 allo zenit, ≈ 38 all'orizzonte; E0·e^(−K0·m); zero di notte e con cielo coperto |
| Vetri | singolo = 91% a incidenza normale; doppio < singolo, triplo < doppio; meno di sbieco, zero radente |
| Finestra in una stanza | macchia solo dove il raggio esce dalla finestra; parete dall'altra parte del sole: niente; lux integrati = lumen entrati entro l'1% |
| Aperture dal progetto | parte libera + oscurante = apertura; coordinate assolute; porte e oscuranti chiusi |
| Ombra | cubo con sole dall'alto: T(0)² dentro l'impronta, 1 fuori; lastra di sbieco: T(40°); fori: nessuna ombra; rotazione della lampada |
| Shader | iniezione nel ciclo delle luci direzionali; uniformi solo per le aperture al sole |

## 12. Cielo e fattore di luce diurna (compito 6.1b)

Codice: `src/physics/cielo.ts` (modelli di cielo), luce del giorno in `src/physics/illuminamento.ts` (stesso calcolo dei lux della sezione 8), statistiche in `src/physics/riepilogoLux.ts`; dal progetto all'ingresso `ingressoGiorno` e `cieloAdesso` in `src/render/ingressoStanza.ts`. Tutto gira nel Web Worker dei lux (`illuminamento.worker.ts`). Test in `tests/cielo.test.ts` e `tests/giorno.test.ts`.

### Come è luminoso il cielo

Distribuzioni di luminanza CIE come le scrive l'EnergyPlus Engineering Reference (`energyplus-engref-cielo-cie`), con φ l'altezza di un punto del cielo sull'orizzonte:

- **Coperto** (Moon e Spencer 1942): L = Lz · (1 + 2 sin φ) / 3. Lo zenit è tre volte più luminoso dell'orizzonte; non dipende dal sole.
- **Sereno** (Kittler 1965, CIE 1973): L = Lz · (0,91 + 10 e^(−3γ) + 0,45 cos²γ) · (1 − e^(−0,32 / sin φ)) / [0,27385 · (0,91 + 10 e^(−3(π/2 − φs)) + 0,45 sin²φs)], con γ l'angolo tra il punto del cielo e il sole e φs l'altezza del sole. Vale Lz allo zenit; la zona attorno al sole è la più luminosa.
- **Terreno nero**: sotto l'orizzonte L = 0. La luce riflessa dal suolo (e da edifici di fronte) non entra.

**Valori assoluti**: luminanza allo zenit Lz di Radiance gensky (`radiance-gensky-luminanza-zenit`), in kcd/m²: coperto 8,6 · sin γs + 0,123; sereno (1,376 · T − 1,81) · tan γs + 0,38 con torbidità T = 2,45. Zero con il sole sotto l'orizzonte (il crepuscolo non è modellato). L'unità kcd/m² è dedotta dal codice (il file non la scrive); con il sole allo zenit il coperto dà circa 21 300 lx sul piano orizzontale.

**Illuminamento orizzontale esterno del cielo** E_h = ∫ L · sin φ · cos φ dφ dθ sull'emisfero (`illuminamentoOrizzontaleRelativo` dà E_h/Lz): per il coperto esattamente 7π/9 (≈ 2,443); per il sereno si integra numericamente (90 × 180 punti medi).

**Controlli** (indipendenti dalla fonte delle formule): 7π/9 coincide con il fattore 0,777778 · π di Radiance; per il sereno l'integrale numerico coincide entro il 3% con il polinomio `normsc`/F2 di Radiance tra 10° e 75° di altezza del sole; il denominatore del sereno coincide con F2 di Radiance.

### Luce del giorno nella stanza

Le aperture sono quelle del sole (sezione 11, `apertureSole`): la parte non coperta da tenda o tapparella, con il loro vetro (`trasmissioneVetro` all'angolo del raggio). Il calcolo dei lux (sezione 8) ha tre sorgenti che rimbalzano separatamente sugli stessi fattori di vista: la lampada, la luce del giorno adesso (cielo scelto + sole) e un cielo coperto con Lz = 1 per il fattore di luce diurna.

- **Sulle celle della radiosity**: ogni apertura si divide in pezzi (al massimo 0,1 m di lato, al massimo 16 × 16); da ogni pezzo partono verso l'interno i 1024 raggi dell'emisfero pesati con cos θ, ognuno con flusso A · π · L(o) · T(θ) / N, dove o è la direzione opposta al raggio (verso il cielo). Il sole entra lungo i suoi raggi, 4 × 4 per pezzo, con flusso En · T · cos θ · A (come `lumenSoleEntranti`). Il flusso del giorno è conservato: entrati = assorbiti + usciti.
- **Nei punti delle griglie**: diretto del cielo = Σ L(w) · T(θa) · cos θr · A · cos θa / d² sui pezzi delle aperture (w dal punto al pezzo, θa l'angolo sull'apertura, θr sul punto ricevente); un pezzo più vicino di 3 lati si divide ancora in 4 × 4. Diretto del sole = `luxSoleDiretto`. Più la luce riflessa, come per la lampada.
- **Somma**: `lux` = lampada (diretta + riflessa) + giorno; `luxGiorno` è la sola parte del giorno; `luxDiretti` resta la diretta della lampada. Il bilancio (`bilancio`, lumen persi dalle aperture) resta solo della lampada; quello del giorno è in `giorno`.
- **Lampada spenta di giorno**: il calcolo si fa lo stesso, senza lampada (`sorgente: null`).

### Fattore di luce diurna

FLD = 100 · E / E_h, con E l'illuminamento interno e E_h quello di un piano orizzontale esterno libero, **sempre con il cielo coperto CIE** (definizione): con Lz = 1 è 100 · E / (7π/9). Non dipende da luogo, data, ora né dal cielo scelto: c'è anche senza latitudine e longitudine. Si calcola su pavimento, piano di lavoro e pareti (`fattoreLuceDiurna` di ogni griglia, in %).

Controllo nel browser (stanza 4 × 4 × 2,7 m, pareti e soffitto 0,8, pavimento 0,35, finestra 1,6 × 1,6 m a 0,6 m con doppio vetro): FLD sul piano di lavoro medio 4,9%, minimo 1,3%; Roma il 21 dicembre alle 12:08 con cielo coperto fuori ci sono 9 080 lx; con cielo sereno 7 460 lx dal cielo più 33 000 lx dal sole sul piano orizzontale.

### Tempi

Nel worker la luce del giorno porta il calcolo da circa 0,2 a circa 0,5–0,7 s (stanza 4 × 4 m, una finestra, griglie da 0,1 m), perché il diretto del cielo si somma su tutti i pezzi per ogni punto.

### Limiti

- Terreno nero e niente ostacoli fuori (edifici, alberi): il fattore di luce diurna è la componente del cielo più quella riflessa dentro.
- Tende e tapparelle chiuse sono opache; i vetri sono lastre chiare (sezione 11). Gli infissi non sono considerati: l'apertura è tutta vetro.
- Arredi e lampada non fanno ombra né riflettono (come la sezione 8).
- Solo due cieli (sereno e coperto, i tipi «classici»), nessun cielo intermedio; le luminanze assolute di Radiance non dicono per quale clima valgono.
- Fuso orario del dispositivo (sezione 11).

Test (`tests/cielo.test.ts`, `tests/giorno.test.ts`):

| Caso | Atteso |
| --- | --- |
| Coperto | zenit 1, orizzonte 1/3; E_h/Lz = 7π/9 = 0,777778·π (Radiance) |
| Sereno | 1 allo zenit per ogni altezza del sole; più luminoso verso il sole; E_h/Lz entro il 3% del polinomio di Radiance |
| Luminanza allo zenit | formule di Radiance; zero sotto l'orizzonte |
| Superficie verticale libera, coperto | FLD = 2/3·(π/4 + 2/3)/(7π/9) ≈ 39,6% (integrale analitico) |
| Finestrella 0,1 × 0,1 m, stanza nera | FLD sul pavimento = L·T·cos θr·A·cos θa / d² / (7π/9) entro l'1%, senza vetro e con doppio vetro |
| Stanza nera | lux del giorno integrati su pavimento e pareti = lumen entrati, cielo (coperto) e cielo + sole (sereno), entro il 3% |
| Interriflessioni | luce del giorno entrata = assorbita + uscita |
| Linearità | lux con lampada e giorno = lux della sola lampada + lux del solo giorno |
| FLD | uguale con o senza `adesso`, con qualsiasi cielo; zero con l'oscurante chiuso |
| Dal progetto | notte → nessuna luce del giorno; senza luogo solo FLD; alba e tramonto a Roma il 21 dicembre attorno al mezzogiorno solare delle 12:08; sole sulla lampada solo con la finestra verso il sole |

## 13. Export IES ed EULUMDAT (compito 7.2)

La luce calcolata della lampada si scrive come file fotometrico, da usare in DIALux evo o Blender. Codice in `src/export/fotometria.ts` (griglia comune), `ies.ts` (LM-63-2002) e `ldt.ts` (EULUMDAT); test in `tests/export-ies.test.ts`.

**Da dove viene la luce.** Dalla cubemap del gobo (sezione 7, `MappaParalume` del worker): l'intensità nella direzione d è I(d) = Φ / 4π · Σ quota_b · G_b(d), come per la stanza (sezione 8). Contiene già fascio della lampadina, fori, parete, materiale e rimbalzi. La cubemap si legge con **interpolazione bilineare** (come la GPU con il filtro lineare; oltre il bordo di una faccia il texel vicino è quello della faccia accanto): con la lettura al texel più vicino un fascio da 120° sbaglierebbe fino al 4% per grado. Il flusso «originale» è la somma dei texel pesati con l'angolo solido esatto (`flussoLampadaLm`).

**Griglia.** Assi come nell'import (sezione 1): γ = 0° verso il basso, C0 verso +x, C90 verso +y. Angoli γ da 0° a 180° ogni 1°, piani C ogni 5°. La simmetria si riconosce confrontando i piani (uguali se ogni intensità differisce al massimo dell'1% più un millesimo del massimo) e i piani simmetrici si scrivono come media:

- tutti uguali → **rotazionale**, un piano;
- speculare rispetto a C0–C180 e C90–C270 → **quadranti**, piani 0–90°;
- speculare rispetto a C0–C180 → piani 0–180°;
- altrimenti **nessuna**: piani 0–360° nel file IES (360° = 0°), 0–355° nell'LDT.

La simmetria solo rispetto a C90–C270 non si usa: IESLoader di three.js la legge male (estrapola sotto 90°), quindi quella lampada si scrive completa. Una cubemap rispetta esattamente le simmetrie speculari rispetto a x e y, ma non quella rotazionale: un paralume tondo con bordi netti risulta di solito «quadranti».

**IES (LM-63-2002).** Parole chiave `[TEST]`, `[TESTLAB]`, `[ISSUEDATE]` (AAAA-MM-GG), `[MANUFAC] Lampalux`, `[LUMCAT]` e `[LUMINAIRE]` (nome del progetto), `[LAMP]`, `[OTHER] Simulazione Lampalux, non misurata`; `TILT=NONE`. Fotometria relativa: una lampada con i lumen della lampadina, moltiplicatore delle candele 1, quindi le intensità sono le candele vere e il flusso che ne risulta è quello che esce dal paralume (il rendimento del paralume è il loro rapporto). Tipo C, unità metri, larghezza, lunghezza e altezza = ingombro del paralume lungo x, y e z. Testo solo ASCII (accenti tolti, altri caratteri «?»), righe di 10 numeri, ogni blocco su righe sue (IESLoader lo richiede), a capo CRLF.

**EULUMDAT.** Stessa griglia; intensità in cd per 1000 lm della lampadina; Isym dalla simmetria (Mc = 1 se rotazionale); misure in mm; DFF (riga 22) dalla griglia fino a γ = 90°; LORL (riga 23) = flusso uscito / flusso della lampadina; rapporti diretti per gli indici del locale a 0 (Lampalux non li calcola); temperatura di colore e CRI «-».

**Precisione (test).** Rilettura con `src/import/ies.ts`, `src/import/ldt.ts` e IESLoader (che eleva al quadrato e normalizza: si confronta la radice per il massimo; riempie solo i piani memorizzati). Flusso entro l'1% di quello della cubemap; intensità a ogni nodo della griglia entro il 2% (minimo un millesimo del massimo). Senza parete il file è la distribuzione della lampadina Φ · D(d).

## 14. Rendering realistico (compito 7.3)

La modalità «Realistica» dell'anteprima della stanza usa three-gpu-pathtracer 0.0.27 (`src/render/realistica/PathTracerStanza.tsx`, caricato solo quando serve). È un'**immagine**, non un calcolo: i numeri restano quelli delle sezioni 7–12 (lux, FLD). Funzioni pure in `src/render/realistica/scenaRealistica.ts`, test in `tests/realistica.test.ts`.

**Unità.** La scena del path tracer è in unità fotometriche, coerenti tra loro: lampadina in candele, sole in lux, cielo in cd/m². Una superficie lambertiana di riflettanza ρ illuminata da E lux ha luminanza ρE/π, come nel calcolo dei lux.

**Geometria.** Le stesse mesh dell'anteprima veloce, copiate con la loro posizione: paralume con i **fori veri** (la geometria del worker), supporto, stanza con i buchi di finestre e porte, mobili. Non entrano le luci finte della vista veloce, la heatmap e gli altri aiuti (materiali `MeshBasicMaterial`). Le pareti restano visibili da un lato solo: da fuori si guarda dentro come nella vista veloce, e da dentro la luce del cielo entra solo dalle aperture.

**Lampadina.** Un faretto (`PhysicalSpotLight`) al centro della lampadina, con un **raggio** (sorgente estesa, ombre morbide: un quarto del diametro della lampadina, tra 5 e 30 mm) e un **profilo d'intensità** su tutta la sfera (`iesMap`, 180 valori da 0° a 180° dall'asse): `profiloIntensita` lo ricava da `distribuzioneLampadina` (fascio dichiarato o file IES/LDT dell'utente, mediato sull'azimut), intensità = massimo (cd/lm) × lumen stimati. Colore: la tinta di `luceScena`, divisa per la sua luminanza (così l'intensità resta in candele). Il vetro della lampadina è un oggetto emissivo che **non fa ombra**, con una luminanza di 20 volte quella tipica della stanza: serve a vederlo bianco, non a illuminare (la luminanza fisica darebbe puntini luminosi sparsi). È una piccola luce in più non contata.

**Paralume.** Materiale fisico (`MeshPhysicalMaterial`) ruvido (`roughness` 1: la luce che passa si diffonde), sottile, che lascia passare la luce con la tinta del filamento. `materialeParalume` parte dalla stessa fisica dei risultati: bilancio della parete per luce diffusa (`bilancioPareteDiffusa`, sezione 4) per ogni banda, con lo spessore della parete (in vase mode la larghezza della linea). Dalla trasmittanza per banda (luce bianca a spettro piatto):

- **colore** = RGB lineare della luce trasmessa, diviso canale per canale per quello del bianco e riportato al canale più forte = 1;
- **trasmissione** t del path tracer: un raggio d'ombra che attraversa la parete passa ogni faccia con probabilità t e, entrando, prende il colore mescolato 1 − t + t·colore; con due facce la trasmittanza è t²·(1 − t + t·Y), con Y la luminanza del colore. Si sceglie t (bisezione) perché questa sia la **trasmittanza visiva fisica**.

Approssimazioni: la riflessione della parete (1 − t, con la stessa tinta) non è calibrata sulla riflettanza fisica; il rilievo (litofania) si disegna con il suo spessore geometrico ma il materiale usa lo spessore nominale; senza TD il paralume è opaco (come nei risultati, dove la luce non si calcola). Con più zone colore il colore e la trasmissione sono due texture lungo l'altezza.

**Vetri.** Trasmissione 1, liscia, con il colore grigio della trasmissione normale del vetro (`trasmissioneVetro`, sezione 11). Tende e tapparelle sono opache.

**Sole e cielo (giorno, step 6).** Sole: luce direzionale con l'illuminamento normale della sezione 11 (lux). Cielo: mappa d'ambiente equirettangolare 256 × 128 con la luminanza CIE della sezione 12 (`luminanzaRelativaCielo` × `luminanzaZenitCdM2`), scritta in kcd/m² e moltiplicata per 1000 (la texture è a mezza precisione). Il terreno è nero, come nel calcolo. Di notte (o nello step 5) nessuna luce d'ambiente e fondo scuro.

**Esposizione.** Automatica: la luminanza tipica delle superfici con la formula della sfera integratrice, E = Φ / (A·(1 − ρ̄)), L = ρ̄·E/π, con Φ = lumen della lampadina più, di giorno, i lumen entrati dalle aperture (`risultato.giorno.lumenEntrati` del calcolo dei lux, se c'è), A l'area interna della stanza e ρ̄ la riflettanza media pesata con le aree (limitata tra 0,05 e 0,95). `toneMappingExposure` = 0,5 / L (scelta visiva, curva ACES di three.js). Di notte con la lampada spenta l'immagine è nera e il riquadro lo dice.

**Campioni e risoluzione.** Un campione per fotogramma (a pezzi, tile 2 × 2 sopra 1,5 Mpx e 3 × 3 sopra 4 Mpx); il calcolo si ferma all'obiettivo scelto (100–2000). L'immagine si calcola alla risoluzione scelta (lato lungo 1920, 2560 o 3840 px con le proporzioni della tela, 4K solo su desktop) e si mostra ridotta nella tela.

## 15. Luce e ritmo circadiano (compito 8.4)

Codice: `src/physics/melanopico.ts`, griglie degli occhi in `src/physics/illuminamento.ts`, soglie e altezze in `src/data/presets/circadiano.json`, pannello `src/steps/PannelloCircadiano.tsx`. È un'indicazione, non un consiglio medico.

### Grandezze (CIE S 026:2018)
- **Funzione di azione melanopica** s_mel(λ): tabella ufficiale CIE (`src/physics/data/cie-s026-melanopica.json`, sourceId `cie-s026-alpha-opic-dataset`), righe a 5 nm dal file a 1 nm, senza interpolare.
- **Rapporto melanopico** (melanopic DER): DER = (∫ S s_mel / ∫ S V) / (∫ D65 s_mel / ∫ D65 V), con D65 della tabella CIE (`cie-d65.json`, sourceId `cie-d65-dataset`). D65 vale 1 per definizione; la scala dello spettro si semplifica. Lo stesso V(λ) analitico (sezione «Occhio e colore») sta sopra e sotto, così il suo piccolo errore si compensa e non servono le costanti 683 lm/W e K_mel,v^D65.
- **Melanopic EDI** = illuminamento verticale all'occhio × DER.
- Spettro usato: quello uscito dal paralume, `RisultatoParalume.spettroUscita` = spettro della lampadina × fattore di uscita per banda (lo stesso del colore della luce in uscita).

### Dove si guarda
- Quote degli occhi: seduti 1,2 m (Brown et al. 2022), in piedi 1,6 m (quota alta dell'illuminamento cilindrico della EN 12464-1:2021, da un riassunto di Sonel: fonte debole, vedi sources.json).
- Griglia orizzontale a passo 0,25 m su tutta la stanza, punti dentro l'ingombro della lampada esclusi. In ogni punto si calcola l'illuminamento su un piano verticale (stessa funzione `valuta` delle griglie: diretta, riflessa, cielo, sole) guardando in orizzontale in 5 direzioni (i 4 lati della stanza e la lampada) e si tiene la più luminosa: è il caso più stimolante.
- Il pannello mostra media e massimo della griglia; il giudizio usa la media da seduti.

### Soglie (Brown et al. 2022, sourceId `brown-2022-raccomandazioni-melanopiche`)
Melanopic EDI all'occhio sul piano verticale: sera (da almeno 3 ore prima di dormire) al massimo 10 lx → «adatta alla sera», sopra → «stimolante»; giorno almeno 250 lx; dove si dorme al massimo 1 lx.

### Controllo
Corpo nero a 3500 K: DER 0,623 contro 0,62 di Esposito e Houser 2022 (sourceId `esposito-houser-2022-cct-melanopica`); 300 lx → 187 lx (fonte: 186). Il DER del corpo nero cresce con la CCT: 0,46 a 2700 K, 0,99 a 6500 K.

### Limiti
- Un solo spettro per tutta la luce della lampada: la luce dai fori (spettro della lampadina) e quella attraverso la parete (filtrata) arrivano all'occhio con spettri diversi a seconda della direzione; si usa la media.
- Pareti, soffitto e pavimento grigi: la luce riflessa non cambia colore.
- Luce del giorno contata come D65 (DER 1), anche dietro i vetri.
- Niente persone né arredi; direzione di sguardo sempre orizzontale.

## 16. Ricrea l'ombra (compiti 8.5a e 8.5b)

L'utente sceglie un'immagine e dove vederla su una parete della stanza (parete, centro, larghezza); Lampalux calcola i fori perché l'ombra della lampadina somigli all'immagine. Codice: `src/geometry/ombraInversa.ts` (funzioni pure), calcolo nel worker della geometria (lavoro `ombra`, `ClienteGeometria.ricreaOmbra`, canale `ombra`). Test in `tests/ombra-inversa.test.ts`.

**Il risultato è una maschera**, non una geometria nuova: un'immagine in scala di grigi (1 = foro, 0 = parete piena) nello spazio del paralume sviluppato, con le stesse coordinate dell'immagine del pattern «immagine» (colonna = u lungo il giro, con la misura dell'indice dei punti dell'anello; riga 0 = bordo alto della fascia tra i margini del pattern). Il worker la codifica in PNG e diventa `pattern.immagineDataUrl`: geometria, stampabilità, gobo (sezione 7) e lux (sezione 8) restano quelli di sempre. Il pattern «immagine» la disegna con il suo retino di fori a goccia a nido d'ape: foro intero dove la maschera è 1, nessun foro dove è 0 (con densità 1 e una ripetizione).

### Metodo
1. **Superficie media** (`superficieMedia`, `puntoSuperficie`): la pipeline della geometria (profilo, sezione, modificatori, spessore) alla qualità di stampa; il punto è la media tra superficie esterna e interna (`puntoSullaGriglia` di src/geometry/superficie.ts, la stessa interpolazione dei fori). In vase mode la superficie esterna.
2. **Proiezione inversa** (`proiettaSullaParete`): per ogni cella della maschera (4 pixel per mm sul giro più largo, al massimo 2048 per lato) il raggio parte dal centro della lampadina (sull'asse, a metà altezza, come la luce della scena e `centroLampadaM`), passa per il punto della superficie media, ruota con la lampada (antiorario visto dall'alto, come illuminamento.ts) e incontra il piano della parete. Se il punto cade fuori dalla parete il raggio esce da pavimento, soffitto o un'altra parete (la stanza è una scatola convessa e la lampadina sta dentro): cella piena. Dentro il rettangolo dell'immagine si legge il grigio (bilineare; l'immagine è vista dall'interno della stanza, riga 0 in alto); fuori, cella piena.
3. **Penombra**: la lampadina non è un punto. Un bordo di foro a distanza Lp dalla lampadina proietta sulla parete, a distanza Lw lungo lo stesso raggio, una sfumatura larga d · (Lw − Lp) / Lp (triangoli simili; d = `sizeMm.d` della lampadina). Si usa la mediana sui raggi che arrivano nell'immagine e si sfoca l'immagine di quella misura prima di campionarla (tre medie mobili per direzione, con la varianza di una rampa larga quanto la penombra; fuori dall'immagine buio). Se la sfocatura cambia, dopo la soglia, più del 10% della parte chiara (`SOGLIA_DETTAGLI_PERSI`, scelta di progetto) si avvisa (`ombra_penombra`). Senza diametro nel database non si sfoca e si avvisa (`ombra_lampadina_sconosciuta`).
4. **Stampabilità** (misure in mm veri: lungo il giro un pixel vale perimetro(h)/larghezza, che cambia con il profilo; la cucitura u = 0/1 è continua; sopra e sotto ci sono i margini pieni del pattern, che fanno da «quota minima di parete piena»):
   - soglia (`ombra.soglia`): chiaro = foro;
   - costole più sottili di `costolaMinimaMm` (almeno 2 linee): le parti di parete che un'apertura morfologica con un disco di quel diametro toglierebbe si dilatano di mezza costola;
   - fori più stretti di `FORO_MINIMO_MM` (3 linee) tolti con un'apertura dei fori;
   - **isole** (componenti di parete piena, 4 vicini, non collegate ai margini): quelle più piccole di un foro minimo (`AREA_ISOLA_MINIMA_MM2`) diventano foro; le altre si collegano con **ponti** larghi `larghezzaPontiMm`. Distanze in mm dalla parete attraverso i fori con Dijkstra (8 vicini) partendo da tutte le componenti insieme; tra due componenti il collegamento più corto passa per la coppia di pixel vicini con etichette diverse e somma delle distanze minima; un albero minimo (Kruskal) sceglie un ponte per isola con la lunghezza totale più piccola. Poi un'altra apertura dei fori toglie i ritagli. Avviso `ombra_ponti` con il numero (`numeroPonti`); con `ponti: false` si conta e si avvisa soltanto (`ombra_isole`).
5. **Contrasto atteso** (`trasmissioneParete`, `contrastoAtteso`): la parete piena lascia passare T = Σ q_b · T_b della luce, con T_b dal bilancio della parete a incidenza normale (`bilancioParete`, sezione 3, sola lettura) e q_b le quote dei lumen per banda. Contrasto foro/parete = 1/T; sotto `SOGLIA_CONTRASTO` = 3 (scelta di progetto: sotto 3:1 il disegno sulla parete si legge poco, e i rimbalzi lo abbassano ancora) si consiglia un filamento più scuro o più pareti. Dopo il calcolo del gobo, `contrastoSimulato` misura il rapporto sull'ombra simulata, rimbalzi compresi.
6. **Confronto** (`ombraSimulata`, `confrontaOmbra`): l'ombra simulata è la cubemap del gobo letta nella direzione lampadina → punto del rettangolo (senza la rotazione della lampada), con le bande pesate dalle quote dei lumen: intensità rispetto alla lampadina nuda, senza l'inverso del quadrato e l'inclinazione, così conta solo il disegno. Bersaglio e ombra si riducono a 32 × 32 (media di 4 × 4 letture per cella) e si confrontano con la correlazione di Pearson (media 0, varianza 1); sotto zero vale 0. È una percentuale indicativa.

**Tempi** (paralume predefinito, maschera 2011 × 760): circa 0,5 s nel worker del browser, PNG di circa 44 kB per un cerchio.

### Limiti
- **Retino**: il pattern «immagine» mette un foro solo al centro di ogni cella (passo `passoMm`, 6 mm predefiniti): l'ombra è fatta di punti di luce, con una risoluzione di una cella; contorni e ponti più fini della cella non si vedono. Il worker della geometria riduce l'immagine del pattern a 512 px (src/geometry/decodificaImmagine.ts), più che sufficienti per il retino. Per questo, con il retino, le isole della maschera non cadrebbero davvero: i ponti servono alla maschera come disegno di uno stencil e restano utili se un giorno la maschera si ritaglierà in modo continuo.
- **Cubemap del gobo a 64 texel per faccia** (circa 1,4°): fori più piccoli di un texel vengono campionati a caso. Nel test di andata e ritorno con il cerchio la somiglianza è circa 0,70 con il passo di 6 mm e scende a circa 0,45 con 3 mm (0,75 con una cubemap a 128).
- **Penombra con il diametro del vetro**: per le lampadine a filamento la parte che emette è più piccola del vetro, quindi la penombra stimata è prudente. La sfumatura vera di una sorgente tonda non è una media mobile (forma un po' diversa, stessa larghezza).
- **Parete più lontana**: la penombra cresce con la distanza della parete quanto l'immagine proiettata, quindi allontanare la parete **non** rende l'ombra più nitida; aiutano una lampadina più piccola (G9, filamento), un paralume più largo (bordo dei fori più lontano dalla lampadina) o un'immagine con meno dettagli.
- Il raggio parte dal centro della lampadina e attraversa la parete una volta sola: per forme con sbalzi o rientranze profonde una parte del paralume può nascondere l'altra, e lì il foro calcolato non fa luce.
- Il gobo manda la luce trasmessa dalla parete nella direzione lampadina → punto (sezione 7): l'ombra simulata è più netta del vero; le riflessioni della stanza (sezione 8) schiariscono le parti in ombra e non sono nel confronto.

Test (`tests/ombra-inversa.test.ts`):

| Caso | Atteso |
| --- | --- |
| Punto noto | u = 0,25 a metà altezza → (2 m; 1,2 m) sulla parete posteriore a 2 m; 10 mm più in alto → 10 · 2000 / 79,2 mm più in alto; lato opposto sulla parete frontale; raggio verso il pavimento nullo; rotazione di 90° |
| Striscia verticale larga 0,4 m | fori solo per \|u − 0,25\| ≤ atan(0,1)/2π (più un pixel) e alla quota prevista; larghezza alla quota della lampadina 2 · atan(0,1) del giro entro 2 pixel |
| Immagine nera, nessuna immagine, rettangolo fuori dalla parete | nessun foro e avvisi |
| Rumore | l'apertura con il foro minimo non toglie niente; quella della parete con la costola minima (meno mezzo pixel) toglie meno dello 0,2% |
| Anello chiaro | 1 isola senza ponti, 1 ponte e nessuna isola dopo; sul solido della pipeline `isoleSospese` = 0 |
| Penombra | d · (Lw − Lp)/Lp; strisce da 5 cm con 60 mm → avviso; cerchio grande con 3 mm → nessun avviso |
| Contrasto | T = 0,96² · e^(−αd) con n = 1,5; parete chiara → basso, scura → no |
| Andata e ritorno | cerchio → maschera → pipeline → cubemap a 64 → somiglianza > 0,6 (misurata 0,70), un cerchio spostato almeno 0,3 meno, contrasto simulato > 5 |
| Schema | migrazione 5 → 6 con `ombra: null` |
| Oltre il bordo (8.5b) | parete a 0,3 m: immagine 0,6 m centrata a 1,8 m → avviso; 0,4 m centrata a 1,2 m → nessuno |

### Interfaccia (compito 8.5b)
Codice: `src/steps/PannelloOmbra.tsx`, `src/steps/VistaParete.tsx`, funzioni pure in `src/steps/ombraProgetto.ts` (test in `tests/ombra-progetto.test.ts`), ricalcolo in `src/app/useRicalcoloOmbra.ts`.

- **Immagine oltre il bordo** (`oltreIlBordo`, avviso `ombra_oltre_bordo`, aggiunto in 8.5b): i bordi alto e basso del paralume (superficie media a h = 1 e h = 0, 128 punti) si proiettano sulla parete; se dentro la larghezza dell'immagine il bordo alto cade sotto il lato alto dell'immagine (o il bordo basso sopra il lato basso), quella parte riceve la luce che esce dall'apertura e nessun foro ci disegna. Trovato nella verifica: con una lampada da tavolo appoggiata sul pavimento e l'immagine alzata, la somiglianza scendeva dal 54% al 7% senza nessun avviso.
- **Parete troppo vicina** (scelta di progetto, `ANGOLO_MASSIMO_DEG` = 45°): un angolo dell'immagine è visto dalla lampadina a più di 45° dalla perpendicolare alla parete. La luce diretta su una parete cala come cos³ θ (cos θ per l'inclinazione, cos² θ per la distanza): a 45° è circa un terzo di quella davanti alla lampada, e il disegno ai bordi esce scuro e stirato.
- **Parete troppo lontana** (scelta di progetto, `FORI_MINIMI_IN_LARGHEZZA` = 12): fori del retino lungo la larghezza dell'immagine = larghezza · Lp / Lw / passo (distanze mediane del worker). Sotto 12 il disegno diventa una griglia di pochi punti (la somiglianza si misura su 32 × 32). Non è la penombra: quella ha il suo avviso.
- **Vista notturna della parete** (`vistaNotturnaParete`): l'intera parete vista di fronte, con `ombraSimulata` su tutta la parete moltiplicata per cos θ / d² (luce diretta della lampadina, come la scena), normalizzata al massimo e con gamma 1/2,2. Senza rimbalzi e senza le altre luci: serve a vedere dove cade il disegno, non i lux.
- **Somiglianza**: `confrontaOmbra(bersaglio, ombraSimulata(…, 64, 64 · altezza/larghezza))` con la cubemap già calcolata per l'anteprima (`useMappaParalume`), in percentuale.
- **Contrasto atteso**: `contrastoAtteso(trasmissioneParete(materiale principale, spessore, quote dei lumen))`; sotto 3:1 avviso con il consiglio (filamento più scuro o parete più spessa).
- **Quando si ricalcola**: alla fine del gesto (`src/app/fineGesto.ts`: 400 ms di quiete e, se un puntatore è ancora premuto, al rilascio). L'ingresso del worker non contiene la maschera già scritta (`ingressoOmbra`), e un'impronta dell'ingresso (solo in memoria) evita di ricalcolare la stessa cosa; la maschera si scrive nel progetto solo se è diversa, quindi riaprire un progetto non lo segna come modificato.

Prova nel browser (foglia chiara su fondo nero 400 × 400, paralume cilindrico Ø 240 × 200 mm, PLA bianco 4 mm, alogena G9, lampada a terra a 1,2 m dalla parete di fondo, immagine larga 1 m centrata a 0,6 m): maschera a lente di circa 45 × 50 mm, ombra simulata come gruppo di punti di luce a forma di foglia (punte in alto e in basso), somiglianza 54%; la nervatura scura sparisce nella penombra di 131 mm (avviso, 10% della parte chiara cambiata).

## 17. Kit LED piatto: sorgente piatta (compito 9.1c)

Il kit LED circolare (attacco `MODULO_LED`, schema in docs/database.md) è un disco che emette da **una faccia sola**; dietro ci sono circuito, magneti e driver. Codice: `distribuzioneLambertiana` (src/physics/distribuzione.ts), `distribuzioneLampadina` e `sorgentePiatta` (src/steps/risultatiProgetto.ts), `sorgenteModulo` e `quotaSorgenteMm` (src/geometry/attacco.ts), `temperaturaModuloStimata` (src/physics/termico.ts). Test in `tests/modulo-luce.test.ts`.

**Distribuzione.** Legge del coseno attorno alla normale della faccia, I(θ) ∝ cos θ, **tagliata** a metà dell'angolo del fascio dichiarato (`beamAngleDeg`, 160° per i LEDVANCE MAG LED RING P: taglio a 80°) e nulla dietro la faccia. Normalizzazione: ∫ cos θ dΩ sul cono di semiampiezza θc = π sin² θc. Senza fascio dichiarato, o con 180° e più, tutto l'emisfero anteriore. L'angolo della scheda è letto come ampiezza totale della luce emessa (taglio), non come ampiezza a metà intensità: una sorgente lambertiana ha già metà intensità a 60°, quindi una lettura «a metà intensità» non avrebbe senso per un fascio oltre 120°. Se l'utente ha importato un file IES/LDT per il kit si usa quello (misurato con la faccia verso il basso, γ = 0° verso −z), capovolto (z → −z) se la faccia guarda in alto.

**Verso della faccia.** `versoLuce(attacco)` (src/geometry/attaccoModulo.ts): quello scelto per l'inserto (`attacco.luce`) o, se non è scelto, verso l'interno del paralume (in alto con l'attacco in basso e viceversa).

**Posizione.** La luce parte dal **centro della faccia che emette**, sull'asse, alla quota calcolata con le stesse misure della geometria: fondo dell'inserto (`quotaInserto`: appoggiato all'anello dal lato interno) + piastra + spessore del disco, oppure, con la luce verso il basso, l'inserto capovolto (`quotaFacciaDisco`). Non è più la metà altezza del paralume: la usano il bilancio del paralume e la cubemap del gobo (`ingressoLuce`), la luce della scena e il rendering realistico (`MisureLampada.centroLuce`), i lux della stanza (`preparaLux`, `ProgettoLux.quotaSorgenteMm`), il sole (`useUniformiSole`) e «ricrea l'ombra» (`scenaOmbra`). Con un attacco diverso da `MODULO_LED` (kit montato in un modo che Lampalux non disegna) la sorgente resta a metà altezza, ma emette comunque da una faccia sola.

**Sorgente estesa.** Il diametro della sorgente è quello del disco (`modulo.discoMm.d`), non del vetro di una lampadina:
- «Ricrea l'ombra» (sezione 16): la penombra d · (Lw − Lp)/Lp usa il diametro del disco, quindi è più larga che con una E27 (125 mm contro 60 mm: circa il doppio). Il disco è contato come se fosse visto di fronte da ogni foro (prudente: visto di sbieco appare più stretto).
- **Gobo della stanza (sezione 7): resta a sorgente puntiforme.** Le ombre dei fori proiettate dalla scena sono più nette di quelle vere, molto più che con una lampadina. All'utente lo dice il pannello dei risultati dello step 6 (voce «Semplificazioni del calcolo», `passoSimulazione.risultati.luce.limiti.modulo`).
- Luminanza: la fisica non usa il diametro della lampadina per la luminanza (quella calcolata è del paralume, sezione 6), quindi non cambia niente.
- Rendering realistico: la luce sferica del path tracer ha il raggio limitato a 3 cm come per le lampadine grandi.

**Controllo termico.** Il disco tocca l'inserto, stampato con lo stesso materiale del paralume, quindi la sua temperatura si confronta con la Tg come la parete (`controlloTermico`, campo `modulo`):
- temperatura del disco = `maxTempC` della scheda, oppure **stima prudente** dichiarata come tale nell'interfaccia: T = T_amb + P / (h · A), con A = faccia che emette + bordo del disco (π d²/4 + π d · spessore), h e T_amb della sezione «Controllo termico» (5 o 10 W/(m²·K) secondo l'aerazione, 25 °C). Il retro appoggiato all'inserto non disperde (la plastica isola) e l'irraggiamento è ignorato. Esempio: 12 W, Ø 125 × 30 mm, con aerazione → circa 75 °C; senza → circa 125 °C. Fonte: `lampalux-stima-termica` (affidabilità bassa);
- `modulo_sopra_tg` (problema) se la temperatura arriva alla Tg, `modulo_vicino_tg` (attenzione) entro il margine di 10 K, con il consiglio di stampare l'inserto in PETG o, meglio, ASA e di tenere l'aerazione. Con i filamenti del database (PLA Tg 54–61 °C, PETG 69–70 °C) la stima dei LEDVANCE con aerazione (circa 71 °C il 12 W, 62 °C il 16 W, 59 °C il 22 W) supera la Tg del PLA, tranne il 22 W con i PLA più resistenti; il 12 W supera anche quella del PETG;
- driver esterno nel vano chiuso dell'inserto (attacco `MODULO_LED` integrato): sempre attenzione, `driver_vano_chiuso`, «controlla la temperatura ammessa nella scheda del driver»;
- per i kit il confronto `lampadina_sopra_tg` (lampadina che non deve toccare il paralume) è sostituito da quello del disco, che il paralume lo tocca davvero.

**Scena.** `profiloLampadina` disegna un disco (diametro e spessore della scheda) con la faccia che emette (il «vetro», luminoso quando è acceso) sul lato del verso della luce; la luce della scena sta sulla faccia (`ProfiloLampadina.luce`), non al centro del disco. Con il gobo l'emissione da una faccia è già nella cubemap (G = 4π·D); senza gobo (nessun materiale) la luce della scena resta puntiforme in tutte le direzioni.

**Limiti.**
- Gobo a sorgente puntiforme (sopra): ombre della stanza troppo nette.
- Dentro il paralume la luce parte da un punto al centro della faccia: le parti di parete vicine al bordo del disco ricevono la luce con un angolo un po' diverso dal vero.
- La stima della temperatura del disco non è stata confrontata con misure; un kit vero con un dissipatore metallico può stare più fresco.
- Il controllo termico della parete del paralume (sezione «Controllo termico») continua a mettere tutta la potenza nel centro della sorgente; quello del diffusore usa invece il disco (sezione 18).

| Caso | Atteso |
| --- | --- |
| Fasci 170°, 120°, 60°, nessuno | integrale sulla sfera = 1 entro l'1% |
| Kit del database, faccia in alto e in basso | flusso = lumen della scheda entro l'1%, anche come media della cubemap della stanza |
| Emisfero posteriore | flusso 0 |
| Coseno e taglio | rapporto cos 45° dentro il fascio, 0 oltre metà fascio |
| Posizione | faccia del disco = anello + piastra + disco (attacco in basso), simmetrica con l'attacco in alto; scena e «ricrea l'ombra» alla stessa quota; lampadine a metà altezza come prima |
| Penombra | diametro del disco, più larga di una E27 a parità di distanze |
| Termico | stima ≈ 74,9 °C per 12 W Ø 125 × 30; con PLA problema `modulo_sopra_tg` (stima dichiarata); Tg 100 nessun avviso, Tg 80 attenzione; `maxTempC` al posto della stima; driver esterno → `driver_vano_chiuso` solo con l'attacco del kit |

## 18. Diffusore: due strati (compito 9.2b)

Il diffusore (geometria in `src/geometry/diffusore.ts`, compito 9.2a) è un secondo strato tra la sorgente e il paralume. Codice: `simulaParalume(sorgente, triangoli, materiali, diffusore)` (paralume.ts), `mappaTrasmissione(…, lato, diffusore)` e `angoloPenombra` (gobo.ts), `frazioneNonDiffusa` (parete.ts), `pareteDiffusore` (src/geometry/diffusore.ts), `materialeDiffusore` e `ingressoLuce` (src/steps/risultatiProgetto.ts), `datiDiffusore` (src/steps/termicoProgetto.ts), campo `diffusore` di `controlloTermico`. Test in `tests/diffusore-luce.test.ts`.

**Parete del diffusore.** Il worker della geometria la costruisce solo se il diffusore è acceso **e** si incastra sulla guida (`pianoCrociera(...).guida`, altrimenti l'avviso `diffusore_senza_guida` e la luce va come prima) e la passa in `DatiParalume.pareteDiffusore`. È la superficie interna (quella che la lampadina vede), 64 lati, con lo spessore della parete, nelle coordinate del paralume: tubo dal bordo nella guida alla chiusura; aperto (bocca in alto), disco (faccia interna a bordo + altezza − spessore) o cupola a 45° (superficie interna parallela, spessore perpendicolare: il raggio dal centro la attraversa in obliquo, d′ = d / cos θₜ come per il paralume). La bocca in basso, dentro la guida, è sempre aperta. **Vase mode**: se il diffusore si può stampare a spirale (`misureDiffusore(d).vaseMode`, che 9.2c consiglia) lo spessore della fisica è una linea dello slicer (`LARGHEZZA_LINEA_MM`), come per il paralume in vase mode, non `spessoreMm`. Materiale: il filamento del diffusore (`paralume.diffusore.filamentoId`, anche un materiale calibrato) o, se non è scelto, quello del paralume; α e R∞ dallo stesso database e dalle stesse funzioni del paralume (sezione 3). Senza TD la luce non si calcola (`senza_td`), come per il paralume.

**Primo passaggio.** Ogni triangolo del diffusore riceve la luce della lampadina all'angolo vero (Fresnel + Kubelka-Munk, sezione 3). Un triangolo del paralume riceve la luce diretta solo se il raggio dalla lampadina al suo baricentro non incontra prima il diffusore (`dietroAlDiffusore`, raggi di `raggi.ts`); se lo incontra, riceve solo la parte **non diffusa** della luce trasmessa dal diffusore in quel punto. La luce trasmessa da una lastra che diffonde non conserva la direzione; quella da una lastra che non diffonde sì:
- `frazioneNonDiffusa` = e^(−S·d′), con S = α / b = α·2R∞/(1 − R∞²) il coefficiente di diffusione di Kubelka-Munk ricavato dagli stessi α e R∞ (α = b·S, K/S fissato da R∞). Con R∞ = 0 (trasparenti e traslucidi, trattati con Beer-Lambert) vale 1: tutta la luce trasmessa prosegue dritta. Con un PLA bianco coprente (α 0,6/mm, R∞ 0,85) a 0,8 mm circa il 5%.
- **Approssimazione**: S di Kubelka-Munk descrive flussi diffusi, non un fascio collimato; il fattore tra i due dipende dal modello di diffusione (dell'ordine di 1). Nessun dato con fonte lo fissa meglio.
- La parte non diffusa che passa il diffusore ma non trova il paralume (esce da una bocca del paralume) conta come uscita diretta. Il paralume non riceve mai più luce non diffusa di quanta il diffusore ne lascia passare: le due somme (sui triangoli del diffusore e su quelli del paralume) differiscono per la discretizzazione e la seconda si riscala.

**Rimbalzi: due cavità accoppiate.** Il modello della cavità integrante (sezione 5) si estende senza forzarlo: le cavità sono due, ognuna con luce diffusa e uniforme e con le quote d'area delle sue superfici.
- **Interna** (dentro il diffusore): parete del diffusore (A_D) e sue bocche (A_bD). A ogni rimbalzo fₐᵢ = A_bD / (A_D + A_bD) esce dalle bocche nella cavità esterna; il resto colpisce il diffusore (T_dD, ρ_dD per luce diffusa).
- **Esterna** (tra diffusore e paralume): aperture del paralume, parete del paralume, faccia esterna del diffusore e sue bocche, con quote fₐ, f_P, f_D, f_bD sull'area totale A_ap + A_P + A_D + A_bD. Dalle bocche del diffusore la luce rientra nella cavità interna; dalla faccia esterna del diffusore torna indietro (ρ_dD) o lo riattraversa (T_dD).
- Entrano nella cavità interna la luce riflessa dal diffusore al primo passaggio (r₁D); nella esterna la luce trasmessa dal diffusore e diffusa (t₁D − parte non diffusa) e quella riflessa dal paralume al primo passaggio (r₁P). Con X e Y la luce lanciata nelle due cavità, sommata su tutti i rimbalzi:

  X = r₁D + X·(1 − fₐᵢ)·ρ_dD + Y·(f_D·T_dD + f_bD)
  Y = t₁D,diffusa + r₁P + X·(fₐᵢ + (1 − fₐᵢ)·T_dD) + Y·(f_P·ρ_dP + f_D·ρ_dD)

  Sistema lineare 2 × 2, risolto in forma chiusa. Esce Y·(fₐ + f_P·T_dP); il diffusore assorbe X·(1 − fₐᵢ)·(1 − T_dD − ρ_dD) + Y·f_D·(1 − T_dD − ρ_dD) più il suo primo passaggio, il paralume Y·f_P·(1 − T_dP − ρ_dP) più il suo. Senza diffusore X = 0 e Y = r₁P / (1 − f_P·ρ_dP): la formula della sezione 5, identica.
- **Conservazione**: ogni rimbalzo divide la luce in frazioni che sommano a 1, quindi uscita + assorbita nel paralume + assorbita nel diffusore = emessa (test su 30 casi casuali, tre chiusure).
- **Limiti**: le bocche del diffusore portano nella cavità esterna anche la luce che dalla bocca in basso andrebbe verso la crociera e la bocca bassa del paralume; la luce riflessa dalla crociera dentro l'anello della guida va nella cavità esterna; la quota d'area è esatta solo per la sfera (sezione «Limiti noti»). La **guida** (anello basso attorno al bordo del diffusore, 5–10 mm più la crociera) non è nella parete fisica: la luce trasmessa da quel tratto del diffusore la attraverserebbe o ne sarebbe fermata. Il diffusore che sporge dal paralume è contato come se fosse dentro la cavità.

**Risultati** (`RisultatoParalume`): `ripartizioneLm.assorbitaParalume` e `assorbitaDiffusore` (le righe «perso nel paralume» e «perso nel diffusore» di 9.2c; `assorbita` resta il totale); luminanza del paralume come nella sezione 6 (primo passaggio della luce diretta o non diffusa più la sua parte, per area, della luce diffusa della cavità esterna che colpisce la parete); `diffusore.luminanzaMediaCdM2` = luce che lascia la faccia esterna del diffusore (diffusa trasmessa più quella della cavità esterna che rimanda) / (π · A_D): è ciò che si vede dai fori al posto della lampadina, quindi per l'**abbagliamento** dai fori conta questa, non la luminanza della lampadina; `diffusore.quotaNonDiffusa` = parte della luce trasmessa al primo passaggio che non è stata diffusa (vicina a 1 con un diffusore trasparente: dai fori si vede ancora la lampadina). La luminanza massima del paralume, con un diffusore che diffonde, si avvicina alla media (superficie più uniforme).

**Gobo e ombre** (`mappaTrasmissione` con il diffusore). Nella cubemap la luce diretta della lampadina passa intera solo dalle bocche del diffusore; attraverso la sua parete prosegue dritta solo la parte non diffusa, con la trasmissione all'angolo vero sul triangolo del diffusore attraversato. Per la luce diffusa la sorgente è la superficie del diffusore, quindi la quota della luce dei rimbalzi che viene dal diffusore (`cavita.daDiffusorePerBanda` = (t₁D,diffusa + luce uscita dalla cavità interna) / (quella più r₁P)) si **sfoca**:
- ampiezza della penombra lontano dal paralume: `angoloPenombra(d, Lp)` = 2·atan(p / 2) con p = `larghezzaPenombraMm(d, Lp + 1, Lp)` = d / Lp, cioè la stessa regola dei triangoli simili di «ricrea l'ombra» (sezione 16, funzione spostata da src/geometry/ombraInversa.ts in gobo.ts) per ogni millimetro oltre il foro: lontano dal paralume la penombra cresce con la distanza quanto l'immagine, quindi in angolo non dipende da dove sta la parete. d = diametro orizzontale della superficie interna del diffusore; Lp = distanza mediana lampadina–paralume sui texel che colpiscono la parete (come la mediana di «ricrea l'ombra»);
- sfocatura gaussiana sulla sfera con σ = β/√12, la varianza di una rampa larga β (come `sfoca` di «ricrea l'ombra»). Si campiona un livello ridotto della cubemap (texel larghi circa σ/2, ogni texel la media pesata dei quattro sotto) su sei anelli fino a 2,5σ (91 campioni), poi ogni banda si riscala perché l'integrale sulla sfera non cambi: la mappa resta conservativa (test entro il 3% come senza diffusore);
- la luce dei rimbalzi rimandata dal paralume stesso resta come senza diffusore (non sfocata), così un diffusore trasparente lascia il gobo quasi identico.
Con un diffusore Ø 60 mm in un paralume Ø 200 mm (cubemap 32, Lp ≈ 112 mm, β ≈ 29°) la rampa 10–90% del bordo di una finestra passa da meno di 1° a circa 21°. «Ricrea l'ombra» (sezione 16) usa il diametro del diffusore come sorgente estesa quando il diffusore è acceso (`scenaOmbra`). Tempi (100 000 triangoli, cubemap 64): bilancio 0,29 → 0,47 s, cubemap 0,9 → 1,8 s, nel Web Worker.
- **Limiti**: una sola ampiezza per tutta la mappa (la mediana di Lp); la sfumatura vera di un cilindro luminoso visto di sbieco non è gaussiana e dipende dalla direzione; i texel della cubemap (circa 1,4°) restano il limite della parte nitida. L'ombra del paralume al sole (sezione 11) ignora il diffusore.

**Controllo termico** (`controlloTermico`, campo `diffusore`; dati da `datiDiffusore`). La parete del diffusore è più vicina alla lampadina di quella del paralume e si confronta con la Tg del suo filamento, con lo stesso modello prudente della sezione «Controllo termico»: T = T_amb + P / (4π r² · facce · h).
- r = raggio della lampadina (0 per il kit LED piatto, che emette dalla faccia) + `distanzaLampadinaDiffusore(...).distanzaMm` (distanza minima dalla superficie della sorgente al diffusore montato: in orizzontale, o verso la chiusura). Senza `sizeMm` completo (diametro e altezza) la distanza non si conosce: `DatiDiffusore.distanzaMm = null`, il controllo del diffusore non si fa e l'interfaccia (9.2c) deve dirlo. Kit LED con il diffusore aperto: niente di vicino, nessun controllo.
- **Kit LED piatto** (`temperaturaPareteDavantiAlDisco`, corretto il 2026-12-22): da vicino il disco non è un punto e con la formula sopra la parete risultava più calda del disco che la scalda (12 W con cupola: 160 °C contro 125 °C). La faccia emette in modo lambertiano lo stesso flusso della stima del disco, M = P / A (sezione 17); sull'asse, il punto più caldo, arriva q = M · a² / (a² + z²), con a = raggio del disco e z = distanza dalla faccia. Poi T = T_amb + q / (facce · h). A contatto q = M: la parete non supera mai la temperatura **stimata** del disco. Lontano vale il picco lambertiano, più alto della sorgente puntiforme perché il disco scalda solo davanti a sé. Esempio: 12 W, Ø 125 × 30 mm, a 37,6 mm senza aerazione → circa 98 °C. Limiti: il calore che il bordo del disco manda alla parete laterale non si conta; se la scheda dichiara `maxTempC`, il disco mostra quel valore ma la parete si calcola sempre dalla potenza, quindi può risultare più alta; mai confrontato con misure.
- Aerazione (h = 10 e due facce) solo se l'attacco ha l'aerazione **e** il diffusore è aperto in cima: con disco o cupola l'aria calda resta chiusa dentro (una faccia, h = 5). Nessun dato con fonte su questo: è la stessa scelta prudente della sezione «Controllo termico» (`lampalux-stima-termica`).
- Motivi: `diffusore_sopra_tg` (problema), `diffusore_vicino_tg` (attenzione, entro 10 K), `tg_diffusore_sconosciuta` (sconosciuto). Esempio: LED da 10 W a 35 mm, senza aerazione → circa 155 °C, PLA problema; lo stesso a 140 mm aperto con l’aerazione → circa 27 °C.
- Il controllo si fa quando il diffusore è acceso, anche se la guida non si può fare (in quel caso la geometria lo segnala a parte).

| Caso | Atteso |
| --- | --- |
| Parete del diffusore | tubo aperto 2 bocche, disco e cupola 1 (area del poligono a 64 lati); quota del disco; attacco in alto capovolto; vase mode = una linea |
| Senza diffusore | risultato identico a prima, `diffusore` null, assorbita tutta nel paralume |
| Diffusore trasparente sottile (PLA, α 0,002/mm, R∞ 0, 0,4 mm) | lumen entro il 5% (misurato −1,4%), luminanza media del paralume entro il 10%, CCT entro 30 K, meno del 2% perso nel diffusore; n = 1 e α = 0: niente perso |
| Diffusore opaco spesso (α 3/mm, 3 mm) | uscita sotto il 10% di quella senza, oltre l'85% perso nel diffusore; aperto in cima: più luce ma sotto la metà |
| Diffusore bianco | lumen più bassi ma oltre il 60%; luminanza massima / media del paralume più bassa |
| Conservazione | 30 casi casuali: uscita + assorbita nel paralume + nel diffusore = emessa, fattori in [0, 1] |
| Luce non diffusa | R∞ = 0 → 1; PLA bianco = e^(−S·d); di sbieco meno; `quotaNonDiffusa` ≈ 1 trasparente, < 0,1 bianco |
| Gobo | penombra con d = diametro interno e Lp ≈ raggio; `angoloPenombra` = regola di «ricrea l'ombra»; rampa del bordo della finestra più larga di 8° con il diffusore bianco, uguale (±3°) con quello trasparente; finestra ancora visibile; media sulla sfera = bilancio entro il 3%; luce verso l'alto nitida con il diffusore aperto |
| Termico | PLA a 35 mm da 10 W → `diffusore_sopra_tg` con il paralume lontano senza avvisi; formula esatta; lontano e aperto → ok; Tg ignota → `tg_diffusore_sconosciuta`; dal progetto (lampadina E27 LED del database in un diffusore 6 mm più largo, disco, PLA) → avviso; spento → nessun controllo |
| Dal progetto | la geometria passa la parete solo col diffusore acceso; materiale in fondo all'elenco; luce più bassa e assorbita nel diffusore; filamento inesistente → `materiale` |

## Limiti noti

- Le **lampadine LED bianche** hanno uno spettro a fosfori (picco blu più banda gialla), non di corpo nero. Con un materiale neutro cambia poco; con un filamento colorato l'errore sul colore e sui lumen filtrati può essere di qualche punto percentuale.
- **Diffusione nel PLA**: Kubelka-Munk vale per luce diffusa; per la luce diretta della lampadina si usa lo stesso modello con il percorso obliquo. Le riflessioni interne della luce diffusa sulle facce (in parte totali) non sono calcolate a parte: sono comprese nei parametri efficaci (α dal TD, R∞ dal colore). R∞ dal colore HEX è una stima; per traslucidi e trasparenti la diffusione resta trattata come assorbimento.
- **Cavità**: l'ipotesi di luce interna uniforme è buona per paralumi chiusi e tondi, meno per forme lunghe e strette o molto aperte. La quota d'area fₐ è esatta per la sfera; per un cilindro sottostima un po' l'uscita dalle bocche (0,27 invece di 0,33 nell'esempio sopra). La lampadina e il portalampada non assorbono la luce dei rimbalzi.
- **Intensità costante su ogni triangolo** (si usa quella al centro): con triangoli grandi e fasci stretti serve una mesh più fine.
- **Approssimazione delle funzioni CIE** e campionamento ogni 5 nm: la cromaticità di un corpo nero si sposta di circa 0,001 rispetto alle tabelle CIE.
- Il materiale è descritto a **8 bande**: transizioni di colore molto nette dentro una banda non si vedono.

## Test (`tests/fisica.test.ts`)

| Caso | Atteso |
| --- | --- |
| Corpo nero | rapporto tra due λ = legge di Planck; picco = legge di Wien (costante ricavata risolvendo (x − 5)eˣ + 5 = 0) |
| Primaria LED | picco a 450 nm, metà intensità a ±10 nm |
| V(λ) | massimo ≈ 1 tra 550 e 560 nm, ≈ 0 ai bordi |
| Luce monocromatica a 555 nm | 683 lm/W × V(555); ogni altra luce meno |
| CCT | ritrova la temperatura del corpo nero (1800–10 000 K) con Δuv ≈ 0 |
| Bianco RGB dei LED | cromaticità D65, 100% dei lumen; R, G, B = 0,2126, 0,7152, 0,0722 |
| Fresnel | ((n − 1)/(n + 1))² a incidenza normale, 1 radente, Rs/2 a Brewster |
| Beer-Lambert | T = (1 − R)²e^(−αd), percorso d/cos θₜ di sbieco; luce diffusa con n = 1: 2·E₃(αd) |
| Kubelka-Munk | coincide con le formule in K e S; R∞ = 0 → Beer-Lambert; spessore 0 → T = 1; strato spesso → R = R∞; parete bianca: molta luce riflessa, poca assorbita |
| Sorgente isotropa 1000 lm a 2 m | E = Φ / (4π d²) ≈ 19,9 lux; metà a 60° (coseno) |
| Distribuzioni | integrale 1 sulla sfera (anche 200° e 300°); metà intensità a metà fascio per 40–300°; nessun salto a 180°, isotropa a 360°; file IES isotropo = 1/4π |
| Angolo solido | sfera chiusa 4π; ottante π/2; cilindro aperto: parete = cos θc |
| Paralume senza materiale | 100% del flusso |
| Sfera chiusa, n = 1 | Φ · e^(−αd) |
| Sfera chiusa con Fresnel | T₀ + ρ₀·T_d / (1 − ρ_d), anche con un materiale che diffonde |
| Bocche | sfera chiusa: nessuna; cilindro aperto: due poligoni, fₐ = quota d'area; cubo con una faccia tolta o marcata come foro: stesso risultato, fₐ = 1/6 |
| Paralume bianco coprente (cilindro aperto) | perdita sotto il 15%, rimbalzi più di 5 volte quelli senza diffusione |
| Luminanza della sfera | Φ·T / (π · 4πr²), uguale ovunque |
| Filtri | grigio: colore invariato; giallo: CCT più bassa |
| **Conservazione** | 2000 pareti e 200 paralumi casuali: uscita ≤ ingresso, ogni frazione in [0, 1], ripartizione = ingresso |

Test del gobo (`tests/gobo.test.ts`):

| Caso | Atteso |
| --- | --- |
| Facce della cubemap | centri = ±X, ±Y, ±Z nell'ordine di WebGL; direzione ↔ texel inversi; angoli solidi dei texel = 4π |
| Paralume senza materiale (nessun triangolo, o tutti `aperto`) | tutto trasparente: 1 in ogni texel e banda |
| Materiale perfettamente trasparente (n = 1, α = 0) | 1 ovunque |
| Cubo chiuso, n = 1 | e^(−αd / cos θ) texel per texel |
| Cilindro aperto con un filtro rosso | ≥ 1 verso le bocche, < 0,5 di lato, più rosso che blu |
| Filtro RGB | 1 senza paralume; canali uguali con un materiale neutro; rosso > 3 × blu con un filtro rosso |
| Energia | media sulla sfera = `fattorePerBanda` di `simulaParalume` entro il 3% |
| Shader | lo shader standard di three.js riceve il gobo nel ciclo delle luci puntiformi; uniformi condivise |
| Dal mondo al paralume | la verticale diventa z, la rotazione della lampada si toglie |
