// @vitest-environment jsdom
// Confronto A/B (compito 8.3a): `calcolaRisultatiProgetto` dà gli stessi numeri degli hook
// dell'anteprima e dello step 6. I clienti dei Web Worker sono sostituiti dalle stesse funzioni
// dei worker chiamate direttamente (tests/aiuti/calcolatoriLocali.ts), sia per gli hook sia per il
// confronto: così si prova il percorso dei dati, non i worker.
import { act, cleanup, render, waitFor } from '@testing-library/react';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import {
  calcolaRisultatiProgetto,
  type RisultatiProgetto,
} from '../src/confronto/calcolaRisultati.ts';
import { LAMPADINE } from '../src/data/lampadine.ts';
import {
  riepilogoIlluminamento,
  statisticheFattoreLuceDiurna,
} from '../src/physics/riepilogoLux.ts';
import { useGeometriaParalume } from '../src/render/useGeometriaParalume.ts';
import { useIlluminamentoStanza } from '../src/render/useIlluminamentoStanza.ts';
import { useMappaParalume } from '../src/render/useMappaParalume.ts';
import { useSupportoLampada } from '../src/render/useSupportoLampada.ts';
import { luxMediSeparati } from '../src/steps/luceStanza.ts';
import { risultatiSenzaLuce } from '../src/steps/risultatiProgetto.ts';
import { calcolaStabilita } from '../src/steps/stabilitaProgetto.ts';
import { useLuceParalume, type StatoLuceParalume } from '../src/steps/useLuceParalume.ts';
import { useEsitoGeometria } from '../src/store/esitoGeometria.ts';
import { useIlluminamento } from '../src/store/illuminamento.ts';
import { statoIniziale } from '../src/store/luce.ts';
import { creaProgettoPredefinito } from '../src/store/predefiniti.ts';
import { useApp } from '../src/store/progetto.ts';
import type { Progetto } from '../src/store/schema.ts';
import { calcolatoriLocali, type CalcolatoriLocali } from './aiuti/calcolatoriLocali.ts';

const { calc, segnale, cliente, locale } = vi.hoisted(() => {
  const locale = { calc: null as CalcolatoriLocali | null };
  const calc = () => {
    if (!locale.calc) throw new Error('calcolatori non pronti');
    return locale.calc;
  };
  const segnale = new AbortController().signal;
  const cliente = (tipo: 'mappa' | 'luce' | 'lux') => () => ({
    calcola: async (ingresso: never) => {
      const e = await calc()[tipo](ingresso, segnale);
      return e.ok
        ? { stato: 'pronto', risultato: e.risultato }
        : { stato: 'errore', dettagli: e.dettagli };
    },
  });
  return { calc, segnale, cliente, locale };
});

vi.mock('../src/geometry/cliente.ts', () => ({
  clienteGeometria: () => ({
    genera: async (parametri: Progetto['paralume'], _q: unknown, opzioni: object) => {
      const e = await calc().paralume(parametri, opzioni, segnale);
      return e.ok ? { stato: 'pronto', risultato: e.risultato } : { stato: 'errore', ...e };
    },
    generaSupporto: async (
      lampada: Progetto['lampada'],
      paralume: Progetto['paralume'],
      _q: unknown,
      stampa: Parameters<CalcolatoriLocali['supporto']>[2],
      modulo: Parameters<CalcolatoriLocali['supporto']>[3] = null,
    ) => {
      const e = await calc().supporto(lampada, paralume, stampa, modulo, segnale);
      return e.ok ? { stato: 'pronto', risultato: e.risultato } : { stato: 'errore', ...e };
    },
  }),
}));

vi.mock('../src/render/clienteMappaParalume.ts', async (originale) => ({
  ...(await originale<object>()),
  clienteMappaParalume: cliente('mappa'),
}));
vi.mock('../src/steps/clienteLuceParalume.ts', () => ({ clienteLuceParalume: cliente('luce') }));
vi.mock('../src/physics/clienteIlluminamento.ts', () => ({
  clienteIlluminamento: cliente('lux'),
}));

beforeAll(async () => {
  locale.calc = await calcolatoriLocali();
});
afterEach(cleanup);

/** Monta gli hook come la scena dello step 6 e tiene l'ultimo stato della luce del paralume. */
function montaHook() {
  const sonda: { luce: StatoLuceParalume | null } = { luce: null };
  function Sonda() {
    useGeometriaParalume();
    const supporto = useSupportoLampada();
    const mappa = useMappaParalume();
    sonda.luce = useLuceParalume();
    useIlluminamentoStanza(true, mappa, supporto);
    return null;
  }
  render(<Sonda />);
  return sonda;
}

const lampadina = LAMPADINE.find((l) => l.watt > 0 && l.lumen > 0 && l.base === 'E27');
if (!lampadina) throw new Error('database delle lampadine vuoto');

/** Progetto predefinito con lampadina, filamento, una finestra e il luogo (per il sole). */
function progettoCompleto(): Progetto {
  const p = creaProgettoPredefinito('A');
  return {
    ...p,
    lampadina: { ...p.lampadina, ...statoIniziale(lampadina as NonNullable<typeof lampadina>) },
    materiale: { ...p.materiale, filamentId: 'bambu-pla-basic-jade-white' },
    stanza: {
      ...p.stanza,
      aperture: [
        {
          id: 'f1',
          tipo: 'finestra',
          parete: 'frontale',
          posizioneM: 1,
          larghezzaM: 1.2,
          altezzaM: 1.4,
          altezzaDalPavimentoM: 0.9,
          vetro: 'doppio',
          oscurante: { tipo: 'nessuno', apertura: 1 },
          aperta: false,
        },
      ],
      geo: { citta: '', latitudine: 45.46, longitudine: 9.19, orientamentoNordDeg: 0 },
    },
    simulazione: { ...p.simulazione, data: '2026-06-21', minutiDelGiorno: 12 * 60 },
  };
}

/** Numeri che i pannelli ricavano dagli store degli hook (come PannelloRisultati & co.). */
function numeriDegliHook(p: Progetto, luce: StatoLuceParalume | null) {
  const esito = useEsitoGeometria.getState();
  const lux = useIlluminamento.getState();
  return {
    volumeParalumeMm3: esito.datiParalume?.volumeMm3 ?? null,
    senzaLuce: risultatiSenzaLuce(p, esito.datiParalume, esito.volumeSupportoMm3),
    luce: luce?.inCorso ? null : (luce?.luce ?? null),
    stabilita: calcolaStabilita(p, esito.datiParalume, esito.datiSupporto),
    avvisi: [...new Set([...esito.paralume.avvisi, ...esito.supporto.avvisi])].sort(),
    riepilogo:
      lux.risultato && !lux.inCorso
        ? riepilogoIlluminamento(lux.risultato, lux.tipiAperture)
        : null,
    motivo: lux.motivo,
  };
}

function numeriDelConfronto(r: RisultatiProgetto) {
  const { luce, ...senzaLuce } = r.paralume;
  return {
    volumeParalumeMm3: r.anteprima.paralume?.volumeMm3 ?? null,
    senzaLuce,
    luce,
    stabilita: r.stabilita,
    avvisi: [...r.stampa.avvisi].sort(),
  };
}

async function confronta(p: Progetto) {
  const r = await calcolaRisultatiProgetto(p, calc(), segnale);
  act(() => {
    useApp.getState().apriProgetto(p, 'salvato');
    useIlluminamento.setState({ risultato: null, inCorso: false, motivo: null });
  });
  const sonda = montaHook();

  // Notte (la modalità del progetto predefinito).
  await waitFor(
    () => {
      const h = numeriDegliHook(p, sonda.luce);
      expect(h).toMatchObject(numeriDelConfronto(r));
      if (r.notte.ok) expect(h.riepilogo).toEqual(r.notte.riepilogo);
      else expect(h.motivo).toBe(r.notte.motivo);
    },
    { timeout: 60_000, interval: 50 },
  );

  // Giorno all'ora del progetto.
  const giorno = { ...p, simulazione: { ...p.simulazione, modalita: 'giorno' as const } };
  act(() => useApp.getState().aggiornaSezione('simulazione', giorno.simulazione));
  await waitFor(
    () => {
      const lux = useIlluminamento.getState();
      expect(lux.inCorso).toBe(false);
      expect(r.giorno.ok).toBe(true);
      if (!lux.risultato || !r.giorno.ok) throw new Error('lux di giorno non pronti');
      expect(riepilogoIlluminamento(lux.risultato, lux.tipiAperture)).toEqual(r.giorno.riepilogo);
      expect(luxMediSeparati(lux.risultato)).toEqual(r.giorno.separati);
      expect(statisticheFattoreLuceDiurna([lux.risultato.pianoLavoro])).toEqual(
        r.giorno.fattoreLuceDiurna,
      );
    },
    { timeout: 60_000, interval: 50 },
  );
  return r;
}

describe('stessa funzione, stessi numeri degli hook', () => {
  it('progetto senza lampadina né filamento', async () => {
    const p = creaProgettoPredefinito('Vuoto');
    p.lampadina.bulbId = null;
    p.materiale.filamentId = null;
    const r = await confronta(p);
    expect(r.paralume.luce).toEqual({ ok: false, motivo: 'lampadina' });
    expect(r.notte).toEqual({ ok: false, motivo: 'lampadina' });
  }, 120_000);

  it('progetto predefinito con lampadina, filamento, finestra e luogo', async () => {
    const r = await confronta(progettoCompleto());
    expect(r.paralume.luce.ok).toBe(true);
    expect(r.notte.ok).toBe(true);
    expect(r.giorno.ok && r.giorno.soleNoto).toBe(true);
    expect(r.stabilita.stato).toBe('calcolato');
    expect(r.stampa.pezzi).toBe(1);
  }, 120_000);
});
