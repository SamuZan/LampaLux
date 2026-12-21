// Build per GitHub Pages (compito 12.1): come `vite build`, ma con la base `/LampaLux/`.
// Script Node invece di `set VAR=` / `VAR=…`, così funziona uguale in PowerShell e in Linux.
// vite.config.ts legge LAMPALUX_BASE e ne ricava base e manifest della PWA (src/app/baseSito.ts).
import { build } from 'vite';

process.env.LAMPALUX_BASE ??= '/LampaLux/';
await build();
