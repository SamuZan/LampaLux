// @vitest-environment jsdom
// Texture a rilievo nello step 1 (compito 13.3): catalogo, filtri, consigliati, aiuti, tastiera.
// La raccolta «Le mie» è in texture-personali.test.tsx.
import 'fake-indexeddb/auto';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { voceGlossario } from '../src/data/glossario.ts';
import { TEXTURE } from '../src/data/texture.ts';
import { guidaStampa } from '../src/export/3mf/guida.ts';
import { MOTIVI } from '../src/geometry/texture/index.ts';
import testi from '../src/i18n/it.json';
import inglese from '../src/i18n/en.json';
import { SezioneTexture } from '../src/steps/SezioneTexture.tsx';
import { Step1Tipo } from '../src/steps/Step1Tipo.tsx';
import { useEsitoGeometria } from '../src/store/esitoGeometria.ts';
import { creaProgettoPredefinito } from '../src/store/predefiniti.ts';
import { useApp } from '../src/store/progetto.ts';
import type { Progetto, TextureBase } from '../src/store/schema.ts';

// Il worker non esiste in jsdom: restituisce l'immagine com'è.
vi.mock('../src/geometry/cliente.ts', async (originale) => ({
  ...(await originale<typeof import('../src/geometry/cliente.ts')>()),
  clienteGeometria: () => ({
    elaboraTexture: (immagineDataUrl: string) =>
      Promise.resolve({
        stato: 'pronto',
        risultato: {
          mappa: { larghezza: 2, altezza: 1, valori: Float32Array.of(0, 1) },
          giunta: { orizzontale: 1, verticale: 1, siRipeteBene: true },
          immagineDataUrl,
        },
      }),
  }),
}));

const t = testi.passoTipo.texture;
const base = () => useApp.getState().progetto.lampada.base;
const pagina = () => document.body.textContent ?? '';

function apri(
  texture: Partial<TextureBase> = {},
  lampada: Partial<Progetto['lampada']> = {},
  altezzaMm = 20,
) {
  const p = creaProgettoPredefinito('Prova');
  p.lampada = { ...p.lampada, tipo: 'tavolo', ...lampada };
  p.lampada.base = {
    ...p.lampada.base,
    altezzaMm,
    texture: { ...p.lampada.base.texture, ...texture },
  };
  useApp.setState({ progetto: p });
  render(<SezioneTexture />);
  fireEvent.click(screen.getByRole('button', { name: /^Texture d/ }));
}
const griglia = () => screen.getByRole('group', { name: t.catalogo });
const voci = () => [...griglia().querySelectorAll<HTMLInputElement>('input[type=radio]')];
const radio = (nome: string) => screen.getByRole<HTMLInputElement>('radio', { name: nome });

beforeEach(() => {
  vi.stubGlobal('matchMedia', () => ({ matches: true }));
  // jsdom non disegna: basta che la miniatura non si rompa.
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
  useEsitoGeometria.setState({ datiSupporto: null });
  // jsdom non ha le finestre modali: basta segnarla aperta.
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('sezione nello step 1', () => {
  it.each([
    ['tavolo', t.titolo],
    ['piantana', t.titolo],
    ['terra', t.titoloZoccolo],
    ['sospensione', null],
  ] as const)('%s: %s', (tipo, titolo) => {
    const p = creaProgettoPredefinito('Prova');
    p.lampada.tipo = tipo;
    useApp.setState({ progetto: p });
    render(<Step1Tipo />);
    const pulsanti = screen.queryAllByRole('button', { name: /^Texture d/ });
    expect(pulsanti.map((b) => b.textContent)).toEqual(titolo ? [`${titolo}: Nessuna`] : []);
  });

  it('chiusa non crea le miniature; aperta le immagini si caricano quando servono', () => {
    useApp.setState({ progetto: creaProgettoPredefinito('Prova') });
    const { container } = render(<SezioneTexture />);
    expect(container.querySelectorAll('img, canvas')).toHaveLength(0);
    fireEvent.click(screen.getByRole('button', { name: /^Texture d/ }));
    const immagini = [...container.querySelectorAll('img')];
    expect(immagini).toHaveLength(TEXTURE.length);
    expect(immagini.every((i) => i.getAttribute('loading') === 'lazy' && i.alt === '')).toBe(true);
    expect(container.querySelectorAll('canvas')).toHaveLength(Object.keys(MOTIVI).length);
  });

  it('i motivi hanno un nome in ogni lingua e i termini nuovi sono nel glossario', () => {
    for (const lingua of [testi, inglese])
      expect(Object.keys(lingua.texture.motivi).sort()).toEqual(Object.keys(MOTIVI).sort());
    for (const id of ['texture-a-rilievo', 'texture-ripetibile', 'mappa-altezza'])
      expect(voceGlossario(id), id).toBeDefined();
  });
});

describe('catalogo', () => {
  it('«Nessuna» è la prima con ogni filtro; il filtro mostra solo la sua categoria', () => {
    apri();
    expect(voci()).toHaveLength(1 + Object.keys(MOTIVI).length + TEXTURE.length);
    expect(voci()[0]?.value).toBe('nessuna');
    expect(voci()[0]?.checked).toBe(true);
    fireEvent.click(radio(testi.texture.categorie.legno));
    const legno = TEXTURE.filter((x) => x.categoria === 'legno').map((x) => `catalogo:${x.id}`);
    expect(voci().map((v) => v.value)).toEqual(['nessuna', ...legno]);
    expect(screen.getByRole('status').textContent).toContain(String(legno.length));
    fireEvent.click(radio(t.filtri.geometriche));
    expect(voci()).toHaveLength(1 + Object.keys(MOTIVI).length);
  });

  it('scegliere applica le misure consigliate e lascia stare il resto della base', () => {
    apri({ ruotata: true });
    const prima = base();
    fireEvent.click(radio(testi.texture.nomi.corteccia));
    const voce = TEXTURE.find((x) => x.id === 'corteccia');
    expect(base()).toEqual({
      ...prima,
      texture: {
        sorgente: { tipo: 'catalogo', id: 'corteccia' },
        profonditaMm: voce?.profonditaMm,
        ripetizioneMm: voce?.ripetizioneMm,
        ruotata: true,
        invertita: false,
      },
    });
    fireEvent.click(radio(testi.texture.motivi.esagoni));
    expect(base().texture).toMatchObject({
      sorgente: { tipo: 'motivo', id: 'esagoni', parametri: {} },
      profonditaMm: 0.8,
      ripetizioneMm: 20,
    });
    fireEvent.click(radio(t.nessuna));
    expect(base().texture.sorgente).toEqual({ tipo: 'nessuna' });
    expect(screen.queryAllByRole('slider')).toHaveLength(0);
  });

  it('i mattoni del catalogo e il motivo «mattoni» sono due voci distinte', () => {
    apri({ sorgente: { tipo: 'motivo', id: 'mattoni', parametri: {} } });
    expect(
      voci()
        .filter((v) => v.checked)
        .map((v) => v.value),
    ).toEqual(['motivo:mattoni']);
  });

  it('tastiera: Tab entra nella griglia, le frecce scelgono', async () => {
    apri();
    const utente = userEvent.setup();
    act(() => radio(t.filtri.tutte).focus());
    await utente.tab();
    expect(document.activeElement).toBe(voci()[0]);
    await utente.keyboard('{ArrowRight}');
    expect(document.activeElement).toBe(voci()[1]);
    expect(base().texture.sorgente).toMatchObject({ tipo: 'motivo', id: 'godronatura' });
    await utente.keyboard('{ArrowLeft}');
    expect(base().texture.sorgente.tipo).toBe('nessuna');
  });
});

describe('controlli e aiuti', () => {
  it('slider, parametri del motivo, rotazione e inversione scrivono nel progetto', () => {
    apri({ sorgente: { tipo: 'motivo', id: 'strisce', parametri: {} } });
    const p = testi.geometria.parametri;
    const muovi = (nome: string, value: string) =>
      fireEvent.change(screen.getByRole('slider', { name: nome }), { target: { value } });
    muovi(p.profonditaTextureMm.etichetta, '1.4');
    muovi(p.ripetizioneTextureMm.etichetta, '35');
    muovi(p.larghezzaRilievo.etichetta, '0.7');
    fireEvent.click(screen.getByRole('switch', { name: t.ruota }));
    fireEvent.click(screen.getByRole('switch', { name: t.inverti }));
    expect(base().texture).toEqual({
      sorgente: { tipo: 'motivo', id: 'strisce', parametri: { larghezzaRilievo: 0.7 } },
      profonditaMm: 1.4,
      ripetizioneMm: 35,
      ruotata: true,
      invertita: true,
    });
  });

  it('mostra la misura vera e le ripetizioni calcolate dalla geometria', () => {
    apri({ sorgente: { tipo: 'catalogo', id: 'assi' } });
    expect(pagina()).not.toContain('Misura vera');
    act(() =>
      useEsitoGeometria.setState({
        datiSupporto: {
          parti: [],
          improntaMm: [],
          zavorra: null,
          powerBank: null,
          quotaParalumeMm: 20,
          diametroBaseMm: 180,
          texture: { ripetizioni: 9, larghezzaMm: 62.83, altezzaMm: 62.83, passoMm: 1 },
        },
      }),
    );
    expect(pagina()).toContain('larga 62,8 mm');
    expect(pagina()).toContain('Ripetizioni sul giro: 9');
    expect(pagina()).toContain('alta 18 mm');
  });

  it('base sotto i 15 mm: nota e pulsante che la alza, senza perdere il focus', () => {
    apri({ sorgente: { tipo: 'catalogo', id: 'assi' } }, {}, 14);
    expect(pagina()).toContain('La base è alta 14 mm');
    fireEvent.click(screen.getByRole('button', { name: 'Alza a 20 mm' }));
    expect(base().altezzaMm).toBe(20);
    expect(base().texture.sorgente).toEqual({ tipo: 'catalogo', id: 'assi' });
    expect(pagina()).not.toContain('fascia sottile');
    expect(document.activeElement?.textContent).toContain('Assi di legno');
  });

  it('a 15 mm o senza texture la nota non c’è', () => {
    apri({ sorgente: { tipo: 'catalogo', id: 'assi' } }, {}, 15);
    expect(pagina()).not.toContain('fascia sottile');
    cleanup();
    apri({}, {}, 12);
    expect(pagina()).not.toContain('fascia sottile');
  });

  it('autore e licenza con i link; i motivi citano Texgrove o Lampalux', () => {
    apri({ sorgente: { tipo: 'catalogo', id: 'corteccia' } });
    expect(screen.getByRole('link', { name: 'Bark Brown 02' }).getAttribute('href')).toBe(
      'https://polyhaven.com/a/bark_brown_02',
    );
    expect(screen.getByRole('link', { name: 'CC0-1.0' })).toBeTruthy();
    expect(pagina()).toContain('Rob Tuytel');
    fireEvent.click(radio(testi.texture.motivi.esagoni));
    expect(screen.getByRole('link', { name: 'Texgrove' })).toBeTruthy();
    fireEvent.click(radio(testi.texture.motivi.squame));
    expect(pagina()).toContain(t.propria);
  });

  it('foglie: motivo di Lampalux con la sua ripetizione, gli altri tornano a quella solita', () => {
    apri();
    fireEvent.click(radio(testi.texture.motivi.foglie));
    expect(base().texture.ripetizioneMm).toBe(40);
    expect(pagina()).toContain(t.propria);
    fireEvent.click(radio(testi.texture.motivi.carbonio));
    expect(base().texture.ripetizioneMm).toBe(20);
  });

  it('immagine propria: nome tagliato a 120 caratteri; toglierla torna liscio', async () => {
    const png = 'data:image/png;base64,iVBORw0KGgo=';
    const chiudi = vi.fn();
    vi.stubGlobal('createImageBitmap', () =>
      Promise.resolve({ width: 4, height: 4, close: chiudi }),
    );
    vi.spyOn(HTMLCanvasElement.prototype, 'toDataURL').mockReturnValue(png);
    apri();
    const nome = `${'a'.repeat(200)}.png`;
    fireEvent.change(document.querySelector('input[type=file]') as HTMLInputElement, {
      target: { files: [new File(['x'], nome, { type: 'image/png' })] },
    });
    // L'editor si carica a parte: con il computer occupato ci mette più di un secondo.
    fireEvent.click(await screen.findByRole('radio', { name: /^Disegno/ }, { timeout: 10_000 }));
    fireEvent.click(screen.getByRole('button', { name: t.editor.salva }));
    await waitFor(() => expect(base().texture.sorgente.tipo).toBe('immagine'));
    expect(base().texture.sorgente).toEqual({
      tipo: 'immagine',
      nome: 'a'.repeat(120),
      immagineDataUrl: png,
    });
    await waitFor(() => expect(radio('a'.repeat(120)).checked).toBe(true));
    fireEvent.click(screen.getByRole('button', { name: testi.ui.immagine.rimuovi }));
    expect(base().texture.sorgente).toEqual({ tipo: 'nessuna' });
  });
});

describe('guida «Come stampare»', () => {
  const precauzioni = (modifica: (p: Progetto) => void) => {
    const progetto = creaProgettoPredefinito('Prova');
    progetto.lampada.tipo = 'tavolo';
    modifica(progetto);
    const guida = guidaStampa({
      progetto,
      modo: 'uno',
      filamenti: [],
      piatti: [],
      lunghezzaTuboMm: null,
      capovolta: false,
      diviso: false,
      diffusoreStampato: false,
      vani: { powerBank: false, sabbia: false },
    });
    return guida.sezioni.find((s) => s.precauzioni)?.righe.map((r) => r.testo) ?? [];
  };
  const tp = testi.precauzioni;
  const strato = tp.textureStrato.replace('{mm}', '0,10');
  const conTexture = (profonditaMm: number) => (p: Progetto) => {
    const sorgente = { tipo: 'catalogo', id: 'assi' } as const;
    p.lampada.base.texture = { ...p.lampada.base.texture, sorgente, profonditaMm };
  };

  it('niente supporti sul fianco; strati più bassi solo se il rilievo è sottile', () => {
    expect(precauzioni(conTexture(0.5))).toEqual(expect.arrayContaining([tp.texture, strato]));
    expect(precauzioni(conTexture(1.5))).toContain(tp.texture);
    expect(precauzioni(conTexture(1.5))).not.toContain(strato);
    const fine = precauzioni((p) => {
      conTexture(0.5)(p);
      p.materiale.stampa.altezzaStratoMm = 0.1;
    });
    expect(fine).not.toContain(strato);
  });

  it('senza texture o con la sospensione non se ne parla', () => {
    expect(precauzioni(() => {})).not.toContain(tp.texture);
    const appesa = precauzioni((p) => {
      conTexture(0.5)(p);
      p.lampada.tipo = 'sospensione';
    });
    expect(appesa).not.toContain(tp.texture);
  });
});
