// @vitest-environment jsdom
// Scelta «A filo» / «A batteria» negli step 1 e 3 (compito 14.4a). I calcoli sono in batteria.test.ts.
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LAMPADINE } from '../src/data/lampadine.ts';
import testi from '../src/i18n/it.json';
import { Step1Tipo } from '../src/steps/Step1Tipo.tsx';
import { Step3Lampadina } from '../src/steps/Step3Lampadina.tsx';
import { statoIniziale } from '../src/store/luce.ts';
import { creaProgettoPredefinito } from '../src/store/predefiniti.ts';
import { ID_STEP, useApp } from '../src/store/progetto.ts';
import type { Progetto } from '../src/store/schema.ts';

const base = testi.passoTipo.base;
const luce = testi.passoLampadina;
const c = base.controlli;
const LAPERA = 'newgarden-lapera-e27';
const NORMALE = LAMPADINE.find((l) => l.base === 'E27' && !l.ricaricabile)?.id ?? '';

const lampada = () => useApp.getState().progetto.lampada;
const pulsante = (name: string) => screen.getByRole('button', { name });
const alimentazione = (v: 'filo' | 'batteria') => {
  const gruppo = screen.getByRole('group', { name: base.alimentazione.legenda });
  const radio = [...gruppo.querySelectorAll('input')].find((i) => i.value === v);
  if (!radio) throw new Error(`manca ${v}`);
  return radio;
};
/** I controlli riusciti stanno in un elenco chiuso: si apre prima di leggerli. */
const mostraAPosto = () => {
  const b = screen.queryByRole('button', { name: /controll[oi] a posto$/ });
  if (b?.getAttribute('aria-expanded') === 'false') fireEvent.click(b);
};
const regola = (id: string) => {
  mostraAPosto();
  return document.querySelector<HTMLElement>(`[data-regola="${id}"]`);
};

function prepara(modifica: (p: Progetto) => void) {
  const p = creaProgettoPredefinito('Prova');
  p.lampada.tipo = 'tavolo';
  modifica(p);
  useApp.setState({ progetto: p, stepCorrente: 0 });
}
const aBatteria = (p: Progetto) => {
  p.lampada.alimentazione = { tipo: 'lampadina_ricaricabile' };
};
const conLampadina = (id: string) => (p: Progetto) => {
  const l = LAMPADINE.find((x) => x.id === id);
  if (!l) throw new Error(id);
  p.lampadina = { ...p.lampadina, ...statoIniziale(l) };
};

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
  it('la scelta c’è per ogni base; a batteria l’uscita del cavo sparisce ma resta salvata', () => {
    prepara((p) => {
      p.lampada.base.modo = 'personalizzata';
      p.lampada.base.personalizzata.uscitaCavoDeg = 90;
      p.lampada.base.personalizzata.pianta.proporzione = 0.8;
      p.lampadina.bulbId = null;
    });
    render(<Step1Tipo />);
    const uscita = () => screen.queryByRole('slider', { name: base.interno.uscita });
    expect(uscita()).toBeTruthy();
    expect(regola('cavo')).toBeTruthy();
    fireEvent.click(alimentazione('batteria'));
    expect(lampada().alimentazione).toEqual({ tipo: 'lampadina_ricaricabile' });
    expect(uscita()).toBeNull();
    expect(regola('cavo')).toBeNull();
    expect(regola('batteria')).toBeTruthy();
    fireEvent.click(alimentazione('filo'));
    expect(uscita()).toBeTruthy();
    expect(lampada().base.personalizzata.uscitaCavoDeg).toBe(90);
  });

  it('la base classica da terra ha la scelta anche senza zavorra; la sospensione no', () => {
    prepara((p) => {
      p.lampada.tipo = 'terra';
    });
    render(<Step1Tipo />);
    expect(alimentazione('filo').checked).toBe(true);
    cleanup();
    prepara((p) => {
      p.lampada.tipo = 'sospensione';
    });
    render(<Step1Tipo />);
    expect(screen.queryByRole('group', { name: base.alimentazione.legenda })).toBeNull();
  });

  it('regola luce: due uscite, niente cambia da solo', () => {
    prepara((p) => {
      aBatteria(p);
      conLampadina(NORMALE)(p);
    });
    render(<Step1Tipo />);
    expect(regola('luce')?.textContent).toContain(c.regole.luce.fuori);
    expect(lampada().alimentazione.tipo).toBe('lampadina_ricaricabile');
    fireEvent.click(pulsante(c.cambiaLampadina));
    expect(useApp.getState().stepCorrente).toBe(ID_STEP.indexOf('lampadina'));
    fireEvent.click(pulsante(c.cambiaAlimentazione.filo));
    expect(lampada().alimentazione.tipo).toBe('filo');
    expect(regola('luce')?.className).toContain('--ok');
  });
});

describe('step 3', () => {
  const schede = () =>
    [...document.querySelectorAll('.lampadina-modello')].map((e) => e.textContent);
  const filtro = () =>
    screen.getByRole<HTMLInputElement>('switch', { name: luce.filtri.ricaricabili });

  it('a batteria l’elenco parte dalle ricaricabili; il filtro si vede e si toglie', () => {
    prepara(aBatteria);
    render(<Step3Lampadina />);
    expect(filtro().checked).toBe(true);
    expect(schede()).toEqual(LAMPADINE.filter((l) => l.ricaricabile).map((l) => l.model));
    fireEvent.click(filtro());
    expect(schede()).toEqual([]);
  });

  it('una luce USB non è una lampadina da rete: lo dicono gli step 1 e 3 (14.4b)', () => {
    const usb = LAMPADINE.find((l) => l.alimentazione?.tipo === 'usb_5V')?.id ?? '';
    const inizio = 'Questa luce va con la';
    prepara(conLampadina(usb));
    render(<Step3Lampadina />);
    expect(screen.getByText(/non collegarla mai alla rete a 230 V/)).toBeTruthy();
    // La base con il power bank arriva con il 14.4d: per ora si può solo cambiare luce.
    expect(pulsante(luce.alimentazione.mostraTutte)).toBeTruthy();
    expect(screen.queryByRole('button', { name: c.cambiaAlimentazione.filo })).toBeNull();
    expect(lampada().alimentazione.tipo).toBe('filo');
    cleanup();
    render(<Step1Tipo />);
    expect(regola('luce')?.textContent).toContain(inizio);
    cleanup();
    prepara((p) => {
      aBatteria(p);
      conLampadina(usb)(p);
    });
    render(<Step1Tipo />);
    expect(regola('luce')?.textContent).toContain(inizio);
  });

  it('la lampadina che non va d’accordo ha due uscite', () => {
    prepara(conLampadina(LAPERA));
    render(<Step3Lampadina />);
    expect(screen.getByText(luce.alimentazione.soloBatteria)).toBeTruthy();
    fireEvent.click(pulsante(c.cambiaAlimentazione.lampadina_ricaricabile));
    expect(lampada().alimentazione.tipo).toBe('lampadina_ricaricabile');
    expect(screen.queryByText(luce.alimentazione.soloBatteria)).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /^Regola la luce/ }));
    expect(screen.getByText(/Autonomia dichiarata: 6 ore/)).toBeTruthy();
    cleanup();
    prepara((p) => {
      aBatteria(p);
      conLampadina(NORMALE)(p);
    });
    render(<Step3Lampadina />);
    fireEvent.click(filtro());
    fireEvent.click(pulsante(luce.alimentazione.mostraRicaricabili));
    expect(filtro().checked).toBe(true);
    fireEvent.click(pulsante(c.cambiaAlimentazione.filo));
    expect(lampada().alimentazione.tipo).toBe('filo');
  });
});
