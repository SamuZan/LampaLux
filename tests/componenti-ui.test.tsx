// @vitest-environment jsdom
// Test di rendering dei componenti riutilizzabili di src/ui: ruoli e attributi aria-*, tastiera,
// valori ai limiti. Il layout (misure, posizioni) non c'è in jsdom e non si prova qui.
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { ColorWheel, type ColoreHsv } from '../src/ui/ColorWheel.tsx';
import { GlossaryTerm } from '../src/ui/GlossaryTerm.tsx';
import { Richiudibile } from '../src/ui/Richiudibile.tsx';
import { SceltaOpzioni } from '../src/ui/SceltaOpzioni.tsx';
import { Slider } from '../src/ui/Slider.tsx';
import { TendinaColori } from '../src/ui/TendinaColori.tsx';
import { Tooltip } from '../src/ui/Tooltip.tsx';
import { Warning } from '../src/ui/Warning.tsx';
import { useGlossario } from '../src/store/glossario.ts';

beforeAll(() => {
  // jsdom non ha matchMedia (Richiudibile) né scrollIntoView (TendinaColori).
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
  Element.prototype.scrollIntoView = () => {};
});

afterEach(cleanup);

describe('Slider', () => {
  function SliderControllato(props: {
    iniziale: number;
    onCambiaFine?: (v: number) => void;
    disabilitato?: boolean;
  }) {
    const [valore, setValore] = useState(props.iniziale);
    return (
      <Slider
        etichetta="Altezza"
        etichettaTesto="Altezza"
        valore={valore}
        min={50}
        max={256}
        passo={0.5}
        unita="mm"
        aiuto="Altezza totale."
        predefinito={220}
        disabilitato={props.disabilitato}
        onCambia={setValore}
        onCambiaFine={props.onCambiaFine}
      />
    );
  }

  it('collega etichetta, valore a parole, intervallo e campo numerico', () => {
    render(<SliderControllato iniziale={120} />);
    const cursore = screen.getByRole('slider', { name: 'Altezza' });
    expect(cursore.getAttribute('aria-valuetext')).toBe('120,0 mm');
    const intervallo = document.getElementById(cursore.getAttribute('aria-describedby') ?? '');
    expect(intervallo?.textContent).toBe('da 50,0 a 256,0 mm');
    const campo = screen.getByRole('textbox', { name: 'Altezza, valore in mm' });
    expect((campo as HTMLInputElement).value).toBe('120,0');
    expect(screen.getByRole('button', { name: 'Aiuto: Altezza' })).toBeTruthy();
  });

  it('nel campo numerico accetta la virgola, porta sul passo e limita a min e max', async () => {
    const fine = vi.fn();
    const utente = userEvent.setup();
    render(<SliderControllato iniziale={120} onCambiaFine={fine} />);
    const campo = screen.getByRole<HTMLInputElement>('textbox', { name: /Altezza/ });
    const cursore = screen.getByRole('slider', { name: 'Altezza' });

    await utente.clear(campo);
    await utente.type(campo, '130,8{Enter}');
    expect(cursore.getAttribute('aria-valuetext')).toBe('131,0 mm');
    expect(fine).toHaveBeenLastCalledWith(131);

    await utente.clear(campo);
    await utente.type(campo, '9999{Enter}');
    expect(cursore.getAttribute('aria-valuetext')).toBe('256,0 mm');
    expect(fine).toHaveBeenLastCalledWith(256);

    await utente.clear(campo);
    await utente.type(campo, '-3{Enter}');
    expect(cursore.getAttribute('aria-valuetext')).toBe('50,0 mm');
    expect(fine).toHaveBeenLastCalledWith(50);
  });

  it('un testo non numerico non cambia il valore, Esc annulla la bozza', async () => {
    const fine = vi.fn();
    const utente = userEvent.setup();
    render(<SliderControllato iniziale={120} onCambiaFine={fine} />);
    const campo = screen.getByRole<HTMLInputElement>('textbox', { name: /Altezza/ });

    await utente.clear(campo);
    await utente.type(campo, 'abc{Enter}');
    expect(campo.value).toBe('120,0');
    await utente.type(campo, '7{Escape}');
    expect(campo.value).toBe('120,0');
    expect(fine).not.toHaveBeenCalled();
  });

  it('il cursore manda il valore definitivo quando non si trascina', () => {
    const fine = vi.fn();
    render(<SliderControllato iniziale={120} onCambiaFine={fine} />);
    fireEvent.change(screen.getByRole('slider', { name: 'Altezza' }), { target: { value: '200' } });
    expect(fine).toHaveBeenLastCalledWith(200);
  });

  it('Ripristina torna al predefinito e poi si disattiva', async () => {
    const utente = userEvent.setup();
    render(<SliderControllato iniziale={120} />);
    const ripristina = screen.getByRole<HTMLButtonElement>('button', {
      name: 'Ripristina Altezza al valore predefinito (220,0 mm)',
    });
    await utente.click(ripristina);
    expect(screen.getByRole('slider').getAttribute('aria-valuetext')).toBe('220,0 mm');
    expect(ripristina.disabled).toBe(true);
  });

  it('da disabilitato blocca cursore, campo e ripristino', () => {
    render(<SliderControllato iniziale={120} disabilitato />);
    expect(screen.getByRole<HTMLInputElement>('slider').disabled).toBe(true);
    expect(screen.getByRole<HTMLInputElement>('textbox').disabled).toBe(true);
    expect(screen.getByRole<HTMLButtonElement>('button', { name: /Ripristina/ }).disabled).toBe(
      true,
    );
  });
});

describe('Tooltip', () => {
  it('si apre con il focus, si descrive al pulsante e si chiude con Esc', async () => {
    const utente = userEvent.setup();
    render(<Tooltip argomento="Spessore">Più spesso, meno luce.</Tooltip>);
    const pulsante = screen.getByRole('button', { name: 'Aiuto: Spessore' });
    expect(screen.queryByRole('tooltip')).toBeNull();
    expect(pulsante.getAttribute('aria-describedby')).toBeNull();

    await utente.tab();
    const riquadro = screen.getByRole('tooltip');
    expect(riquadro.textContent).toBe('Più spesso, meno luce.');
    expect(pulsante.getAttribute('aria-describedby')).toBe(riquadro.id);

    await utente.keyboard('{Escape}');
    expect(screen.queryByRole('tooltip')).toBeNull();
  });

  it('con Tab si entra nei termini del glossario senza che si chiuda', async () => {
    const utente = userEvent.setup();
    render(
      <Tooltip argomento="Luce">
        <button type="button">lumen</button>
      </Tooltip>,
    );
    await utente.tab();
    await utente.tab();
    // Oltre il ritardo di chiusura del riquadro.
    await new Promise((r) => setTimeout(r, 250));
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'lumen' }));
    await utente.tab();
    await waitFor(() => expect(screen.queryByRole('tooltip')).toBeNull());
  });

  it('un clic lo fissa aperto (aria-expanded) e un tocco fuori lo chiude', async () => {
    const utente = userEvent.setup();
    render(
      <>
        <Tooltip argomento="Spessore">Testo</Tooltip>
        <p>fuori</p>
      </>,
    );
    const pulsante = screen.getByRole('button', { name: 'Aiuto: Spessore' });
    await utente.click(pulsante);
    expect(pulsante.getAttribute('aria-expanded')).toBe('true');
    expect(screen.getByRole('tooltip')).toBeTruthy();

    await utente.click(screen.getByText('fuori'));
    expect(screen.queryByRole('tooltip')).toBeNull();
    expect(pulsante.getAttribute('aria-expanded')).toBe('false');
  });
});

describe('GlossaryTerm', () => {
  it('è un pulsante che apre il glossario sulla voce', async () => {
    const utente = userEvent.setup();
    useGlossario.setState({ aperto: false, idVoce: null });
    render(<GlossaryTerm id="lumen">lumen</GlossaryTerm>);
    const pulsante = screen.getByRole('button', { name: 'lumen' });
    expect(pulsante.getAttribute('aria-haspopup')).toBe('dialog');
    await utente.click(pulsante);
    expect(useGlossario.getState()).toMatchObject({ aperto: true, idVoce: 'lumen' });
  });

  it('senza testo mostra il termine del glossario', () => {
    render(<GlossaryTerm id="lumen" />);
    expect(screen.getByRole('button').textContent).not.toBe('');
  });

  it('con un id inesistente mostra solo il testo', () => {
    const avviso = vi.spyOn(console, 'warn').mockImplementation(() => {});
    render(<GlossaryTerm id="non-esiste">parola</GlossaryTerm>);
    expect(screen.queryByRole('button')).toBeNull();
    expect(screen.getByText('parola')).toBeTruthy();
    avviso.mockRestore();
  });
});

describe('Warning', () => {
  it('«attenzione» è uno status con il livello scritto a parole', () => {
    render(
      <Warning livello="attenzione" titolo="Parete sottile">
        Testo
      </Warning>,
    );
    const avviso = screen.getByRole('status');
    expect(avviso.textContent).toContain('Attenzione: Parete sottile');
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it("«problema» è un alert, l'icona è nascosta ai lettori di schermo", () => {
    render(<Warning livello="problema">Da correggere</Warning>);
    const avviso = screen.getByRole('alert');
    expect(avviso.textContent).toContain('Problema');
    expect(avviso.querySelector('.avviso-icona')?.getAttribute('aria-hidden')).toBe('true');
  });
});

describe('ColorWheel', () => {
  function RuotaControllata({
    iniziale,
    disabilitato,
  }: {
    iniziale: ColoreHsv;
    disabilitato?: boolean;
  }) {
    const [colore, setColore] = useState(iniziale);
    return (
      <ColorWheel
        etichetta="Colore della luce"
        colore={colore}
        onCambia={setColore}
        disabilitato={disabilitato}
      />
    );
  }

  it('è un gruppo con uno slider ARIA letto a parole', () => {
    render(<RuotaControllata iniziale={{ h: 240, s: 0.89, v: 1 }} />);
    expect(screen.getByRole('group', { name: 'Colore della luce' })).toBeTruthy();
    const cursore = screen.getByRole('slider', { name: 'Tonalità e saturazione' });
    expect(cursore.getAttribute('aria-valuenow')).toBe('240');
    expect(cursore.getAttribute('aria-valuemin')).toBe('0');
    expect(cursore.getAttribute('aria-valuemax')).toBe('359');
    expect(cursore.getAttribute('aria-valuetext')).toBe('blu (240°), saturazione 89%');
    expect(cursore.getAttribute('tabindex')).toBe('0');
  });

  it('frecce e Maiusc cambiano tonalità (in giro) e saturazione (fino ai limiti)', async () => {
    const utente = userEvent.setup();
    render(<RuotaControllata iniziale={{ h: 355, s: 0.95, v: 1 }} />);
    const cursore = screen.getByRole('slider', { name: 'Tonalità e saturazione' });
    cursore.focus();

    await utente.keyboard('{Shift>}{ArrowRight}{/Shift}');
    expect(cursore.getAttribute('aria-valuenow')).toBe('5');
    await utente.keyboard('{ArrowLeft}{ArrowLeft}{ArrowLeft}{ArrowLeft}{ArrowLeft}{ArrowLeft}');
    expect(cursore.getAttribute('aria-valuenow')).toBe('359');

    await utente.keyboard('{Shift>}{ArrowUp}{/Shift}');
    expect(cursore.getAttribute('aria-valuetext')).toContain('saturazione 100%');
    await utente.keyboard('{Home}');
    expect(cursore.getAttribute('aria-valuetext')).toContain('saturazione 0%');
    await utente.keyboard('{ArrowDown}');
    expect(cursore.getAttribute('aria-valuetext')).toContain('saturazione 0%');
    await utente.keyboard('{End}');
    expect(cursore.getAttribute('aria-valuetext')).toContain('saturazione 100%');
  });

  it('la luminosità è uno slider da 0 a 100%', () => {
    render(<RuotaControllata iniziale={{ h: 0, s: 1, v: 0.5 }} />);
    const luminosita = screen.getByRole('slider', { name: 'Luminosità' });
    expect(luminosita.getAttribute('aria-valuetext')).toBe('50 %');
    fireEvent.change(luminosita, { target: { value: '100' } });
    expect(luminosita.getAttribute('aria-valuetext')).toBe('100 %');
  });

  it('da disabilitata non si raggiunge con Tab e ignora i tasti', async () => {
    const utente = userEvent.setup();
    render(<RuotaControllata iniziale={{ h: 120, s: 0.5, v: 1 }} disabilitato />);
    const cursore = screen.getByRole('slider', { name: 'Tonalità e saturazione' });
    expect(cursore.getAttribute('tabindex')).toBe('-1');
    expect(cursore.getAttribute('aria-disabled')).toBe('true');
    cursore.focus();
    await utente.keyboard('{ArrowRight}');
    expect(cursore.getAttribute('aria-valuenow')).toBe('120');
  });
});

describe('Richiudibile', () => {
  it('il riassunto si legge anche a sezione chiusa ed è nel nome del pulsante', () => {
    render(
      <Richiudibile titolo="Misure" riassunto="⌀ 150 × 200 mm">
        Contenuto
      </Richiudibile>,
    );
    screen.getByRole('button', { name: /^Misure: ?⌀ 150 × 200 mm$/, expanded: false });
    expect(screen.queryByText('Contenuto')).toBeNull();
  });

  it('pulsante disclosure: aria-expanded e aria-controls, contenuto creato alla prima apertura', async () => {
    const utente = userEvent.setup();
    render(<Richiudibile titolo="Misure">Contenuto</Richiudibile>);
    const pulsante = screen.getByRole('button', { name: 'Misure' });
    expect(pulsante.getAttribute('aria-expanded')).toBe('false');
    const corpo = document.getElementById(pulsante.getAttribute('aria-controls') ?? '');
    expect(corpo).not.toBeNull();
    expect(screen.queryByText('Contenuto')).toBeNull();

    await utente.click(pulsante);
    expect(pulsante.getAttribute('aria-expanded')).toBe('true');
    expect(corpo?.textContent).toBe('Contenuto');

    // Chiuso di nuovo con la tastiera: il contenuto resta montato (per animare la chiusura).
    pulsante.focus();
    await utente.keyboard('{Enter}');
    expect(pulsante.getAttribute('aria-expanded')).toBe('false');
    expect(corpo?.textContent).toBe('Contenuto');
  });

  it('con un livello il pulsante sta dentro un titolo', () => {
    render(
      <Richiudibile titolo="Misure" livello={3} apertoIniziale>
        Contenuto
      </Richiudibile>,
    );
    const titolo = screen.getByRole('heading', { level: 3, name: 'Misure' });
    expect(titolo.querySelector('button')?.getAttribute('aria-expanded')).toBe('true');
  });

  it('controllato da fuori: segue `aperto` e segnala la richiesta', async () => {
    const utente = userEvent.setup();
    const cambia = vi.fn();
    render(
      <Richiudibile titolo="Misure" aperto={false} onCambia={cambia}>
        Contenuto
      </Richiudibile>,
    );
    const pulsante = screen.getByRole('button', { name: 'Misure' });
    await utente.click(pulsante);
    expect(cambia).toHaveBeenCalledWith(true);
    expect(pulsante.getAttribute('aria-expanded')).toBe('false');
  });
});

describe('SceltaOpzioni', () => {
  const opzioni = [
    { valore: 'rotonda', etichetta: 'Rotonda', descrizione: 'Base tonda' },
    { valore: 'quadrata', etichetta: 'Quadrata' },
    { valore: 'esagonale', etichetta: 'Esagonale' },
  ] as const;

  function SceltaControllata({ onCambia }: { onCambia?: (v: string) => void }) {
    const [valore, setValore] = useState<(typeof opzioni)[number]['valore']>('rotonda');
    return (
      <SceltaOpzioni
        legenda="Forma della base"
        opzioni={opzioni}
        valore={valore}
        onCambia={(v) => {
          setValore(v);
          onCambia?.(v);
        }}
      />
    );
  }

  it('radio nativi in un gruppo con la legenda, uno solo scelto', () => {
    render(<SceltaControllata />);
    const gruppo = screen.getByRole('group', { name: 'Forma della base' });
    const radio = screen.getAllByRole<HTMLInputElement>('radio');
    expect(gruppo.contains(radio[0] ?? null)).toBe(true);
    expect(radio.map((r) => r.checked)).toEqual([true, false, false]);
    expect(new Set(radio.map((r) => r.name)).size).toBe(1);
    expect(screen.getByRole('radio', { name: /Rotonda/ })).toBeTruthy();
  });

  it("si sceglie con un clic sull'etichetta e con le frecce", async () => {
    const cambia = vi.fn();
    const utente = userEvent.setup();
    render(<SceltaControllata onCambia={cambia} />);
    await utente.click(screen.getByText('Quadrata'));
    expect(cambia).toHaveBeenLastCalledWith('quadrata');

    await utente.keyboard('{ArrowDown}');
    expect(cambia).toHaveBeenLastCalledWith('esagonale');
    expect(screen.getByRole<HTMLInputElement>('radio', { name: 'Esagonale' }).checked).toBe(true);
  });
});

describe('TendinaColori', () => {
  const opzioni = [
    { valore: 'bianco', etichetta: 'Bianco', colore: '#ffffff' },
    { valore: 'rosso', etichetta: 'Rosso', colore: '#ff0000' },
    { valore: 'nessuno', etichetta: 'Nessuno', colore: null },
  ] as const;

  function TendinaControllata({ onCambia }: { onCambia?: (v: string) => void }) {
    const [valore, setValore] = useState<(typeof opzioni)[number]['valore']>('rosso');
    return (
      <>
        <TendinaColori
          etichetta="Materiale"
          opzioni={opzioni}
          valore={valore}
          onCambia={(v) => {
            setValore(v);
            onCambia?.(v);
          }}
        />
        <p>fuori</p>
      </>
    );
  }

  it('combobox con etichetta e valore, elenco nascosto', () => {
    render(<TendinaControllata />);
    const combo = screen.getByRole('combobox', { name: 'Materiale Rosso' });
    expect(combo.getAttribute('aria-expanded')).toBe('false');
    expect(combo.getAttribute('aria-haspopup')).toBe('listbox');
    expect(combo.getAttribute('aria-activedescendant')).toBeNull();
    expect(screen.queryByRole('listbox')).toBeNull();
  });

  it('frecce, Home/Fine fermi ai limiti, Invio sceglie e riporta il focus', async () => {
    const cambia = vi.fn();
    const utente = userEvent.setup();
    render(<TendinaControllata onCambia={cambia} />);
    const combo = screen.getByRole('combobox');
    combo.focus();

    await utente.keyboard('{ArrowDown}');
    expect(combo.getAttribute('aria-expanded')).toBe('true');
    const elenco = screen.getByRole('listbox', { name: 'Materiale' });
    const voci = screen.getAllByRole('option');
    expect(combo.getAttribute('aria-activedescendant')).toBe(voci[1]?.id);
    expect(voci.map((v) => v.getAttribute('aria-selected'))).toEqual(['false', 'true', 'false']);
    expect(combo.getAttribute('aria-controls')).toBe(elenco.id);

    await utente.keyboard('{ArrowUp}{ArrowUp}{ArrowUp}');
    expect(combo.getAttribute('aria-activedescendant')).toBe(voci[0]?.id);
    await utente.keyboard('{End}{ArrowDown}');
    expect(combo.getAttribute('aria-activedescendant')).toBe(voci[2]?.id);

    await utente.keyboard('{Enter}');
    expect(cambia).toHaveBeenLastCalledWith('nessuno');
    expect(combo.getAttribute('aria-expanded')).toBe('false');
    expect(document.activeElement).toBe(combo);
    expect(screen.getByRole('combobox', { name: 'Materiale Nessuno' })).toBeTruthy();
  });

  it('Esc e il clic fuori chiudono senza cambiare la scelta', async () => {
    const cambia = vi.fn();
    const utente = userEvent.setup();
    render(<TendinaControllata onCambia={cambia} />);
    const combo = screen.getByRole('combobox');
    combo.focus();
    await utente.keyboard('{Home}{Escape}');
    expect(combo.getAttribute('aria-expanded')).toBe('false');

    await utente.click(combo);
    expect(combo.getAttribute('aria-expanded')).toBe('true');
    await utente.click(screen.getByText('fuori'));
    expect(combo.getAttribute('aria-expanded')).toBe('false');
    expect(cambia).not.toHaveBeenCalled();
  });

  it('si sceglie una voce con il puntatore', async () => {
    const cambia = vi.fn();
    const utente = userEvent.setup();
    render(<TendinaControllata onCambia={cambia} />);
    await utente.click(screen.getByRole('combobox'));
    await utente.click(screen.getByRole('option', { name: 'Bianco' }));
    expect(cambia).toHaveBeenLastCalledWith('bianco');
    expect(screen.queryByRole('listbox')).toBeNull();
  });
});
