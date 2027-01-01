import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import { defineConfig } from 'vitest/config';
import {
  VARIABILE_BASE,
  VARIABILE_ORIGINE,
  campiManifestBase,
  indirizzoSito,
  normalizzaBase,
} from './src/app/baseSito.ts';
import testi from './src/i18n/it.json' with { type: 'json' };

// Cartella da cui si serve l'app (compito 12.1): `/` salvo LAMPALUX_BASE, che
// `npm run build:pages` (scripts/build-pages.mjs) imposta a `/LampaLux/` per GitHub Pages.
const base = normalizzaBase(process.env[VARIABILE_BASE]);
// Indirizzo per i <meta> dell'anteprima (revisione R12): assoluto solo nella build per Pages,
// che imposta anche LAMPALUX_ORIGINE; altrimenti la base, come prima.
const sito = indirizzoSito(process.env[VARIABILE_ORIGINE], base);

export default defineConfig({
  base,
  plugins: [
    react(),
    // index.html: %LAMPALUX_SITO% → indirizzo del sito; og:url solo se l'indirizzo è assoluto
    // (molti siti ignorano gli URL relativi nei <meta>, e la build normale non ha un indirizzo).
    {
      name: 'lampalux-indirizzo-sito',
      transformIndexHtml(html: string) {
        const pagina = html.replaceAll('%LAMPALUX_SITO%', sito);
        if (!sito.startsWith('https://')) return pagina;
        return {
          html: pagina,
          tags: [{ tag: 'meta', attrs: { property: 'og:url', content: sito }, injectTo: 'head' }],
        };
      },
    },
    // App installabile e offline (compito 8.1a). Il service worker si registra dal codice
    // dell'app (src/app/pwa.ts, solo in produzione) e non ricarica mai la pagina da solo: una
    // nuova versione si attiva solo quando l'utente preme «Aggiorna».
    VitePWA({
      registerType: 'prompt',
      injectRegister: false,
      manifest: {
        name: testi.app.titolo,
        short_name: testi.app.nomeBreve,
        description: testi.app.descrizione,
        lang: 'it',
        // L'app parte dalla pagina di inizio e controlla tutta la sua cartella. Con la base `/`
        // i tre valori restano `/`, come prima di 12.1 (identità dell'app già installata).
        ...campiManifestBase(base),
        display: 'standalone',
        // --sfondo di notte (src/app/app.css): l'app si apre sulla pagina di inizio, sempre scura.
        theme_color: '#0b0b0d',
        background_color: '#0b0b0d',
        icons: [
          { src: 'icone/icona-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icone/icona-512.png', sizes: '512x512', type: 'image/png' },
          {
            src: 'icone/icona-maskable-512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
          },
        ],
      },
      // Le icone del manifest e il manifest stesso li mette in precache il plugin; qui gli altri
      // file di public/ che l'app usa.
      includeAssets: ['icone/logo.svg', 'icone/apple-touch-icon-180.png'],
      workbox: {
        // Tutto quello che l'app può chiedere al server: pagina, chunk (anche pigri e worker),
        // WASM di manifold, font, texture del catalogo, testo delle licenze. Nessuna risorsa esterna, nessuna cache a
        // runtime: offline funziona tutto tranne i link che l'utente apre (src/ui/LinkEsterno).
        globPatterns: ['**/*.{html,js,css,wasm,woff2,txt,webp}'],
        globIgnores: ['**/*.map'],
        // Limite per file lasciato ai 2 MiB predefiniti: il file più grande è il chunk di three.js
        // (737 kB), poi manifold.wasm (541 kB). Misure in docs/architettura.md, «App installabile e offline».
        navigateFallback: 'index.html',
        // Revisione R8: alla prima apertura il service worker appena attivato prende subito la
        // pagina, così i chunk pigri (Crediti, confronto, path tracer) arrivano dalla cache anche
        // se la rete cade prima di ricaricare. Non attiva gli aggiornamenti da solo (niente
        // skipWaiting): una nuova versione aspetta sempre «Aggiorna».
        clientsClaim: true,
      },
      devOptions: { enabled: false },
    }),
  ],
  server: {
    port: 5173,
    strictPort: true,
  },
  build: {
    rolldownOptions: {
      output: {
        // Librerie grandi in chunk propri (compito 7.7): il browser le tiene in cache tra un
        // aggiornamento e l'altro dell'app, e three.js si scarica solo con l'anteprima 3D.
        codeSplitting: {
          groups: [
            { name: 'react', test: /node_modules\/(react|react-dom|scheduler)\// },
            { name: 'three', test: /node_modules\/three\// },
            {
              name: 'r3f',
              test: /node_modules\/(@react-three|react-reconciler|three-stdlib|its-fine|react-use-measure|suspend-react)\//,
            },
          ],
        },
      },
    },
  },
  worker: {
    // La geometria gira in Web Worker che importano moduli ES (manifold-3d).
    format: 'es',
  },
  optimizeDeps: {
    // L'anteprima 3D è caricata in modo pigro: senza questo elenco Vite scoprirebbe queste
    // dipendenze solo al primo import e le ri-ottimizzerebbe, duplicando React nella pagina.
    include: ['three', '@react-three/fiber', '@react-three/drei', 'three-gpu-pathtracer'],
    // manifold-3d carica il proprio file .wasm: il pre-bundling ne romperebbe il percorso.
    exclude: ['manifold-3d'],
  },
  test: {
    include: ['tests/**/*.test.ts', 'tests/**/*.test.tsx', 'src/**/*.test.ts'],
    environment: 'node',
    setupFiles: ['tests/setup.ts'],
  },
});
