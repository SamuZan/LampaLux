import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  ClienteUltimaRichiesta,
  type Porta,
  type Richiesta,
  type Risposta,
} from '../src/render/clienteWorker.ts';
import { calcolaLuce, type RisultatoLuce } from '../src/steps/risultatiProgetto.ts';
import type { IngressoLuceParalume } from '../src/steps/clienteLuceParalume.ts';

/**
 * Compito 7.7: il chunk principale (tutto ciò che si raggiunge da src/main.tsx con import statici)
 * non deve contenere three.js né le librerie 3D, che arrivano solo con l'anteprima (import()).
 */

const RADICE = resolve(__dirname, '..');
const PESANTI = /^(three|three\/.*|@react-three\/.*|three-mesh-bvh|three-gpu-pathtracer)$/;

/** Import statici di un file (gli `import type` e gli `import()` non contano). */
function importStatici(file: string): string[] {
  const testo = readFileSync(file, 'utf8');
  const risultato: string[] = [];
  const re = /^\s*(?:import|export)\s+(?!type\b)(?:[^'";]*?\sfrom\s+)?['"]([^'"]+)['"]/gm;
  for (const m of testo.matchAll(re)) if (m[1]) risultato.push(m[1]);
  return risultato;
}

function raggiungibili(ingresso: string): { file: Set<string>; pacchetti: Map<string, string> } {
  const file = new Set<string>();
  const pacchetti = new Map<string, string>();
  const daVedere = [ingresso];
  for (let f = daVedere.pop(); f !== undefined; f = daVedere.pop()) {
    if (file.has(f)) continue;
    file.add(f);
    for (const spec of importStatici(f)) {
      if (spec.startsWith('.')) {
        const percorso = resolve(dirname(f), spec.replace(/\?.*$/, ''));
        if (/\.(tsx?)$/.test(percorso)) daVedere.push(percorso);
      } else if (!pacchetti.has(spec)) pacchetti.set(spec, f);
    }
  }
  return { file, pacchetti };
}

describe('chunk principale (7.7)', () => {
  it('da src/main.tsx non si arriva a three.js con import statici', () => {
    const { file, pacchetti } = raggiungibili(resolve(RADICE, 'src/main.tsx'));
    expect(file.size).toBeGreaterThan(50);
    const pesanti = [...pacchetti].filter(([p]) => PESANTI.test(p));
    expect(pesanti.map(([p, f]) => `${p} ← ${f.slice(RADICE.length)}`)).toEqual([]);
  });

  it('lo store del confronto A/B (fisica e worker) si carica solo con import() (8.3b)', () => {
    const { file } = raggiungibili(resolve(RADICE, 'src/main.tsx'));
    expect(file.has(resolve(RADICE, 'src/store/confronto.ts'))).toBe(false);
    expect(file.has(resolve(RADICE, 'src/app/VistaConfronto.tsx'))).toBe(false);
  });

  it('l’editor delle texture si carica solo con import() (13.5b)', () => {
    const { file } = raggiungibili(resolve(RADICE, 'src/main.tsx'));
    expect(file.has(resolve(RADICE, 'src/steps/SezioneTexture.tsx'))).toBe(true);
    expect(file.has(resolve(RADICE, 'src/steps/EditorTexture.tsx'))).toBe(false);
  });

  it('nessuna immagine delle texture entra nel codice iniziale (13.1a)', () => {
    const { file } = raggiungibili(resolve(RADICE, 'src/main.tsx'));
    const conImmagini = [...file].filter((f) => {
      const testo = readFileSync(f, 'utf8');
      return /\.webp\b/.test(testo) && !testo.includes("query: '?url&no-inline'");
    });
    expect(conImmagini).toEqual([]);
  });

  it('il controllo trova three.js quando c’è (anteprima 3D)', () => {
    const { pacchetti } = raggiungibili(resolve(RADICE, 'src/render/Anteprima3D.tsx'));
    expect([...pacchetti.keys()].some((p) => PESANTI.test(p))).toBe(true);
  });
});

describe('luce del paralume nel worker (7.7)', () => {
  /** Finto worker che esegue il codice di luceParalume.worker.ts in modo sincrono differito. */
  function fintoWorker(): Porta<IngressoLuceParalume, RisultatoLuce> & { richieste: number } {
    const porta: Porta<IngressoLuceParalume, RisultatoLuce> & { richieste: number } = {
      richieste: 0,
      onmessage: null,
      onerror: null,
      postMessage({ id, ingresso }: Richiesta<IngressoLuceParalume>) {
        porta.richieste++;
        const risposta: Risposta<RisultatoLuce> = {
          id,
          ok: true,
          risultato: calcolaLuce(ingresso.progetto, ingresso.lampadina, ingresso.dati),
        };
        setTimeout(() =>
          porta.onmessage?.({ data: risposta } as MessageEvent<Risposta<RisultatoLuce>>),
        );
      },
    };
    return porta;
  }

  it('vince l’ultima richiesta: le intermedie finiscono «superata»', async () => {
    const worker = fintoWorker();
    const cliente = new ClienteUltimaRichiesta(worker);
    const ingresso = (spento: boolean): IngressoLuceParalume => ({
      progetto: {
        lampadina: { acceso: !spento } as IngressoLuceParalume['progetto']['lampadina'],
        materiale: {} as IngressoLuceParalume['progetto']['materiale'],
        modelloImportato: false,
        posizioneAttacco: 'basso',
        modulo: null,
        spostaLampadinaMm: 0,
      },
      lampadina: null,
      dati: null,
    });
    const [a, b, c] = await Promise.all([
      cliente.calcola(ingresso(false)),
      cliente.calcola(ingresso(true)),
      cliente.calcola(ingresso(true)),
    ]);
    expect(a).toEqual({ stato: 'pronto', risultato: { ok: false, motivo: 'lampadina' } });
    expect(b).toEqual({ stato: 'superata' });
    expect(c.stato).toBe('pronto');
    expect(worker.richieste).toBe(2);
  });
});
