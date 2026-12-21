import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  apribileFuori,
  eUrlApp,
  ORIGINE_APP,
  percorsoInDist,
  tipoMime,
} from '../desktop/percorsi.ts';

/** Guscio desktop (compito 11.1): URL `app://lampalux/…` → file dentro `dist/`. */

const DIST = resolve('/progetto/lampalux/dist');
const p = (url: string) => percorsoInDist(url, DIST);
const indice = join(DIST, 'index.html');

describe('percorsoInDist: casi normali', () => {
  it('serve i file di dist/', () => {
    expect(p(`${ORIGINE_APP}/assets/index-Dd6OQHuj.js`)).toBe(
      join(DIST, 'assets', 'index-Dd6OQHuj.js'),
    );
    expect(p(`${ORIGINE_APP}/assets/manifold-BE4c7gO-.wasm`)).toBe(
      join(DIST, 'assets', 'manifold-BE4c7gO-.wasm'),
    );
    expect(p(`${ORIGINE_APP}/THIRD_PARTY_LICENSES.txt`)).toBe(
      join(DIST, 'THIRD_PARTY_LICENSES.txt'),
    );
    expect(p(`${ORIGINE_APP}/icone/logo.svg`)).toBe(join(DIST, 'icone', 'logo.svg'));
  });

  it('la radice e le rotte senza estensione tornano index.html', () => {
    expect(p(`${ORIGINE_APP}/`)).toBe(indice);
    expect(p(ORIGINE_APP)).toBe(indice);
    expect(p(`${ORIGINE_APP}/forma`)).toBe(indice);
    expect(p(`${ORIGINE_APP}/passo/3/`)).toBe(indice);
    expect(p(`${ORIGINE_APP}/index.html`)).toBe(indice);
  });

  it('ignora query e frammento', () => {
    expect(p(`${ORIGINE_APP}/assets/a.js?v=2#x`)).toBe(join(DIST, 'assets', 'a.js'));
    expect(p(`${ORIGINE_APP}/#progetto=abc`)).toBe(indice);
    expect(p(`${ORIGINE_APP}/?lingua=en#installa`)).toBe(indice);
  });

  it('decodifica i caratteri codificati leciti', () => {
    expect(p(`${ORIGINE_APP}/assets/nome%20con%20spazi.png`)).toBe(
      join(DIST, 'assets', 'nome con spazi.png'),
    );
  });

  it('accetta l host in maiuscolo (Chromium lo normalizza)', () => {
    expect(p('app://LAMPALUX/assets/a.js')).toBe(join(DIST, 'assets', 'a.js'));
  });
});

describe('percorsoInDist: niente fuori da dist/', () => {
  it('altri schemi o host', () => {
    expect(p('https://lampalux/index.html')).toBeNull();
    expect(p('file:///C:/Windows/win.ini')).toBeNull();
    expect(p('app://altro/index.html')).toBeNull();
    expect(p('app://lampalux:8080/index.html')).toBeNull();
    expect(p('app://utente@lampalux/index.html')).toBeNull();
    expect(p('non è un url')).toBeNull();
  });

  it('`..` normalizzato dal parser resta dentro dist/', () => {
    expect(p(`${ORIGINE_APP}/../../segreto.txt`)).toBe(join(DIST, 'segreto.txt'));
    expect(p(`${ORIGINE_APP}/assets/../../../segreto.txt`)).toBe(join(DIST, 'segreto.txt'));
  });

  it('`%2e%2e` e barre codificate', () => {
    expect(p(`${ORIGINE_APP}/%2e%2e/segreto.txt`)).toBe(join(DIST, 'segreto.txt'));
    expect(p(`${ORIGINE_APP}/%2E%2E/%2e%2e/segreto.txt`)).toBe(join(DIST, 'segreto.txt'));
    expect(p(`${ORIGINE_APP}/..%2fsegreto.txt`)).toBeNull();
    expect(p(`${ORIGINE_APP}/..%2Fsegreto.txt`)).toBeNull();
    expect(p(`${ORIGINE_APP}/assets/%2e%2e%2f%2e%2e%2fsegreto.txt`)).toBeNull();
    expect(p(`${ORIGINE_APP}/.%2e/segreto.txt`)).toBe(join(DIST, 'segreto.txt'));
  });

  it('barre rovesciate, anche codificate', () => {
    expect(p(`${ORIGINE_APP}/assets\\..\\..\\segreto.txt`)).toBeNull();
    expect(p(`${ORIGINE_APP}/..%5c..%5csegreto.txt`)).toBeNull();
    expect(p(`${ORIGINE_APP}/assets%5Ca.js`)).toBeNull();
  });

  it('unità Windows e percorsi assoluti', () => {
    expect(p(`${ORIGINE_APP}/C:/Windows/win.ini`)).toBeNull();
    expect(p(`${ORIGINE_APP}/C%3A/Windows/win.ini`)).toBeNull();
    expect(p(`${ORIGINE_APP}/c:%5cWindows%5cwin.ini`)).toBeNull();
    expect(p(`${ORIGINE_APP}//server/condivisa/a.txt`)).toBeNull();
    expect(p(`${ORIGINE_APP}/%2fetc/passwd.txt`)).toBeNull();
  });

  it('nomi che Windows accorcia, caratteri nulli e codifiche rotte', () => {
    expect(p(`${ORIGINE_APP}/..%20/segreto.txt`)).toBeNull();
    expect(p(`${ORIGINE_APP}/assets./a.js`)).toBeNull();
    expect(p(`${ORIGINE_APP}/a.js%00.png`)).toBeNull();
    expect(p(`${ORIGINE_APP}/%E0%A4%A.js`)).toBeNull();
    expect(p(`${ORIGINE_APP}/file.js:stream`)).toBeNull();
  });
});

describe('eUrlApp e apribileFuori (navigazione e link esterni)', () => {
  it('solo app://lampalux è dell app', () => {
    expect(eUrlApp(`${ORIGINE_APP}/`)).toBe(true);
    expect(eUrlApp(`${ORIGINE_APP}/#progetto=abc`)).toBe(true);
    expect(eUrlApp('app://altro/')).toBe(false);
    expect(eUrlApp('app://lampalux:1/')).toBe(false);
    expect(eUrlApp('https://lampalux/')).toBe(false);
    expect(eUrlApp('file:///C:/')).toBe(false);
    expect(eUrlApp('')).toBe(false);
  });

  it('fuori si apre solo https:', () => {
    expect(apribileFuori('https://www.openstreetmap.org/')).toBe(true);
    expect(apribileFuori('http://esempio.it/')).toBe(false);
    expect(apribileFuori('file:///C:/Windows/system32/calc.exe')).toBe(false);
    expect(apribileFuori('mailto:a@b.it')).toBe(false);
    expect(apribileFuori('javascript:alert(1)')).toBe(false);
    expect(apribileFuori('ms-settings:privacy')).toBe(false);
    expect(apribileFuori('non un url')).toBe(false);
  });
});

describe('tipoMime', () => {
  it('tipi giusti per i file dell app', () => {
    expect(tipoMime('a.html')).toBe('text/html; charset=utf-8');
    expect(tipoMime('a.js')).toBe('text/javascript; charset=utf-8');
    expect(tipoMime('a.mjs')).toBe('text/javascript; charset=utf-8');
    expect(tipoMime('manifold.WASM')).toBe('application/wasm');
    expect(tipoMime('a.json')).toBe('application/json; charset=utf-8');
    expect(tipoMime('manifest.webmanifest')).toBe('application/manifest+json; charset=utf-8');
    expect(tipoMime('font.woff2')).toBe('font/woff2');
    expect(tipoMime('font.woff')).toBe('font/woff');
    expect(tipoMime('stile.css')).toBe('text/css; charset=utf-8');
    expect(tipoMime('logo.svg')).toBe('image/svg+xml');
    expect(tipoMime('senza-estensione')).toBe('application/octet-stream');
  });
});
