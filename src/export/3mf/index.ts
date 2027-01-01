import { FILAMENTI, type Filamento } from '../../data/filamenti.ts';
import { sistemaPerId } from '../../data/multimateriale.ts';
import { profiloStampa } from '../../data/stampante.ts';
import type {
  MeshIndicizzata,
  RisultatoGeometria,
  RisultatoSupporto,
  TipoParte,
  VolumeZona,
} from '../../geometry/tipi.ts';
import { formatta } from '../../i18n/formatta.ts';
import testi from '../../i18n/testi.ts';
import { COLORE_PARALUME_PREDEFINITO } from '../../render/coloreParalume.ts';
import { descriviFilamento } from '../../steps/zoneColore.ts';
import type { Progetto } from '../../store/schema.ts';
import { vaniFatti } from '../alimentazione.ts';
import { vociDaStampare } from '../pezzi.ts';
import { creaZipCompresso, type FileZip } from '../zip.ts';
import { file3mf, type CambioColore, type Piatto3mf, type Scritto3mf } from './famiglie.ts';
import type { Filamento3mf, Oggetto3mf, Volume3mf } from './nucleo.ts';
import { cilindroPienoDa, diffusoreInVase, filamentoDiffusore } from '../diffusore.ts';
import { guidaInTesto, guidaStampa, type GuidaStampa } from './guida.ts';
import { disponiSuPiatti, type PezzoDaDisporre } from './piatti.ts';

/**
 * Export 3MF per lo slicer scelto (compito 7.1c). Dal progetto e dalla geometria a qualità
 * «stampa» (già tagliata alle zone colore dal worker, `OpzioniParalume.confiniZone`) a uno o più
 * file `.3mf` (uno per piatto) più `istruzioni.txt`, in un archivio ZIP.
 *
 * Tre modi per le zone colore:
 * - `uno`: nessuna zona, un filamento solo;
 * - `volumi`: un volume per tratto (fasce vicine con lo stesso filamento unite), con il suo
 *   filamento: sistemi con hardware (cambio filamento, cambio utensile);
 * - `quote`: un volume solo e i cambi di filamento alle quote dei confini, arrotondate allo strato:
 *   cambio manuale, e anche in vase mode, perché lo slicer non stampa a spirale un oggetto con più
 *   volumi.
 */

export type ModoColore = 'uno' | 'volumi' | 'quote';

type Materiale = Progetto['materiale'];

/** Fasce consecutive con lo stesso filamento, unite, dal basso. */
export interface Tratto {
  da: number;
  a: number;
  filamentId: string;
}

export function tratti(materiale: Pick<Materiale, 'zone'>): Tratto[] {
  const uniti: Tratto[] = [];
  for (const z of materiale.zone) {
    const ultimo = uniti[uniti.length - 1];
    if (ultimo && ultimo.filamentId === z.filamentId) ultimo.a = z.a;
    else uniti.push({ da: z.da, a: z.a, filamentId: z.filamentId });
  }
  return uniti;
}

export function modoColore(progetto: Progetto): ModoColore {
  if (tratti(progetto.materiale).length < 2) return 'uno';
  const sistema = sistemaPerId(progetto.export.sistemaMultimateriale);
  if (sistema?.tipo === 'manuale_a_quota' || progetto.paralume.parete.modalita === 'vase_mode') {
    return 'quote';
  }
  return 'volumi';
}

/** Confini (frazioni dell'altezza) da chiedere al worker: solo nel modo `volumi`. */
export function confiniPerVolumi(progetto: Progetto): number[] {
  if (modoColore(progetto) !== 'volumi') return [];
  return tratti(progetto.materiale)
    .slice(1)
    .map((t) => t.da);
}

/** Quote di un cambio arrotondate allo strato: finisce lo strato più vicino al confine. */
export function quoteCambio(
  quotaMm: number,
  altezzaStratoMm: number,
): Pick<CambioColore, 'quotaMm' | 'fineStratoMm'> {
  const strati = Math.round(quotaMm / altezzaStratoMm);
  const tondo = (v: number) => Math.round(v * 1e4) / 1e4;
  return {
    fineStratoMm: tondo(strati * altezzaStratoMm),
    quotaMm: tondo((strati + 1) * altezzaStratoMm),
  };
}

function estensioneZ(mesh: MeshIndicizzata): { zMin: number; zMax: number } {
  let zMin = Infinity;
  let zMax = -Infinity;
  for (let k = 2; k < mesh.posizioni.length; k += 3) {
    const z = mesh.posizioni[k] ?? 0;
    zMin = Math.min(zMin, z);
    zMax = Math.max(zMax, z);
  }
  return { zMin, zMax };
}

const TOLLERANZA_MM = 1e-3;

/**
 * Cambi di filamento di un pezzo del paralume nel modo `quote`, nell'orientamento di stampa (dal
 * piatto in su: capovolto, si parte dalla cima del paralume), e il filamento con cui si comincia.
 */
export function cambiDelPezzo(
  pezzo: MeshIndicizzata,
  paralume: MeshIndicizzata,
  elenco: readonly Tratto[],
  capovolta: boolean,
  altezzaStratoMm: number,
): { inizio: string; cambi: { quotaMm: number; fineStratoMm: number; filamentId: string }[] } {
  const totale = estensioneZ(paralume);
  const altezza = totale.zMax - totale.zMin;
  const { zMin, zMax } = estensioneZ(pezzo);
  const trattoA = (z: number) => {
    const f = (z - totale.zMin) / altezza;
    return elenco.find((t) => f < t.a) ?? (elenco[elenco.length - 1] as Tratto);
  };
  const confini = elenco.slice(1).map((t, k) => ({
    quota: totale.zMin + t.da * altezza,
    sotto: (elenco[k] as Tratto).filamentId,
    sopra: t.filamentId,
  }));
  const cambi = confini
    .filter((c) => c.quota > zMin + TOLLERANZA_MM && c.quota < zMax - TOLLERANZA_MM)
    .map((c) => ({
      ...quoteCambio(capovolta ? zMax - c.quota : c.quota - zMin, altezzaStratoMm),
      filamentId: capovolta ? c.sotto : c.sopra,
    }))
    .sort((a, b) => a.quotaMm - b.quotaMm);
  const inizio = capovolta
    ? trattoA(zMax - TOLLERANZA_MM).filamentId
    : trattoA(zMin + TOLLERANZA_MM).filamentId;
  return { inizio, cambi };
}

/** Filamenti del file, nell'ordine degli slot: fasce dal basso, altre parti, diffusore. */
function idFilamenti(progetto: Progetto, parti: readonly { tipo: TipoParte }[]): (string | null)[] {
  const { materiale } = progetto;
  const modo = modoColore(progetto);
  const elenco = tratti(materiale);
  const ids: (string | null)[] =
    modo === 'uno' ? [materiale.filamentId ?? elenco[0]?.filamentId ?? null] : [];
  for (const t of elenco) if (modo !== 'uno' && !ids.includes(t.filamentId)) ids.push(t.filamentId);
  const principale = materiale.filamentId ?? ids[0] ?? null;
  if (parti.some((p) => p.tipo !== 'diffusore') && !ids.includes(principale)) ids.push(principale);
  const idDiffusore = filamentoDiffusore(progetto);
  if (parti.some((p) => p.tipo === 'diffusore') && !ids.includes(idDiffusore))
    ids.push(idDiffusore);
  return ids;
}

/** Gli stessi filamenti prima di creare il file, per le istruzioni dello step 7. */
export const filamentiProgetto = (
  progetto: Progetto,
  parti: readonly { tipo: TipoParte }[],
  database: readonly Filamento[] = FILAMENTI,
): Filamento3mf[] =>
  idFilamenti(progetto, parti).map((id) => filamento3mf(id, progetto.materiale, database));

export interface Ingresso3mf {
  progetto: Progetto;
  /** Paralume a qualità «stampa», con i pezzi e i volumi delle zone se servono. */
  paralume: RisultatoGeometria;
  supporto: RisultatoSupporto | null;
  /** Nome dei file senza estensione (src/store/fileProgetto.ts → baseNomeFile). */
  nomeBase: string;
  database?: readonly Filamento[];
}

export interface PiattoPronto {
  nomeFile: string;
  piatto: Piatto3mf;
  scritto: Scritto3mf;
  fuoriMisura: boolean;
}

export interface Contenuto3mf {
  modo: ModoColore;
  /** Filamenti di tutto il progetto, nell'ordine degli estrusori nel modo `volumi`. */
  filamenti: Filamento3mf[];
  piatti: PiattoPronto[];
  /** Come stampare: per la finestra di Lampalux e per `istruzioni.txt`. */
  guida: GuidaStampa;
  istruzioni: string;
}

const t3 = testi.esportazione3mf;

function filamento3mf(
  id: string | null,
  materiale: Materiale,
  database: readonly Filamento[],
): Filamento3mf {
  const d = id ? descriviFilamento(id, materiale, database) : null;
  return d
    ? { id: d.id, nome: d.nome, hex: d.hex, tipo: d.type }
    : { id: id ?? '', nome: t3.filamentoNonScelto, hex: COLORE_PARALUME_PREDEFINITO, tipo: null };
}

/** Il piatto con i soli filamenti che usa (modo `quote`: ogni file ha i suoi). */
function soloFilamentiUsati(filamenti: readonly Filamento3mf[], oggetti: Oggetto3mf[]) {
  const usati = [...new Set(oggetti.flatMap((o) => o.volumi.map((v) => v.filamento)))].sort(
    (a, b) => a - b,
  );
  return {
    filamenti: usati.map((i) => filamenti[i] as Filamento3mf),
    oggetti: oggetti.map((o) => ({
      ...o,
      volumi: o.volumi.map((v) => ({ ...v, filamento: usati.indexOf(v.filamento) })),
    })),
  };
}

/** Tutto il contenuto, senza comprimere: usato dai test e da `crea3mf`. */
export function contenuto3mf({
  progetto,
  paralume,
  supporto,
  nomeBase,
  database = FILAMENTI,
}: Ingresso3mf): Contenuto3mf {
  const { materiale } = progetto;
  const modo = modoColore(progetto);
  const elenco = tratti(materiale);
  const vase = progetto.paralume.parete.modalita === 'vase_mode';
  const altezzaStratoMm = materiale.stampa.altezzaStratoMm;

  const parti = supporto?.parti ?? [];
  const ids = idFilamenti(progetto, parti);
  const principale = materiale.filamentId ?? ids[0] ?? null;
  // Il diffusore (compito 9.2c) è un oggetto con il suo filamento e, se può, in vase mode su un
  // piatto suo, come solido pieno (diffusore.ts).
  const conDiffusore = parti.some((p) => p.tipo === 'diffusore');
  const idDiffusore = filamentoDiffusore(progetto);
  const diffusoreVase = diffusoreInVase(progetto);
  const filamenti = ids.map((id) => filamento3mf(id, materiale, database));
  const indice = (id: string | null) => Math.max(0, ids.indexOf(id));

  // Pezzi del paralume e altre parti, con i volumi e il gruppo di piatto.
  const voci = vociDaStampare(paralume, supporto);
  const cambiPerGruppo = new Map<string, CambioColore[]>();
  const sorgenti: (MeshIndicizzata & { volumiZona: VolumeZona[] })[] =
    paralume.pezzi.length > 0 ? paralume.pezzi : [paralume];
  const pezzi: PezzoDaDisporre[] = voci.map((voce, i): PezzoDaDisporre => {
    const sorgente = sorgenti[i];
    const gruppoBase = vase && sorgente ? 'vase' : 'tutto';
    if (!sorgente && voce.tipo === 'diffusore') {
      const mesh = diffusoreVase ? cilindroPienoDa(voce.mesh) : voce.mesh;
      return {
        nome: voce.nome,
        volumi: [{ nome: voce.nome, mesh, filamento: indice(idDiffusore) }],
        capovolta: diffusoreVase ? false : voce.capovolta,
        quantita: voce.quantita,
        gruppo: diffusoreVase ? 'vase-diffusore' : gruppoBase,
      };
    }
    if (!sorgente) {
      return {
        nome: voce.nome,
        volumi: [{ nome: voce.nome, mesh: voce.mesh, filamento: indice(principale) }],
        capovolta: voce.capovolta,
        quantita: voce.quantita,
        gruppo: gruppoBase,
      };
    }
    let volumi: Volume3mf[];
    let gruppo = gruppoBase;
    if (modo === 'volumi' && sorgente.volumiZona.length > 0) {
      volumi = sorgente.volumiZona.map((v) => {
        const tratto = elenco[v.tratto] as Tratto;
        return {
          nome: formatta(t3.nomeVolume, { pezzo: voce.nome, fascia: v.tratto + 1 }),
          mesh: v,
          filamento: indice(tratto.filamentId),
        };
      });
    } else if (modo === 'quote') {
      const { inizio, cambi } = cambiDelPezzo(
        sorgente,
        paralume,
        elenco,
        voce.capovolta,
        altezzaStratoMm,
      );
      volumi = [{ nome: voce.nome, mesh: sorgente, filamento: indice(inizio) }];
      if (cambi.length > 0) {
        // Un pezzo con i cambi sta da solo: il cambio vale per tutto il piatto.
        gruppo = `${gruppoBase}-cambi-${i}`;
        cambiPerGruppo.set(
          gruppo,
          cambi.map((c) => ({ ...c, filamento: filamenti[indice(c.filamentId)] as Filamento3mf })),
        );
      }
    } else {
      volumi = [
        {
          nome: voce.nome,
          mesh: sorgente,
          filamento: indice(modo === 'uno' ? (ids[0] ?? null) : (elenco[0]?.filamentId ?? null)),
        },
      ];
    }
    return { nome: voce.nome, volumi, capovolta: voce.capovolta, quantita: voce.quantita, gruppo };
  });

  const disposti = disponiSuPiatti(pezzi, profiloStampa(progetto.export.stampante).volumeMm);
  const piatti = disposti.map((d, n): PiattoPronto => {
    const usati =
      modo === 'quote'
        ? soloFilamentiUsati(filamenti, d.oggetti)
        : { filamenti, oggetti: d.oggetti };
    const piatto: Piatto3mf = {
      ...usati,
      cambi: cambiPerGruppo.get(d.gruppo) ?? [],
      impostazioni: {
        vaseMode: d.gruppo.startsWith('vase'),
        altezzaStratoMm,
        pareti: materiale.stampa.pareti,
      },
    };
    const nomeFile = disposti.length === 1 ? `${nomeBase}.3mf` : `${nomeBase}-piatto-${n + 1}.3mf`;
    return {
      nomeFile,
      piatto,
      scritto: file3mf(progetto.export.slicer, progetto.meta.nome, piatto),
      fuoriMisura: d.fuoriMisura,
    };
  });

  const guida = guidaStampa({
    progetto,
    modo,
    filamenti,
    piatti,
    lunghezzaTuboMm: supporto?.lunghezzaTuboMm ?? null,
    capovolta: paralume.capovolta,
    diviso: paralume.pezzi.length > 0,
    diffusoreStampato: conDiffusore,
    vani: vaniFatti(supporto?.parti ?? []),
  });
  return { modo, filamenti, piatti, guida, istruzioni: guidaInTesto(guida) };
}

/** Ogni piatto come pacchetto 3MF compresso, più le istruzioni, in un archivio ZIP. */
export async function crea3mf(
  ingresso: Ingresso3mf,
  data = new Date(),
): Promise<{ zip: Uint8Array<ArrayBuffer>; contenuto: Contenuto3mf }> {
  const contenuto = contenuto3mf(ingresso);
  const file: FileZip[] = await Promise.all(
    contenuto.piatti.map(async (p) => ({
      nome: p.nomeFile,
      dati: await creaZipCompresso(p.scritto.file, data),
    })),
  );
  file.push({ nome: t3.nomeIstruzioni, dati: new TextEncoder().encode(contenuto.istruzioni) });
  return { zip: await creaZipCompresso(file, data), contenuto };
}
