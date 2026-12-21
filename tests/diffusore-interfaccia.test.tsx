// @vitest-environment jsdom
// Diffusore nell'interfaccia (compito 9.2c): sezione dello step 2 e filamento nello step 4.
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { FILAMENTI } from '../src/data/filamenti.ts';
import { LAMPADINE } from '../src/data/lampadine.ts';
import type { Lampadina } from '../src/data/schemaLampadina.ts';
import testi from '../src/i18n/it.json';
import { FilamentoDiffusore } from '../src/steps/FilamentoDiffusore.tsx';
import { SezioneDiffusore } from '../src/steps/SezioneDiffusore.tsx';
import { creaProgettoPredefinito } from '../src/store/predefiniti.ts';
import { useApp } from '../src/store/progetto.ts';
import { DIFFUSORE_PREDEFINITO, type Diffusore, type Progetto } from '../src/store/schema.ts';

afterEach(cleanup);

const t = testi.passoForma.diffusore;
const tm = testi.passoMateriale.diffusore;
const E27 = LAMPADINE.find((l) => l.base === 'E27' && l.sizeMm?.h != null) as Lampadina;

function paralume(
  diffusore: Partial<Diffusore> = {},
  attacco: Partial<Progetto['paralume']['attacco']> = {},
): Progetto['paralume'] {
  const p = creaProgettoPredefinito('Prova').paralume;
  return {
    ...p,
    diametroMm: 200,
    attacco: { ...p.attacco, ...attacco },
    diffusore: { ...DIFFUSORE_PREDEFINITO, attivo: true, ...diffusore },
  };
}

const testoPagina = () => document.body.textContent ?? '';

describe('sezione «Diffusore» dello step 2', () => {
  it('spento: solo l’interruttore, che lo accende', () => {
    const onCambia = vi.fn();
    render(
      <SezioneDiffusore
        paralume={paralume({ attivo: false })}
        lampadina={E27}
        modulo={null}
        onCambia={onCambia}
      />,
    );
    expect(screen.queryByText(testi.geometria.parametri.diametroDiffusoreMm.etichetta)).toBeNull();
    fireEvent.click(screen.getByRole('switch', { name: t.attivo }));
    expect(onCambia).toHaveBeenCalledWith({ attivo: true });
  });

  it('acceso: quattro slider, chiusura, incastro e dentino; lo slider cambia il campo giusto', () => {
    const onCambia = vi.fn();
    render(
      <SezioneDiffusore paralume={paralume()} lampadina={E27} modulo={null} onCambia={onCambia} />,
    );
    const sliders = screen.getAllByRole('slider');
    expect(sliders).toHaveLength(4);
    expect(screen.getByRole('switch', { name: t.dentino })).toBeTruthy();
    expect(testoPagina()).toContain(t.chiusure.cupola);
    expect(testoPagina()).toContain(t.incastri.baionetta);
    const diametro = screen.getByRole('slider', {
      name: testi.geometria.parametri.diametroDiffusoreMm.etichetta,
    });
    fireEvent.change(diametro, { target: { value: '90' } });
    expect(onCambia).toHaveBeenCalledWith({ diametroMm: 90 });
    // Con il dentino non si stampa in vase mode.
    expect(testoPagina()).not.toContain('vase mode');
  });

  it('baionetta: niente dentino; pressione senza dentino: vase mode e, appeso, l’avviso', () => {
    const { rerender } = render(
      <SezioneDiffusore
        paralume={paralume({ incastro: 'baionetta' })}
        lampadina={E27}
        modulo={null}
        onCambia={() => {}}
      />,
    );
    expect(screen.queryByRole('switch', { name: t.dentino })).toBeNull();
    rerender(
      <SezioneDiffusore
        paralume={paralume({ dentino: false }, { posizione: 'alto' })}
        lampadina={E27}
        modulo={null}
        onCambia={() => {}}
      />,
    );
    expect(testoPagina()).toContain('vase mode');
    expect(testoPagina()).toContain(t.appesoSenzaDentino);
  });

  it('diffusore stretto intorno alla lampadina: avviso di distanza', () => {
    render(
      <SezioneDiffusore
        paralume={paralume({ diametroMm: (E27.sizeMm?.d ?? 60) + 2 })}
        lampadina={E27}
        modulo={null}
        onCambia={() => {}}
      />,
    );
    expect(testoPagina()).toContain(testi.geometria.avvisi.diffusore_vicino_lampadina);
  });

  it('diffusore che attraversa la lampadina: problema, non la sola vicinanza', () => {
    render(
      <SezioneDiffusore
        paralume={paralume({ chiusura: 'disco', altezzaMm: 60 })}
        lampadina={E27}
        modulo={null}
        onCambia={() => {}}
      />,
    );
    expect(testoPagina()).toContain(t.toccaLampadina);
    expect(testoPagina()).not.toContain(testi.geometria.avvisi.diffusore_vicino_lampadina);
  });

  it('lampadina senza misure: lo dice', () => {
    const senza = { ...E27, id: 'senza-misure', sizeMm: null } as Lampadina;
    render(
      <SezioneDiffusore
        paralume={paralume()}
        lampadina={senza}
        modulo={null}
        onCambia={() => {}}
      />,
    );
    expect(testoPagina()).toContain(t.senzaMisureLampadina);
  });
});

describe('filamento del diffusore nello step 4', () => {
  const apri = (diffusore: Partial<Diffusore>) => {
    const p = creaProgettoPredefinito('Prova');
    act(() =>
      useApp.getState().apriProgetto(
        {
          ...p,
          materiale: { ...p.materiale, filamentId: 'bambu-pla-basic-jade-white' },
          paralume: { ...p.paralume, diffusore: { ...DIFFUSORE_PREDEFINITO, ...diffusore } },
        },
        'salvato',
      ),
    );
  };

  it('spento: niente; acceso: tendina con «come il paralume» e i traslucidi in cima', () => {
    apri({ attivo: false });
    const { rerender } = render(<FilamentoDiffusore />);
    expect(screen.queryByText(tm.titolo)).toBeNull();

    apri({ attivo: true });
    rerender(<FilamentoDiffusore />);
    const tendina = screen.getByRole('combobox', { name: tm.etichetta }) as HTMLSelectElement;
    expect(tendina.value).toBe('');
    expect(tendina.options[0]?.textContent).toBe(tm.comeParalume);
    const gruppo = within(tendina).getAllByRole('group')[0] as HTMLOptGroupElement;
    expect(gruppo.label).toBe(tm.consigliati);
    const traslucidi = FILAMENTI.filter((f) => f.clarity === 'translucent');
    expect(gruppo.querySelectorAll('option')).toHaveLength(traslucidi.length);

    const scelto = traslucidi[0]?.id ?? '';
    fireEvent.change(tendina, { target: { value: scelto } });
    expect(useApp.getState().progetto.paralume.diffusore.filamentoId).toBe(scelto);
    fireEvent.change(tendina, { target: { value: '' } });
    expect(useApp.getState().progetto.paralume.diffusore.filamentoId).toBeNull();
  });

  it('filamento opaco: avviso', () => {
    apri({ attivo: true, filamentoId: 'bambu-pla-basic-beige' });
    render(<FilamentoDiffusore />);
    expect(testoPagina()).toContain(tm.opaco);
  });
});
