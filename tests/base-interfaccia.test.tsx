// @vitest-environment jsdom
// Editor della base nello step 1 (compito 14.3): componenti. I calcoli sono in base-editor.test.ts.
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { voceGlossario } from '../src/data/glossario.ts';
import testi from '../src/i18n/it.json';
import { SezioneTexture } from '../src/steps/SezioneTexture.tsx';
import { Step1Tipo } from '../src/steps/Step1Tipo.tsx';
import { MODELLI_BASE, modelloDi } from '../src/store/basiPronte.ts';
import { useEsitoGeometria, type DatiSupporto } from '../src/store/esitoGeometria.ts';
import { creaProgettoPredefinito } from '../src/store/predefiniti.ts';
import { useApp } from '../src/store/progetto.ts';
import type { Progetto } from '../src/store/schema.ts';

const t = testi.passoTipo.base;
const lampada = () => useApp.getState().progetto.lampada;
const base = () => lampada().base;
const punti = () => base().personalizzata.fianco.punti;

function apri(tipo: Progetto['lampada']['tipo'] = 'tavolo', modifica?: (p: Progetto) => void) {
  const p = creaProgettoPredefinito('Prova');
  p.lampada.tipo = tipo;
  modifica?.(p);
  useApp.setState({ progetto: p });
  return render(<Step1Tipo />);
}

/** Radio dal nome: l'etichetta contiene anche la descrizione. */
const radio = (legenda: string, valore: string) => {
  const gruppo = screen.getByRole('group', { name: legenda });
  const trovato = [...gruppo.querySelectorAll('input')].find((i) => i.value === valore);
  if (!trovato) throw new Error(`${legenda}: manca ${valore}`);
  return trovato;
};
const inizio = (v: 'pronta' | 'crea') => radio(t.inizio.legenda, v);
const modello = (id: string) => radio(t.legendaModelli, id);
const pulsante = (name: string) => screen.getByRole('button', { name });
/** I controlli riusciti stanno in un elenco chiuso: si apre prima di leggerli. */
const mostraAPosto = () => {
  const b = screen.queryByRole('button', { name: /controll[oi] a posto$/ });
  if (b?.getAttribute('aria-expanded') === 'false') fireEvent.click(b);
};
const regola = (id: string) => {
  mostraAPosto();
  const riga = document.querySelector<HTMLElement>(`[data-regola="${id}"]`);
  if (!riga) throw new Error(`Regola assente: ${id}`);
  return riga;
};
const puntoCurva = (n: number) =>
  screen.getByRole('button', { name: new RegExp(`^Punto ${n} di`) });

const parte = (tipo: DatiSupporto['parti'][number]['tipo'], entraNelPiatto: boolean) => ({
  tipo,
  entraNelPiatto,
  volumeMm3: 1000,
  baricentroMm: [0, 0, 0] as const,
  quoteMontaggioMm: [0],
});
const dati = (parti: DatiSupporto['parti']): DatiSupporto => ({
  parti,
  improntaMm: [],
  zavorra: null,
  powerBank: null,
  quotaParalumeMm: 20,
  diametroBaseMm: 180,
  texture: null,
});

let conferma: ReturnType<typeof vi.fn>;
beforeEach(() => {
  vi.stubGlobal('matchMedia', () => ({ matches: true }));
  conferma = vi.fn(() => true);
  vi.stubGlobal('confirm', conferma);
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
  useEsitoGeometria.setState({
    datiSupporto: null,
    datiParalume: null,
    supporto: { avvisi: [], errore: null },
  });
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('base pronta', () => {
  it('si parte dalla Classica con i suoi controlli; da terra resta solo l’altezza', () => {
    apri('tavolo');
    expect(inizio('pronta').checked).toBe(true);
    expect(modello('classica').checked).toBe(true);
    expect(radio(t.forma, 'quadrata')).toBeTruthy();
    fireEvent.click(radio(t.forma, 'quadrata'));
    expect(base()).toMatchObject({ modo: 'standard', forma: 'quadrata' });
    cleanup();
    apri('terra');
    expect(screen.queryByRole('group', { name: t.forma })).toBeNull();
    expect(screen.queryByRole('group', { name: t.zavorra })).toBeNull();
    const { diametroBaseMm, altezzaBaseMm } = testi.geometria.parametri;
    expect(screen.queryByRole('slider', { name: diametroBaseMm.etichetta })).toBeNull();
    expect(screen.getByRole('slider', { name: altezzaBaseMm.etichetta })).toBeTruthy();
    cleanup();
    apri('sospensione');
    expect(screen.queryByRole('group', { name: t.inizio.legenda })).toBeNull();
  });

  it.each(['terra', 'tavolo', 'piantana'] as const)(
    '%s: ogni modello si applica con le sue misure e i controlli sono tutti a posto',
    (tipo) => {
      apri(tipo);
      for (const m of MODELLI_BASE) {
        fireEvent.click(modello(m.id));
        expect(base()).toMatchObject({ modo: 'personalizzata', ...m.misure[tipo] });
        expect(modello(m.id).checked).toBe(true);
        mostraAPosto();
        expect(document.querySelectorAll('.base-controllo--ok').length).toBeGreaterThan(4);
        expect(document.querySelectorAll('.base-controllo:not(.base-controllo--ok)')).toHaveLength(
          0,
        );
      }
      expect(conferma).not.toHaveBeenCalled();
      // La Classica torna senza perdere il modello.
      fireEvent.click(modello('classica'));
      expect(base().modo).toBe('standard');
      expect(modelloDi(base().personalizzata)?.id).toBe('ovale');
    },
  );

  it('«Personalizza» apre lo stesso disegno in «Crea la tua», con il focus', () => {
    apri();
    fireEvent.click(modello('gradini'));
    const prima = base();
    fireEvent.click(pulsante(t.personalizza));
    expect(inizio('crea').checked).toBe(true);
    expect(base()).toEqual(prima);
    expect(document.activeElement?.className).toBe('base-crea');
    expect(screen.getAllByRole('button', { name: /^Punto \d di 6/ })).toHaveLength(6);
  });

  it('se la sabbia non ci sta la toglie e lo dice', () => {
    apri('piantana', (p) => {
      p.lampada.base.zavorra = 'cavita_sabbia';
    });
    fireEvent.click(modello('cupola'));
    expect(base().zavorra).toBe('nessuna');
    expect(screen.getByText(t.sabbiaTolta)).toBeTruthy();
  });

  it('cambiando tipo di lampada il modello prende le misure del tipo nuovo', () => {
    apri('tavolo');
    fireEvent.click(modello('disco'));
    fireEvent.click(radio(testi.passoTipo.tipi.legenda, 'piantana'));
    const disco = MODELLI_BASE.find((m) => m.id === 'disco');
    expect(base()).toMatchObject({ ...disco?.misure.piantana });
  });
});

describe('crea la tua', () => {
  it('passare da un modo all’altro non perde il lavoro', () => {
    apri();
    fireEvent.click(inizio('crea'));
    fireEvent.click(pulsante(t.fianchi.cupola));
    fireEvent.keyDown(puntoCurva(2), { key: 'ArrowLeft' });
    fireEvent.click(radio(t.pianta.legenda, 'stella'));
    const disegno = structuredClone(base().personalizzata);
    fireEvent.click(inizio('pronta'));
    expect(base().modo).toBe('standard');
    expect(modello('classica').checked).toBe(true);
    fireEvent.click(inizio('crea'));
    expect(base().modo).toBe('personalizzata');
    expect(base().personalizzata).toEqual(disegno);
  });

  it('un modello al posto del proprio disegno chiede conferma', () => {
    apri();
    fireEvent.click(inizio('crea'));
    fireEvent.click(pulsante(t.fianchi.cupola));
    const disegno = base().personalizzata;
    fireEvent.click(pulsante(t.ricomincia));
    conferma.mockReturnValueOnce(false);
    fireEvent.click(modello('prisma'));
    expect(conferma).toHaveBeenCalledWith(t.confermaModello);
    expect(base().personalizzata).toEqual(disegno);
    fireEvent.click(modello('prisma'));
    expect(modelloDi(base().personalizzata)?.id).toBe('prisma');
    expect(inizio('crea').checked).toBe(true);
    // Da un modello non ancora cambiato non c'è niente da perdere.
    fireEvent.click(modello('disco'));
    expect(conferma).toHaveBeenCalledTimes(2);
  });

  it('curva da tastiera: sposta, aggiunge ed elimina punti, senza entrare nella zona vietata', () => {
    apri('piantana');
    fireEvent.click(modello('disco'));
    fireEvent.click(pulsante(t.personalizza));
    const ultimo = punti().length;
    fireEvent.keyDown(puntoCurva(ultimo), { key: 'ArrowLeft' });
    expect(punti().at(-1)?.r).toBeCloseTo(0.97);
    for (let i = 0; i < 30; i++)
      fireEvent.keyDown(puntoCurva(ultimo), { key: 'ArrowLeft', shiftKey: true });
    // Si ferma dove serve all'incastro dello stelo, non al minimo della curva.
    expect(punti().at(-1)?.r).toBeCloseTo(10 / 125);
    fireEvent.click(pulsante(testi.ui.editorCurva.aggiungi));
    expect(punti()).toHaveLength(ultimo + 1);
    fireEvent.keyDown(puntoCurva(2), { key: 'Delete' });
    expect(punti()).toHaveLength(ultimo);
    expect(screen.queryByRole('button', { name: testi.ui.editorCurva.ripristina })).toBeNull();
  });

  it('uscita del cavo da tastiera; su una punta della stella propone la rientranza', () => {
    apri();
    fireEvent.click(inizio('crea'));
    const uscita = () => screen.getByRole('slider', { name: t.interno.uscita });
    fireEvent.keyDown(uscita(), { key: 'ArrowLeft' });
    expect(base().personalizzata.uscitaCavoDeg).toBe(355);
    fireEvent.keyDown(uscita(), { key: 'PageUp' });
    expect(base().personalizzata.uscitaCavoDeg).toBe(40);
    expect(uscita().getAttribute('aria-valuetext')).toBe('40°');
    fireEvent.keyDown(uscita(), { key: 'Home' });
    expect(base().personalizzata.uscitaCavoDeg).toBe(0);
    fireEvent.click(radio(t.pianta.legenda, 'stella'));
    fireEvent.click(pulsante(t.interno.spostaUscita));
    expect([36, 324]).toContain(base().personalizzata.uscitaCavoDeg);
    expect(screen.queryByRole('button', { name: t.interno.spostaUscita })).toBeNull();
  });

  it('da terra la pianta può seguire il paralume: niente larghezza né forme strette in cima', () => {
    apri('terra');
    fireEvent.click(inizio('crea'));
    fireEvent.click(radio(t.pianta.legenda, 'segue_paralume'));
    const { diametroBaseMm } = testi.geometria.parametri;
    expect(screen.queryByRole('slider', { name: diametroBaseMm.etichetta })).toBeNull();
    expect(pulsante(t.fianchi.cupola)).toHaveProperty('disabled', true);
    expect(pulsante(t.fianchi.dritto)).toHaveProperty('disabled', false);
    // Con gli altri tipi la scelta non c'è e la pianta diventa un cerchio.
    fireEvent.click(radio(testi.passoTipo.tipi.legenda, 'tavolo'));
    expect(radio(t.pianta.legenda, 'cerchio').checked).toBe(true);
    expect(() => radio(t.pianta.legenda, 'segue_paralume')).toThrow();
  });

  it('da terra una forma stretta in cima allarga la base quanto serve al paralume', () => {
    apri('terra');
    fireEvent.click(inizio('crea'));
    fireEvent.click(pulsante(t.fianchi.cupola));
    expect(base().diametroMm).toBeGreaterThan(200);
    expect(regola('piano').className).toContain('--ok');
  });
});

describe('controlli di progetto', () => {
  it('dice quale valore è stato corretto e perché; «Sistema» lo scrive e il focus resta lì', () => {
    apri('piantana', (p) => {
      p.lampada.base.altezzaMm = 20;
    });
    const riga = regola('altezza');
    expect(riga.textContent).toContain(t.controlli.esiti.corretta);
    expect(riga.textContent).toContain('20 mm');
    fireEvent.click(within(riga).getByRole('button'));
    expect(base().altezzaMm).toBeGreaterThan(30);
    expect(regola('altezza').textContent).toContain(t.controlli.regole.altezza.ok);
    expect(document.activeElement?.textContent).toBe(t.controlli.titolo);
    expect(screen.getByText(/^Sistemato: Altezza/)).toBeTruthy();
  });

  it('prende il posto di base_alzata e non_entra_nel_piatto, ma solo per la base', () => {
    useEsitoGeometria.setState({
      supporto: { avvisi: ['base_alzata', 'non_entra_nel_piatto'], errore: null },
      datiSupporto: dati([parte('base', false)]),
    });
    apri();
    expect(document.querySelector('.avvisi-geometria')).toBeNull();
    // La regola stima che entri, la mesh vera no: vince la mesh.
    expect(regola('piatto').textContent).toContain(t.controlli.piattoDiPoco);
    cleanup();
    useEsitoGeometria.setState({
      datiSupporto: dati([parte('base', true), parte('diffusore', false)]),
    });
    apri();
    expect(document.querySelectorAll('.avvisi-geometria .avviso')).toHaveLength(1);
    expect(regola('piatto').className).toContain('--ok');
  });

  it('una base più larga del piatto è solo un consiglio, con «Sistema»', () => {
    apri('tavolo', (p) => {
      p.lampada.base.diametroMm = 300;
    });
    const riga = regola('piatto');
    expect(riga.textContent).toContain(t.controlli.esiti.attenzione);
    fireEvent.click(within(riga).getByRole('button'));
    expect(base().diametroMm).toBeLessThanOrEqual(256);
  });

  it('i termini nuovi sono nel glossario', () => {
    for (const id of ['pianta-della-base', 'fianco-della-base', 'verso-di-stampa'])
      expect(voceGlossario(id), id).toBeDefined();
  });
});

describe('texture sul fianco disegnato', () => {
  it('avvisa che i ripiani restano lisci', () => {
    const m = MODELLI_BASE.find((x) => x.id === 'gradini');
    const p = creaProgettoPredefinito('Prova');
    p.lampada.tipo = 'tavolo';
    Object.assign(p.lampada.base, m?.misure.tavolo, {
      modo: 'personalizzata',
      personalizzata: m?.personalizzata,
    });
    p.lampada.base.texture.sorgente = { tipo: 'motivo', id: 'godronatura', parametri: {} };
    useApp.setState({ progetto: p });
    render(<SezioneTexture />);
    fireEvent.click(screen.getByRole('button', { name: /^Texture d/ }));
    expect(screen.getByText(testi.passoTipo.texture.ripiani)).toBeTruthy();
    expect(screen.queryByText(testi.passoTipo.texture.sbalzi)).toBeNull();
  });
});
