<img src="immagini/bandiera-gb.svg" alt="" height="12" /> <b>English</b> &nbsp;|&nbsp; <a href="WINDOWS.md"><img src="immagini/bandiera-it.svg" alt="" height="12" /> Italiano</a>

# Lampalux for Windows

Lampalux is also available as a Windows program: it is the same app as in the browser, wrapped in an [Electron](https://www.electronjs.org/) shell that opens it from disk. You don't need internet or a browser, and exported files are saved with the usual "Save as" window.

> **Interface language.** The program opens in the language of your system (Italian or English) and you can switch at any time with the button at the top right. The names of Lampalux menus in this guide are the English ones.

## Requirements

- **64-bit Windows 10 or Windows 11** (x64). There is no 32-bit or ARM version.
- **A graphics card with WebGL2**, with up-to-date drivers. It is needed for the 3D scene and the realistic rendering; with an integrated graphics card the realistic rendering is slower.
- **Disk space**: about 110 MB to download the installer and about 365 MB once installed (measured with version 0.1.0).
- **No administrator rights**: the program is installed for your user only.

## Which file to choose

The distribution folder (the one you receive, or `release/` if you build it yourself) contains three files:

| File | What it is |
|---|---|
| `Lampalux-Setup-<version>.exe` | **Installer**: the recommended choice. It creates the shortcuts and can be uninstalled from Windows Settings. |
| `Lampalux-<version>-win-x64.zip` | **Portable version**: a folder to extract wherever you like, with no installation. |
| `SHA256SUMS.txt` | The **SHA-256 fingerprint** of each of the two files, to check that they are exactly the right ones. |

## Before opening the file: check the SHA-256 fingerprint

The program is not digitally signed (see "Code signing" below), so Windows cannot tell you who made it. The SHA-256 fingerprint is how you know that the file you have is identical to the one published by whoever gave it to you, and not a modified copy.

1. Open **PowerShell**: Start menu, type `PowerShell`, press Enter.
2. Type this command, with the path of the downloaded file:
   ```powershell
   Get-FileHash "$env:USERPROFILE\Downloads\Lampalux-Setup-0.1.0.exe" -Algorithm SHA256
   ```
3. Compare the long string in the `Hash` column with the line for the same file in `SHA256SUMS.txt`. Upper and lower case don't matter; **everything else must be the same**, character by character.

Compare it with a `SHA256SUMS.txt` taken **from the same source you trust** (for example the project page or a message from the person who built it), not from some website that republishes the file together with its fingerprint. If the fingerprints differ, **do not open the file** and delete it.

## Step-by-step installation

1. Check the fingerprint as above.
2. Double-click `Lampalux-Setup-<version>.exe`.
3. If the blue **"Windows protected your PC"** window appears, read the section below before going on.
4. The installer is "one-click": it asks no questions and does not ask for an administrator password. It copies the program to `%LOCALAPPDATA%\Programs\Lampalux` (that is `C:\Users\<your user name>\AppData\Local\Programs\Lampalux`), creates the shortcuts and opens Lampalux.
5. From then on, open Lampalux from the Start menu or the desktop shortcut.

If Lampalux is already open and you open it again, the existing window comes to the front: the program only runs once.

**Updating**: download the installer of the new version, check its fingerprint and open it. It replaces the program; your projects stay.

### Portable version

1. Check the fingerprint of the `.zip` file.
2. Right-click the file → **Extract All…**, choose a folder (for example on the desktop or on a USB stick).
3. Open the extracted folder and double-click `Lampalux.exe`. SmartScreen may appear here too.

The portable version **saves projects in the same folder as the installed one** (`%APPDATA%\Lampalux`, see below), not inside the extracted folder: if you take it to another PC on a USB stick, your projects don't come with it. To move them, use the export (section "Moving projects").

## The "Windows protected your PC" warning

The first time you open the installer (or `Lampalux.exe` from the portable version), Windows may show a blue **Microsoft Defender SmartScreen** window titled **"Windows protected your PC"**. It says that it prevented an unrecognised app from starting, and the only button is **"Don't run"**.

This happens because the file is **not signed**, so Windows doesn't know the publisher: it appears for any new, rarely downloaded program, not only for dangerous ones. It doesn't mean the file is safe, nor that it is a virus.

Go ahead **only if both of these are true**:

- the file comes from a **source you trust** (whoever built Lampalux, or the official project page), and not from an unexpected attachment, a download site or a link from strangers;
- the **SHA-256 fingerprint matches** the one published by the same source (previous section).

Then:

1. Click **"More info"**.
2. The app name appears, with a line saying that the publisher is unknown (this is normal: the file is not signed), and the **"Run anyway"** button.
3. Click **"Run anyway"**.

If even one of the two conditions is not true, choose **"Don't run"** and delete the file. **Do not turn off SmartScreen** to start Lampalux: it also protects you from every other program.

The browser you download the file with may also warn that it "isn't commonly downloaded": the same reasoning applies.

## Where projects are stored

Projects are saved automatically, as in the web app, in this folder:

```
%APPDATA%\Lampalux
```

that is `C:\Users\<your user name>\AppData\Roaming\Lampalux`. To open it: Windows key + R, type `%APPDATA%\Lampalux`, press Enter. (The `AppData` folder is hidden in File Explorer: typing the path gets you there anyway.)

Inside are the browser engine's data (IndexedDB and the like), **not** one file per project: don't move or edit the files by hand. For a backup, or to move a project, use **Project → Export project file (.json)**.

The folder is the same for the installer and the portable version.

## Moving projects between the web app and the Windows program

The web app in the browser and the Windows program **do not share projects**: each has its own archive. To move them from one to the other you go through a `.json` file, one project at a time.

In the **web app** (in the browser):

1. Open the project.
2. Menu **Project → Export project file (.json)**.
3. Save the file (it is called `<project name>.lampalux.json`).

In the **Windows program**:

1. Menu **Project → Import project file (.json)**, or, on the start page, **Open a project file**.
2. Choose the `.json` file you saved.
3. The message "Project "…" imported." appears: the project is now saved in the program too.

It works the same way in the other direction (from the program to the web app) and between two PCs.

## Uninstalling

**Windows 11**: **Settings** (Windows key + I) → **Apps** → **Installed apps** → find **Lampalux** → **"…"** button next to the name → **Uninstall**.

**Windows 10**: **Settings** → **Apps** → **Apps & features** → **Lampalux** → **Uninstall**.

Uninstalling removes the program but **keeps your projects** in `%APPDATA%\Lampalux`: if you reinstall Lampalux, you'll find them again. To really delete them, after uninstalling, first export the ones you want to keep and then delete the `%APPDATA%\Lampalux` folder by hand. This cannot be undone.

The **portable version** is not uninstalled: just delete the extracted folder (and, if you like, `%APPDATA%\Lampalux`).

## Building the program

This is for those who have Lampalux's source code and want to build the installer themselves.

Requirements:

- **Node.js 22.12 or later** (with npm), from the official website <https://nodejs.org/>.
- **Internet** the first time and a few hundred MB of free space: Electron and the tools to build the installer are downloaded. After that they stay in the cache (`%LOCALAPPDATA%\electron\Cache` and `%LOCALAPPDATA%\electron-builder\Cache`).

In the project folder, in PowerShell:

```powershell
npm ci
```

```powershell
node node_modules/electron/install.js
```

```powershell
npm run dist:win
```

- `npm ci` installs the dependencies exactly as in `package-lock.json`.
- `node node_modules/electron/install.js` downloads the Electron engine. Electron 45 no longer downloads it during `npm ci`, and without it the package's **Credits** page would lack the Chromium entry (`npm run licenses` reports this with a warning). You only need to do it once.
- `npm run dist:win` builds the shell and the app (with type checking), builds the installer and the `.zip`, and writes `SHA256SUMS.txt`.

The result goes to `release/`: `Lampalux-Setup-<version>.exe`, `Lampalux-<version>-win-x64.zip`, `SHA256SUMS.txt` (and the working folder `win-unpacked/`, not to be distributed). The version comes from the `version` field of `package.json`.

Messages you may see while building (the build script writes them in Italian):

- **"LEGGIMI-LGPL.txt non corrisponde a Electron e Chromium installati"** (LEGGIMI-LGPL.txt does not match the installed Electron and Chromium): the build stops. This happens after an Electron update: `desktop/licenze/LEGGIMI-LGPL.txt` must be updated with the new Electron and Chromium versions, the links to their sources and the FFmpeg revision (the `ffmpeg_revision` line in the `DEPS` file of that Chromium version). That file tells whoever receives the program where to find the sources of the LGPL parts, as their licence requires.
- **"Manca il file LICENSE"** (the LICENSE file is missing): appears only if someone removed the `LICENSE` file (MIT licence). The package is built, but without that file **don't give it to others**.
- **"no code signing certificate configured"** (or similar): the program is not signed, so SmartScreen will appear. See the next section.

To try the program without building the installer: `npm run desktop`.

**Do not change** `appId` and `productName` in `electron-builder.yml` after giving the program to others: the uninstaller depends on `appId`, the projects folder on `productName`. If you change them, people who update would end up with two programs or with "vanished" projects (they stay on disk in another folder).

## Code signing (optional)

Signing the installer and the program with a **code signing certificate** (Authenticode) makes Windows show the publisher's name instead of "unknown" and lets you notice if the file has been modified. It is not mandatory: Lampalux works the same without it.

Don't expect signing to make the SmartScreen warning disappear right away: SmartScreen also decides based on the "reputation" of the publisher and the file, which grows over time and with downloads.

### What you need

- A **Windows code signing certificate** in your name or your organisation's, bought from a certificate authority, or a cloud signing service such as Microsoft's **Azure Trusted Signing**. It costs money, usually as a yearly subscription, and the authority verifies your identity before issuing it.
- Depending on the type, the certificate may be a password-protected `.pfx`/`.p12` file, sit on a **hardware token**, or live in a cloud service.
- Your provider's instructions for using it.

### How it connects to `npm run dist:win`

`npm run dist:win` uses electron-builder, which signs by itself if it finds the certificate in the **environment variables** of the PowerShell window you run it from:

- `WIN_CSC_LINK` (or `CSC_LINK`): the path of the `.pfx` file, or its content in base64;
- `WIN_CSC_KEY_PASSWORD` (or `CSC_KEY_PASSWORD`): the certificate password.

For hardware tokens and Azure Trusted Signing, electron-builder has dedicated settings (`win.sign` in `electron-builder.yml`, with `type` `hsm`, `pkcs11` or `azure`): see the official documentation, <https://www.electron.build/docs/features/code-signing/code-signing-win/>.

Rules of caution:

- **The certificate and its password are yours alone.** Set them yourself, in your own PowerShell window, and never write them in a project file (`electron-builder.yml`, `package.json`, scripts) or in a commit.
- **Don't give them to any automated assistant** and don't paste them into a chat: no Lampalux procedure will ask you for them.
- After signing, recompute the fingerprints: `npm run dist:win` writes `SHA256SUMS.txt` at the end, so they are already those of the signed files.

To check a file's signature: right-click → **Properties** → **Digital Signatures** tab (the tab only appears on signed files).

## Sources

- Variables `WIN_CSC_LINK`, `WIN_CSC_KEY_PASSWORD` and `win.sign`: electron-builder documentation (<https://www.electron.build/docs/features/code-signing/code-signing-win/>).
- Folders, file names and sizes: measured with version 0.1.0. Desktop and Start menu shortcuts and opening the program at the end of installation: default behaviour of electron-builder's "one-click" installer.
- Windows names in this guide ("Windows protected your PC", "More info", "Run anyway", "Settings → Apps → Installed apps"…): those of English Windows 11.
