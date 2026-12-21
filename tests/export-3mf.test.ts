import Module, { type ManifoldToplevel } from 'manifold-3d';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import {
  confiniPerVolumi,
  contenuto3mf,
  crea3mf,
  modoColore,
  quoteCambio,
  tratti,
  type Contenuto3mf,
} from '../src/export/3mf/index.ts';
import { senzaMarcatori } from '../src/export/3mf/guida.ts';
import { creaZipCompresso } from '../src/export/zip.ts';
import { verificaVarieta, volumeMesh } from '../src/geometry/mesh.ts';
import { generaParalume } from '../src/geometry/pipeline.ts';
import { generaSupporto } from '../src/geometry/supporto/index.ts';
import { profiloStampa } from '../src/data/stampante.ts';
import { creaProgettoPredefinito } from '../src/store/predefiniti.ts';
import type { Progetto } from '../src/store/schema.ts';
import { leggiZip } from './aiuti/zip.ts';

/** Export 3MF multimateriale (compito 7.1c). */

let wasm: ManifoldToplevel;
beforeAll(async () => {
  wasm = await Module();
  wasm.setup();
});

const qualita = { segmenti: 48, passoVerticaleMm: 10 };
const BIANCO = 'bambu-pla-basic-jade-white';
const ROSSO = 'bambu-pla-basic-red';
const BLU = 'bambu-pla-basic-cobalt-blue';
const DATA_FISSA = new Date(2026, 10, 7, 12, 0, 0);

function progettoConZone(modifica: (p: Progetto) => void = () => {}): Progetto {
  const p = creaProgettoPredefinito('Prova fasce', DATA_FISSA);
  p.paralume.altezzaMm = 150;
  p.paralume.diametroMm = 120;
  p.materiale.filamentId = BIANCO;
  p.materiale.zone = [
    { id: 'a', filamentId: BIANCO, da: 0, a: 0.3 },
    { id: 'b', filamentId: ROSSO, da: 0.3, a: 0.5 },
    { id: 'c', filamentId: ROSSO, da: 0.5, a: 0.7 },
    { id: 'd', filamentId: BLU, da: 0.7, a: 1 },
  ];
  p.materiale.stampa.altezzaStratoMm = 0.2;
  // Sospensione: solo il paralume, su un piatto (le altre parti si provano a parte).
  p.lampada.tipo = 'sospensione';
  modifica(p);
  return p;
}

function genera(p: Progetto, q: typeof qualita | 'stampa' = qualita) {
  const stampa = profiloStampa(p.export.stampante);
  const paralume = generaParalume(
    wasm,
    p.paralume,
    q,
    undefined,
    {},
    {
      dividi: p.export.dividiInParti,
      costruisciPezzi: true,
      stampa,
      confiniZone: confiniPerVolumi(p),
    },
  );
  const supporto = generaSupporto(wasm, p.lampada, p.paralume, q, stampa);
  return { paralume, supporto };
}

function contenuto(p: Progetto, nomeBase = 'prova', q?: 'stampa'): Contenuto3mf {
  return contenuto3mf({ progetto: p, ...genera(p, q), nomeBase });
}

/**
 * XML ben formato: un solo elemento radice, tag aperti e chiusi in ordine, attributi tra
 * virgolette, nessun `<` o `&` non codificato nel testo e negli attributi.
 */
function benFormato(xml: string): boolean {
  let s = xml.replace(/^<\?xml [^?]*\?>\s*/, '');
  const pila: string[] = [];
  let radici = 0;
  const entita = /&(?!(?:amp|lt|gt|quot|apos);)/;
  const tag = /^<(\/?)([A-Za-z_][\w:.-]*)((?:\s+[A-Za-z_][\w:.-]*="[^"<]*")*)\s*(\/?)>/;
  while (s.length > 0) {
    if (s.startsWith('<')) {
      const m = tag.exec(s);
      if (!m) return false;
      const [tutto, chiude, nome, attr, vuoto] = m;
      if (entita.test(attr ?? '')) return false;
      if (chiude) {
        if (pila.pop() !== nome) return false;
      } else {
        if (pila.length === 0) radici++;
        if (!vuoto) pila.push(nome ?? '');
      }
      s = s.slice(tutto.length);
    } else {
      const fineTesto = s.indexOf('<');
      const testo = fineTesto < 0 ? s : s.slice(0, fineTesto);
      if (entita.test(testo)) return false;
      if (pila.length === 0 && testo.trim()) return false;
      s = fineTesto < 0 ? '' : s.slice(fineTesto);
    }
  }
  return pila.length === 0 && radici === 1;
}

const testo = (dati: Uint8Array | undefined) => new TextDecoder().decode(dati);
const fileDi = (c: Contenuto3mf, n = 0) =>
  new Map((c.piatti[n]?.scritto.file ?? []).map((f) => [f.nome, testo(f.dati)]));
const valori = (xml: string, attributo: string) =>
  [...xml.matchAll(new RegExp(` ${attributo}="([^"]*)"`, 'g'))].map((m) => m[1]);

describe('controllo XML dei test', () => {
  it('riconosce XML sbagliato', () => {
    expect(benFormato('<a><b x="1"/></a>')).toBe(true);
    expect(benFormato('<a><b></a>')).toBe(false);
    expect(benFormato('<a>x & y</a>')).toBe(false);
    expect(benFormato('<a x=1/>')).toBe(false);
    expect(benFormato('<a/><b/>')).toBe(false);
  });
});

describe('zone come volumi separati', () => {
  it('tratti: fasce vicine con lo stesso filamento unite; modo per sistema e vase mode', () => {
    const p = progettoConZone();
    expect(tratti(p.materiale)).toEqual([
      { da: 0, a: 0.3, filamentId: BIANCO },
      { da: 0.3, a: 0.7, filamentId: ROSSO },
      { da: 0.7, a: 1, filamentId: BLU },
    ]);
    expect(modoColore(p)).toBe('volumi');
    expect(confiniPerVolumi(p)).toEqual([0.3, 0.7]);
    const manuale = progettoConZone((q) => (q.export.sistemaMultimateriale = 'manuale-a-quota'));
    expect(modoColore(manuale)).toBe('quote');
    expect(confiniPerVolumi(manuale)).toEqual([]);
    const vase = progettoConZone((q) => (q.paralume.parete.modalita = 'vase_mode'));
    expect(modoColore(vase)).toBe('quote');
    expect(modoColore(progettoConZone((q) => (q.materiale.zone = [])))).toBe('uno');
  });

  it('somma dei volumi = paralume intero (entro lo 0,5%), ogni volume manifold', () => {
    const { paralume } = genera(progettoConZone());
    expect(paralume.volumiZona.map((v) => v.tratto)).toEqual([0, 1, 2]);
    const somma = paralume.volumiZona.reduce((s, v) => s + v.volumeMm3, 0);
    expect(Math.abs(somma - paralume.volumeMm3) / paralume.volumeMm3).toBeLessThan(0.005);
    for (const v of paralume.volumiZona) {
      const verifica = verificaVarieta(v);
      expect(verifica.manifold).toBe(true);
      expect(volumeMesh(v)).toBeCloseTo(v.volumeMm3, 0);
    }
  });

  it('paralume diviso in pezzi: ogni pezzo tagliato alle zone', () => {
    const p = progettoConZone((q) => {
      q.paralume.altezzaMm = 400;
      q.export.dividiInParti = true;
    });
    const { paralume } = genera(p);
    expect(paralume.pezzi.length).toBeGreaterThan(1);
    expect(paralume.volumiZona).toEqual([]);
    for (const pezzo of paralume.pezzi) {
      const somma = pezzo.volumiZona.reduce((s, v) => s + v.volumeMm3, 0);
      expect(Math.abs(somma - pezzo.volumeMm3) / pezzo.volumeMm3).toBeLessThan(0.005);
      for (const v of pezzo.volumiZona) expect(verificaVarieta(v).manifold).toBe(true);
    }
    // Confini a 120 e 280 mm, taglio a 200 mm: il pezzo sotto ha bianco e rosso, quello sopra rosso e blu.
    expect(paralume.pezzi.map((q) => q.volumiZona.map((v) => v.tratto))).toEqual([
      [0, 1],
      [1, 2],
    ]);
  });
});

describe('Bambu Studio / OrcaSlicer', () => {
  it('XML ben formato, estrusori dei volumi e colori dei filamenti nell ordine giusto', () => {
    const c = contenuto(progettoConZone());
    expect(c.piatti).toHaveLength(1);
    const file = fileDi(c);
    expect([...file.keys()].sort()).toEqual([
      '3D/3dmodel.model',
      'Metadata/model_settings.config',
      '[Content_Types].xml',
      '_rels/.rels',
    ]);
    for (const [nome, contenuto] of file) expect(benFormato(contenuto), nome).toBe(true);
    const modello = file.get('3D/3dmodel.model') ?? '';
    expect(modello).toContain('unit="millimeter"');
    expect(valori(modello, 'displaycolor')).toEqual(['#FFFFFF', '#C12E1F', '#0056B8']);
    // Niente impostazioni nel file (lo slicer userebbe un profilo incompleto): solo nelle istruzioni.
    expect(c.piatti[0]?.scritto.impostazioniNelFile).toBe(false);
    expect(c.istruzioni).toContain('Altezza dello strato: 0,20 mm');
    expect(c.istruzioni).toContain('impostale a mano');
    // Paralume: tre parti dal basso (estrusori 1, 2, 3); le altre parti con il bianco (1).
    const config = file.get('Metadata/model_settings.config') ?? '';
    const paralume = config.slice(0, config.indexOf('</object>'));
    expect(
      [
        ...paralume.matchAll(
          /<part[^>]*>\s*<metadata[^>]*\/>\s*<metadata key="extruder" value="(\d)"/g,
        ),
      ].map((m) => m[1]),
    ).toEqual(['1', '2', '3']);
    // Ogni parte del config è un oggetto del modello.
    const idOggetti = new Set(valori(modello, 'id'));
    for (const id of valori(config, 'id')) expect(idOggetti.has(id ?? '')).toBe(true);
  });

  it('vase mode con le zone: un volume; cambi colore e spirale nelle istruzioni', () => {
    const c = contenuto(
      progettoConZone((q) => {
        q.paralume.parete.modalita = 'vase_mode';
      }),
    );
    expect(c.modo).toBe('quote');
    const piatto = c.piatti.find((p) => p.piatto.cambi.length > 0);
    expect(piatto?.piatto.impostazioni.vaseMode).toBe(true);
    expect(piatto?.piatto.oggetti[0]?.volumi).toHaveLength(1);
    // Confini a 0,3 e 0,7 di 150 mm: 45 e 105 mm.
    expect(piatto?.piatto.cambi.map((x) => [x.fineStratoMm, x.quotaMm, x.filamento.hex])).toEqual([
      [45, 45.2, '#C12E1F'],
      [105, 105.2, '#0056B8'],
    ]);
    const file = fileDi(c, c.piatti.indexOf(piatto as (typeof c.piatti)[number]));
    // Provato negli slicer: né impostazioni né cambi colore nel file, solo nelle istruzioni.
    expect(file.has('Metadata/custom_gcode_per_layer.xml')).toBe(false);
    expect(file.has('Metadata/project_settings.config')).toBe(false);
    expect(c.istruzioni).toContain('dallo strato che finisce a 45,20 mm');
    expect(c.istruzioni).toContain('105,20 mm');
    expect(c.istruzioni).toContain('aggiungili a mano');
    expect(c.istruzioni).toContain('vase mode (spirale) attivo, 1 parete, 0 strati di fondo');
  });
});

describe('PrusaSlicer', () => {
  it('una mesh per pezzo, intervalli di triangoli contigui, estrusore per volume, impostazioni', () => {
    const c = contenuto(
      progettoConZone((q) => {
        q.export.stampante.id = 'prusa-mk4s';
        q.export.sistemaMultimateriale = 'prusa-mmu3';
        q.export.slicer = 'prusaslicer';
      }),
    );
    const file = fileDi(c);
    for (const nome of ['3D/3dmodel.model', 'Metadata/Slic3r_PE_model.config']) {
      expect(benFormato(file.get(nome) ?? ''), nome).toBe(true);
    }
    const config = file.get('Metadata/Slic3r_PE_model.config') ?? '';
    const primo = config.slice(0, config.indexOf('</object>'));
    const primi = valori(primo, 'firstid').map(Number);
    const ultimi = valori(primo, 'lastid').map(Number);
    expect(primi[0]).toBe(0);
    for (let k = 1; k < primi.length; k++) expect(primi[k]).toBe((ultimi[k - 1] ?? 0) + 1);
    const volumi = c.piatti[0]?.piatto.oggetti[0]?.volumi ?? [];
    const triangoli = volumi.reduce((s, v) => s + v.mesh.indici.length / 3, 0);
    expect(ultimi[ultimi.length - 1]).toBe(triangoli - 1);
    expect([...primo.matchAll(/key="extruder" value="(\d)"/g)].map((m) => m[1])).toEqual([
      '1',
      '2',
      '3',
    ]);
    const ini = file.get('Metadata/Slic3r_PE.config') ?? '';
    expect(ini).toContain('; layer_height = 0.2');
    expect(ini).toContain('; spiral_vase = 0');
    expect(ini).toContain('; extruder_colour = #FFFFFF;#C12E1F;#0056B8');
  });

  it('cambio manuale con il paralume capovolto: quote dal piatto, colori al contrario', () => {
    const c = contenuto(
      progettoConZone((q) => {
        q.export.stampante.id = 'prusa-mk4s';
        q.export.sistemaMultimateriale = 'manuale-a-quota';
        q.export.slicer = 'prusaslicer';
        q.paralume.attacco.posizione = 'alto';
      }),
    );
    const n = c.piatti.findIndex((p) => p.piatto.cambi.length > 0);
    const piatto = c.piatti[n]?.piatto;
    // Si stampa dalla cima: si parte dal blu; i confini a 105 e 45 mm diventano 45 e 105 dal piatto.
    expect(piatto?.filamenti.map((f) => f.hex)).toEqual(['#0056B8']);
    expect(piatto?.cambi.map((x) => [x.quotaMm, x.filamento.hex])).toEqual([
      [45.2, '#C12E1F'],
      [105.2, '#FFFFFF'],
    ]);
    const gcode = fileDi(c, n).get('Metadata/Prusa_Slicer_custom_gcode_per_print_z.xml') ?? '';
    expect(benFormato(gcode)).toBe(true);
    expect(valori(gcode, 'print_z')).toEqual(['45.2', '105.2']);
    expect(c.istruzioni).toContain('105,20 mm');
  });
});

describe('3MF standard', () => {
  it('solo materiali e colori; impostazioni e quote nelle istruzioni', () => {
    const c = contenuto(progettoConZone((q) => (q.export.slicer = '3mf_standard')));
    const file = fileDi(c);
    expect([...file.keys()].sort()).toEqual([
      '3D/3dmodel.model',
      '[Content_Types].xml',
      '_rels/.rels',
    ]);
    const modello = file.get('3D/3dmodel.model') ?? '';
    expect(benFormato(modello)).toBe(true);
    // Le tre parti del paralume richiamano i materiali 0, 1, 2 nell'ordine dal basso.
    expect(valori(modello, 'pindex').slice(0, 3)).toEqual(['0', '1', '2']);
    expect(modello).toContain('<components>');
    expect(c.istruzioni).toContain('impostale a mano');
  });
});

describe('quote e piatti', () => {
  it('quote arrotondate all altezza dello strato', () => {
    expect(quoteCambio(45.07, 0.2)).toEqual({ fineStratoMm: 45, quotaMm: 45.2 });
    expect(quoteCambio(45.11, 0.2)).toEqual({ fineStratoMm: 45.2, quotaMm: 45.4 });
    expect(quoteCambio(30, 0.12)).toEqual({ fineStratoMm: 30, quotaMm: 30.12 });
  });

  it('pezzi su più piatti, tutti dentro il piatto', () => {
    const p = progettoConZone((q) => {
      q.paralume.altezzaMm = 400;
      q.paralume.diametroMm = 230;
      q.export.dividiInParti = true;
      q.lampada.tipo = 'terra';
    });
    const c = contenuto(p);
    expect(c.piatti.length).toBeGreaterThan(1);
    const { x, y } = profiloStampa(p.export.stampante).volumeMm;
    for (const { piatto, fuoriMisura } of c.piatti) {
      expect(fuoriMisura).toBe(false);
      for (const o of piatto.oggetti) {
        for (const copia of o.copie) {
          for (const v of o.volumi) {
            for (let k = 0; k < v.mesh.posizioni.length; k += 3) {
              const px = (v.mesh.posizioni[k] ?? 0) + copia.x;
              const py = (v.mesh.posizioni[k + 1] ?? 0) + copia.y;
              expect(px).toBeGreaterThanOrEqual(-0.01);
              expect(px).toBeLessThanOrEqual(x + 0.01);
              expect(py).toBeGreaterThanOrEqual(-0.01);
              expect(py).toBeLessThanOrEqual(y + 0.01);
            }
          }
        }
      }
    }
  });
});

describe('guida «Come stampare» (7.1d)', () => {
  it('sezioni comuni a istruzioni.txt e alla finestra; precauzioni secondo il progetto', () => {
    const c = contenuto(
      progettoConZone((q) => {
        q.paralume.parete.modalita = 'vase_mode';
        q.export.sistemaMultimateriale = 'manuale-a-quota';
      }),
    );
    const titoli = c.guida.sezioni.map((s) => s.titolo);
    expect(titoli).toContain('File da aprire nello slicer');
    expect(titoli).toContain('Precauzioni');
    const precauzioni = c.guida.sezioni.find((s) => s.precauzioni)?.righe.map((r) => r.testo);
    expect(precauzioni?.[0]).toContain('[[vase-mode|vase mode]]');
    // Nel file di testo restano solo le parole, con le stesse righe.
    expect(c.istruzioni).toContain('attiva il vase mode (spirale)');
    expect(c.istruzioni).not.toContain('[[');
    for (const s of c.guida.sezioni) {
      for (const r of s.righe) expect(c.istruzioni).toContain(senzaMarcatori(r.testo));
    }
  });

  it('paralume capovolto: precauzione; senza vase mode nessuna nota sulla spirale', () => {
    const c = contenuto(progettoConZone((q) => (q.paralume.attacco.posizione = 'alto')));
    const precauzioni = c.guida.sezioni.find((s) => s.precauzioni)?.righe.map((r) => r.testo) ?? [];
    expect(precauzioni.some((r) => r.includes('capovolto'))).toBe(true);
    expect(precauzioni.some((r) => r.includes('vase-mode'))).toBe(false);
  });

  it('senzaMarcatori', () => {
    expect(senzaMarcatori('Nello [[slicer|slicer]] attiva il [[vase-mode]].')).toBe(
      'Nello slicer attiva il vase-mode.',
    );
  });
});

describe('archivio da scaricare', () => {
  it('ZIP leggibile con un 3MF per piatto (anch esso leggibile) e istruzioni.txt', async () => {
    const p = progettoConZone();
    const { zip, contenuto: c } = await crea3mf({ progetto: p, ...genera(p), nomeBase: 'prova' });
    const esterni = leggiZip(zip);
    expect([...esterni.keys()]).toEqual(['prova.3mf', 'istruzioni.txt']);
    const interni = leggiZip(esterni.get('prova.3mf') as Uint8Array);
    expect(testo(interni.get('3D/3dmodel.model'))).toBe(fileDi(c).get('3D/3dmodel.model'));
    expect(testo(esterni.get('istruzioni.txt'))).toContain('Bambu Studio');
  });
});

/**
 * File di prova da aprire negli slicer (tests/fixtures/3mf). Contenuto deterministico: data fissa
 * nello ZIP, così si rigenerano uguali.
 */
describe('file di prova', () => {
  const cartella = join(import.meta.dirname, 'fixtures', '3mf');
  const prove: [string, Progetto][] = [
    ['bambu-ams-tre-fasce', progettoConZone()],
    [
      'bambu-vase-cambi-a-quota',
      progettoConZone((q) => {
        q.paralume.parete.modalita = 'vase_mode';
        q.export.sistemaMultimateriale = 'manuale-a-quota';
        q.lampada.tipo = 'sospensione';
      }),
    ],
    [
      'prusa-mmu3-tre-fasce',
      progettoConZone((q) => {
        q.export.stampante.id = 'prusa-mk4s';
        q.export.sistemaMultimateriale = 'prusa-mmu3';
        q.export.slicer = 'prusaslicer';
      }),
    ],
  ];
  it.each(prove)('%s', async (nome, p) => {
    p.meta.nome = nome;
    const c = contenuto(p, nome, 'stampa');
    // Solo il piatto del paralume: le altre parti non servono alla prova del formato.
    const piatto = c.piatti[0];
    expect(piatto).toBeDefined();
    mkdirSync(cartella, { recursive: true });
    writeFileSync(
      join(cartella, `${nome}.3mf`),
      await creaZipCompresso(piatto?.scritto.file ?? [], DATA_FISSA),
    );
    writeFileSync(join(cartella, `${nome}.txt`), c.istruzioni);
  });
});
