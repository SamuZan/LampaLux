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
import { LimitiKit } from '../src/steps/LimitiKit.tsx';
import { SchedaLampadina } from '../src/steps/SchedaLampadina.tsx';
import { Step3Lampadina } from '../src/steps/Step3Lampadina.tsx';
import { creaProgettoPredefinito } from '../src/store/predefiniti.ts';
import { useApp } from '../src/store/progetto.ts';
import { progettoSchema } from '../src/store/schema.ts';

afterEach(cleanup);

const t = testi.passoLampadina.scheda;
const KIT = LAMPADINE.find((l) => l.id === 'ledvance-mag-led-ring-p-12w-3000k') as Lampadina;

describe('scheda del kit LED', () => {
  it('attacco «Kit LED piatto» nel filtro e nella scheda', () => {
    expect(etichettaAttacco('MODULO_LED')).toBe(testi.passoForma.attacco.tipi.MODULO_LED);
    expect(etichettaAttacco('E27')).toBe('E27');
  });

  it('diametro, fissaggio, driver, alimentazione, CE con la fonte e avviso fisso', () => {
    render(<SchedaLampadina lampadina={KIT} onElimina={() => {}} />);
    const campi = screen.getByText(t.campi.fissaggio).closest('dl') as HTMLElement;
    const testo = campi.textContent ?? '';
    expect(testo).toContain(testi.passoForma.attacco.tipi.MODULO_LED);
    expect(testo).toContain('⌀ 130 mm, spessore 31 mm');
    expect(testo).toContain(testi.passoLampadina.form.modulo.driver.integrato);
    expect(testo).toContain(testi.passoLampadina.form.modulo.alimentazioni.rete_230V);
    expect(testo).toContain('dichiarata dal produttore');
    // La riga della CE ha i link alle fonti della marcatura.
    const ce = within(campi)
      .getByText(/dichiarata dal produttore/)
      .closest('div') as HTMLElement;
    const fonti = (KIT.modulo as ModuloLed).ce.sourceIds;
    expect(within(ce).getAllByRole('link').length).toBeGreaterThanOrEqual(fonti.length);

    const [avviso, verso] = screen.getAllByRole('status') as [HTMLElement, HTMLElement];
    // Limite delle istruzioni: solo soffitto o parete, con la fonte. Non è un problema da solo.
    expect(verso.textContent).toContain(t.kit.limiti.soloSoffittoParete);
    expect(within(verso).getAllByRole('link').length).toBeGreaterThanOrEqual(1);
    expect(screen.queryByRole('alert')).toBeNull();
    expect(avviso.textContent).toContain(t.kit.avvisoTitolo);
    expect(avviso.textContent).toContain('non la lampada che costruisci');
    expect(avviso.textContent).toContain('persona competente');
    expect(avviso.textContent).toContain('Non coprire');
  });

  it('luce verso l’alto con un kit solo da soffitto o parete: problema', () => {
    render(<LimitiKit limiti={(KIT.modulo as ModuloLed).limiti} luce="alto" />);
    expect(screen.getByRole('alert').textContent).toContain(t.kit.limiti.versoAlto);
    expect(screen.queryByRole('status')).toBeNull();
  });

  it('R9: limiti delle istruzioni come problema, con la fonte', () => {
    const limiti = {
      nonCoprire: true,
      nonSuSuperficiInfiammabili: true,
      distanzaMinimaOggettiM: 0.5,
      nonVersoAlto: false,
      sourceIds: ['ledvance-mag-led-ring-p-istruzioni'],
    };
    const kit = { ...KIT, modulo: { ...(KIT.modulo as ModuloLed), limiti } } as Lampadina;
    render(<SchedaLampadina lampadina={kit} onElimina={() => {}} />);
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
      ...KIT,
      id: 'utente-kit-limiti',
      origine: 'utente',
      sourceIds: [],
      verified: false,
      fotometria: null,
      modulo: {
        ...(KIT.modulo as ModuloLed),
        ce: { dichiarata: true, sourceIds: [] },
        limiti: LIMITI_NON_DICHIARATI,
      },
    } as unknown as Lampadina;
    render(<SchedaLampadina lampadina={utente} onElimina={() => {}} />);
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('kit inserito dall’utente: CE dichiarata da lui, nessuna fonte', () => {
    const utente = {
      ...KIT,
      id: 'utente-kit',
      origine: 'utente',
      sourceIds: [],
      verified: false,
      fotometria: null,
      modulo: { ...(KIT.modulo as ModuloLed), ce: { dichiarata: true, sourceIds: [] } },
    } as unknown as Lampadina;
    render(<SchedaLampadina lampadina={utente} onElimina={() => {}} />);
    expect(screen.getByText(t.kit.ceUtenteSi)).toBeTruthy();
  });

  it('progetto con una lampadina tolta dal database: si apre e lo dice', () => {
    const p = creaProgettoPredefinito('Vecchio');
    const vecchio = { ...p, lampadina: { ...p.lampadina, bulbId: 'kanlux-modv2-led-12w-ww' } };
    const letto = progettoSchema.parse(JSON.parse(JSON.stringify(vecchio)));
    useApp.setState({ progetto: letto });
    render(<Step3Lampadina />);
    expect(screen.getByRole('alert').textContent).toContain(t.nonTrovata.titolo);
    cleanup();
    useApp.setState({ progetto: p });
    render(<Step3Lampadina />);
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('lampadina normale: nessuna riga del kit né avviso', () => {
    const e27 = LAMPADINE.find((l) => l.base === 'E27') as Lampadina;
    render(<SchedaLampadina lampadina={e27} onElimina={() => {}} />);
    expect(screen.queryByRole('status')).toBeNull();
    expect(screen.queryByText(t.campi.fissaggio)).toBeNull();
  });
});
