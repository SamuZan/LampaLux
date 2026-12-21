import type { MeshIndicizzata } from '../../geometry/tipi.ts';
import type { FileZip } from '../zip.ts';
import { attributi, esc, INTESTAZIONE_XML, meshXml, num, unisciMesh } from './xml.ts';

/**
 * Nucleo 3MF standard (3MF Core 1.4.0, fonte `3mf-core-spec`; colori con `basematerials`), comune
 * a tutte le famiglie di slicer. Riassunto del formato in docs/formati-3mf.md. Scritto da zero: il codice degli slicer (AGPL) è stato solo letto.
 */

export const NS_CORE = 'http://schemas.microsoft.com/3dmanufacturing/core/2015/02';
const TIPO_RELAZIONE_MODELLO = 'http://schemas.microsoft.com/3dmanufacturing/2013/01/3dmodel';
export const PERCORSO_MODELLO = '3D/3dmodel.model';

/** Filamento nell'ordine degli estrusori (il primo è l'estrusore 1). */
export interface Filamento3mf {
  id: string;
  nome: string;
  /** `#RRGGBB`. */
  hex: string;
  /** Tipo di polimero dal database (PLA, PETG…), null se non noto. */
  tipo: string | null;
}

/** Un volume di un pezzo, stampato con un filamento (indice da 0 in `filamenti`). */
export interface Volume3mf {
  nome: string;
  mesh: MeshIndicizzata;
  filamento: number;
}

/** Un pezzo da stampare: mesh già nell'orientamento di stampa, centrata in x e y, appoggiata su z = 0. */
export interface Oggetto3mf {
  nome: string;
  volumi: Volume3mf[];
  /** Centro di ogni copia sul piatto (mm, coordinate del piatto). */
  copie: { x: number; y: number }[];
}

export interface OpzioniModello {
  /**
   * true (PrusaSlicer): un solo `<mesh>` per pezzo con i triangoli dei volumi in fila;
   * false: un oggetto per volume, uniti da `<components>` quando sono più di uno.
   */
  volumiInFila: boolean;
  /** Anche un pezzo con un volume solo diventa un oggetto con `<components>` (Bambu/Orca). */
  sempreComponenti?: boolean;
  /** Namespace in più sulla radice: prefisso → URI. */
  namespace?: Record<string, string>;
  /** `<metadata name>` in più nel modello. */
  metadati?: readonly (readonly [string, string])[];
}

/** Come è stato scritto un pezzo: servono agli adattatori per i file di configurazione. */
export interface OggettoScritto {
  /** Id dell'oggetto richiamato da `<build>`. */
  id: number;
  /** Id dell'oggetto di ogni volume (uguale a `id` se c'è un oggetto solo). */
  idVolumi: number[];
  /** Primo e ultimo triangolo di ogni volume nella mesh unica (solo con `volumiInFila`). */
  intervalli: [number, number][];
}

/** `3D/3dmodel.model`: unità mm, colori, oggetti, componenti e build. */
export function modelloXml(
  titolo: string,
  filamenti: readonly Filamento3mf[],
  oggetti: readonly Oggetto3mf[],
  opzioni: OpzioniModello,
): { xml: string; scritti: OggettoScritto[] } {
  const ID_MATERIALI = 1;
  let prossimoId = ID_MATERIALI + 1;
  const risorse: string[] = [
    `<basematerials id="${ID_MATERIALI}">`,
    ...filamenti.map((f) => `<base${attributi({ name: f.nome, displaycolor: f.hex })}/>`),
    '</basematerials>',
  ];
  const colore = (indice: number) => ({ pid: String(ID_MATERIALI), pindex: String(indice) });

  const scritti = oggetti.map((o): OggettoScritto => {
    if (opzioni.volumiInFila) {
      const id = prossimoId++;
      const intervalli: [number, number][] = [];
      let primo = 0;
      for (const v of o.volumi) {
        const n = v.mesh.indici.length / 3;
        intervalli.push([primo, primo + n - 1]);
        primo += n;
      }
      const mesh = unisciMesh(o.volumi.map((v) => v.mesh));
      risorse.push(
        `<object${attributi({ id: String(id), type: 'model', name: o.nome, ...colore(o.volumi[0]?.filamento ?? 0) })}>`,
        meshXml(mesh),
        '</object>',
      );
      return { id, idVolumi: o.volumi.map(() => id), intervalli };
    }
    if (o.volumi.length === 1 && !opzioni.sempreComponenti) {
      const v = o.volumi[0] as Volume3mf;
      const id = prossimoId++;
      risorse.push(
        `<object${attributi({ id: String(id), type: 'model', name: o.nome, ...colore(v.filamento) })}>`,
        meshXml(v.mesh),
        '</object>',
      );
      return { id, idVolumi: [id], intervalli: [] };
    }
    const idVolumi = o.volumi.map((v) => {
      const id = prossimoId++;
      risorse.push(
        `<object${attributi({ id: String(id), type: 'model', name: v.nome, ...colore(v.filamento) })}>`,
        meshXml(v.mesh),
        '</object>',
      );
      return id;
    });
    const id = prossimoId++;
    risorse.push(
      `<object${attributi({ id: String(id), type: 'model', name: o.nome })}>`,
      '<components>',
      ...idVolumi.map((v) => `<component objectid="${v}"/>`),
      '</components>',
      '</object>',
    );
    return { id, idVolumi, intervalli: [] };
  });

  const build = oggetti.flatMap((o, i) =>
    o.copie.map(
      (c) =>
        `<item${attributi({ objectid: String(scritti[i]?.id ?? 0), transform: `1 0 0 0 1 0 0 0 1 ${num(c.x)} ${num(c.y)} 0` })}/>`,
    ),
  );
  const ns = Object.entries(opzioni.namespace ?? {})
    .map(([prefisso, uri]) => ` xmlns:${prefisso}="${esc(uri)}"`)
    .join('');
  const metadati = [['Title', titolo] as const, ...(opzioni.metadati ?? [])].map(
    ([nome, valore]) => `<metadata name="${esc(nome)}">${esc(valore)}</metadata>`,
  );
  const xml = [
    `${INTESTAZIONE_XML}<model unit="millimeter" xml:lang="it-IT" xmlns="${NS_CORE}"${ns}>`,
    ...metadati,
    '<resources>',
    ...risorse,
    '</resources>',
    '<build>',
    ...build,
    '</build>',
    '</model>',
  ].join('\n');
  return { xml, scritti };
}

/** Pacchetto completo: tipi di contenuto, relazione verso il modello, modello e file in più. */
export function pacchetto3mf(modello: string, altri: readonly FileZip[] = []): FileZip[] {
  const codifica = new TextEncoder();
  const tipi = [
    `${INTESTAZIONE_XML}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">`,
    '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>',
    '<Default Extension="model" ContentType="application/vnd.ms-package.3dmanufacturing-3dmodel+xml"/>',
    '<Default Extension="config" ContentType="text/plain"/>',
    '<Default Extension="xml" ContentType="application/xml"/>',
    '<Default Extension="txt" ContentType="text/plain"/>',
    '</Types>',
  ].join('\n');
  const relazioni = [
    `${INTESTAZIONE_XML}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">`,
    `<Relationship Target="/${PERCORSO_MODELLO}" Id="rel0" Type="${TIPO_RELAZIONE_MODELLO}"/>`,
    '</Relationships>',
  ].join('\n');
  return [
    { nome: '[Content_Types].xml', dati: codifica.encode(tipi) },
    { nome: '_rels/.rels', dati: codifica.encode(relazioni) },
    { nome: PERCORSO_MODELLO, dati: codifica.encode(modello) },
    ...altri,
  ];
}
