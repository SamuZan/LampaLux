// @vitest-environment jsdom
// «Le mie texture» (compito 13.4): raccolta in IndexedDB e interfaccia nello step 1.
import 'fake-indexeddb/auto';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { clear, createStore, entries, get, set } from 'idb-keyval';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import testi from '../src/i18n/it.json';
import { SezioneTexture } from '../src/steps/SezioneTexture.tsx';
import { caricaProgetto, salvaProgetto } from '../src/store/archivio.ts';
import { creaProgettoPredefinito } from '../src/store/predefiniti.ts';
import { useApp } from '../src/store/progetto.ts';
import type { SorgenteTexture } from '../src/store/schema.ts';
import {
  eliminaTexturePersonale,
  MASSIMO_TEXTURE_PERSONALI,
  ricaricaTexturePersonali,
  rinominaTexturePersonale,
  salvaTexturePersonale,
  useTexturePersonali,
  type TexturePersonale,
} from '../src/store/texturePersonali.ts';

// Il worker non esiste in jsdom: la conversione in grigio aggiunge solo un prefisso riconoscibile,
// ed è idempotente come quella vera.
const elabora = vi.hoisted(() => vi.fn());
vi.mock('../src/geometry/cliente.ts', async (originale) => ({
  ...(await originale<typeof import('../src/geometry/cliente.ts')>()),
  clienteGeometria: () => ({ elaboraTexture: elabora }),
}));

const t = testi.passoTipo.texture;
const PNG = 'data:image/png;base64,';
const png = (n: number) => `${PNG}AAAA${String(n).padStart(4, '0')}`;
const grezzo = createStore('lampalux-texture', 'texture');
const voci = () => useTexturePersonali.getState().voci ?? [];
const prima = () => voci()[0] as TexturePersonale;
const sorgente = () => useApp.getState().progetto.lampada.base.texture.sorgente;

/** Voci scritte direttamente, con date crescenti. */
async function riempi(n: number) {
  for (let k = 0; k < n; k++) {
    const id = `t${k}`;
    const creataIl = new Date(Date.UTC(2026, 0, 1, 0, k)).toISOString();
    await set(id, { id, nome: `Texture ${k}`, immagineDataUrl: png(k), creataIl }, grezzo);
  }
}

function spazioFinito() {
  vi.spyOn(IDBObjectStore.prototype, 'put').mockImplementation(() => {
    throw new DOMException('pieno', 'QuotaExceededError');
  });
  vi.spyOn(console, 'error').mockImplementation(() => {});
}

beforeEach(async () => {
  await clear(grezzo);
  useTexturePersonali.setState({ voci: null, illeggibile: false });
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('raccolta', () => {
  it('salva, rilegge, rinomina ed elimina', async () => {
    expect(await salvaTexturePersonale('  Muro  ', png(1))).toEqual({ ok: true });
    useTexturePersonali.setState({ voci: null });
    await ricaricaTexturePersonali();
    expect(voci()).toEqual([
      {
        id: expect.any(String),
        nome: 'Muro',
        immagineDataUrl: png(1),
        creataIl: expect.any(String),
      },
    ]);
    const { id, creataIl } = prima();
    expect(await rinominaTexturePersonale(id, 'Muro di casa')).toEqual({ ok: true });
    expect(voci()).toEqual([{ id, nome: 'Muro di casa', immagineDataUrl: png(1), creataIl }]);
    expect(await eliminaTexturePersonale(id)).toEqual({ ok: true });
    expect(voci()).toEqual([]);
    expect(await entries(grezzo)).toEqual([]);
  });

  it('dalla più recente; la stessa immagine non si duplica', async () => {
    await riempi(3);
    await salvaTexturePersonale('Copia', png(1));
    expect(voci().map((v) => v.nome)).toEqual(['Texture 2', 'Texture 1', 'Texture 0']);
  });

  it('al massimo 30, anche con due salvataggi insieme; eliminandone una c’è di nuovo posto', async () => {
    await riempi(MASSIMO_TEXTURE_PERSONALI - 1);
    const esiti = await Promise.all([
      salvaTexturePersonale('A', png(900)),
      salvaTexturePersonale('B', png(901)),
    ]);
    expect(esiti).toEqual([{ ok: true }, { ok: false, errore: 'piena' }]);
    expect(voci()).toHaveLength(30);
    await eliminaTexturePersonale('t0');
    expect(await salvaTexturePersonale('B', png(901))).toEqual({ ok: true });
  });

  it('una voce rovinata si salta e non blocca le altre, né si cancella', async () => {
    await riempi(2);
    const buona = { id: 'x', nome: 'X', immagineDataUrl: png(5), creataIl: '2026-01-01T00:00:00Z' };
    const rovinate: unknown[] = [
      3,
      null,
      { ...buona, nome: ' ' },
      { ...buona, immagineDataUrl: 'https://example.com/a.png' },
      { ...buona, creataIl: 'ieri' },
    ];
    for (const [k, r] of rovinate.entries()) await set(`rovinata-${k}`, r, grezzo);
    await ricaricaTexturePersonali();
    expect(voci().map((v) => v.id)).toEqual(['t1', 't0']);
    expect(await salvaTexturePersonale('Nuova', png(9))).toEqual({ ok: true });
    expect(await get('rovinata-0', grezzo)).toBe(3);
  });

  it('spazio finito: errore preciso e niente perso', async () => {
    await riempi(2);
    spazioFinito();
    expect(await salvaTexturePersonale('Nuova', png(9))).toEqual({ ok: false, errore: 'spazio' });
    expect(await rinominaTexturePersonale('t0', 'Altro')).toEqual({ ok: false, errore: 'spazio' });
    expect(voci().map((v) => v.nome)).toEqual(['Texture 1', 'Texture 0']);
  });

  it('rinominare una voce eliminata altrove non la ricrea', async () => {
    expect(await rinominaTexturePersonale('sparita', 'X')).toEqual({ ok: true });
    expect(voci()).toEqual([]);
  });
});

describe('interfaccia', () => {
  async function apri(iniziale: SorgenteTexture = { tipo: 'nessuna' }) {
    const p = creaProgettoPredefinito('Prova');
    p.lampada.tipo = 'tavolo';
    p.lampada.base.texture.sorgente = iniziale;
    useApp.setState({ progetto: p });
    render(<SezioneTexture />);
    fireEvent.click(screen.getByRole('button', { name: /^Texture d/ }));
    await waitFor(() => expect(useTexturePersonali.getState().voci).not.toBeNull());
  }
  const carica = (nome: string, tipo = 'image/png') =>
    fireEvent.change(document.querySelector('input[type=file]') as HTMLInputElement, {
      target: { files: [new File(['x'], nome, { type: tipo })] },
    });
  const radio = (name: string) => screen.getByRole<HTMLInputElement>('radio', { name });
  const pulsante = (name: string) => screen.getByRole('button', { name });
  const soloMie = () => fireEvent.click(radio(t.filtri.mie));

  beforeEach(() => {
    vi.stubGlobal('matchMedia', () => ({ matches: true }));
    // jsdom non ha le finestre modali: basta segnarla aperta.
    HTMLDialogElement.prototype.showModal = function () {
      this.open = true;
    };
    vi.stubGlobal('createImageBitmap', () =>
      Promise.resolve({ width: 4, height: 4, close: () => {} }),
    );
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
    vi.spyOn(HTMLCanvasElement.prototype, 'toDataURL').mockReturnValue(png(50));
    elabora.mockImplementation((url: string) => {
      const grigia = url.startsWith(`${PNG}GRIG`) ? url : url.replace(PNG, `${PNG}GRIG`);
      const risultato = {
        mappa: { larghezza: 2, altezza: 1, valori: Float32Array.of(0, 1) },
        giunta: { orizzontale: 1, verticale: 1, siRipeteBene: true },
        immagineDataUrl: grigia,
      };
      return Promise.resolve({ stato: 'pronto', risultato });
    });
  });
  /** L'immagine passa dall'editor (editor-texture.test.tsx): qui si salva com'è. */
  const salvaEUsa = async () => {
    await screen.findByRole('group', { name: t.editor.partenze.legenda });
    fireEvent.click(pulsante(t.editor.salva));
  };
  const GRIGIA = `${PNG}GRIG${png(50).slice(PNG.length)}`;

  it('«Carica la tua» applica l’immagine in grigio, la salva e la seleziona', async () => {
    await apri();
    carica('Muro di casa.jpeg', 'image/jpeg');
    await salvaEUsa();
    await screen.findByText(t.mie.salvata.replace('{nome}', 'Muro di casa'));
    expect(sorgente()).toEqual({ tipo: 'immagine', nome: 'Muro di casa', immagineDataUrl: GRIGIA });
    expect(prima().immagineDataUrl).toBe(GRIGIA);
    expect(radio('Muro di casa').checked).toBe(true);
    expect(screen.queryByRole('button', { name: t.mie.salva })).toBeNull();
  });

  it('accetta solo PNG, JPEG e WebP', async () => {
    await apri();
    const campo = document.querySelector('input[type=file]');
    expect(campo?.getAttribute('accept')).toBe('image/png,image/jpeg,image/webp');
    carica('animata.gif', 'image/gif');
    expect(screen.getByRole('alert').textContent).toBe(testi.ui.immagine.formatoNonAccettato);
    expect(sorgente()).toEqual({ tipo: 'nessuna' });
  });

  it('un’immagine che il worker non legge non cambia niente', async () => {
    await apri();
    elabora.mockResolvedValue({ stato: 'errore', errore: 'interno', dettagli: '' });
    carica('rotta.png');
    await screen.findByText(t.mie.immagineNonLetta);
    expect(screen.getByRole<HTMLButtonElement>('button', { name: t.editor.salva }).disabled).toBe(
      true,
    );
    fireEvent.click(pulsante(t.editor.annulla));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(sorgente()).toEqual({ tipo: 'nessuna' });
    expect(voci()).toEqual([]);
  });

  it('raccolta piena o spazio finito: messaggio chiaro e immagine comunque nel progetto', async () => {
    await riempi(MASSIMO_TEXTURE_PERSONALI);
    await apri();
    carica('muro.png');
    await salvaEUsa();
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect((await screen.findByRole('alert')).textContent).toContain('Hai già 30 texture');
    expect(sorgente()).toMatchObject({ immagineDataUrl: GRIGIA });
    expect(pulsante(t.mie.salva)).toBeTruthy();
    await act(async () => void (await eliminaTexturePersonale('t0')));
    spazioFinito();
    fireEvent.click(pulsante(t.mie.salva));
    await waitFor(() =>
      expect(screen.getByRole('alert').textContent).toContain('Lo spazio del browser è finito'),
    );
    expect(sorgente()).toMatchObject({ immagineDataUrl: GRIGIA });
    expect(voci()).toHaveLength(29);
  });

  it('«Salva tra le mie» per l’immagine di un progetto arrivato da fuori', async () => {
    await apri({ tipo: 'immagine', nome: 'Di un amico', immagineDataUrl: png(7) });
    fireEvent.click(pulsante(t.mie.salva));
    await waitFor(() => expect(screen.queryByRole('button', { name: t.mie.salva })).toBeNull());
    expect(prima().nome).toBe('Di un amico');
    expect(radio('Di un amico').checked).toBe(true);
  });

  it('scegliere una propria la applica e lascia le misure', async () => {
    await riempi(2);
    await apri();
    const misure = useApp.getState().progetto.lampada.base.texture;
    soloMie();
    fireEvent.click(radio('Texture 1'));
    expect(useApp.getState().progetto.lampada.base.texture).toEqual({
      ...misure,
      sorgente: { tipo: 'immagine', nome: 'Texture 1', immagineDataUrl: png(1) },
    });
  });

  it('rinomina: Esc annulla e torna al pulsante, il nome vuoto non passa, poi si salva', async () => {
    await riempi(1);
    await apri();
    soloMie();
    const apriRinomina = () => fireEvent.click(pulsante('Rinomina «Texture 0»'));
    apriRinomina();
    const campo = () => screen.getByRole<HTMLInputElement>('textbox', { name: t.mie.nuovoNome });
    expect(document.activeElement).toBe(campo());
    fireEvent.keyDown(campo(), { key: 'Escape' });
    expect(document.activeElement).toBe(pulsante('Rinomina «Texture 0»'));
    apriRinomina();
    fireEvent.change(campo(), { target: { value: '   ' } });
    fireEvent.submit(campo());
    expect(campo()).toBeTruthy();
    fireEvent.change(campo(), { target: { value: 'Sasso' } });
    fireEvent.submit(campo());
    const messaggio = await screen.findByText('Nome cambiato in «Sasso».');
    expect(document.activeElement).toBe(messaggio);
    expect(radio('Sasso')).toBeTruthy();
  });

  it('elimina con conferma: il progetto aperto e quelli salvati tengono la loro copia', async () => {
    await riempi(1);
    await apri({ tipo: 'immagine', nome: 'Texture 0', immagineDataUrl: png(0) });
    const { progetto } = useApp.getState();
    await salvaProgetto(progetto);
    soloMie();
    const conferma = vi.spyOn(window, 'confirm').mockReturnValue(false);
    fireEvent.click(pulsante('Elimina «Texture 0»'));
    expect(voci()).toHaveLength(1);
    conferma.mockReturnValue(true);
    fireEvent.click(pulsante('Elimina «Texture 0»'));
    await screen.findByText('«Texture 0» eliminata dalle tue texture.');
    expect(voci()).toEqual([]);
    expect(useApp.getState().progetto).toEqual(progetto);
    expect(await caricaProgetto(progetto.meta.id)).toEqual(progetto);
    expect(screen.getByText(t.mie.vuota)).toBeTruthy();
    expect(pulsante(t.mie.salva)).toBeTruthy();
  });

  it('raccolta illeggibile: lo dice, e il catalogo funziona lo stesso', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.spyOn(IDBObjectStore.prototype, 'getAll').mockImplementation(() => {
      throw new Error('rotto');
    });
    render(<SezioneTexture />);
    fireEvent.click(screen.getByRole('button', { name: /^Texture d/ }));
    expect((await screen.findByRole('alert')).textContent).toBe(t.mie.illeggibile);
    fireEvent.click(radio(testi.texture.nomi.corteccia));
    expect(sorgente()).toEqual({ tipo: 'catalogo', id: 'corteccia' });
  });
});
