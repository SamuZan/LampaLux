// @vitest-environment jsdom
// Finestra «Crea una texture da un'immagine» (compito 13.5b) e funzioni che usa.
import 'fake-indexeddb/auto';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { clear, createStore } from 'idb-keyval';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PannelloGlossario } from '../src/ui/PannelloGlossario.tsx';
import type { RisultatoTextureWorker } from '../src/geometry/protocollo.ts';
import { riduci } from '../src/geometry/texture/campiona.ts';
import { quotaDettagliFini } from '../src/geometry/texture/editor/dettagli.ts';
import { punteggioGiunta } from '../src/geometry/texture/editor/giunta.ts';
import {
  applicaRicetta,
  RICETTA_NEUTRA,
  type RicettaTexture,
} from '../src/geometry/texture/editor/ricetta.ts';
import { ritaglia, ruota, type Ritaglio } from '../src/geometry/texture/editor/ritaglio.ts';
import type { MappaGrigi } from '../src/geometry/tipi.ts';
import testi from '../src/i18n/it.json';
import { cambiaTexture } from '../src/steps/textureProgetto.ts';
import EditorTexture from '../src/steps/EditorTexture.tsx';
import { SezioneTexture } from '../src/steps/SezioneTexture.tsx';
import { useGlossario } from '../src/store/glossario.ts';
import { creaProgettoPredefinito } from '../src/store/predefiniti.ts';
import { useApp } from '../src/store/progetto.ts';
import {
  eliminaTexturePersonale,
  salvaTexturePersonale,
  useTexturePersonali,
} from '../src/store/texturePersonali.ts';
import { luceRadente } from '../src/ui/anteprimaTexture.ts';
import {
  conMisure,
  giraRiquadro,
  LATO_MINIMO,
  rendiQuadrato,
  ridimensiona,
  sposta,
} from '../src/ui/riquadroRitaglio.ts';

const elabora = vi.hoisted(() =>
  vi.fn<(url: string, ricetta: RicettaTexture) => Promise<unknown>>(),
);
vi.mock('../src/geometry/cliente.ts', async (originale) => ({
  ...(await originale<typeof import('../src/geometry/cliente.ts')>()),
  clienteGeometria: () => ({ elaboraTexture: elabora }),
}));

function crea(l: number, a: number, f: (x: number, y: number) => number): MappaGrigi {
  const valori = Float32Array.from({ length: l * a }, (_, k) => f(k % l, Math.floor(k / l)));
  return { larghezza: l, altezza: a, valori };
}
const ONDE = crea(64, 32, (x) => 0.5 + 0.4 * Math.sin((2 * Math.PI * x) / 16));
const RAMPA = crea(64, 32, (x, y) => (x + y) / 96);

describe('riquadro del ritaglio', () => {
  const r: Ritaglio = { x: 0.2, y: 0.3, larghezza: 0.4, altezza: 0.5, quadrato: false };
  const dentro = (q: Ritaglio) => {
    expect(Math.min(q.x, q.y)).toBeGreaterThanOrEqual(0);
    expect(q.x + q.larghezza).toBeLessThanOrEqual(1 + 1e-9);
    expect(q.y + q.altezza).toBeLessThanOrEqual(1 + 1e-9);
    expect(q.larghezza).toBeGreaterThanOrEqual(LATO_MINIMO - 1e-9);
  };

  it('si sposta senza uscire e senza cambiare misura', () => {
    expect(sposta(r, 5, -5)).toEqual({ ...r, x: 0.6, y: 0 });
  });

  it('un angolo si trascina, quello opposto resta fermo', () => {
    const q = ridimensiona(r, 'alto-sinistra', 0.1, 0.1, 2);
    expect(q.x).toBeCloseTo(0.1);
    expect(q.y).toBeCloseTo(0.1);
    expect(q.x + q.larghezza).toBeCloseTo(0.6);
    expect(q.y + q.altezza).toBeCloseTo(0.8);
    dentro(ridimensiona(r, 'basso-destra', 9, 9, 2));
    dentro(ridimensiona(r, 'basso-destra', -9, -9, 2));
  });

  it.each([0.5, 1, 3])('quadrato resta quadrato in pixel (proporzione %s)', (proporzione) => {
    const [l, a] = [300 * proporzione, 300];
    const q = rendiQuadrato(r, l, a);
    for (const angolo of [
      'alto-sinistra',
      'alto-destra',
      'basso-sinistra',
      'basso-destra',
    ] as const)
      for (const [x, y] of [
        [0, 0],
        [1, 1],
        [0.5, 0.4],
      ] as const) {
        const nuovo = ridimensiona(q, angolo, x, y, proporzione);
        expect(nuovo.larghezza * l).toBeCloseTo(nuovo.altezza * a, 6);
        dentro(nuovo);
      }
    const grande = conMisure(q, { larghezza: 1 }, proporzione);
    expect(grande.larghezza * l).toBeCloseTo(grande.altezza * a, 6);
    dentro(grande);
  });

  it('girando l’immagine il riquadro ritaglia gli stessi pixel', () => {
    const zona: Ritaglio = { x: 0.25, y: 0.5, larghezza: 0.5, altezza: 0.25, quadrato: false };
    const attesa = ruota(ritaglia(RAMPA, zona), 90);
    expect(ritaglia(ruota(RAMPA, 90), giraRiquadro(zona))).toEqual(attesa);
    expect(giraRiquadro(RICETTA_NEUTRA.ritaglio)).toEqual(RICETTA_NEUTRA.ritaglio);
  });
});

describe('anteprima e dettagli', () => {
  it('una superficie piatta ha luce uniforme; un salto ai bordi si vede come una riga', () => {
    const piatta = luceRadente(
      crea(8, 8, () => 0.7),
      10,
    );
    expect(new Set(piatta.valori).size).toBe(1);
    const { valori } = luceRadente(
      crea(32, 32, (x) => x / 31),
      10,
    );
    const riga = [...valori.slice(0, 32)];
    expect(Math.abs((riga[0] ?? 0) - (riga[1] ?? 0))).toBeGreaterThan(0.2);
    expect(Math.abs((riga[10] ?? 0) - (riga[11] ?? 0))).toBeLessThan(0.01);
  });

  it('strisce più strette dell’ugello contano, più larghe no, anche a cavallo del bordo', () => {
    const strisce = (lato: number) =>
      crea(120, 120, (x) => (Math.floor((x + 2) / lato) % 2 ? 1 : 0));
    expect(quotaDettagliFini(strisce(4), 6)).toBeGreaterThan(0.4);
    expect(quotaDettagliFini(strisce(10), 6)).toBe(0);
    expect(quotaDettagliFini(strisce(4), 1.9)).toBe(0);
    // Differenze di altezza minime non contano.
    const lievi = crea(120, 120, (x) => 0.5 + (x % 2) * 0.1);
    expect(quotaDettagliFini(lievi, 6)).toBe(0);
    // Una finestra più larga dell'immagine non si rompe.
    expect(quotaDettagliFini(strisce(10), 500)).toBe(1);
  });

  it('riduci: media, misure giuste, e un’immagine piccola resta la stessa', () => {
    const m = riduci(RAMPA, 16);
    expect([m.larghezza, m.altezza]).toEqual([16, 8]);
    const media = (v: Float32Array) => v.reduce((a, b) => a + b, 0) / v.length;
    expect(media(m.valori)).toBeCloseTo(media(RAMPA.valori), 5);
    expect(riduci(RAMPA, 64)).toBe(RAMPA);
  });
});

describe('finestra', () => {
  const t = testi.passoTipo.texture;
  const e = t.editor;
  const PNG = 'data:image/png;base64,';
  const ORIGINALE = `${PNG}ORIG`;
  let originale = ONDE;
  const texture = () => useApp.getState().progetto.lampada.base.texture;
  const mie = () => useTexturePersonali.getState().voci ?? [];
  const pulsante = (name: string) => screen.getByRole<HTMLButtonElement>('button', { name });
  const cursore = (name: string) => screen.getByRole<HTMLInputElement>('slider', { name });
  const partenza = (nome: string) =>
    within(screen.getByRole('group', { name: e.partenze.legenda })).getByRole<HTMLInputElement>(
      'radio',
      { name: new RegExp(nome) },
    );
  const ultima = () => elabora.mock.lastCall?.[1];

  beforeEach(async () => {
    await clear(createStore('lampalux-texture', 'texture'));
    useTexturePersonali.setState({ voci: null, illeggibile: false });
    useGlossario.setState({ aperto: false, idVoce: null });
    const p = creaProgettoPredefinito('Prova');
    p.lampada.tipo = 'tavolo';
    p.lampada.base.texture = { ...p.lampada.base.texture, ruotata: true, invertita: true };
    useApp.setState({ progetto: p });
    originale = ONDE;
    // Il worker vero, senza decodifica: il risultato dipende dalla ricetta.
    elabora.mockReset();
    elabora.mockImplementation((url, ricetta) => {
      const mappa = applicaRicetta(originale, ricetta);
      const neutra = JSON.stringify(ricetta) === JSON.stringify(RICETTA_NEUTRA);
      const risultato: RisultatoTextureWorker = {
        mappa,
        giunta: punteggioGiunta(mappa),
        immagineDataUrl: neutra ? url : `${PNG}${btoa(JSON.stringify(ricetta))}`,
      };
      return Promise.resolve({ stato: 'pronto', risultato });
    });
    vi.stubGlobal('matchMedia', () => ({ matches: true }));
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
    // jsdom non ha le finestre modali.
    HTMLDialogElement.prototype.showModal ??= () => {};
    vi.spyOn(HTMLDialogElement.prototype, 'showModal').mockImplementation(function (
      this: HTMLDialogElement,
    ) {
      this.open = true;
    });
  });
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  async function apri(id?: string) {
    const onChiudi = vi.fn();
    render(
      <EditorTexture
        immagine={{ dataUrl: ORIGINALE, nome: 'Muro', id }}
        misure={useApp.getState().progetto.lampada.base.texture}
        applica={cambiaTexture}
        onChiudi={onChiudi}
      />,
    );
    await screen.findByRole('img', { name: e.descrizioneAnteprima });
    return onChiudi;
  }

  it('consiglia «già ripetibile» se i bordi combaciano, altrimenti la foto', async () => {
    await apri();
    expect(partenza(e.partenze.ripetibile.etichetta).checked).toBe(true);
    expect(screen.getByText(`${e.partenze.ripetibile.etichetta} (consigliata)`)).toBeTruthy();
    expect(screen.getByText(e.giunta.buona)).toBeTruthy();
    cleanup();
    originale = RAMPA;
    await apri();
    expect(partenza(e.partenze.foto.etichetta).checked).toBe(true);
    await waitFor(() =>
      expect(ultima()).toMatchObject({ uniformaLuce: 1, ripetizione: { tipo: 'sfuma' } }),
    );
  });

  it('la foto usa tutta la profondità, anche se tolte le ombre restano pochi grigi', async () => {
    originale = crea(64, 32, (x, y) => (x + y) / 200 + (Math.floor(x / 5) % 2 ? 0.3 : 0.1));
    await apri();
    await waitFor(() => expect(ultima()?.uniformaLuce).toBe(1));
    const { valori } = applicaRicetta(originale, ultima() as RicettaTexture);
    expect(Math.min(...valori)).toBeLessThan(0.05);
    expect(Math.max(...valori)).toBeGreaterThan(0.95);
  });

  it('le partenze cambiano la ricetta e lasciano il ritaglio; il giudizio segue', async () => {
    originale = RAMPA;
    await apri();
    fireEvent.click(screen.getByRole('switch', { name: e.ritaglio.quadrato }));
    const { ritaglio } = ultima() as RicettaTexture;
    expect(ritaglio).toMatchObject({ x: 0.25, larghezza: 0.5, altezza: 1, quadrato: true });
    fireEvent.click(partenza(e.partenze.disegno.etichetta));
    expect(ultima()).toEqual({ ...RICETTA_NEUTRA, ritaglio, gradini: 2 });
    fireEvent.click(partenza(e.partenze.ripetibile.etichetta));
    await screen.findByText(e.giunta.ovunque);
    // Una regolazione propria spegne la partenza.
    fireEvent.click(screen.getByRole('switch', { name: e.rilievo.inverti }));
    expect(partenza(e.partenze.ripetibile.etichetta).checked).toBe(false);
  });

  it('il riquadro si muove con le frecce e trascinando un angolo', async () => {
    await apri();
    fireEvent.change(cursore(e.ritaglio.larghezza), { target: { value: '50' } });
    expect(ultima()?.ritaglio).toMatchObject({ x: 0.25, larghezza: 0.5 });
    const riquadro = screen.getByRole('application', { name: e.riquadro });
    fireEvent.keyDown(riquadro, { key: 'ArrowRight' });
    fireEvent.keyDown(riquadro, { key: 'ArrowLeft', shiftKey: true });
    expect(ultima()?.ritaglio.x).toBeCloseTo(0.16);

    const area = riquadro.parentElement as HTMLElement;
    vi.spyOn(area, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 200, 100));
    riquadro.setPointerCapture = () => {};
    const evento = (tipo: string, x: number, y: number) =>
      new MouseEvent(tipo, { bubbles: true, clientX: x, clientY: y, button: 0 });
    const angolo = riquadro.querySelector('[data-angolo=basso-destra]') as HTMLElement;
    fireEvent(angolo, evento('pointerdown', 132, 100));
    fireEvent(riquadro, evento('pointermove', 152, 50));
    fireEvent(riquadro, evento('pointerup', 152, 50));
    fireEvent(riquadro, evento('pointermove', 0, 0));
    const { x, y, larghezza, altezza } = (ultima() as RicettaTexture).ritaglio;
    expect(x).toBeCloseTo(0.16);
    expect(y).toBe(0);
    expect(larghezza).toBeCloseTo(0.6);
    expect(altezza).toBeCloseTo(0.5);
  });

  it('il nero non supera mai il bianco', async () => {
    await apri();
    fireEvent.change(cursore(e.rilievo.bianco), { target: { value: '40' } });
    fireEvent.change(cursore(e.rilievo.nero), { target: { value: '90' } });
    expect(ultima()?.livelli).toMatchObject({ nero: 0.39, bianco: 0.4 });
    fireEvent.change(cursore(e.rilievo.bianco), { target: { value: '0' } });
    expect(ultima()?.livelli).toMatchObject({ nero: 0.39, bianco: 0.4 });
  });

  it('avvisa se i dettagli sono più sottili dell’ugello e se non c’è rilievo', async () => {
    // Strisce da 2 px su 64: a 20 mm sono 0,6 mm, a 5 mm sono 0,16 mm.
    originale = crea(64, 32, (x) => (x % 4 < 2 ? 1 : 0));
    await apri();
    expect(screen.queryByText(new RegExp(e.fini.titolo))).toBeNull();
    const ripetizione = cursore(testi.geometria.parametri.ripetizioneTextureMm.etichetta);
    fireEvent.change(ripetizione, { target: { value: '5' } });
    expect(screen.getByText(new RegExp(e.fini.titolo))).toBeTruthy();
    cleanup();
    originale = crea(64, 32, () => 0);
    await apri();
    expect(screen.getByText(new RegExp(e.piatta.titolo))).toBeTruthy();
  });

  it('lo specchio raddoppia la ripetizione e tornando indietro la dimezza', async () => {
    await apri();
    const nome = testi.geometria.parametri.ripetizioneTextureMm.etichetta;
    const prima = Number(cursore(nome).value);
    fireEvent.click(screen.getByRole('radio', { name: /Specchia/ }));
    expect(Number(cursore(nome).value)).toBe(2 * prima);
    fireEvent.click(screen.getByRole('radio', { name: /Sfuma i bordi/ }));
    expect(Number(cursore(nome).value)).toBe(prima);
  });

  it('«Salva e usa» applica ciò che si vede e lo mette tra le mie', async () => {
    const onChiudi = await apri();
    fireEvent.click(partenza(e.partenze.disegno.etichetta));
    const attesa = `${PNG}${btoa(JSON.stringify(ultima()))}`;
    fireEvent.click(pulsante(e.salva));
    await waitFor(() => expect(onChiudi).toHaveBeenCalled());
    expect(onChiudi).toHaveBeenCalledWith({ ok: true, testo: '«Muro» è tra le tue texture.' });
    expect(texture()).toMatchObject({
      sorgente: { tipo: 'immagine', nome: 'Muro', immagineDataUrl: attesa },
      ruotata: false,
      invertita: false,
    });
    expect(mie().map((v) => v.immagineDataUrl)).toEqual([attesa]);
  });

  it('un salvataggio che non riesce lascia la finestra aperta', async () => {
    const prima = useApp.getState().progetto;
    const onChiudi = await apri();
    elabora.mockResolvedValue({ stato: 'errore', errore: 'interno', dettagli: '' });
    fireEvent.click(pulsante(e.salva));
    await waitFor(() => expect(screen.getByRole('alert').textContent).not.toBe(''));
    expect(onChiudi).not.toHaveBeenCalled();
    expect(useApp.getState().progetto).toBe(prima);
    expect(mie()).toEqual([]);
  });

  it('«Modifica» riparte dal risultato, lo dice, e sostituisce la voce', async () => {
    await salvaTexturePersonale('Muro', ORIGINALE);
    const { id, creataIl } = mie()[0] ?? { id: '', creataIl: '' };
    originale = RAMPA;
    const onChiudi = await apri(id);
    expect(partenza(e.partenze.ripetibile.etichetta).checked).toBe(true);
    expect(screen.getByText(e.riparti.replace('{nome}', 'Muro'))).toBeTruthy();
    fireEvent.click(screen.getByRole('switch', { name: e.rilievo.inverti }));
    fireEvent.click(pulsante(e.salva));
    await waitFor(() => expect(onChiudi).toHaveBeenCalled());
    expect(mie()).toHaveLength(1);
    expect(mie()[0]).toMatchObject({ id, creataIl, nome: 'Muro' });
    expect(mie()[0]?.immagineDataUrl).not.toBe(ORIGINALE);
  });

  it('se la voce è sparita nel frattempo, il lavoro si aggiunge', async () => {
    await salvaTexturePersonale('Muro', ORIGINALE);
    const id = mie()[0]?.id ?? '';
    await eliminaTexturePersonale(id);
    expect(await salvaTexturePersonale('Muro', `${PNG}AAAA`, id)).toEqual({ ok: true });
    expect(mie()).toHaveLength(1);
  });

  it('annullare non cambia niente; con modifiche chiede conferma, anche con Esc', async () => {
    const prima = useApp.getState().progetto;
    const conferma = vi.spyOn(window, 'confirm').mockReturnValue(false);
    const onChiudi = await apri();
    fireEvent.click(screen.getByRole('switch', { name: e.rilievo.inverti }));
    fireEvent.click(pulsante(e.annulla));
    fireEvent.keyDown(pulsante(e.annulla), { key: 'Escape' });
    expect(conferma).toHaveBeenCalledTimes(2);
    expect(onChiudi).not.toHaveBeenCalled();
    // Chiusa dal browser senza chiedere: si riapre.
    const finestra = screen.getByRole<HTMLDialogElement>('dialog');
    finestra.open = false;
    fireEvent(finestra, new Event('close'));
    expect(finestra.open).toBe(true);
    conferma.mockReturnValue(true);
    fireEvent.click(pulsante(e.annulla));
    expect(onChiudi).toHaveBeenCalledWith();
    expect(useApp.getState().progetto).toBe(prima);
    expect(mie()).toEqual([]);
    cleanup();
    conferma.mockClear();
    const altra = await apri();
    fireEvent.click(pulsante(e.annulla));
    expect(altra).toHaveBeenCalled();
    expect(conferma).not.toHaveBeenCalled();
  });

  it('Esc chiude prima l’aiuto e il glossario, che si apre dentro la finestra', async () => {
    const utente = userEvent.setup();
    render(<PannelloGlossario />);
    const onChiudi = await apri();
    await utente.click(screen.getByRole('button', { name: 'texture ripetibile' }));
    const pannello = screen.getByRole('dialog', { name: 'Texture ripetibile' });
    expect(pannello.closest('dialog.editor-texture')).not.toBeNull();
    await utente.keyboard('{Escape}');
    expect(screen.queryByRole('dialog', { name: 'Texture ripetibile' })).toBeNull();
    act(() => pulsante(testi.ui.tooltip.apri.replace('{argomento}', e.rilievo.sfocatura)).focus());
    expect(screen.getByRole('tooltip')).toBeTruthy();
    await utente.keyboard('{Escape}');
    expect(screen.queryByRole('tooltip')).toBeNull();
    expect(onChiudi).not.toHaveBeenCalled();
    await utente.keyboard('{Escape}');
    expect(onChiudi).toHaveBeenCalled();
  });

  it('dalla sezione: «Modifica» apre la finestra e chiudendo il focus torna lì', async () => {
    await salvaTexturePersonale('Muro', ORIGINALE);
    render(<SezioneTexture />);
    fireEvent.click(screen.getByRole('button', { name: /^Texture d/ }));
    fireEvent.click(await screen.findByRole('radio', { name: t.filtri.mie }));
    const modifica = await screen.findByRole('button', { name: 'Modifica «Muro»' });
    modifica.focus();
    fireEvent.click(modifica);
    await screen.findByRole('img', { name: e.descrizioneAnteprima });
    fireEvent.click(pulsante(e.annulla));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(document.activeElement).toBe(modifica);
  });
});
