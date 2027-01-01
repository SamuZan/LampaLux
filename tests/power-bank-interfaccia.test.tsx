// @vitest-environment jsdom
// Power bank negli step 1 e 3 (compito 14.4d). I calcoli sono in power-bank-guida.test.ts.
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LAMPADINE } from '../src/data/lampadine.ts';
import testi from '../src/i18n/it.json';
import { Step1Tipo } from '../src/steps/Step1Tipo.tsx';
import { Step3Lampadina } from '../src/steps/Step3Lampadina.tsx';
import { statoIniziale } from '../src/store/luce.ts';
import { creaProgettoPredefinito } from '../src/store/predefiniti.ts';
import { useApp } from '../src/store/progetto.ts';
import type { Progetto } from '../src/store/schema.ts';

const base = testi.passoTipo.base;
const a = base.alimentazione;
const c = base.controlli.cambiaAlimentazione;
const luce = testi.passoLampadina;
const FLEX = 'ledvance-flex-cob-usb-1-5m-830';
const NORMALE = LAMPADINE.find((l) => l.base === 'E27' && !l.ricaricabile)?.id ?? '';

const progetto = () => useApp.getState().progetto;
const lampada = () => progetto().lampada;
const pulsante = (name: string) => screen.getByRole('button', { name });
const radio = (legenda: string) => [
  ...screen.getByRole('group', { name: legenda }).querySelectorAll('input'),
];
const scegli = (legenda: string, valore: string) => {
  const r = radio(legenda).find((i) => i.value === valore);
  if (!r) throw new Error(`manca ${valore}`);
  fireEvent.click(r);
};
const modello = () => screen.getByLabelText<HTMLSelectElement>(a.powerBank.modello);
const regola = (id: string) => document.querySelector<HTMLElement>(`[data-regola="${id}"]`);

function prepara(id: string | null, modifica: (p: Progetto) => void = () => {}) {
  const p = creaProgettoPredefinito('Prova');
  p.lampada.tipo = 'tavolo';
  const l = LAMPADINE.find((x) => x.id === id);
  if (l) p.lampadina = { ...p.lampadina, ...statoIniziale(l) };
  modifica(p);
  useApp.setState({ progetto: p, stepCorrente: 0 });
}

beforeEach(() => {
  vi.stubGlobal('matchMedia', () => ({ matches: true }));
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('step 1', () => {
  it('a batteria: prima la ricaricabile, consigliata e già scelta, poi il power bank', () => {
    prepara(null);
    render(<Step1Tipo />);
    expect(screen.queryByRole('group', { name: a.tipoBatteria })).toBeNull();
    scegli(a.legenda, 'batteria');
    const opzioni = radio(a.tipoBatteria);
    expect(opzioni.map((o) => o.value)).toEqual(['lampadina_ricaricabile', 'power_bank']);
    expect(opzioni[0]?.checked).toBe(true);
    expect(opzioni[0]?.closest('label')?.textContent).toContain('consigliata');
  });

  it('da una all’altra senza perdere le misure', () => {
    prepara(null);
    render(<Step1Tipo />);
    scegli(a.legenda, 'batteria');
    scegli(a.tipoBatteria, 'power_bank');
    fireEvent.change(modello(), { target: { value: 'varta-energy-10000' } });
    expect(lampada().alimentazione).toMatchObject({ massaG: 233, energia: 5920 });
    fireEvent.change(modello(), { target: { value: 'proprio' } });
    const lungo = screen.getByRole('slider', { name: a.powerBank.lunghezza });
    fireEvent.change(lungo, { target: { value: '120' } });
    expect(lampada().alimentazione).toMatchObject({ misureMm: { l: 120, w: 73, h: 15 } });
    scegli(a.tipoBatteria, 'lampadina_ricaricabile');
    scegli(a.legenda, 'filo');
    scegli(a.legenda, 'batteria');
    scegli(a.tipoBatteria, 'power_bank');
    expect(lampada().alimentazione).toMatchObject({ misureMm: { l: 120, w: 73, h: 15 } });
    expect(modello().value).toBe('proprio');
  });

  it('autonomia: stimata, e assente senza capacità nominale', () => {
    prepara(FLEX);
    render(<Step1Tipo />);
    scegli(a.legenda, 'batteria');
    scegli(a.tipoBatteria, 'power_bank');
    expect(screen.getByText(/Autonomia stimata/)).toBeTruthy();
    fireEvent.change(modello(), { target: { value: 'tp-link-tl-pb10000' } });
    expect(screen.queryByText(/Autonomia stimata/)).toBeNull();
    expect(screen.getByText(/Autonomia non stimabile/)).toBeTruthy();
  });

  it('lampadina da rete con il power bank: lo dice e torna al filo', () => {
    prepara(NORMALE);
    render(<Step1Tipo />);
    scegli(a.legenda, 'batteria');
    scegli(a.tipoBatteria, 'power_bank');
    expect(regola('luce')?.textContent).toContain('vuole la corrente di rete');
    expect(pulsante(base.controlli.cambiaLampadina)).toBeTruthy();
    fireEvent.click(pulsante(c.filo));
    expect(lampada().alimentazione).toEqual({ tipo: 'filo' });
    expect(lampada().powerBank).not.toBeNull();
  });

  it('base troppo stretta: c’è «Sistema», non lo step 2; la finestra ha il suo selettore', () => {
    prepara(FLEX, (p) => {
      p.lampada.base.modo = 'personalizzata';
      p.lampada.base.diametroMm = 100;
      p.lampada.base.personalizzata.pianta.proporzione = 0.8;
    });
    render(<Step1Tipo />);
    scegli(a.legenda, 'batteria');
    scegli(a.tipoBatteria, 'power_bank');
    expect(screen.getByRole('slider', { name: base.interno.powerBank.uscita })).toBeTruthy();
    const batteria = regola('batteria');
    expect(batteria?.className).toContain('attenzione');
    const azioni = [...(batteria?.querySelectorAll('button') ?? [])].map((b) => b.textContent);
    expect(azioni).toEqual([base.controlli.sistema]);
  });
});

describe('step 3', () => {
  it('luce USB su lampada a filo: passa al power bank, poi allarga il foro', () => {
    prepara(FLEX, (p) => {
      p.paralume.attacco.tipo = 'LED_STRIP';
    });
    render(<Step3Lampadina />);
    const { passaggio } = luce.alimentazione;
    expect(screen.queryByRole('button', { name: passaggio.allarga })).toBeNull();
    fireEvent.click(pulsante(c.power_bank));
    expect(lampada().alimentazione.tipo).toBe('power_bank');
    fireEvent.click(screen.getByRole('button', { name: /^Regola la luce/ }));
    expect(screen.getByText(/Autonomia stimata/)).toBeTruthy();
    fireEvent.click(pulsante(passaggio.allarga));
    expect(screen.queryByRole('button', { name: passaggio.allarga })).toBeNull();
    expect(progetto().paralume.attacco.parametri['diametroPassacavoMm']).toBeGreaterThan(8);
  });

  it('con il power bank l’elenco parte dalle luci USB; i due filtri si escludono', () => {
    prepara(NORMALE, (p) => {
      p.lampada.alimentazione = {
        tipo: 'power_bank',
        misureMm: { l: 100, w: 60, h: 15 },
        massaG: 200,
        energia: null,
      };
    });
    render(<Step3Lampadina />);
    const voci = () => document.querySelectorAll('.lampadina-card').length;
    expect(voci()).toBe(LAMPADINE.filter((l) => l.alimentazione?.tipo === 'usb_5V').length);
    const filtro = (nome: string) => screen.getByRole<HTMLInputElement>('switch', { name: nome });
    fireEvent.click(filtro(luce.filtri.ricaricabili));
    expect(filtro(luce.filtri.usb).checked).toBe(false);
    fireEvent.click(pulsante(luce.alimentazione.mostraUsb));
    expect(filtro(luce.filtri.usb).checked).toBe(true);
  });
});
