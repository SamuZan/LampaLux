// @vitest-environment jsdom
// Compito 11.2: l'app sa di essere nella versione per Windows (schema app://) e solo lì nasconde
// service worker, «Installa l'app» e la pagina #installa.
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { inDesktop } from '../src/app/desktop.ts';
import { leggiRotta } from '../src/app/rotte.ts';
import { VoceInstalla } from '../src/app/VoceInstalla.tsx';
import { version } from '../package.json';
import testi from '../src/i18n/it.json';

const registerSW = vi.hoisted(() => vi.fn(() => async () => {}));
vi.mock('virtual:pwa-register', () => ({ registerSW }));

function fingiProtocollo(protocol: string) {
  vi.stubGlobal('location', { ...window.location, protocol });
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  registerSW.mockClear();
  Reflect.deleteProperty(navigator, 'serviceWorker');
});

describe('inDesktop()', () => {
  it('è vero solo con lo schema app: del guscio', () => {
    fingiProtocollo('app:');
    expect(inDesktop()).toBe(true);
    for (const protocol of ['https:', 'http:', 'file:']) {
      fingiProtocollo(protocol);
      expect(inDesktop()).toBe(false);
    }
  });
});

describe('service worker', () => {
  // avviaPwa registra il service worker solo in produzione e con navigator.serviceWorker.
  async function avviaInProduzione() {
    vi.stubEnv('PROD', true);
    Object.defineProperty(navigator, 'serviceWorker', { value: {}, configurable: true });
    vi.stubGlobal('matchMedia', () => ({ matches: false }));
    const spia = vi.spyOn(window, 'addEventListener');
    try {
      const { avviaPwa } = await import('../src/app/pwa.ts');
      avviaPwa();
      // Il modulo del service worker si carica con import(): lascia finire il caricamento.
      await new Promise((fine) => setTimeout(fine, 50));
      return spia.mock.calls.map(([tipo]) => tipo);
    } finally {
      spia.mockRestore();
    }
  }

  it('nell’app web si registra e si ascolta beforeinstallprompt', async () => {
    fingiProtocollo('https:');
    const ascoltati = await avviaInProduzione();
    expect(registerSW).toHaveBeenCalledOnce();
    expect(ascoltati).toContain('beforeinstallprompt');
  });

  it('ricontrolla la versione ogni dieci minuti mentre la pagina è aperta', async () => {
    fingiProtocollo('https:');
    await avviaInProduzione();
    const opzioni = (registerSW.mock.calls as unknown[][])[0]?.[0] as {
      onRegisteredSW: (url: string, r: { update: () => Promise<void> }) => void;
    };
    vi.useFakeTimers();
    try {
      const update = vi.fn(() => Promise.resolve());
      opzioni.onRegisteredSW('/sw.js', { update });
      vi.advanceTimersByTime(9 * 60_000);
      expect(update).not.toHaveBeenCalled();
      vi.advanceTimersByTime(60_000);
      expect(update).toHaveBeenCalledOnce();
    } finally {
      vi.useRealTimers();
    }
  });

  it('nel desktop non si registra e beforeinstallprompt non si ascolta', async () => {
    fingiProtocollo('app:');
    const ascoltati = await avviaInProduzione();
    expect(registerSW).not.toHaveBeenCalled();
    expect(ascoltati).not.toContain('beforeinstallprompt');
  });
});

describe('voce «Installa l’app»', () => {
  it('nell’app web è un link alla pagina #installa', () => {
    fingiProtocollo('https:');
    render(<VoceInstalla />);
    expect(screen.getByRole('link', { name: testi.info.installa }).getAttribute('href')).toBe(
      '#installa',
    );
    expect(leggiRotta('#installa')).toEqual({ pagina: 'installa' });
  });

  it('nel desktop non c’è: al suo posto la versione per Windows', () => {
    fingiProtocollo('app:');
    render(<VoceInstalla />);
    expect(screen.queryByRole('link')).toBeNull();
    expect(screen.queryByText(testi.info.installa)).toBeNull();
    expect(screen.getByText(`Versione per Windows ${version}`)).toBeTruthy();
    // Anche scrivendo l'indirizzo a mano si resta sulla pagina di inizio.
    expect(leggiRotta('#installa')).toEqual({ pagina: 'inizio' });
  });
});
