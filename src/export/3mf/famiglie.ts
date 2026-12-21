import type { Famiglia3mf } from '../../data/multimateriale.ts';
import type { FileZip } from '../zip.ts';
import {
  modelloXml,
  pacchetto3mf,
  type Filamento3mf,
  type Oggetto3mf,
  type OggettoScritto,
} from './nucleo.ts';
import { attributi, INTESTAZIONE_XML, num } from './xml.ts';

/**
 * Adattatori per famiglia di slicer (compito 7.1c). Nomi di file, elementi e chiavi come riassunti
 * in docs/formati-3mf.md (fonti `bambustudio-3mf-sorgente`,
 * `orcaslicer-3mf-sorgente`, `prusaslicer-3mf-sorgente`: codice AGPL solo letto, non copiato).
 *
 * - `bambu_orca`: un oggetto per volume uniti da `<components>`; `Metadata/model_settings.config`
 *   (estrusore per parte); impostazioni, colori dei filamenti e cambi colore solo in
 *   istruzioni.txt (vedi sotto, `bambuOrca`).
 * - `prusaslicer`: una mesh per pezzo con i volumi in fila; `Metadata/Slic3r_PE_model.config`
 *   (intervalli di triangoli ed estrusore), `Metadata/Slic3r_PE.config` (impostazioni),
 *   `Metadata/Prusa_Slicer_custom_gcode_per_print_z.xml` (cambi colore).
 * - `3mf_standard`: solo il nucleo con i colori; impostazioni e cambi colore in istruzioni.txt.
 */

/** Cambio di filamento a una quota, nell'orientamento di stampa. */
export interface CambioColore {
  /** Quota in cima al primo strato con il filamento nuovo (mm). */
  quotaMm: number;
  /** Quota in cima all'ultimo strato con il filamento di prima (mm). */
  fineStratoMm: number;
  filamento: Filamento3mf;
}

export interface Impostazioni3mf {
  vaseMode: boolean;
  altezzaStratoMm: number;
  /** Pareti (perimetri); in vase mode 1. */
  pareti: number;
}

export interface Piatto3mf {
  /** Filamenti di questo file nell'ordine degli estrusori. */
  filamenti: Filamento3mf[];
  oggetti: Oggetto3mf[];
  cambi: CambioColore[];
  impostazioni: Impostazioni3mf;
}

export interface Scritto3mf {
  file: FileZip[];
  /** Impostazioni consigliate scritte nel file (altrimenti vanno solo in istruzioni.txt). */
  impostazioniNelFile: boolean;
  /** Cambi colore scritti nel file. */
  cambiNelFile: boolean;
}

/** Tipo di voce dei cambi colore di PrusaSlicer (0 = ColorChange). */
const TIPO_CAMBIO_COLORE = 0;
const NS_BAMBU = 'http://schemas.bambulab.com/package/2021';
const NS_PRUSA = 'http://schemas.slic3r.org/3mf/2017/06';
const MATRICE_IDENTITA = '1 0 0 0 0 1 0 0 0 0 1 0 0 0 0 1';

const testo = (nome: string, contenuto: string): FileZip => ({
  nome,
  dati: new TextEncoder().encode(contenuto),
});

/** Impostazioni come coppie chiave → valore, con i nomi di chiave della famiglia. */
function valoriImpostazioni(
  i: Impostazioni3mf,
  chiavi: { spirale: string; fondo: string; coperchio: string; pareti: string; strato: string },
): [string, string][] {
  const valori: [string, string][] = [
    [chiavi.strato, num(i.altezzaStratoMm)],
    [chiavi.spirale, i.vaseMode ? '1' : '0'],
    [chiavi.pareti, String(i.vaseMode ? 1 : i.pareti)],
  ];
  // Paralume aperto in vase mode: niente fondo né coperchio.
  if (i.vaseMode) valori.push([chiavi.fondo, '0'], [chiavi.coperchio, '0']);
  return valori;
}

function bambuOrca(titolo: string, piatto: Piatto3mf): Scritto3mf {
  const { xml, scritti } = modelloXml(titolo, piatto.filamenti, piatto.oggetti, {
    volumiInFila: false,
    sempreComponenti: true,
    namespace: { BambuStudio: NS_BAMBU },
    metadati: [
      ['Application', 'Lampalux'],
      ['BambuStudio:3mfVersion', '1'],
    ],
  });
  const estrusore = (o: Oggetto3mf, k: number) => String((o.volumi[k]?.filamento ?? 0) + 1);
  const modello = [
    `${INTESTAZIONE_XML}<config>`,
    ...piatto.oggetti.flatMap((o, i) => {
      const s = scritti[i] as OggettoScritto;
      return [
        `<object id="${s.id}">`,
        `<metadata${attributi({ key: 'name', value: o.nome })}/>`,
        `<metadata key="extruder" value="${estrusore(o, 0)}"/>`,
        ...o.volumi.flatMap((v, k) => [
          `<part id="${s.idVolumi[k] ?? 0}" subtype="normal_part">`,
          `<metadata${attributi({ key: 'name', value: v.nome })}/>`,
          `<metadata key="extruder" value="${estrusore(o, k)}"/>`,
          '</part>',
        ]),
        '</object>',
      ];
    }),
    '</config>',
  ].join('\n');
  // Niente `project_settings.config` né `custom_gcode_per_layer.xml`: provato il 2026-11-07,
  // Bambu Studio importa solo geometria e colori («not from Bambu Lab, load geometry data and
  // color data only») e non mostra i cambi colore; OrcaSlicer fa delle impostazioni un profilo di
  // stampante incompleto (senza volume né G-code d'avvio) e legge i cambi come «Sconosciuto».
  // Impostazioni consigliate e quote dei cambi solo in istruzioni.txt.
  return {
    file: pacchetto3mf(xml, [testo('Metadata/model_settings.config', modello)]),
    impostazioniNelFile: false,
    cambiNelFile: false,
  };
}

function prusaSlicer(titolo: string, piatto: Piatto3mf): Scritto3mf {
  const { xml, scritti } = modelloXml(titolo, piatto.filamenti, piatto.oggetti, {
    volumiInFila: true,
    namespace: { slic3rpe: NS_PRUSA },
    metadati: [
      ['Application', 'Lampalux'],
      ['slic3rpe:Version3mf', '1'],
    ],
  });
  const meta = (tipo: string, chiave: string, valore: string) =>
    `<metadata${attributi({ type: tipo, key: chiave, value: valore })}/>`;
  const modello = [
    `${INTESTAZIONE_XML}<config>`,
    ...piatto.oggetti.flatMap((o, i) => {
      const s = scritti[i] as OggettoScritto;
      return [
        `<object id="${s.id}" instances_count="${o.copie.length}">`,
        meta('object', 'name', o.nome),
        ...o.volumi.flatMap((v, k) => {
          const [primo, ultimo] = s.intervalli[k] ?? [0, 0];
          return [
            `<volume firstid="${primo}" lastid="${ultimo}">`,
            meta('volume', 'name', v.nome),
            meta('volume', 'volume_type', 'ModelPart'),
            meta('volume', 'extruder', String(v.filamento + 1)),
            meta('volume', 'matrix', MATRICE_IDENTITA),
            '</volume>',
          ];
        }),
        '</object>',
      ];
    }),
    '</config>',
  ].join('\n');
  const colori = piatto.filamenti.map((f) => f.hex.toUpperCase()).join(';');
  const config = [
    ...valoriImpostazioni(piatto.impostazioni, {
      strato: 'layer_height',
      spirale: 'spiral_vase',
      pareti: 'perimeters',
      fondo: 'bottom_solid_layers',
      coperchio: 'top_solid_layers',
    }),
    ['extruder_colour', colori],
    ['filament_colour', colori],
  ]
    .map(([k, v]) => `; ${k} = ${v}`)
    .join('\n');
  const altri = [
    testo('Metadata/Slic3r_PE_model.config', modello),
    testo('Metadata/Slic3r_PE.config', `${config}\n`),
  ];
  if (piatto.cambi.length > 0) {
    altri.push(
      testo(
        'Metadata/Prusa_Slicer_custom_gcode_per_print_z.xml',
        [
          `${INTESTAZIONE_XML}<custom_gcodes_per_print_z>`,
          ...piatto.cambi.map(
            (c) =>
              `<code${attributi({ print_z: c.quotaMm, type: String(TIPO_CAMBIO_COLORE), extruder: '1', color: c.filamento.hex.toUpperCase(), extra: '', gcode: 'M600' })}/>`,
          ),
          '<mode value="SingleExtruder"/>',
          '</custom_gcodes_per_print_z>',
        ].join('\n'),
      ),
    );
  }
  return { file: pacchetto3mf(xml, altri), impostazioniNelFile: true, cambiNelFile: true };
}

function standard(titolo: string, piatto: Piatto3mf): Scritto3mf {
  const { xml } = modelloXml(titolo, piatto.filamenti, piatto.oggetti, { volumiInFila: false });
  return { file: pacchetto3mf(xml), impostazioniNelFile: false, cambiNelFile: false };
}

export function file3mf(famiglia: Famiglia3mf, titolo: string, piatto: Piatto3mf): Scritto3mf {
  if (famiglia === 'bambu_orca') return bambuOrca(titolo, piatto);
  if (famiglia === 'prusaslicer') return prusaSlicer(titolo, piatto);
  return standard(titolo, piatto);
}
