import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
// Font inclusi nell'app (SIL OFL 1.1, crediti in src/data/credits.manual.json).
import '@fontsource-variable/atkinson-hyperlegible-next';
import '@fontsource-variable/bricolage-grotesque/standard.css';
import '@fontsource/marcellus/index.css';
import { App } from './app/App.tsx';
import { ProtezioneApp } from './app/ProtezioneApp.tsx';
import { avviaPwa } from './app/pwa.ts';
import { applicaTemaSalvato } from './app/tema.ts';
import { LINGUA } from './i18n/lingua.ts';

// index.html nasce in italiano: la lingua scelta va sul documento per lettori di schermo e sillabazione.
document.documentElement.lang = LINGUA;
applicaTemaSalvato();
avviaPwa();

const rootElement = document.getElementById('root');
if (!rootElement) {
  throw new Error('Elemento #root mancante in index.html');
}

createRoot(rootElement).render(
  <StrictMode>
    <ProtezioneApp>
      <App />
    </ProtezioneApp>
  </StrictMode>,
);
