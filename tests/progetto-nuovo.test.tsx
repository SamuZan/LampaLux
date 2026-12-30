// @vitest-environment jsdom
// Un progetto nuovo ha già tutti i risultati e la barra di avanzamento dice dove manca una scelta.
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { BarraAvanzamento } from '../src/app/BarraAvanzamento.tsx';
import { NavigazioneStep } from '../src/app/NavigazioneStep.tsx';
import { scelteMancanti } from '../src/app/scelteMancanti.ts';
import { calcolaRisultatiProgetto } from '../src/confronto/calcolaRisultati.ts';
import { LAMPADINE } from '../src/data/lampadine.ts';
import testi from '../src/i18n/it.json';
import { AvvisoScelteMancanti } from '../src/steps/AvvisoScelteMancanti.tsx';
import { datiTermici } from '../src/steps/termicoProgetto.ts';
import { creaProgettoPredefinito, LAMPADINA_INIZIALE } from '../src/store/predefiniti.ts';
import { ID_STEP, NUMERO_STEP, useApp } from '../src/store/progetto.ts';
import type { Progetto } from '../src/store/schema.ts';
import { calcolatoriLocali } from './aiuti/calcolatoriLocali.ts';

const nuovo = (modifica: (p: Progetto) => void = () => {}) => {
  const p = creaProgettoPredefinito('Nuovo');
  modifica(p);
  return p;
};
const senzaScelte = () =>
  nuovo((p) => {
    p.lampadina.bulbId = null;
    p.materiale.filamentId = null;
  });
const segni = () => [...document.querySelectorAll('.avanzamento-numero')].map((e) => e.textContent);

afterEach(cleanup);

describe('progetto nuovo', () => {
  it('ha luce, stabilità e controllo termico senza scegliere altro', async () => {
    const p = nuovo();
    expect(LAMPADINE.find((l) => l.id === LAMPADINA_INIZIALE)?.base).toBe(p.paralume.attacco.tipo);
    const r = await calcolaRisultatiProgetto(
      p,
      await calcolatoriLocali(),
      new AbortController().signal,
    );
    expect(r.paralume.luce.ok).toBe(true);
    expect(r.notte.ok).toBe(true);
    expect(r.stabilita.stato).toBe('calcolato');
    const termico = datiTermici(p);
    if (!termico.ok) throw new Error(termico.manca);
    // La parete è lontana dalla Tg; resta solo il promemoria di non toccare la lampadina, perché la
    // sua scheda dichiara una temperatura più alta della Tg.
    expect(termico.esito.motivi).toEqual(['lampadina_sopra_tg']);
  }, 60_000);
});

describe('scelte mancanti', () => {
  it('lampadina assente, sparita o inadatta all’alimentazione; materiale assente', () => {
    expect(scelteMancanti(nuovo())).toEqual([]);
    expect(scelteMancanti(senzaScelte())).toEqual(['lampadina', 'materiale']);
    expect(scelteMancanti(nuovo((p) => (p.lampadina.bulbId = 'non-esiste')))).toEqual([
      'lampadina',
    ]);
    expect(
      scelteMancanti(nuovo((p) => (p.lampada.alimentazione = { tipo: 'lampadina_ricaricabile' }))),
    ).toEqual(['lampadina']);
  });

  it('la barra segna «!» solo negli step superati e lo dice ai lettori di schermo', () => {
    useApp.setState({ progetto: senzaScelte(), stepCorrente: 3 });
    render(<BarraAvanzamento />);
    expect(segni()).toEqual(['✓', '✓', '!', '4', '5', '6', '7']);
    screen.getByRole('button', { name: 'Passo 3 di 7: Lampadina, manca una scelta' });
    cleanup();
    useApp.setState({ progetto: nuovo(), stepCorrente: 6 });
    render(<BarraAvanzamento />);
    expect(segni()).toEqual(['✓', '✓', '✓', '✓', '✓', '✓', '7']);
  });

  it('l’avviso dello step 6 porta alla scelta e sparisce quando c’è tutto', () => {
    useApp.setState({ progetto: senzaScelte(), stepCorrente: 5 });
    render(<AvvisoScelteMancanti />);
    const t = testi.passoSimulazione.scelteMancanti;
    screen.getByRole('button', { name: t.materiale });
    fireEvent.click(screen.getByRole('button', { name: t.lampadina }));
    expect(useApp.getState().stepCorrente).toBe(ID_STEP.indexOf('lampadina'));
    cleanup();
    useApp.setState({ progetto: nuovo() });
    expect(render(<AvvisoScelteMancanti />).container.innerHTML).toBe('');
  });
});

it('nell’ultimo step non c’è «Avanti»', () => {
  useApp.setState({ stepCorrente: NUMERO_STEP - 1 });
  render(<NavigazioneStep />);
  expect(screen.queryByRole('button', { name: /Avanti/ })).toBeNull();
  screen.getByRole('button', { name: /Indietro/ });
});
