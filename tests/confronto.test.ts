// IndexedDB finto in memoria per Node: va importato prima dei moduli che usano idb-keyval.
import 'fake-indexeddb/auto';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  calcolaRisultatiProgetto,
  firmaProgetto,
  type Calcolatori,
  type RisultatiProgetto,
} from '../src/confronto/calcolaRisultati.ts';
import {
  ClienteCoda,
  eAnnullato,
  erroreAnnullato,
  Semaforo,
  type PortaCoda,
} from '../src/confronto/codaWorker.ts';
import {
  CAMPI_PARAMETRI,
  differenzeParametri,
  differenzeRisultati,
  GRANDEZZE,
  impronta,
  percorsiParametri,
  versoNumerico,
} from '../src/confronto/differenze.ts';
import { FILAMENTI, tdPerCalcolo } from '../src/data/filamenti.ts';
import { LAMPADINE } from '../src/data/lampadine.ts';
import { testoCambiamento } from '../src/app/valoriConfronto.ts';
import testi from '../src/i18n/it.json';
import {
  caricaProgetto,
  elencaProgetti,
  eliminaProgetto,
  salvaProgetto,
} from '../src/store/archivio.ts';
import {
  apriConfronto,
  chiudiConfronto,
  creaVarianteB,
  duplicaComeVarianteB,
  impostaCalcolatori,
  scambia,
  tieniVersione,
  useConfronto,
} from '../src/store/confronto.ts';
import { ESEMPI } from '../src/store/esempi.ts';
import { leggiProgetto } from '../src/store/fileProgetto.ts';
import { statoIniziale } from '../src/store/luce.ts';
import { creaProgettoPredefinito } from '../src/store/predefiniti.ts';
import { useApp } from '../src/store/progetto.ts';
import type { Progetto } from '../src/store/schema.ts';
import { conBasePersonalizzata } from './aiuti/basePersonalizzata.ts';
import { calcolatoriLocali, type CalcolatoriLocali } from './aiuti/calcolatoriLocali.ts';

let locali: CalcolatoriLocali;
beforeAll(async () => {
  locali = await calcolatoriLocali();
});

const segnale = () => new AbortController().signal;

const lampadina = LAMPADINE.find((l) => l.watt > 0 && l.lumen > 0 && l.base === 'E27');
if (!lampadina) throw new Error('database delle lampadine vuoto');

/** Due filamenti con TD, densità e colore diversi (per «cambia solo il filamento»). */
const [filoA, filoB] = (() => {
  const adatti = FILAMENTI.filter((f) => tdPerCalcolo(f) !== null && f.densityGcm3 !== null);
  const a = adatti.find((f) => f.id === 'bambu-pla-basic-jade-white') ?? adatti[0];
  const b = adatti.find((f) => a && f.densityGcm3 !== a.densityGcm3 && f.hex !== a.hex);
  if (!a || !b) throw new Error('servono due filamenti con TD e densità diversi');
  return [a, b];
})();

function progettoA(): Progetto {
  const p = creaProgettoPredefinito('Lampada');
  return {
    ...p,
    lampadina: { ...p.lampadina, ...statoIniziale(lampadina as NonNullable<typeof lampadina>) },
    materiale: { ...p.materiale, filamentId: filoA.id },
    simulazione: {
      ...p.simulazione,
      costi: { oreUsoGiorno: 4, prezzoEnergiaEuroKwh: 0.3, prezzoFilamentoEuroKg: 25 },
    },
  };
}

// ── Schema e variante ───────────────────────────────────────────────────────

describe('variante B nello schema', () => {
  it('un progetto della versione 4 si migra con variante null', () => {
    const p = creaProgettoPredefinito('Vecchio');
    const meta: Partial<Progetto['meta']> = { ...p.meta };
    delete meta.variante;
    const esito = leggiProgetto({ ...p, versioneSchema: 4, meta });
    expect(esito.ok && esito.progetto.meta.variante).toBeNull();
  });

  it('«Duplica come variante B»: id nuovo, nome «– B», variante di A, parametri uguali', () => {
    const a = progettoA();
    const b = creaVarianteB(a, new Date('2026-12-13T10:00:00Z'));
    expect(b.meta.id).not.toBe(a.meta.id);
    expect(b.meta.nome).toBe('Lampada – B');
    expect(b.meta.variante).toEqual({ di: a.meta.id });
    expect({ ...b, meta: a.meta }).toEqual(a);
    expect(leggiProgetto(b).ok).toBe(true);
    // Nome già lungo: resta entro i 120 caratteri dello schema.
    const lungo = creaVarianteB({ ...a, meta: { ...a.meta, nome: 'x'.repeat(120) } });
    expect(lungo.meta.nome.length).toBeLessThanOrEqual(120);
    expect(lungo.meta.nome.endsWith(' – B')).toBe(true);
  });
});

// ── Differenze dei parametri ────────────────────────────────────────────────

describe('differenzeParametri', () => {
  it('due progetti uguali (A e la sua variante B) → nessuna differenza', () => {
    const a = progettoA();
    expect(differenzeParametri(a, creaVarianteB(a))).toEqual([]);
  });

  it('cambia solo il filamento → una riga, con l’etichetta di it.json e i due valori', () => {
    const a = progettoA();
    const b = { ...a, materiale: { ...a.materiale, filamentId: filoB.id } };
    expect(differenzeParametri(a, b)).toEqual([
      {
        percorso: 'materiale.filamentId',
        sezione: 'materiale',
        etichetta: testi.confronto.campi['materiale.filamentId'],
        unita: null,
        a: filoA.id,
        b: filoB.id,
      },
    ]);
  });

  it('unità dal nome, gruppi come una riga sola, scelte di visualizzazione ignorate', () => {
    const a = progettoA();
    const b: Progetto = {
      ...a,
      paralume: {
        ...a.paralume,
        altezzaMm: 250,
        profilo: { ...a.paralume.profilo, parametri: { x: 1, y: 2 } },
      },
      simulazione: { ...a.simulazione, heatmap: true, rendering: 'realistica', modalita: 'giorno' },
    };
    const d = differenzeParametri(a, b);
    expect(d.map((x) => x.percorso)).toEqual(['paralume.altezzaMm', 'paralume.profilo.parametri']);
    expect(d[0]).toMatchObject({ unita: 'mm', a: 220, b: 250 });
    expect(d[1]?.b).toEqual({ tipo: 'gruppo', valore: { x: 1, y: 2 } });
    // Le chiavi dei parametri in un altro ordine non sono una differenza.
    const c = {
      ...b,
      paralume: { ...b.paralume, profilo: { ...b.paralume.profilo, parametri: { y: 2, x: 1 } } },
    };
    expect(differenzeParametri(b, c)).toEqual([]);
  });

  it('le immagini si confrontano per impronta, non per contenuto mostrato', () => {
    const png = (n: number) => `data:image/png;base64,${'A'.repeat(1000)}${n}AAA=`;
    const a = progettoA();
    const conImmagine = (url: string): Progetto => ({
      ...a,
      paralume: {
        ...a.paralume,
        pattern: { ...a.paralume.pattern, tipo: 'immagine', immagineDataUrl: url },
      },
    });
    expect(differenzeParametri(conImmagine(png(1)), conImmagine(png(1)))).toEqual([]);
    const d = differenzeParametri(conImmagine(png(1)), conImmagine(png(2)));
    expect(d).toEqual([
      expect.objectContaining({
        percorso: 'paralume.pattern.immagineDataUrl',
        a: { tipo: 'immagine', impronta: impronta(png(1)) },
        b: { tipo: 'immagine', impronta: impronta(png(2)) },
      }),
    ]);
    expect(JSON.stringify(d)).not.toContain('AAAA');
    expect(impronta(png(1))).not.toBe(impronta(png(2)));
  });

  it('texture della base: una riga per la sorgente, immagini solo come impronta', () => {
    const a = progettoA();
    const con = (texture: Partial<Progetto['lampada']['base']['texture']>): Progetto => ({
      ...a,
      lampada: {
        ...a.lampada,
        base: { ...a.lampada.base, texture: { ...a.lampada.base.texture, ...texture } },
      },
    });
    const immagine = (n: number) => ({
      tipo: 'immagine' as const,
      nome: 'tela.png',
      immagineDataUrl: `data:image/png;base64,${'A'.repeat(1000)}${n}AAA=`,
    });
    const d = differenzeParametri(
      con({ sorgente: immagine(1), profonditaMm: 1 }),
      con({ sorgente: immagine(2), profonditaMm: 1.5 }),
    );
    expect(d.map((x) => [x.percorso, x.unita])).toEqual([
      ['lampada.base.texture.sorgente', null],
      ['lampada.base.texture.profonditaMm', 'mm'],
    ]);
    expect(JSON.stringify(d)).not.toContain('AAAA');
    expect(
      differenzeParametri(con({ sorgente: immagine(1) }), con({ sorgente: immagine(1) })),
    ).toEqual([]);
  });

  it('base personalizzata e alimentazione: ogni riga ha etichetta e valori leggibili', () => {
    const a = progettoA();
    const b = { ...a, lampada: conBasePersonalizzata(a.lampada) };
    const d = differenzeParametri(a, b);
    const testo = (percorso: string) => {
      const riga = d.find((x) => x.percorso === percorso);
      if (!riga) throw new Error(`Riga assente: ${percorso}`);
      return testoCambiamento(riga, a, b);
    };
    const { base, alimentazioni } = testi.passoTipo;
    expect(testo('lampada.base.modo')).toBe(`${base.modi.standard} → ${base.modi.personalizzata}`);
    expect(testo('lampada.base.personalizzata.pianta.tipo')).toBe(
      `${testi.geometria.sezioni.cerchio} → ${testi.geometria.sezioni.poligono}`,
    );
    expect(testo('lampada.alimentazione.tipo')).toBe(
      `${alimentazioni.filo} → ${alimentazioni.power_bank}`,
    );
    expect(testo('lampada.alimentazione.massaG')).toContain('220 g');
    expect(d.filter((x) => x.percorso.includes('.fianco'))).toHaveLength(1);
    const elencati = new Set<string>(CAMPI_PARAMETRI);
    for (const percorso of percorsiParametri(b))
      expect(elencati.has(percorso), percorso).toBe(true);
  });

  it('ogni campo di ogni progetto (predefinito ed esempi) ha un’etichetta in it.json', () => {
    const elencati = new Set<string>(CAMPI_PARAMETRI);
    for (const p of [progettoA(), ...ESEMPI.map((e) => e.progetto)])
      for (const percorso of percorsiParametri(p))
        expect(elencati.has(percorso), percorso).toBe(true);
  });
});

// ── Versi ───────────────────────────────────────────────────────────────────

describe('versoNumerico (tabella dei versi)', () => {
  it('più è meglio / meno è meglio / neutro, con la soglia del 5%', () => {
    expect(versoNumerico(100, 120, 'piu')).toMatchObject({
      verso: 'meglio',
      differenza: 20,
      percentuale: 20,
    });
    expect(versoNumerico(100, 80, 'piu').verso).toBe('peggio');
    expect(versoNumerico(10, 12, 'meno').verso).toBe('peggio');
    expect(versoNumerico(10, 8, 'meno').verso).toBe('meglio');
    expect(versoNumerico(2700, 4000, 'neutro').verso).toBe('neutro');
    expect(versoNumerico(100, 104.9, 'piu')).toMatchObject({
      verso: 'praticamente_uguali',
      identici: false,
    });
    expect(versoNumerico(100, 95.1, 'meno').verso).toBe('praticamente_uguali');
    expect(versoNumerico(100, 105, 'piu').verso).toBe('meglio');
    expect(versoNumerico(5, 5, 'meno')).toMatchObject({
      verso: 'praticamente_uguali',
      identici: true,
    });
  });

  it('zero in A, valori mancanti e scale con lo zero spostato', () => {
    expect(versoNumerico(0, 0, 'meno')).toMatchObject({
      percentuale: 0,
      verso: 'praticamente_uguali',
    });
    expect(versoNumerico(0, 3, 'meno')).toMatchObject({ percentuale: null, verso: 'peggio' });
    expect(versoNumerico(null, 3, 'meno').verso).toBe('non_confrontabile');
    // 45 → 47 °C con l'ambiente a 25 °C: +10% di riscaldamento, non +4,4%.
    expect(versoNumerico(45, 47, 'meno', 25)).toMatchObject({ percentuale: 10, verso: 'peggio' });
  });

  it('ogni grandezza ha l’etichetta in it.json', () => {
    for (const g of GRANDEZZE) expect(testi.confronto.grandezze[g.id], g.id).toBeTruthy();
  });
});

// ── Risultati ───────────────────────────────────────────────────────────────

describe('differenzeRisultati', () => {
  let ra: RisultatiProgetto;
  let rUguale: RisultatiProgetto;
  let rFilamento: RisultatiProgetto;
  beforeAll(async () => {
    const a = progettoA();
    ra = await calcolaRisultatiProgetto(a, locali, segnale());
    rUguale = await calcolaRisultatiProgetto(creaVarianteB(a), locali, segnale());
    rFilamento = await calcolaRisultatiProgetto(
      { ...a, materiale: { ...a.materiale, filamentId: filoB.id } },
      locali,
      segnale(),
    );
  }, 60_000);

  it('due progetti uguali → tutte le righe identiche', () => {
    const d = differenzeRisultati(ra, rUguale);
    expect(d.length).toBeGreaterThan(15);
    for (const r of d)
      expect(r, r.id).toMatchObject({ identici: true, verso: 'praticamente_uguali' });
  });

  it('cambia solo il filamento → cambiano colore, lumen e peso, non la geometria', () => {
    const d = differenzeRisultati(ra, rFilamento);
    const riga = (id: string) => d.find((r) => r.id === id);
    for (const id of [
      'paralume.colore',
      'paralume.lumenUscita',
      'costi.grammiParalume',
      'stampa.massaTotale',
    ])
      expect(riga(id)?.identici, id).toBe(false);
    expect(riga('paralume.colore')?.verso).toBe('neutro');
    // La lampadina e la forma non cambiano.
    for (const id of [
      'paralume.lumenLampadina',
      'stampa.pezzi',
      'stampa.sbalzi',
      'stampa.avvisi',
      'stampa.isole',
      'costi.watt',
    ])
      expect(riga(id)?.identici, id).toBe(true);
    expect(rFilamento.anteprima.paralume?.volumeMm3).toBe(ra.anteprima.paralume?.volumeMm3);
    expect(rFilamento.anteprima.paralume?.posizioni).toEqual(ra.anteprima.paralume?.posizioni);
    // Più grammi = peggio, meno = meglio (tabella dei versi).
    const g = riga('costi.grammiParalume');
    if (!g || typeof g.a !== 'number' || typeof g.b !== 'number')
      throw new Error('grammi mancanti');
    if (Math.abs(g.b - g.a) / g.a >= 0.05) expect(g.verso).toBe(g.b > g.a ? 'peggio' : 'meglio');
  });

  it('le righe sono in ordine di gruppo', () => {
    const ordine = Object.keys(testi.confronto.gruppi);
    const gruppi = differenzeRisultati(ra, rFilamento).map((r) => ordine.indexOf(r.gruppo));
    expect(gruppi).toEqual([...gruppi].sort((x, y) => x - y));
  });
});

// ── Coda dei worker e semaforo ──────────────────────────────────────────────

/** Worker finto: risponde solo quando il test lo chiede. */
class FintoWorker implements PortaCoda<{ n: number }, number> {
  static creati: FintoWorker[] = [];
  ricevuti: { id: number; n: number }[] = [];
  terminato = false;
  onmessage: PortaCoda<{ n: number }, number>['onmessage'] = null;
  onerror: PortaCoda<{ n: number }, number>['onerror'] = null;
  constructor() {
    FintoWorker.creati.push(this);
  }
  postMessage(m: { id: number; n: number }) {
    this.ricevuti.push(m);
  }
  terminate() {
    this.terminato = true;
  }
  rispondi() {
    const m = this.ricevuti.at(-1);
    if (m) this.onmessage?.({ data: { id: m.id, ok: true, risultato: m.n * 10 } } as MessageEvent);
  }
}

describe('ClienteCoda', () => {
  beforeEach(() => {
    FintoWorker.creati = [];
  });

  it('le richieste passano in ordine, senza superarsi', async () => {
    const c = new ClienteCoda<{ n: number }, number>(() => new FintoWorker());
    const p1 = c.calcola({ n: 1 });
    const p2 = c.calcola({ n: 2 });
    const w = FintoWorker.creati[0];
    expect(w?.ricevuti.map((m) => m.n)).toEqual([1]);
    w?.rispondi();
    expect(await p1).toEqual({ ok: true, risultato: 10 });
    w?.rispondi();
    expect(await p2).toEqual({ ok: true, risultato: 20 });
  });

  it('annullare toglie dalla coda o ferma il worker in corso', async () => {
    const c = new ClienteCoda<{ n: number }, number>(() => new FintoWorker());
    const [x, y] = [new AbortController(), new AbortController()];
    const p1 = c.calcola({ n: 1 }, x.signal);
    const p2 = c.calcola({ n: 2 }, y.signal);
    const p3 = c.calcola({ n: 3 });
    y.abort();
    await expect(p2).rejects.toSatisfy(eAnnullato);
    x.abort();
    await expect(p1).rejects.toSatisfy(eAnnullato);
    expect(FintoWorker.creati[0]?.terminato).toBe(true);
    // La richiesta 3 riparte su un worker nuovo.
    const nuovo = FintoWorker.creati[1];
    expect(nuovo?.ricevuti.map((m) => m.n)).toEqual([3]);
    nuovo?.rispondi();
    expect(await p3).toEqual({ ok: true, risultato: 30 });
  });

  it('il semaforo lascia partire al massimo due lavori', async () => {
    const s = new Semaforo(2);
    let attivi = 0;
    let massimo = 0;
    const sblocchi: (() => void)[] = [];
    const lavoro = () =>
      new Promise<void>((r) => {
        attivi++;
        massimo = Math.max(massimo, attivi);
        sblocchi.push(() => {
          attivi--;
          r();
        });
      });
    const annullato = new AbortController();
    const tutti = [
      s.esegui(lavoro),
      s.esegui(lavoro),
      s.esegui(lavoro, annullato.signal),
      s.esegui(lavoro),
    ];
    await Promise.resolve();
    expect(attivi).toBe(2);
    annullato.abort();
    await expect(tutti[2]).rejects.toSatisfy(eAnnullato);
    while (sblocchi.length) {
      sblocchi.shift()?.();
      await new Promise((r) => setTimeout(r, 0));
    }
    await Promise.all([tutti[0], tutti[1], tutti[3]]);
    expect(massimo).toBe(2);
  });
});

// ── Store del confronto ─────────────────────────────────────────────────────

async function svuotaArchivio() {
  for (const voce of await elencaProgetti()) await eliminaProgetto(voce.id);
}

async function finito(quale: 'calcoloA' | 'calcoloB') {
  for (let i = 0; i < 2000; i++) {
    const stato = useConfronto.getState()[quale].stato;
    if (stato === 'pronto' || stato === 'errore') return;
    await new Promise((r) => setTimeout(r, 5));
  }
  throw new Error(`${quale} non finisce`);
}

describe('store del confronto', () => {
  beforeEach(async () => {
    await svuotaArchivio();
    impostaCalcolatori(locali);
    useApp.getState().apriProgetto(progettoA(), 'modificato');
  });
  afterEach(() => {
    chiudiConfronto();
    impostaCalcolatori(null);
  });

  it('duplica come variante B: salva A e B, A resta aperto, calcola entrambi', async () => {
    const a = useApp.getState().progetto;
    const b = await duplicaComeVarianteB();
    expect(useApp.getState().progetto.meta.id).toBe(a.meta.id);
    expect(await caricaProgetto(a.meta.id)).not.toBeNull();
    expect((await caricaProgetto(b.meta.id))?.meta.variante).toEqual({ di: a.meta.id });
    await finito('calcoloA');
    await finito('calcoloB');
    const s = useConfronto.getState();
    expect(s.risultatiA?.firma).toBe(firmaProgetto(useApp.getState().progetto));
    expect(s.risultatiB?.firma).toBe(firmaProgetto(b));
  }, 60_000);

  it('B uguale ad A o assente → errore leggibile', async () => {
    const a = useApp.getState().progetto;
    expect(await apriConfronto(a.meta.id)).toBe(false);
    expect(useConfronto.getState().errore).toBe('stesso_progetto');
    expect(await apriConfronto('non-esiste')).toBe(false);
    expect(useConfronto.getState().errore).toBe('non_trovato');
  });

  it('tieniVersione non cancella niente senza conferma', async () => {
    const a = useApp.getState().progetto;
    const b = await duplicaComeVarianteB();
    const scelta = tieniVersione('a');
    expect(scelta?.daCancellare).toEqual({ id: b.meta.id, nome: b.meta.nome });
    expect(scelta?.tenuto.id).toBe(a.meta.id);
    const sceltaB = tieniVersione('b');
    expect(sceltaB?.daCancellare.id).toBe(a.meta.id);
    // Nessuna conferma: tutto ancora nell'archivio e il confronto aperto.
    await new Promise((r) => setTimeout(r, 20));
    expect(await caricaProgetto(a.meta.id)).not.toBeNull();
    expect(await caricaProgetto(b.meta.id)).not.toBeNull();
    expect(useConfronto.getState().aperto).toBe(true);
    // Conferma di «Tieni B»: B aperto senza più la variante, A cancellato, confronto chiuso.
    expect(await sceltaB?.conferma()).toBe(true);
    expect(await caricaProgetto(a.meta.id)).toBeNull();
    expect(useApp.getState().progetto.meta.id).toBe(b.meta.id);
    expect(useApp.getState().progetto.meta.variante).toBeNull();
    expect(useConfronto.getState().aperto).toBe(false);
    // Una conferma vecchia, dopo che il confronto è cambiato, non cancella niente.
    expect(await scelta?.conferma()).toBe(false);
    expect(await caricaProgetto(b.meta.id)).not.toBeNull();
  }, 60_000);

  it('scambia: B diventa il progetto aperto, i risultati si scambiano', async () => {
    const a = useApp.getState().progetto;
    const b = await duplicaComeVarianteB();
    await finito('calcoloA');
    await finito('calcoloB');
    const { risultatiA, risultatiB } = useConfronto.getState();
    expect(await scambia()).toBe(true);
    const s = useConfronto.getState();
    expect(useApp.getState().progetto.meta.id).toBe(b.meta.id);
    expect(s.progettoB?.meta.id).toBe(a.meta.id);
    expect(s.risultatiA).toBe(risultatiB);
    expect(s.risultatiB).toBe(risultatiA);
  }, 60_000);

  // Revisione R8: con A non salvato lo scambio aprirebbe B e le modifiche di A andrebbero perse.
  it('scambia non apre B se A non si salva', async () => {
    const b = await duplicaComeVarianteB();
    useApp.getState().rinomina('A modificato');
    const errore = vi.spyOn(console, 'error').mockImplementation(() => {});
    const put = vi.spyOn(IDBObjectStore.prototype, 'put').mockImplementation(() => {
      throw new DOMException('pieno', 'QuotaExceededError');
    });
    try {
      expect(await scambia()).toBe(false);
    } finally {
      put.mockRestore();
      errore.mockRestore();
    }
    expect(useConfronto.getState().errore).toBe('archivio');
    expect(useApp.getState().progetto.meta.nome).toBe('A modificato');
    expect(useConfronto.getState().progettoB?.meta.id).toBe(b.meta.id);
  }, 60_000);

  it('cambiare B annulla il calcolo del B precedente', async () => {
    const segnali: { id: string; segnale: AbortSignal }[] = [];
    let sblocca: () => void = () => {};
    const fermo = new Promise<void>((r) => (sblocca = r));
    const lenti: Calcolatori = {
      ...locali,
      paralume: async (parametri, opzioni, s) => {
        segnali.push({
          id: parametri === useApp.getState().progetto.paralume ? 'a' : 'b',
          segnale: s,
        });
        await new Promise<void>((risolvi, rifiuta) => {
          s.addEventListener('abort', () => rifiuta(erroreAnnullato()));
          void fermo.then(risolvi);
        });
        return locali.paralume(parametri, opzioni, s);
      },
    };
    impostaCalcolatori(lenti);
    const a = useApp.getState().progetto;
    const b1 = { ...creaVarianteB(a), materiale: { ...a.materiale, filamentId: filoB.id } };
    const b2 = creaVarianteB(a);
    await salvaProgetto(a);
    await salvaProgetto(b1);
    await salvaProgetto(b2);

    await apriConfronto(b1.meta.id);
    await new Promise((r) => setTimeout(r, 0));
    const primoB = segnali.find((x) => x.id === 'b');
    expect(primoB?.segnale.aborted).toBe(false);
    await apriConfronto(b2.meta.id);
    expect(primoB?.segnale.aborted).toBe(true);
    sblocca();
    await finito('calcoloB');
    expect(useConfronto.getState().risultatiB?.firma).toBe(firmaProgetto(b2));
  }, 60_000);
});
