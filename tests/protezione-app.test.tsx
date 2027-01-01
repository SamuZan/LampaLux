// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ProtezioneApp } from '../src/app/ProtezioneApp.tsx';
import testi from '../src/i18n/it.json';
import { caricaUltimoProgetto, elencaProgetti, salvaProgetto } from '../src/store/archivio.ts';
import { salvaEApriProgetto } from '../src/store/azioniProgetto.ts';
import { creaProgettoPredefinito } from '../src/store/predefiniti.ts';
import { useApp } from '../src/store/progetto.ts';

/** Errore non previsto: un messaggio con una via d'uscita invece della pagina vuota. */

const t = testi.app.errore;
const Rotto = (): never => {
  throw new Error('prova');
};

beforeEach(() => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('ProtezioneApp', () => {
  it('senza errori mostra l’app', () => {
    render(<ProtezioneApp>app</ProtezioneApp>);
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('«Riparti dall’inizio» non riapre il progetto, che resta nell’archivio', async () => {
    const progetto = creaProgettoPredefinito('Lampada rotta');
    await salvaProgetto(progetto);
    render(
      <ProtezioneApp>
        <Rotto />
      </ProtezioneApp>,
    );
    expect(screen.getByRole('alert').textContent).toContain(t.testo);
    fireEvent.click(screen.getByRole('button', { name: t.inizio }));
    await waitFor(async () => expect(await caricaUltimoProgetto()).toBeNull());
    expect((await elencaProgetti()).map((p) => p.nome)).toEqual(['Lampada rotta']);
  });
});

it('se il browser non può salvare, il progetto si apre lo stesso e risulta non salvato', async () => {
  vi.spyOn(IDBObjectStore.prototype, 'put').mockImplementation(() => {
    throw new DOMException('pieno', 'QuotaExceededError');
  });
  const progetto = creaProgettoPredefinito('Senza spazio');
  await salvaEApriProgetto(progetto);
  expect(useApp.getState().progetto.meta.nome).toBe('Senza spazio');
  expect(useApp.getState().statoSalvataggio).toBe('errore');
});
