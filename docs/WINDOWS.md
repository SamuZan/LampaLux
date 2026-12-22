<a href="WINDOWS.en.md"><img src="immagini/bandiera-gb.svg" alt="" height="12" /> English</a> &nbsp;|&nbsp; <img src="immagini/bandiera-it.svg" alt="" height="12" /> <b>Italiano</b>

# Lampalux per Windows

Lampalux esiste anche come programma per Windows: è la stessa app del browser, chiusa in un guscio [Electron](https://www.electronjs.org/) che la apre dal disco. Non serve internet, non serve un browser, e i file esportati si salvano con la finestra «Salva con nome».

> **Nomi di Windows in questa guida.** Il PC su cui è stata scritta ha Windows in inglese: le voci di menu e le finestre di Windows citate in italiano **non sono state controllate sullo schermo**. Vengono da pagine di supporto in italiano (indicate in fondo, nella sezione «Da dove vengono i nomi») e possono cambiare un po' da una versione di Windows all'altra. I nomi dei menu di Lampalux invece sono quelli dell'app.

## Requisiti

- **Windows 10 o Windows 11 a 64 bit** (x64). Non c'è una versione a 32 bit né per processori ARM.
- **Scheda video con WebGL2**, con driver aggiornati. Serve per la scena 3D e per il rendering realistico; con una scheda integrata il rendering realistico è più lento.
- **Spazio su disco**: circa 110 MB per scaricare l'installatore e circa 365 MB una volta installato (misure della versione 0.1.0).
- **Nessun permesso di amministratore**: il programma si installa solo per il tuo utente.

## Quale file scegliere

Nella cartella di distribuzione (quella che ricevi, o `release/` se lo compili tu) ci sono tre file:

| File | Cosa è |
|---|---|
| `Lampalux-Setup-<versione>.exe` | **Installatore**: la scelta consigliata. Crea i collegamenti e si disinstalla dalle Impostazioni di Windows. |
| `Lampalux-<versione>-win-x64.zip` | **Versione portatile**: una cartella da estrarre dove vuoi, senza installazione. |
| `SHA256SUMS.txt` | L'**impronta SHA-256** di ciascuno dei due file, per controllare che siano proprio quelli giusti. |

## Prima di aprire il file: controlla l'impronta SHA-256

Il programma non è firmato digitalmente (vedi «Firma del codice» più sotto), quindi Windows non può dirti chi l'ha fatto. L'impronta SHA-256 è il modo per sapere che il file che hai è identico a quello pubblicato da chi te l'ha dato, e non una copia modificata.

1. Apri **PowerShell**: menu Start, scrivi `PowerShell`, premi Invio.
2. Scrivi questo comando, con il percorso del file scaricato:
   ```powershell
   Get-FileHash "$env:USERPROFILE\Downloads\Lampalux-Setup-0.2.0.exe" -Algorithm SHA256
   ```
3. Confronta la lunga sequenza nella colonna `Hash` con la riga dello stesso file in `SHA256SUMS.txt`. Maiuscole e minuscole non contano; **tutto il resto deve essere uguale**, carattere per carattere.

Fai il confronto con un `SHA256SUMS.txt` preso **dalla stessa fonte di cui ti fidi** (per esempio la pagina del progetto o un messaggio della persona che lo ha compilato), non da un sito qualunque che ripubblica il file insieme alla sua impronta. Se le impronte sono diverse, **non aprire il file** e cancellalo.

## Installazione passo passo

1. Controlla l'impronta come sopra.
2. Fai doppio clic su `Lampalux-Setup-<versione>.exe`.
3. Se compare la finestra blu **«Windows ha protetto il PC»**, leggi la sezione qui sotto prima di andare avanti.
4. L'installatore è «a un clic»: non fa domande e non chiede la password di amministratore. Copia il programma nella cartella `%LOCALAPPDATA%\Programs\Lampalux` (cioè `C:\Users\<tuo nome utente>\AppData\Local\Programs\Lampalux`), crea i collegamenti e apre Lampalux.
5. Le volte successive apri Lampalux dal menu Start o dal collegamento sul desktop.

Se Lampalux è già aperto e lo riapri, torna in primo piano la finestra che c'è già: il programma si apre una sola volta.

**Aggiornare**: scarica l'installatore della versione nuova, controlla l'impronta e aprilo. Sostituisce il programma; i progetti restano.

### Versione portatile

1. Controlla l'impronta del file `.zip`.
2. Clic con il pulsante destro sul file → **Estrai tutto…**, scegli una cartella (per esempio sul desktop o su una chiavetta).
3. Apri la cartella estratta e fai doppio clic su `Lampalux.exe`. Anche qui può comparire SmartScreen.

La versione portatile **salva i progetti nella stessa cartella dell'installata** (`%APPDATA%\Lampalux`, vedi sotto), non dentro la cartella estratta: se la porti su un altro PC con una chiavetta, i progetti non vengono con lei. Per spostarli usa l'export (sezione «Portare i progetti»).

## L'avviso «Windows ha protetto il PC»

La prima volta che apri l'installatore (o `Lampalux.exe` della versione portatile) Windows può mostrare una finestra blu di **Microsoft Defender SmartScreen** intitolata **«Windows ha protetto il PC»**. Dice che ha bloccato un'app non riconosciuta e c'è solo il pulsante **«Non eseguire»**.

Succede perché il file **non è firmato** e quindi Windows non conosce l'editore: compare per qualsiasi programma nuovo e poco scaricato, non solo per quelli pericolosi. Non vuol dire che il file sia sicuro, e nemmeno che sia un virus.

Procedi **solo se tutte e due queste cose sono vere**:

- il file viene da una **fonte di cui ti fidi** (chi ha compilato Lampalux, o la pagina ufficiale del progetto), e non da un allegato inatteso, da un sito di download o da un link ricevuto da sconosciuti;
- l'**impronta SHA-256 è uguale** a quella pubblicata dalla stessa fonte (sezione precedente).

Allora:

1. Fai clic su **«Ulteriori informazioni»** (in alcune versioni di Windows può chiamarsi «Maggiori informazioni»).
2. Compaiono il nome dell'app, una riga che dice che l'autore (l'editore) è sconosciuto (è normale: il file non è firmato) e il pulsante **«Esegui comunque»**.
3. Fai clic su **«Esegui comunque»**.

Se anche una sola delle due condizioni non è vera, scegli **«Non eseguire»** e cancella il file. **Non disattivare SmartScreen** per far partire Lampalux: ti protegge anche da tutti gli altri programmi.

Anche il browser con cui scarichi il file può avvisare che «non viene scaricato comunemente»: vale lo stesso ragionamento.

## Dove stanno i progetti

I progetti si salvano da soli, come nell'app web, in questa cartella:

```
%APPDATA%\Lampalux
```

cioè `C:\Users\<tuo nome utente>\AppData\Roaming\Lampalux`. Per aprirla: tasto Windows + R, scrivi `%APPDATA%\Lampalux`, premi Invio. (La cartella `AppData` è nascosta in Esplora file: scrivendo il percorso ci arrivi lo stesso.)

Dentro ci sono i dati del motore del browser (IndexedDB e simili), **non** un file per progetto: non spostare o modificare i file a mano. Per una copia di sicurezza o per spostare un progetto usa **Progetto → Esporta file progetto (.json)**.

La cartella è la stessa per l'installatore e per la versione portatile.

## Portare i progetti dall'app web al programma per Windows

L'app web nel browser e il programma per Windows **non condividono i progetti**: ognuno ha il suo archivio. Per portarli da una parte all'altra si passa da un file `.json`, un progetto alla volta.

Nell'**app web** (nel browser):

1. Apri il progetto.
2. Menu **Progetto → Esporta file progetto (.json)**.
3. Salva il file (si chiama `<nome del progetto>.lampalux.json`).

Nel **programma per Windows**:

1. Menu **Progetto → Importa file progetto (.json)**, oppure, nella pagina di inizio, **Apri un file di progetto**.
2. Scegli il file `.json` salvato prima.
3. Compare il messaggio «Progetto «…» importato.»: il progetto ora è salvato anche nel programma.

Funziona allo stesso modo al contrario (dal programma all'app web) e fra due PC.

## Disinstallazione

**Windows 11**: **Impostazioni** (tasto Windows + I) → **App** → **App installate** → cerca **Lampalux** → pulsante **«…»** accanto al nome → **Disinstalla**.

**Windows 10**: **Impostazioni** → **App** → **App e funzionalità** → **Lampalux** → **Disinstalla**.

La disinstallazione toglie il programma ma **tiene i progetti** in `%APPDATA%\Lampalux`: se reinstalli Lampalux li ritrovi. Per cancellarli davvero, dopo la disinstallazione, esporta prima quelli che vuoi tenere e poi cancella a mano la cartella `%APPDATA%\Lampalux`. L'operazione non si può annullare.

La **versione portatile** non si disinstalla: basta cancellare la cartella estratta (e, se vuoi, `%APPDATA%\Lampalux`).

## Ricompilare il programma

Serve chi ha il codice sorgente di Lampalux e vuole costruire da sé l'installatore.

Requisiti:

- **Node.js 22.12 o successivo** (con npm), dal sito ufficiale <https://nodejs.org/>.
- **Internet** la prima volta e qualche centinaio di MB liberi: vengono scaricati Electron e gli strumenti per costruire l'installatore. Poi restano in cache (`%LOCALAPPDATA%\electron\Cache` e `%LOCALAPPDATA%\electron-builder\Cache`).

Nella cartella del progetto, in PowerShell:

```powershell
npm ci
```

```powershell
node node_modules/electron/install.js
```

```powershell
npm run dist:win
```

- `npm ci` installa le dipendenze esattamente come in `package-lock.json`.
- `node node_modules/electron/install.js` scarica il motore di Electron. Electron 45 non lo scarica più durante `npm ci`, e senza di lui la pagina **Crediti** del pacchetto non avrebbe la voce di Chromium (`npm run licenses` lo segnala con un avviso). Basta farlo una volta.
- `npm run dist:win` compila il guscio e l'app (con controllo dei tipi), costruisce l'installatore e lo `.zip` e scrive `SHA256SUMS.txt`.

Il risultato va in `release/`: `Lampalux-Setup-<versione>.exe`, `Lampalux-<versione>-win-x64.zip`, `SHA256SUMS.txt` (e la cartella di lavoro `win-unpacked/`, da non distribuire). La versione viene dal campo `version` di `package.json`.

Avvisi che puoi vedere durante la compilazione:

- **«LEGGIMI-LGPL.txt non corrisponde a Electron e Chromium installati»**: la compilazione si ferma. Succede dopo un aggiornamento di Electron: in `desktop/licenze/LEGGIMI-LGPL.txt` vanno scritte le nuove versioni di Electron e Chromium, i link ai loro sorgenti e la revisione di FFmpeg (riga `ffmpeg_revision` nel file `DEPS` di quella versione di Chromium). Quel file dice a chi riceve il programma dove trovare i sorgenti delle parti LGPL, come chiede la loro licenza.
- **«Manca il file LICENSE»**: compare solo se qualcuno ha tolto il file `LICENSE` (licenza MIT). Il pacchetto si costruisce, ma senza quel file **non darlo ad altri**.
- **«no code signing certificate configured»** (o simile): il programma non è firmato, quindi comparirà SmartScreen. Vedi la sezione successiva.

Per provare il programma senza costruire l'installatore: `npm run desktop`.

**Non cambiare** `appId` e `productName` in `electron-builder.yml` dopo aver dato il programma ad altri: dall'`appId` dipende il disinstallatore, da `productName` la cartella dei progetti. Cambiandoli, chi aggiorna si ritroverebbe due programmi o i progetti «spariti» (restano su disco in un'altra cartella).

## Firma del codice (facoltativa)

Firmare l'installatore e il programma con un **certificato di firma del codice** (Authenticode) fa vedere a Windows il nome di chi l'ha pubblicato al posto di «sconosciuto» e permette di accorgersi se il file è stato modificato. Non è obbligatorio: Lampalux funziona uguale anche senza.

Non aspettarti che la firma faccia sparire subito l'avviso di SmartScreen: SmartScreen decide anche in base alla «reputazione» dell'editore e del file, che cresce con il tempo e con i download.

### Cosa serve

- Un **certificato di firma del codice per Windows** intestato a te o alla tua organizzazione, comprato da un'autorità di certificazione, oppure un servizio di firma nel cloud come **Azure Trusted Signing** di Microsoft. Si paga, di solito con un abbonamento annuale, e prima del rilascio l'autorità verifica la tua identità.
- A seconda del tipo, il certificato può essere un file `.pfx`/`.p12` protetto da password, stare su una **chiavetta hardware** (token) o in un servizio nel cloud.
- Le istruzioni del tuo fornitore per usarlo.

### Come si collega a `npm run dist:win`

`npm run dist:win` usa electron-builder, che firma da solo se trova il certificato nelle **variabili d'ambiente** della finestra di PowerShell in cui lo lanci:

- `WIN_CSC_LINK` (oppure `CSC_LINK`): il percorso del file `.pfx`, oppure il suo contenuto in base64;
- `WIN_CSC_KEY_PASSWORD` (oppure `CSC_KEY_PASSWORD`): la password del certificato.

Per chiavette hardware e Azure Trusted Signing electron-builder ha impostazioni apposite (`win.sign` in `electron-builder.yml`, con `type` `hsm`, `pkcs11` o `azure`): vedi la documentazione ufficiale, <https://www.electron.build/docs/features/code-signing/code-signing-win/>.

Regole di prudenza:

- **Il certificato e la sua password sono solo tuoi.** Impostali tu, nella tua finestra di PowerShell, e non scriverli mai in un file del progetto (`electron-builder.yml`, `package.json`, script) né in un commit.
- **Non darli a nessun assistente automatico** e non incollarli in una chat: nessuna procedura di Lampalux te li chiederà.
- Dopo la firma, ricalcola le impronte: `npm run dist:win` scrive `SHA256SUMS.txt` alla fine, quindi sono già quelle dei file firmati.

Per controllare la firma di un file: clic con il pulsante destro → **Proprietà** → scheda **Firme digitali** (la scheda compare solo nei file firmati).

## Da dove vengono i nomi

Consultati il 2026-12-21, **non controllati su un Windows in italiano** (questo PC è in inglese):

- «Windows ha protetto il PC», «Ulteriori informazioni»/«Maggiori informazioni», «Esegui comunque», «Non eseguire»: guide in italiano di produttori di software e hardware, per esempio <https://www.asus.com/it/support/faq/1053651/> e <https://www.ideastatica.com/it/support-center/support-center-knowledge-base/windows-smartscreen-warning-when-running-the-idea-statica-installer>; nessuna pagina Microsoft in italiano trovata con il testo esatto della finestra.
- Impostazioni → App → App installate (Windows 11): pagina di supporto Microsoft in italiano <https://support.microsoft.com/it-IT/Windows/Apps/repair-apps-and-programs-in-windows>. «App e funzionalità» (Windows 10), «Estrai tutto…», «Proprietà → Firme digitali»: dalla conoscenza di Windows, non riscontrati in una fonte.
- Variabili `WIN_CSC_LINK`, `WIN_CSC_KEY_PASSWORD` e `win.sign`: documentazione di electron-builder (<https://www.electron.build/docs/features/code-signing/code-signing-win/>, via Context7).
- Cartelle, nomi dei file e dimensioni: misurati con la versione 0.1.0. Collegamenti sul desktop e nel menu Start e apertura del programma alla fine dell'installazione: comportamento predefinito dell'installatore «a un clic» di electron-builder, non riguardato sullo schermo (in 11.3 l'installazione è stata provata in modo silenzioso).
