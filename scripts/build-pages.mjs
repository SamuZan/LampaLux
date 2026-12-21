// Build per GitHub Pages (compito 12.1): come `vite build`, ma con la base `/LampaLux/`.
// Script Node invece di `set VAR=` / `VAR=…`, così funziona uguale in PowerShell e in Linux.
// vite.config.ts legge LAMPALUX_BASE e ne ricava base e manifest della PWA (src/app/baseSito.ts).
import { build } from 'vite';

// Indirizzo pubblico (decisione 12.0): https://samuzan.github.io/LampaLux/ (maiuscole comprese).
process.env.LAMPALUX_BASE ??= '/LampaLux/';
// Origine per gli URL assoluti dei <meta> dell'anteprima (og:url, og:image, twitter:image; R12).
process.env.LAMPALUX_ORIGINE ??= 'https://samuzan.github.io';
await build();
