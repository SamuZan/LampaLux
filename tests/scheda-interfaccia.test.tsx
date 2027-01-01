// @vitest-environment jsdom
// Scheda riepilogativa (compito 7.4b) dallo step 7: si apre, si stampa, i prezzi aggiornano i costi
// senza rifare i calcoli, si chiude con Esc e ridà il focus.
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeAll, expect, it, vi } from 'vitest';
import testi from '../src/i18n/it.json';
import type { CalcolatoriLocali } from './aiuti/calcolatoriLocali.ts';
import { calcolatoriLocali } from './aiuti/calcolatoriLocali.ts';
import { limiteTempoMs } from './limiteTempo.ts';

const locale = vi.hoisted(() => ({
  calc: null as CalcolatoriLocali | null,
  termina: vi.fn(),
}));
vi.mock('../src/confronto/calcolatoriWorker.ts', () => ({
  calcolatoriWorker: () => locale.calc,
  terminaCalcolatori: locale.termina,
}));

const { Step7Export } = await import('../src/steps/Step7Export.tsx');
const { useApp } = await import('../src/store/progetto.ts');
const { ESEMPI, progettoDaEsempio } = await import('../src/store/esempi.ts');
const { registraCattura } = await import('../src/store/realistica.ts');

const t = testi.scheda;
const ATTESA = { timeout: limiteTempoMs(30_000) };

beforeAll(async () => {
  locale.calc = await calcolatoriLocali();
  window.matchMedia = (query: string) =>
    ({
      matches: query.includes('reduce'),
      media: query,
      addEventListener: () => {},
      removeEventListener: () => {},
    }) as unknown as MediaQueryList;
  window.print = vi.fn();
  URL.createObjectURL = () => 'blob:lampada';
  URL.revokeObjectURL = vi.fn();
});

afterEach(() => {
  cleanup();
  act(() => registraCattura(null));
});

it(
  'si apre, mostra immagine e dati, si stampa e si chiude',
  async () => {
    const esempio = ESEMPI[0];
    if (!esempio) throw new Error('nessun esempio');
    const progetto = progettoDaEsempio(esempio);
    const titolo = document.title;
    act(() => {
      useApp.getState().apriProgetto(progetto, 'salvato');
      registraCattura(() =>
        Promise.resolve({ blob: new Blob(['png']), larghezzaPx: 1920, altezzaPx: 1080 }),
      );
    });
    render(
      <div className="app">
        <Step7Export />
      </div>,
    );
    const apri = screen.getByRole('button', { name: t.apri });
    apri.focus();
    fireEvent.click(apri);

    const finestra = await screen.findByRole('dialog', undefined, ATTESA);
    const stampa = within(finestra).getByRole<HTMLButtonElement>('button', { name: t.stampa });
    expect(stampa.disabled).toBe(true);
    await waitFor(() => expect(stampa.disabled).toBe(false), ATTESA);

    within(finestra).getByRole('heading', { level: 2, name: progetto.meta.nome });
    for (const nome of Object.values(t.titoli))
      within(finestra).getByRole('heading', { level: 3, name: nome });
    expect(within(finestra).getByRole('img').getAttribute('src')).toBe('blob:lampada');
    // L'app sotto è spenta e il PDF prende il nome del progetto.
    expect(document.querySelector('.app > *')?.hasAttribute('inert')).toBe(true);
    expect(document.title).toBe(progetto.meta.nome);

    // Un prezzo aggiorna il costo senza rifare i calcoli.
    const calcoli = locale.calc?.conteggi.paralume;
    expect(finestra.textContent).not.toContain('€ ');
    fireEvent.change(
      within(finestra).getByLabelText(testi.passoSimulazione.risultati.filamento.prezzo),
      { target: { value: '25' } },
    );
    expect(finestra.querySelector('.scheda-filamenti')?.textContent).toMatch(/g · \d+,\d\d €/);
    expect(locale.calc?.conteggi.paralume).toBe(calcoli);

    fireEvent.click(stampa);
    expect(window.print).toHaveBeenCalledTimes(1);

    fireEvent.keyDown(finestra, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(document.querySelector('.app > *')?.hasAttribute('inert')).toBe(false);
    expect(document.activeElement).toBe(apri);
    expect(document.title).toBe(titolo);
    expect(locale.termina).toHaveBeenCalled();
  },
  limiteTempoMs(60_000),
);
