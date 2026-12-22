// @vitest-environment jsdom
// Livelli texture nell'editor della litofania, step 2 (compito 13.6).
import 'fake-indexeddb/auto';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import testi from '../src/i18n/it.json';
import { Step2Forma } from '../src/steps/Step2Forma.tsx';
import { creaProgettoPredefinito, nuovoLivelloTexture } from '../src/store/predefiniti.ts';
import { useApp } from '../src/store/progetto.ts';
import type { LivelloTexture } from '../src/store/schema.ts';

const t = testi.passoForma.parete.livelli;
const tx = testi.passoTipo.texture;
const livelli = () => useApp.getState().progetto.paralume.parete.rilievo.livelli;
const primo = () => livelli()[0] as LivelloTexture;

const anteprima = vi.hoisted(() => ({ calcola: vi.fn(), disegna: vi.fn() }));
vi.mock('../src/ui/anteprimaLitofania.ts', async (originale) => ({
  ...(await originale<typeof import('../src/ui/anteprimaLitofania.ts')>()),
  calcolaAnteprima: anteprima.calcola,
  disegnaMappa: anteprima.disegna,
  caricaFontLivelli: () => Promise.resolve(),
}));

function apri(iniziali: LivelloTexture[] = []) {
  const p = creaProgettoPredefinito('Prova');
  p.paralume.parete.rilievo = { attivo: true, profonditaMm: 1.5, livelli: iniziali };
  useApp.setState({ progetto: p });
  render(<Step2Forma />);
  fireEvent.click(screen.getByRole('button', { name: testi.passoForma.parete.titolo }));
}
const premi = (name: string) => fireEvent.click(screen.getByRole('button', { name }));

beforeEach(() => {
  anteprima.calcola.mockReset().mockResolvedValue(null);
  anteprima.disegna.mockReset();
  vi.stubGlobal('matchMedia', () => ({ matches: true }));
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      disconnect() {}
    },
  );
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('livello texture', () => {
  it('si aggiunge, si sceglie dal catalogo e tiene la profondità del rilievo', async () => {
    apri();
    premi(t.aggiungiTexture);
    expect(primo()).toMatchObject({ tipo: 'texture', sorgente: { tipo: 'motivo' } });
    // Copre tutto: sul disegno non c'è un riquadro da trascinare.
    expect(document.querySelector('[data-livello]')).toBeNull();
    fireEvent.click(await screen.findByRole('radio', { name: testi.texture.nomi.mattoni }));
    expect(primo().sorgente).toEqual({ tipo: 'catalogo', id: 'mattoni' });
    expect(primo()).not.toHaveProperty('profonditaMm');
    expect(useApp.getState().progetto.paralume.parete.rilievo.profonditaMm).toBe(1.5);
    // La base non cambia.
    expect(useApp.getState().progetto.lampada.base.texture.sorgente).toEqual({ tipo: 'nessuna' });
    fireEvent.click(screen.getByRole('switch', { name: tx.ruota }));
    expect(primo().ruotata).toBe(true);
    expect(document.body.textContent).toContain('più rilievo significa meno luce');
  });

  it('due livelli: si modifica quello scelto nell’elenco; elimina toglie il pannello', async () => {
    const [a, b] = [nuovoLivelloTexture(), nuovoLivelloTexture()];
    apri([a, { ...b, sorgente: { tipo: 'catalogo', id: 'mattoni' } }]);
    expect(screen.queryByRole('group', { name: tx.catalogo })).toBeNull();
    premi(
      t.seleziona.replace('{nome}', t.texture.replace('{nome}', testi.texture.motivi.godronatura)),
    );
    fireEvent.click(screen.getByRole('switch', { name: tx.inverti }));
    expect(livelli().map((l) => l.tipo === 'texture' && l.invertita)).toEqual([true, false]);
    // L'elenco parte da quello in cima: l'ultimo «Elimina» è del primo livello.
    const elimina = screen.getAllByRole('button', { name: t.elimina });
    fireEvent.click(elimina.at(-1) as HTMLElement);
    expect(livelli().map((l) => l.id)).toEqual([b.id]);
    await waitFor(() => expect(screen.queryByRole('group', { name: tx.catalogo })).toBeNull());
  });

  it('anteprima: una modifica durante il calcolo si disegna appena finisce', async () => {
    const finisci: (() => void)[] = [];
    anteprima.calcola.mockImplementation(
      () => new Promise((fatto) => finisci.push(() => fatto(null))),
    );
    apri([nuovoLivelloTexture()]);
    await waitFor(() => expect(finisci).toHaveLength(1));
    premi(
      t.seleziona.replace('{nome}', t.texture.replace('{nome}', testi.texture.motivi.godronatura)),
    );
    fireEvent.click(screen.getByRole('switch', { name: tx.inverti }));
    expect(finisci).toHaveLength(1);
    finisci[0]?.();
    await waitFor(() => expect(finisci).toHaveLength(2));
    expect(anteprima.calcola.mock.lastCall?.[0]).toMatchObject([{ invertita: true }]);
    finisci[1]?.();
    // Le miniature del catalogo hanno una mappa vera; l'anteprima finta è null.
    const disegni = () => anteprima.disegna.mock.calls.filter(([, mappa]) => mappa === null);
    await waitFor(() => expect(disegni()).toHaveLength(2));
  });
});
