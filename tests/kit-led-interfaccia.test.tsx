// @vitest-environment jsdom
// Kit LED piatto nell'interfaccia (compito 9.1d): scheda del kit nello step 3, etichetta del filtro.
import { cleanup, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { LAMPADINE } from '../src/data/lampadine.ts';
import {
  LIMITI_NON_DICHIARATI,
  type Lampadina,
  type ModuloLed,
} from '../src/data/schemaLampadina.ts';
import testi from '../src/i18n/it.json';
import { etichettaAttacco } from '../src/steps/filtriLampadine.ts';
import { SchedaLampadina } from '../src/steps/SchedaLampadina.tsx';

afterEach(cleanup);

const t = testi.passoLampadina.scheda;
const KANLUX = LAMPADINE.find((l) => l.id === 'kanlux-modv2-led-12w-ww') as Lampadina;

describe('scheda del kit LED', () => {
  it('attacco «Kit LED piatto» nel filtro e nella scheda', () => {
    expect(etichettaAttacco('MODULO_LED')).toBe(testi.passoForma.attacco.tipi.MODULO_LED);
    expect(etichettaAttacco('E27')).toBe('E27');
  });

  it('diametro, fissaggio, driver, alimentazione, CE con la fonte e avviso fisso', () => {
    render(<SchedaLampadina lampadina={KANLUX} onElimina={() => {}} />);
    const campi = screen.getByText(t.campi.fissaggio).closest('dl') as HTMLElement;
    const testo = campi.textContent ?? '';
    expect(testo).toContain(testi.passoForma.attacco.tipi.MODULO_LED);
    expect(testo).toContain('⌀ 125 mm, spessore 30 mm');
    expect(testo).toContain("piastrina d'acciaio non dichiarata");
    expect(testo).toContain(testi.passoLampadina.form.modulo.driver.integrato);
    expect(testo).toContain(testi.passoLampadina.form.modulo.alimentazioni.rete_230V);
    expect(testo).toContain('dichiarata dal produttore');
    // La riga della CE ha i link alle fonti della marcatura.
    const ce = within(campi)
      .getByText(/dichiarata dal produttore/)
      .closest('div') as HTMLElement;
    const fonti = (KANLUX.modulo as ModuloLed).ce.sourceIds;
    expect(within(ce).getAllByRole('link').length).toBeGreaterThanOrEqual(fonti.length);

    const avviso = screen.getByRole('status');
    expect(avviso.textContent).toContain(t.kit.avvisoTitolo);
    expect(avviso.textContent).toContain('non la lampada che costruisci');
    expect(avviso.textContent).toContain('persona competente');
    expect(avviso.textContent).toContain('Non coprire');
  });

  it('R9: limiti delle istruzioni Kanlux come problema, con la fonte', () => {
    render(<SchedaLampadina lampadina={KANLUX} onElimina={() => {}} />);
    const problema = screen.getByRole('alert');
    expect(problema.textContent).toContain(t.kit.limiti.titolo);
    const testo = problema.textContent ?? '';
    expect(testo).toContain(t.kit.limiti.nonCoprire);
    expect(testo).toContain(t.kit.limiti.nonSuSuperficiInfiammabili);
    expect(testo).toContain('almeno 0,5 m');
    expect(within(problema).getAllByRole('link').length).toBeGreaterThanOrEqual(1);
  });

  it('kit dell’utente senza limiti dichiarati: nessun problema dei limiti', () => {
    const utente = {
      ...KANLUX,
      id: 'utente-kit-limiti',
      origine: 'utente',
      sourceIds: [],
      verified: false,
      fotometria: null,
      modulo: {
        ...(KANLUX.modulo as ModuloLed),
        ce: { dichiarata: true, sourceIds: [] },
        limiti: LIMITI_NON_DICHIARATI,
      },
    } as unknown as Lampadina;
    render(<SchedaLampadina lampadina={utente} onElimina={() => {}} />);
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('kit inserito dall’utente: CE dichiarata da lui, nessuna fonte', () => {
    const utente = {
      ...KANLUX,
      id: 'utente-kit',
      origine: 'utente',
      sourceIds: [],
      verified: false,
      fotometria: null,
      modulo: { ...(KANLUX.modulo as ModuloLed), ce: { dichiarata: true, sourceIds: [] } },
    } as unknown as Lampadina;
    render(<SchedaLampadina lampadina={utente} onElimina={() => {}} />);
    expect(screen.getByText(t.kit.ceUtenteSi)).toBeTruthy();
  });

  it('lampadina normale: nessuna riga del kit né avviso', () => {
    const e27 = LAMPADINE.find((l) => l.base === 'E27') as Lampadina;
    render(<SchedaLampadina lampadina={e27} onElimina={() => {}} />);
    expect(screen.queryByRole('status')).toBeNull();
    expect(screen.queryByText(t.campi.fissaggio)).toBeNull();
  });
});
