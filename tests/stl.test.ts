import Module, { type ManifoldToplevel } from 'manifold-3d';
import { beforeAll, describe, expect, it } from 'vitest';
import { profiloStampa, sceltaPredefinita } from '../src/data/stampante.ts';
import { generaParalume } from '../src/geometry/pipeline.ts';
import { codificaMesh, decodificaMesh, leggiStl, TRIANGOLI_MASSIMI } from '../src/import/stl.ts';
import { leggiProgetto } from '../src/store/fileProgetto.ts';
import { creaProgettoPredefinito } from '../src/store/predefiniti.ts';

/**
 * Import di un modello STL come paralume (src/import/stl.ts, src/geometry/modelloImportato.ts).
 * I file di prova sono costruiti qui: un cubo chiuso di lato noto, in binario e in testo.
 */

type Triangolo = [number, number, number][];

/** Cubo da `lato` mm con l'angolo in (ox, oy, oz): 12 triangoli con le normali verso l'esterno. */
function cubo(lato: number, o: [number, number, number] = [10, 20, 30]): Triangolo[] {
  const v = (x: number, y: number, z: number): [number, number, number] => [
    o[0] + x * lato,
    o[1] + y * lato,
    o[2] + z * lato,
  ];
  const facce: [number, number, number, number][] = [
    [0, 3, 2, 1], // sotto (z = 0)
    [4, 5, 6, 7], // sopra
    [0, 1, 5, 4],
    [1, 2, 6, 5],
    [2, 3, 7, 6],
    [3, 0, 4, 7],
  ];
  const vertici = [
    v(0, 0, 0),
    v(1, 0, 0),
    v(1, 1, 0),
    v(0, 1, 0),
    v(0, 0, 1),
    v(1, 0, 1),
    v(1, 1, 1),
    v(0, 1, 1),
  ];
  const p = (i: number) => vertici[i] ?? v(0, 0, 0);
  return facce.flatMap(([a, b, c, d]) => [
    [p(a), p(b), p(c)],
    [p(a), p(c), p(d)],
  ]);
}

function stlBinario(
  triangoli: Triangolo[],
  intestazione = 'solid finto: anche i binari iniziano così',
): ArrayBuffer {
  const buffer = new ArrayBuffer(84 + triangoli.length * 50);
  const dati = new DataView(buffer);
  for (let i = 0; i < Math.min(80, intestazione.length); i++)
    dati.setUint8(i, intestazione.charCodeAt(i));
  dati.setUint32(80, triangoli.length, true);
  triangoli.forEach((t, k) => {
    const inizio = 84 + k * 50 + 12;
    t.flat().forEach((valore, j) => dati.setFloat32(inizio + j * 4, valore, true));
  });
  return buffer;
}

function stlTesto(triangoli: Triangolo[]): ArrayBuffer {
  const righe = ['solid cubo'];
  for (const t of triangoli) {
    righe.push('  facet normal 0 0 0', '    outer loop');
    for (const [x, y, z] of t) righe.push(`      vertex ${x} ${y} ${z}`);
    righe.push('    endloop', '  endfacet');
  }
  righe.push('endsolid cubo');
  return new TextEncoder().encode(righe.join('\n')).buffer as ArrayBuffer;
}

const errore = (esito: ReturnType<typeof leggiStl>) => (esito.ok ? null : esito.errore);

describe('lettura dei file STL', () => {
  it('legge un cubo binario: vertici uniti, centrato sull’asse, base a z = 0', () => {
    const esito = leggiStl(stlBinario(cubo(40)));
    expect(esito.ok).toBe(true);
    if (!esito.ok) return;
    const m = esito.modello;
    expect(m.triangoli).toBe(12);
    expect(m.posizioni.length / 3).toBe(8);
    expect(m.ingombroMm).toEqual({ x: 40, y: 40, z: 40 });
    const xs = Array.from(m.posizioni).filter((_, k) => k % 3 === 0);
    const zs = Array.from(m.posizioni).filter((_, k) => k % 3 === 2);
    expect(Math.min(...xs)).toBe(-20);
    expect(Math.max(...xs)).toBe(20);
    expect(Math.min(...zs)).toBe(0);
  });

  it('legge lo stesso cubo in formato testo', () => {
    const esito = leggiStl(stlTesto(cubo(40)));
    expect(esito.ok && esito.modello.ingombroMm).toEqual({ x: 40, y: 40, z: 40 });
  });

  it('rifiuta modelli aperti, vuoti, file non STL o troncati', () => {
    expect(errore(leggiStl(stlBinario(cubo(40).slice(1))))).toBe('modello_non_chiuso');
    expect(errore(leggiStl(stlBinario(cubo(40).slice(0, 2))))).toBe('modello_vuoto');
    expect(errore(leggiStl(new TextEncoder().encode('ciao a tutti').buffer as ArrayBuffer))).toBe(
      'formato_sconosciuto',
    );
    const troncato = stlBinario(cubo(40)).slice(0, 84 + 5 * 50 + 7);
    expect(errore(leggiStl(troncato))).not.toBeNull();
    expect(
      errore(
        leggiStl(new TextEncoder().encode('solid x\n vertex 1 2 abc\n').buffer as ArrayBuffer),
      ),
    ).toBe('dati_incompleti');
  });

  it('rifiuta i modelli con troppi triangoli senza leggerne i vertici', () => {
    // File binario coerente (lunghezza giusta) con un triangolo oltre il limite.
    const buffer = new ArrayBuffer(84 + (TRIANGOLI_MASSIMI + 1) * 50);
    new DataView(buffer).setUint32(80, TRIANGOLI_MASSIMI + 1, true);
    expect(errore(leggiStl(buffer))).toBe('troppi_triangoli');
  });

  it('la mesh codificata per il progetto si rilegge identica', () => {
    const esito = leggiStl(stlBinario(cubo(25)));
    if (!esito.ok) throw new Error(esito.errore);
    const testo = codificaMesh(esito.modello);
    expect(testo.posizioni).toMatch(/^[A-Za-z0-9+/]+=*$/);
    const riletta = decodificaMesh(testo);
    expect(Array.from(riletta.posizioni)).toEqual(Array.from(esito.modello.posizioni));
    expect(Array.from(riletta.indici)).toEqual(Array.from(esito.modello.indici));
  });
});

describe('modello importato al posto del paralume', () => {
  let wasm: ManifoldToplevel;
  beforeAll(async () => {
    wasm = await Module();
    wasm.setup();
  });

  const progetto = creaProgettoPredefinito('Modello');
  const conModello = (lato: number) => {
    const esito = leggiStl(stlBinario(cubo(lato)));
    if (!esito.ok) throw new Error(esito.errore);
    return {
      ...progetto.paralume,
      modello: { nomeFile: 'cubo.stl', triangoli: 12, ...codificaMesh(esito.modello) },
    };
  };

  it('usa la mesh del modello e segnala che l’attacco non si aggiunge', () => {
    const r = generaParalume(wasm, conModello(40), 'anteprima');
    expect(r.volumeMm3).toBeCloseTo(40 ** 3, 3);
    expect(r.numeroFori).toBe(0);
    expect(r.pezzi).toEqual([]);
    expect(r.avvisi).toContain('attacco_ignorato_modello');
    expect(r.stampa.entraNelPiatto).toBe(true);
  });

  it('un modello più grande del piatto lo dice (non si divide in automatico)', () => {
    const mini = profiloStampa({ ...sceltaPredefinita(), id: 'bambu-a1-mini' });
    const r = generaParalume(wasm, conModello(200), 'anteprima', undefined, {}, { stampa: mini });
    expect(r.avvisi).toContain('modello_non_entra');
    expect(r.stampa.entraNelPiatto).toBe(false);
  });

  it('il progetto con il modello si salva e si rilegge', () => {
    const salvato = JSON.parse(
      JSON.stringify({ ...progetto, paralume: conModello(30) }),
    ) as unknown;
    const esito = leggiProgetto(salvato);
    expect(esito.ok && esito.progetto.paralume.modello?.triangoli).toBe(12);
  });
});
