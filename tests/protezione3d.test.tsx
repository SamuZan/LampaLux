// @vitest-environment jsdom
// Revisione R11: senza WebGL l'anteprima 3D diventa un messaggio invece di svuotare tutta l'app.
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Protezione3D } from '../src/render/Protezione3D.tsx';
import testi from '../src/i18n/it.json';

function Lancia({ messaggio }: { messaggio: string }): never {
  throw new Error(messaggio);
}

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('Protezione3D', () => {
  it('senza errori mostra l’anteprima', () => {
    render(
      <Protezione3D>
        <p>scena</p>
      </Protezione3D>,
    );
    expect(screen.getByText('scena')).toBeTruthy();
  });

  it('senza WebGL mostra il messaggio sulla scheda video, il resto resta', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    render(
      <main>
        <Protezione3D>
          <Lancia messaggio="THREE.WebGLRenderer: Error creating WebGL context." />
        </Protezione3D>
        <button type="button">Avanti</button>
      </main>,
    );
    expect(screen.getByRole('alert').textContent).toBe(testi.anteprima.senzaWebgl);
    expect(screen.getByRole('button', { name: 'Avanti' })).toBeTruthy();
  });

  it('un altro errore mostra il messaggio generico', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    render(
      <Protezione3D classe="nota">
        <Lancia messaggio="qualcos'altro" />
      </Protezione3D>,
    );
    const avviso = screen.getByRole('alert');
    expect(avviso.textContent).toBe(testi.anteprima.errore);
    expect(avviso.className).toBe('nota');
  });

  it('riconosce anche il contesto WebGL perso', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    render(
      <Protezione3D>
        <Lancia messaggio="webgl context lost" />
      </Protezione3D>,
    );
    expect(screen.getByRole('alert').textContent).toBe(testi.anteprima.senzaWebgl);
  });

  it('con onErrore avvisa chi la usa e non disegna il messaggio (vetrina dell’inizio)', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const onErrore = vi.fn();
    render(
      <main>
        <Protezione3D onErrore={onErrore}>
          <Lancia messaggio="THREE.WebGLRenderer: Error creating WebGL context." />
        </Protezione3D>
        <p>sagoma</p>
      </main>,
    );
    expect(onErrore).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.getByText('sagoma')).toBeTruthy();
  });
});
