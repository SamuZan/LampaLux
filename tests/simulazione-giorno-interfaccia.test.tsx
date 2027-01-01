// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ControlliGiorno } from '../src/steps/ControlliGiorno.tsx';
import { AvvisiGiorno, PannelloGiorno } from '../src/steps/PannelloGiorno.tsx';
import { livelloLucePerId, LIVELLO_LUCE_PREDEFINITO } from '../src/data/livelliLuce.ts';
import { creaProgettoPredefinito } from '../src/store/predefiniti.ts';
import { ID_STEP, useApp } from '../src/store/progetto.ts';

function prepara(luogo: [number, number] | null) {
  const p = creaProgettoPredefinito('Prova');
  p.simulazione.modalita = 'giorno';
  p.simulazione.data = '2026-06-21';
  p.stanza.geo.latitudine = luogo?.[0] ?? null;
  p.stanza.geo.longitudine = luogo?.[1] ?? null;
  useApp.setState({ progetto: p, stepCorrente: 5 });
}

beforeEach(() => {
  vi.stubGlobal('matchMedia', () => ({ matches: true }));
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('simulazione di giorno', () => {
  it('senza luogo un avviso sempre in vista porta allo step della stanza', () => {
    prepara(null);
    render(<AvvisiGiorno />);
    fireEvent.click(screen.getByRole('button', { name: 'Indica il luogo' }));
    expect(useApp.getState().stepCorrente).toBe(ID_STEP.indexOf('stanza'));
  });

  it('con il luogo niente avviso; alba e tramonto si leggono a sezione chiusa', () => {
    prepara([45, 9]);
    render(
      <>
        <AvvisiGiorno />
        <PannelloGiorno livello={livelloLucePerId(LIVELLO_LUCE_PREDEFINITO)} />
      </>,
    );
    expect(screen.queryByRole('button', { name: 'Indica il luogo' })).toBeNull();
    screen.getByRole('button', {
      name: /^Sole e luce del giorno: ?sole \d{1,2}:\d\d–\d\d:\d\d$/,
      expanded: false,
    });
  });

  it('animazione e video partono chiusi; l’animazione in corso si legge accanto al titolo', () => {
    prepara([45, 9]);
    render(<ControlliGiorno />);
    expect(screen.queryByRole('button', { name: 'Registra video' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Animazione e video', expanded: false }));
    screen.getByRole('button', { name: 'Registra video' });
    fireEvent.click(screen.getByRole('button', { name: "Avvia l'animazione dell'ora" }));
    screen.getByRole('button', { name: /^Animazione e video: ?in corso$/ });
  });
});
