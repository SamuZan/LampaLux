import Module, { type ManifoldToplevel } from 'manifold-3d';
import { beforeAll, describe, expect, it } from 'vitest';
import { profiloStampa } from '../src/data/stampante.ts';
import { confiniPerVolumi, crea3mf } from '../src/export/3mf/index.ts';
import { orientaPerStampa, vociDaStampare, zipDaStampare } from '../src/export/pezzi.ts';
import { meshInStlBinario } from '../src/export/stl.ts';
import { creaZip, creaZipCompresso } from '../src/export/zip.ts';
import { verificaVarieta, volumeMesh } from '../src/geometry/mesh.ts';
import { generaParalume } from '../src/geometry/pipeline.ts';
import { generaSupporto } from '../src/geometry/supporto/index.ts';
import { risolviTexture } from '../src/geometry/texture/sorgente.ts';
import type { MeshIndicizzata } from '../src/geometry/tipi.ts';
import testi from '../src/i18n/it.json';
import { codificaMesh, leggiStl } from '../src/import/stl.ts';
import { ESEMPI, progettoDaEsempio } from '../src/store/esempi.ts';
import { progettoDaFile, progettoDaJson, progettoInJson } from '../src/store/fileProgetto.ts';
import { creaProgettoPredefinito } from '../src/store/predefiniti.ts';
import type { Progetto } from '../src/store/schema.ts';
import { leggiZip } from './aiuti/zip.ts';

/**
 * Andata e ritorno degli export: ogni file scritto da Lampalux si rilegge (con i lettori
 * dell'app o con un lettore scritto qui dal formato) e restituisce quello che era stato scritto.
 * L'IES e l'EULUMDAT hanno il loro andata e ritorno in tests/export-ies.test.ts.
 */

let wasm: ManifoldToplevel;
beforeAll(async () => {
  wasm = await Module();
  wasm.setup();
});

const qualita = { segmenti: 32, passoVerticaleMm: 20 };
const DATA_FISSA = new Date(2026, 10, 7, 12, 0, 0);

function genera(p: Progetto) {
  const stampa = profiloStampa(p.export.stampante);
  const paralume = generaParalume(
    wasm,
    p.paralume,
    qualita,
    undefined,
    {},
    {
      dividi: p.export.dividiInParti,
      costruisciPezzi: true,
      stampa,
      confiniZone: confiniPerVolumi(p),
    },
  );
  const supporto = generaSupporto(wasm, p.lampada, p.paralume, qualita, stampa);
  return { paralume, supporto };
}

/** Ingombro [dx, dy, dz] di una mesh. */
function ingombro({ posizioni: p }: MeshIndicizzata): [number, number, number] {
  const min = [Infinity, Infinity, Infinity];
  const max = [-Infinity, -Infinity, -Infinity];
  for (let k = 0; k < p.length; k++) {
    const asse = k % 3;
    min[asse] = Math.min(min[asse] ?? 0, p[k] ?? 0);
    max[asse] = Math.max(max[asse] ?? 0, p[k] ?? 0);
  }
  return [0, 1, 2].map((a) => (max[a] ?? 0) - (min[a] ?? 0)) as [number, number, number];
}

/** Triangoli con due vertici nello stesso punto: la lettura degli STL li toglie (sono senza area). */
function degeneri({ posizioni: p, indici }: MeshIndicizzata): number {
  const punto = (i: number) => `${p[i * 3]},${p[i * 3 + 1]},${p[i * 3 + 2]}`;
  let n = 0;
  for (let t = 0; t < indici.length; t += 3) {
    const [a, b, c] = [0, 1, 2].map((k) => punto(indici[t + k] ?? 0));
    if (a === b || b === c || a === c) n++;
  }
  return n;
}

/** Rilegge un STL scritto da Lampalux e lo confronta con la mesh di partenza. */
function controllaStl(stl: ArrayBuffer, mesh: MeshIndicizzata) {
  const esito = leggiStl(stl);
  if (!esito.ok) throw new Error(`${esito.errore} ${esito.dettagli.join(' ')}`);
  const letto = esito.modello;
  expect(letto.triangoli).toBe(mesh.indici.length / 3 - degeneri(mesh));
  // float32: 7 cifre significative.
  expect(volumeMesh(letto) / volumeMesh(mesh)).toBeCloseTo(1, 5);
  const [dx, dy, dz] = ingombro(mesh);
  expect(letto.ingombroMm.x).toBeCloseTo(dx, 3);
  expect(letto.ingombroMm.y).toBeCloseTo(dy, 3);
  expect(letto.ingombroMm.z).toBeCloseTo(dz, 3);
}

describe('STL', () => {
  it('il paralume scritto in STL si rilegge: stessi triangoli, volume e ingombro, chiuso', () => {
    const p = creaProgettoPredefinito('Andata e ritorno', DATA_FISSA);
    const { paralume } = genera(p);
    controllaStl(meshInStlBinario(paralume, 'paralume è'), paralume);
  });

  it('anche capovolto per la stampa', () => {
    const p = creaProgettoPredefinito('Capovolta', DATA_FISSA);
    const { paralume } = genera(p);
    const girato = orientaPerStampa(paralume, true);
    controllaStl(meshInStlBinario(girato), girato);
    expect(volumeMesh(girato) / volumeMesh(paralume)).toBeCloseTo(1, 9);
  });
});

describe('ZIP', () => {
  const casuali = (n: number, seme: number) => {
    const dati = new Uint8Array(n);
    let x = seme;
    for (let i = 0; i < n; i++) {
      x = (x * 1103515245 + 12345) >>> 0;
      dati[i] = x >>> 24;
    }
    return dati;
  };
  const file = [
    { nome: 'vuoto.txt', dati: new Uint8Array(0) },
    { nome: 'testo-ripetuto.txt', dati: new TextEncoder().encode('lampada '.repeat(5000)) },
    { nome: 'cartella/perché.bin', dati: casuali(70_000, 7) },
  ];

  it('senza compressione: stessi nomi e stessi byte', () => {
    const letti = leggiZip(creaZip(file, DATA_FISSA));
    expect([...letti.keys()]).toEqual(file.map((f) => f.nome));
    for (const f of file) expect(letti.get(f.nome)).toEqual(f.dati);
  });

  it('con DEFLATE: stessi nomi e stessi byte, il testo si riduce', async () => {
    const zip = await creaZipCompresso(file, DATA_FISSA);
    const letti = leggiZip(zip);
    expect([...letti.keys()]).toEqual(file.map((f) => f.nome));
    for (const f of file) expect(letti.get(f.nome)).toEqual(f.dati);
    expect(zip.length).toBeLessThan(70_000 + 40_000);
  });

  it('lo ZIP dei pezzi di una piantana: ogni STL si rilegge uguale al suo pezzo', () => {
    const p = creaProgettoPredefinito('Piantana', DATA_FISSA);
    p.lampada.tipo = 'piantana';
    const { paralume, supporto } = genera(p);
    const { zip, voci } = zipDaStampare(p.meta.nome, paralume, supporto);
    const letti = leggiZip(zip);
    const stl = [...letti.entries()].filter(([nome]) => nome.endsWith('.stl'));
    expect(stl).toHaveLength(voci.length);
    expect(voci.length).toBeGreaterThan(1);
    // I segmenti dello stelo sono alti e stretti: l'elenco consiglia il brim, per loro e basta.
    const testo = new TextDecoder().decode(letti.get(testi.esportazione.nomeElenco));
    const brim = testo.split('\r\n').find((r) => r.includes('brim'));
    expect(brim).toContain(testi.geometria.parti.segmento_stelo);
    expect(brim).not.toContain(testi.geometria.parti.base);
    stl.forEach(([, dati], i) => {
      const voce = voci[i];
      if (!voce) throw new Error('voce mancante');
      const copia = dati.slice().buffer;
      controllaStl(copia, orientaPerStampa(voce.mesh, voce.capovolta));
    });
    // L'elenco nomina ogni file.
    const elenco = new TextDecoder().decode([...letti.values()].at(-1));
    for (const [nome] of stl) expect(elenco).toContain(nome);
  });
});

/** Mesh e componenti degli oggetti di un 3dmodel.model, e oggetti posati sul piatto. */
function leggiModello3mf(xml: string) {
  const oggetti = new Map<string, { mesh: MeshIndicizzata | null; componenti: string[] }>();
  for (const m of xml.matchAll(/<object id="(\d+)"[^>]*>([\s\S]*?)<\/object>/g)) {
    const [, id = '', corpo = ''] = m;
    const posizioni = [...corpo.matchAll(/<vertex x="([^"]+)" y="([^"]+)" z="([^"]+)"\/>/g)]
      .flatMap((v) => [v[1], v[2], v[3]])
      .map(Number);
    const indici = [...corpo.matchAll(/<triangle v1="(\d+)" v2="(\d+)" v3="(\d+)"/g)]
      .flatMap((t) => [t[1], t[2], t[3]])
      .map(Number);
    const componenti = [...corpo.matchAll(/<component objectid="(\d+)"/g)].map((c) => c[1] ?? '');
    const mesh =
      indici.length > 0
        ? { posizioni: new Float32Array(posizioni), indici: new Uint32Array(indici) }
        : null;
    oggetti.set(id, { mesh, componenti });
  }
  const posati = [...xml.matchAll(/<item objectid="(\d+)"/g)].map((i) => i[1] ?? '');
  return { oggetti, posati };
}

describe('3MF', () => {
  const casi: [string, (p: Progetto) => void][] = [
    ['un colore, piantana (più piatti e pezzi ripetuti)', (p) => (p.lampada.tipo = 'piantana')],
    [
      'tre fasce di colore (Bambu Studio: volumi come componenti)',
      (p) => {
        p.lampada.tipo = 'sospensione';
        p.materiale.zone = [
          { id: 'a', filamentId: 'bambu-pla-basic-jade-white', da: 0, a: 0.4 },
          { id: 'b', filamentId: 'bambu-pla-basic-red', da: 0.4, a: 1 },
        ];
      },
    ],
    [
      'tre fasce di colore (PrusaSlicer: volumi in fila in una mesh)',
      (p) => {
        p.lampada.tipo = 'sospensione';
        p.export.stampante.id = 'prusa-mk4s';
        p.export.sistemaMultimateriale = 'prusa-mmu3';
        p.export.slicer = 'prusaslicer';
        p.materiale.zone = [
          { id: 'a', filamentId: 'bambu-pla-basic-jade-white', da: 0, a: 0.4 },
          { id: 'b', filamentId: 'bambu-pla-basic-red', da: 0.4, a: 1 },
        ];
      },
    ],
  ];

  it.each(casi)('%s: le mesh rilette hanno il volume dei pezzi esportati', async (_, modifica) => {
    const p = creaProgettoPredefinito('Prova 3MF', DATA_FISSA);
    p.materiale.filamentId = 'bambu-pla-basic-jade-white';
    modifica(p);
    const geometria = genera(p);
    const { zip } = await crea3mf({ progetto: p, ...geometria, nomeBase: 'prova' });

    let volumeLetto = 0;
    let piatti = 0;
    for (const [nome, dati] of leggiZip(zip)) {
      if (!nome.endsWith('.3mf')) continue;
      piatti++;
      const interni = leggiZip(dati);
      const xml = new TextDecoder().decode(interni.get('3D/3dmodel.model'));
      const { oggetti, posati } = leggiModello3mf(xml);
      const volume = (id: string): number => {
        const o = oggetti.get(id);
        if (!o) throw new Error(`oggetto ${id} mancante`);
        if (o.mesh) {
          // Ogni mesh scritta (anche quella con i volumi in fila) è chiusa.
          expect(verificaVarieta(o.mesh).manifold).toBe(true);
          return volumeMesh(o.mesh);
        }
        return o.componenti.reduce((somma, c) => somma + volume(c), 0);
      };
      volumeLetto += posati.reduce((somma, id) => somma + volume(id), 0);
    }
    expect(piatti).toBeGreaterThan(0);

    const atteso = vociDaStampare(geometria.paralume, geometria.supporto).reduce(
      (somma, v) => somma + volumeMesh(v.mesh) * v.quantita,
      0,
    );
    // Coordinate scritte con 4 decimali (0,1 µm).
    expect(volumeLetto / atteso).toBeCloseTo(1, 4);
  });
});

describe('fianco con la texture (13.3)', () => {
  const texturizzato = (tipo: Progetto['lampada']['tipo']) => {
    const p = creaProgettoPredefinito('Texture', DATA_FISSA);
    p.materiale.filamentId = 'bambu-pla-basic-jade-white';
    p.lampada.tipo = tipo;
    p.lampada.base.texture = {
      ...p.lampada.base.texture,
      sorgente: { tipo: 'motivo', id: 'esagoni', parametri: {} },
      profonditaMm: 1.2,
    };
    return p;
  };
  /** Come `genera`, con la texture risolta come fa il worker; `lavorata` è base o zoccolo. */
  const conTexture = async (tipo: Progetto['lampada']['tipo']) => {
    const p = texturizzato(tipo);
    const liscia = genera(p);
    const { texture } = await risolviTexture(p.lampada.base.texture.sorgente);
    expect(texture).not.toBeNull();
    const stampa = profiloStampa(p.export.stampante);
    const supporto = generaSupporto(wasm, p.lampada, p.paralume, qualita, stampa, null, texture);
    const trova = (s: typeof supporto) => s.parti.find((x) => /^(base|zoccolo)$/.test(x.tipo));
    const lavorata = trova(supporto);
    const originale = trova(liscia.supporto);
    if (!lavorata || !originale) throw new Error('manca la base');
    return { p, paralume: liscia.paralume, supporto, lavorata, originale };
  };

  it.each(['tavolo', 'piantana', 'terra'] as const)('%s: STL e 3MF chiusi', async (tipo) => {
    const { p, paralume, supporto, lavorata, originale } = await conTexture(tipo);
    // Il rilievo c'è: due volte la profondità in larghezza e più plastica del liscio.
    expect(ingombro(lavorata)[1] - ingombro(originale)[1]).toBeGreaterThan(1.2);
    expect(volumeMesh(lavorata)).toBeGreaterThan(volumeMesh(originale));

    const girata = orientaPerStampa(lavorata, tipo !== 'terra');
    const stl = meshInStlBinario(girata);
    controllaStl(stl, girata);
    const letto = leggiStl(stl);
    expect(letto.ok && verificaVarieta(letto.modello).manifold).toBe(true);

    const { zip } = await crea3mf({ progetto: p, paralume, supporto, nomeBase: 'texture' });
    const mesh = [...leggiZip(zip)]
      .filter(([nome]) => nome.endsWith('.3mf'))
      .flatMap(([, dati]) => {
        const xml = new TextDecoder().decode(leggiZip(dati).get('3D/3dmodel.model'));
        return [...leggiModello3mf(xml).oggetti.values()].flatMap((o) => (o.mesh ? [o.mesh] : []));
      });
    for (const m of mesh) expect(verificaVarieta(m).manifold).toBe(true);
    const atteso = volumeMesh(lavorata);
    expect(mesh.some((m) => Math.abs(volumeMesh(m) / atteso - 1) < 1e-4)).toBe(true);
  });
});

describe('progetto .json', () => {
  /** Uguali a parte id e data di modifica, che l'import rinnova di proposito. */
  function controllaRitorno(originale: Progetto, letto: Progetto) {
    expect(letto.meta.id).not.toBe(originale.meta.id);
    expect({
      ...letto,
      meta: { ...letto.meta, id: originale.meta.id, modificatoIl: originale.meta.modificatoIl },
    }).toEqual(originale);
  }

  it.each(ESEMPI.map((e) => [e.id, e] as const))(
    'esempio %s: esportato e reimportato identico',
    (_, esempio) => {
      const originale = progettoDaEsempio(esempio, DATA_FISSA);
      const esito = progettoDaJson(progettoInJson(originale, DATA_FISSA));
      if (!esito.ok) throw new Error(`${esito.errore} ${esito.dettagli.join('; ')}`);
      controllaRitorno(originale, esito.progetto);
    },
  );

  it('con un modello STL e caratteri speciali nel nome, letto dal file', async () => {
    const originale = creaProgettoPredefinito('Lampada «sala» & cucina – è', DATA_FISSA);
    const cubo = new Float32Array([0, 0, 0, 10, 0, 0, 10, 10, 0, 0, 10, 0, 0, 0, 10, 10, 0, 10]);
    originale.paralume.modello = {
      nomeFile: 'prova.stl',
      triangoli: 1,
      ...codificaMesh({ posizioni: cubo, indici: new Uint32Array([0, 1, 2]) }),
    };
    const file = new File([progettoInJson(originale, DATA_FISSA)], 'p.lampalux.json');
    const esito = await progettoDaFile(file, DATA_FISSA);
    if (!esito.ok) throw new Error(`${esito.errore} ${esito.dettagli.join('; ')}`);
    controllaRitorno(originale, esito.progetto);
  });
});
