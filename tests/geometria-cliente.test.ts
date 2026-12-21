import { describe, expect, it } from 'vitest';
import { PARAMETRI_ATTACCO } from '../src/geometry/attacco.ts';
import { ClienteGeometria, type PortaWorker } from '../src/geometry/cliente.ts';
import type { RichiestaGeometria, RispostaGeometria } from '../src/geometry/protocollo.ts';
import { PATTERN } from '../src/geometry/pattern/index.ts';
import { PROFILI } from '../src/geometry/profili/index.ts';
import { MODIFICATORI } from '../src/geometry/modificatori/index.ts';
import { SEZIONI } from '../src/geometry/sezioni/index.ts';
import type { RisultatoGeometria } from '../src/geometry/tipi.ts';
import testi from '../src/i18n/it.json';
import { posizioniPerScena } from '../src/render/geometriaScena.ts';
import {
  PATTERN as PATTERN_SCHEMA,
  PROFILI as PROFILI_SCHEMA,
  SEZIONI as SEZIONI_SCHEMA,
} from '../src/store/schema.ts';
import { creaProgettoPredefinito } from '../src/store/predefiniti.ts';
import { MISURE_LAMPADA, MISURE_PARALUME } from '../src/steps/misure.ts';

/** Finto worker: registra le richieste, le risposte si mandano a mano. */
class FintoWorker implements PortaWorker {
  ricevute: RichiestaGeometria[] = [];
  onmessage: ((evento: MessageEvent<RispostaGeometria>) => void) | null = null;
  onerror: ((evento: ErrorEvent) => void) | null = null;
  postMessage(messaggio: RichiestaGeometria) {
    this.ricevute.push(messaggio);
  }
  terminate() {}
  rispondi(id: number) {
    const risultato = { avvisi: [] } as unknown as RisultatoGeometria;
    this.onmessage?.({ data: { id, ok: true, risultato } } as MessageEvent<RispostaGeometria>);
  }
}

const parametri = creaProgettoPredefinito('Prova').paralume;

describe('cliente del worker della geometria', () => {
  it('mentre il worker lavora tiene solo l ultima richiesta', async () => {
    const worker = new FintoWorker();
    const cliente = new ClienteGeometria(worker);
    const prima = cliente.genera(parametri, 'anteprima');
    const seconda = cliente.genera({ ...parametri, altezzaMm: 100 }, 'anteprima');
    const terza = cliente.genera({ ...parametri, altezzaMm: 300 }, 'anteprima');
    expect(worker.ricevute).toHaveLength(1);
    expect(await seconda).toEqual({ stato: 'superata' });

    worker.rispondi(worker.ricevute[0]?.id ?? 0);
    expect((await prima).stato).toBe('pronto');
    // Parte subito l'ultima richiesta in attesa, con i parametri più recenti.
    expect(worker.ricevute).toHaveLength(2);
    expect(worker.ricevute[1]?.lavoro).toMatchObject({
      tipo: 'paralume',
      parametri: { altezzaMm: 300 },
    });
    worker.rispondi(worker.ricevute[1]?.id ?? 0);
    expect((await terza).stato).toBe('pronto');
  });

  it('trasforma gli errori del worker in esiti leggibili', async () => {
    const worker = new FintoWorker();
    const cliente = new ClienteGeometria(worker);
    const esito = cliente.genera(parametri, 'stampa');
    worker.onmessage?.({
      data: { id: 1, ok: false, errore: 'parete_troppo_spessa', dettagli: 'x' },
    } as MessageEvent<RispostaGeometria>);
    expect(await esito).toEqual({ stato: 'errore', errore: 'parete_troppo_spessa', dettagli: 'x' });
  });
});

describe('coordinate della scena', () => {
  it('da millimetri con z in alto a metri con y in alto', () => {
    expect([...posizioniPerScena(new Float32Array([10, 20, 30]))]).toEqual([
      expect.closeTo(0.01, 6),
      expect.closeTo(0.03, 6),
      expect.closeTo(-0.02, 6),
    ]);
  });
});

describe('testi della geometria', () => {
  it('ogni profilo e sezione implementati esistono nello schema e hanno un nome', () => {
    for (const id of Object.keys(PROFILI)) {
      expect(PROFILI_SCHEMA as readonly string[]).toContain(id);
      expect(testi.geometria.profili[id as keyof typeof testi.geometria.profili], id).toBeTruthy();
    }
    for (const id of Object.keys(SEZIONI)) {
      expect(SEZIONI_SCHEMA as readonly string[]).toContain(id);
      expect(testi.geometria.sezioni[id as keyof typeof testi.geometria.sezioni], id).toBeTruthy();
    }
    for (const id of Object.keys(PATTERN)) {
      expect(PATTERN_SCHEMA as readonly string[]).toContain(id);
    }
    // Ogni pattern dello schema (anche «nessuno») ha un nome.
    for (const id of PATTERN_SCHEMA) expect(testi.geometria.pattern[id], id).toBeTruthy();
  });

  it('ogni parametro ha etichetta e aiuto', () => {
    const tutti = [
      ...Object.values(PROFILI),
      ...Object.values(SEZIONI),
      ...Object.values(PATTERN),
      ...Object.values(MODIFICATORI),
    ].flatMap((d) => d.parametri);
    tutti.push(...PARAMETRI_ATTACCO.strisciaLed);
    // Misure degli step 1 e 2 che non stanno in una definizione della geometria.
    tutti.push(...Object.values(MISURE_PARALUME), ...Object.values(MISURE_LAMPADA));
    for (const p of tutti) {
      const testo = (
        testi.geometria.parametri as Record<string, { etichetta: string; aiuto: string }>
      )[p.chiave];
      expect(testo?.etichetta, p.chiave).toBeTruthy();
      expect(testo?.aiuto, p.chiave).toBeTruthy();
      expect(p.min).toBeLessThanOrEqual(p.predefinito);
      expect(p.predefinito).toBeLessThanOrEqual(p.max);
    }
  });
});

describe('nomi dei modificatori', () => {
  it('ogni modificatore implementato ha un nome in it.json', () => {
    for (const id of Object.keys(MODIFICATORI)) {
      expect(
        testi.geometria.modificatori[id as keyof typeof testi.geometria.modificatori],
        id,
      ).toBeTruthy();
    }
  });
});
