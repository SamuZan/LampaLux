// @vitest-environment jsdom
// Revisione R11: «Scarica PNG» nello step 7 scarica davvero l'immagine della vista veloce, con lo
// stesso salvataggio del pulsante sopra l'anteprima; senza anteprima 3D il pulsante è spento.
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import testi from '../src/i18n/it.json';

const scaricaFile = vi.hoisted(() => vi.fn());
vi.mock('../src/export/scarica.ts', () => ({ scaricaFile }));

const { Step7Export } = await import('../src/steps/Step7Export.tsx');
const { registraCattura } = await import('../src/store/realistica.ts');

function pulsantePng(): HTMLButtonElement {
  fireEvent.click(screen.getByRole('button', { name: testi.passoExport.titoloDownload }));
  return screen.getByRole('button', { name: testi.passoExport.pngScarica });
}

beforeAll(() => {
  // jsdom non ha matchMedia (Richiudibile).
  window.matchMedia = (query: string) =>
    ({
      matches: query.includes('reduce'),
      media: query,
      onchange: null,
      addEventListener: () => {},
      removeEventListener: () => {},
      addListener: () => {},
      removeListener: () => {},
      dispatchEvent: () => false,
    }) as MediaQueryList;
});

afterEach(() => {
  cleanup();
  act(() => registraCattura(null));
  scaricaFile.mockReset();
});

describe('step 7, Scarica PNG', () => {
  it('senza anteprima 3D il pulsante è spento', () => {
    render(<Step7Export />);
    expect(pulsantePng().disabled).toBe(true);
  });

  it('scarica il PNG della vista veloce e lo dice', async () => {
    const blob = new Blob(['png'], { type: 'image/png' });
    act(() => registraCattura(() => Promise.resolve({ blob, larghezzaPx: 640, altezzaPx: 480 })));
    render(<Step7Export />);
    const pulsante = pulsantePng();
    expect(pulsante.disabled).toBe(false);
    fireEvent.click(pulsante);
    await waitFor(() => expect(scaricaFile).toHaveBeenCalledTimes(1));
    const [file, nome] = scaricaFile.mock.calls[0] as [Blob, string];
    expect(file).toBe(blob);
    expect(nome).toMatch(/-veloce-640x480\.png$/);
    expect(await screen.findByText(new RegExp(testi.passoExport.pngNota))).toBeTruthy();
  });
});

describe('step 7, file da stampare e guida', () => {
  it('i file da stampare si vedono subito e nessun pulsante è senza nome', () => {
    render(<Step7Export />);
    expect(
      screen
        .getByRole('button', { name: testi.progetto.esporta3mf })
        .classList.contains('primario'),
    ).toBe(true);
    screen.getByRole('button', { name: testi.progetto.esportaStl });
    for (const t of ['titoloStampa', 'titoloDownload', 'titoloSlicer'] as const)
      fireEvent.click(screen.getByRole('button', { name: new RegExp(`^${testi.passoExport[t]}`) }));
    for (const b of document.querySelectorAll('button'))
      expect(b.textContent || b.getAttribute('aria-label')).toBeTruthy();
  });
});
