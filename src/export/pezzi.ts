import type {
  MeshIndicizzata,
  RisultatoGeometria,
  RisultatoSupporto,
  TipoParte,
} from '../geometry/tipi.ts';
import { formatta } from '../i18n/formatta.ts';
import testi from '../i18n/testi.ts';
import { consiglioBrim, senzaMarcatori, sezioniInRighe, type SezioneGuida } from './3mf/guida.ts';
import { meshInStlBinario } from './stl.ts';
import { creaZip, type FileZip } from './zip.ts';

/**
 * Tutti i pezzi da stampare in un archivio ZIP: un STL per pezzo, già nell'orientamento di stampa
 * (capovolto se serve, appoggiato su z = 0), più un elenco in testo con le quantità.
 */

/** Gira di 180° intorno all'asse x se capovolta (resta una rotazione: le normali non cambiano verso) e appoggia su z = 0. */
export function orientaPerStampa(mesh: MeshIndicizzata, capovolta: boolean): MeshIndicizzata {
  return orientaGruppo([mesh], capovolta)[0] as MeshIndicizzata;
}

/**
 * Come `orientaPerStampa`, per più mesh che formano un pezzo solo (i volumi delle zone colore):
 * stessa rotazione e stessa quota d'appoggio per tutte.
 */
export function orientaGruppo(
  gruppo: readonly MeshIndicizzata[],
  capovolta: boolean,
): MeshIndicizzata[] {
  const girate = gruppo.map((mesh) => {
    const posizioni = Float32Array.from(mesh.posizioni);
    if (capovolta) {
      for (let k = 0; k < posizioni.length; k += 3) {
        posizioni[k + 1] = -(posizioni[k + 1] ?? 0);
        posizioni[k + 2] = -(posizioni[k + 2] ?? 0);
      }
    }
    return { posizioni, indici: mesh.indici };
  });
  let zMin = Infinity;
  for (const { posizioni } of girate) {
    for (let k = 2; k < posizioni.length; k += 3) zMin = Math.min(zMin, posizioni[k] ?? 0);
  }
  for (const { posizioni } of girate) {
    for (let k = 2; k < posizioni.length; k += 3) posizioni[k] = (posizioni[k] ?? 0) - zMin;
  }
  return girate;
}

export interface Voce {
  nome: string;
  quantita: number;
  mesh: MeshIndicizzata;
  capovolta: boolean;
  /** Parte del supporto; assente per il paralume e i suoi pezzi. */
  tipo?: TipoParte;
}

/** Nome di file senza spazi né caratteri strani. */
export function slug(testo: string): string {
  return testo
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

export function vociDaStampare(
  paralume: RisultatoGeometria,
  supporto: RisultatoSupporto | null,
): Voce[] {
  const t = testi.esportazione;
  const voci: Voce[] = [];
  if (paralume.pezzi.length > 0) {
    for (const pezzo of paralume.pezzi) {
      voci.push({
        nome: formatta(t.pezzoParalume, { banda: pezzo.banda + 1, settore: pezzo.settore + 1 }),
        quantita: 1,
        mesh: pezzo,
        capovolta: paralume.capovolta,
      });
    }
  } else {
    voci.push({ nome: t.paralume, quantita: 1, mesh: paralume, capovolta: paralume.capovolta });
  }
  for (const parte of supporto?.parti ?? []) {
    voci.push({
      nome: testi.geometria.parti[parte.tipo],
      quantita: parte.quoteMontaggioMm.length,
      mesh: parte,
      capovolta: parte.capovolta,
      tipo: parte.tipo,
    });
  }
  return voci;
}

export function zipDaStampare(
  nomeProgetto: string,
  paralume: RisultatoGeometria,
  supporto: RisultatoSupporto | null,
  /** Sezioni in più per `pezzi.txt` (kit LED e diffusore: cosa comprare, stampa, montaggio). */
  sezioni: readonly SezioneGuida[] = [],
): { zip: Uint8Array<ArrayBuffer>; voci: Voce[] } {
  const t = testi.esportazione;
  const voci = vociDaStampare(paralume, supporto);
  const file: FileZip[] = voci.map((v) => {
    const nome = `${slug(v.nome)}${v.quantita > 1 ? `-x${v.quantita}` : ''}.stl`;
    const stl = meshInStlBinario(orientaPerStampa(v.mesh, v.capovolta), v.nome);
    return { nome, dati: new Uint8Array(stl) };
  });
  const righe = [
    formatta(t.elencoTitolo, { nome: nomeProgetto }),
    '',
    ...voci.map((v, i) =>
      formatta(t.elencoRiga, { file: file[i]?.nome ?? '', nome: v.nome, quantita: v.quantita }),
    ),
  ];
  if (supporto?.lunghezzaTuboMm) {
    righe.push('', formatta(t.tubo, { mm: Math.round(supporto.lunghezzaTuboMm) }));
  }
  righe.push('', t.orientamento);
  // L'altezza e la larghezza non cambiano capovolgendo il pezzo.
  const brim = consiglioBrim(voci.map((v) => ({ nome: v.nome, volumi: [v.mesh] })));
  for (const { testo } of brim) righe.push('', senzaMarcatori(testo));
  righe.push(...sezioniInRighe(sezioni));
  // Con il BOM anche i Blocco note più vecchi riconoscono l'UTF-8 (lettere accentate).
  const elenco = String.fromCharCode(0xfeff) + righe.join('\r\n');
  file.push({ nome: t.nomeElenco, dati: new TextEncoder().encode(elenco) });
  return { zip: creaZip(file), voci };
}
