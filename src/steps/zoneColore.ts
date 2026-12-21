import { FILAMENTI, type Filamento } from '../data/filamenti.ts';
import type { SistemaMultimateriale } from '../data/multimateriale.ts';
import { SBALZO_MASSIMO_GRADI } from '../data/stampante.ts';
import type { PareteFisica } from '../geometry/tipi.ts';
import type { Progetto } from '../store/schema.ts';
import { quoteParete } from './risultatiProgetto.ts';

/**
 * Zone colore (compito 7.1b): descrizione dei filamenti delle fasce e avvisi di stampa. Solo
 * calcoli sui dati del progetto e del database; i testi sono in it.json → `passoMateriale.zone`.
 */

type Materiale = Progetto['materiale'];
type Zona = Materiale['zone'][number];

/** Quello che serve dell'interfaccia e degli avvisi su un filamento (database o calibrato). */
export interface DescrizioneFilamento {
  id: string;
  nome: string;
  hex: string;
  type: Filamento['type'];
  /** Tg dichiarata (°C) o null. */
  tgC: number | null;
  /** Fonti del filamento del database; vuoto per un materiale calibrato (misura dell'utente). */
  sourceIds: readonly string[];
}

export function descriviFilamento(
  id: string,
  m: Pick<Materiale, 'personalizzati'>,
  database: readonly Filamento[] = FILAMENTI,
): DescrizioneFilamento | null {
  const personale = m.personalizzati.find((p) => p.id === id);
  if (personale)
    return {
      id,
      nome: personale.nome,
      hex: personale.hex,
      type: personale.type,
      tgC: personale.tgC,
      sourceIds: [],
    };
  const f = database.find((x) => x.id === id);
  return f
    ? {
        id,
        nome: `${f.brand} ${f.line} ${f.colorName}`,
        hex: f.hex,
        type: f.type,
        tgC: f.tgC,
        sourceIds: f.sourceIds,
      }
    : null;
}

/** Id dei filamenti delle fasce, senza ripetizioni, dal basso. */
export function filamentiDistinti(zone: readonly Zona[]): string[] {
  return [...new Set(zone.map((z) => z.filamentId))];
}

/** Confini (frazioni 0–1) in cui il filamento cambia davvero. */
export function confiniConCambio(zone: readonly Zona[]): number[] {
  return zone.slice(1).flatMap((z, k) => (z.filamentId !== zone[k]?.filamentId ? [z.da] : []));
}

/**
 * Confini a cui la parete è a sbalzo: un triangolo chiuso, entro uno strato dalla quota del
 * confine, inclinato dalla verticale più di SBALZO_MASSIMO_GRADI (stessa regola di
 * src/geometry/stampabilita.ts). La parete fisica è una superficie sola: conta l'inclinazione,
 * non il verso della normale. Il bordo appoggiato sul piatto non conta.
 */
export function confiniASbalzo(
  parete: PareteFisica,
  confini: readonly number[],
  altezzaStratoMm: number,
): number[] {
  const { zMin, zMax } = quoteParete(parete);
  const altezza = zMax - zMin;
  if (!(altezza > 0)) return [];
  const soglia = Math.cos((SBALZO_MASSIMO_GRADI * Math.PI) / 180) + 1e-3;
  const p = parete.posizioni;
  const quote = confini.map((c) => zMin + c * altezza);
  const trovati = new Set<number>();
  for (let t = 0; t < parete.aperti.length; t++) {
    if (parete.aperti[t] === 1) continue;
    const o = t * 9;
    const v = (k: number) => p[o + k] ?? 0;
    const zBasso = Math.min(v(2), v(5), v(8));
    const zAlto = Math.max(v(2), v(5), v(8));
    if (zAlto <= zMin + 0.01 || zBasso >= zMax - 0.01) continue;
    const vicini = quote.flatMap((q, k) =>
      !trovati.has(k) && zAlto >= q - altezzaStratoMm && zBasso <= q + altezzaStratoMm ? [k] : [],
    );
    if (vicini.length === 0) continue;
    const [ux, uy, uz] = [v(3) - v(0), v(4) - v(1), v(5) - v(2)];
    const [wx, wy, wz] = [v(6) - v(0), v(7) - v(1), v(8) - v(2)];
    const nx = uy * wz - uz * wy;
    const ny = uz * wx - ux * wz;
    const nz = ux * wy - uy * wx;
    const lunghezza = Math.hypot(nx, ny, nz);
    if (lunghezza > 0 && Math.abs(nz) / lunghezza > soglia) for (const k of vicini) trovati.add(k);
  }
  return confini.filter((_, k) => trovati.has(k));
}

export type AvvisoZone =
  /** Più filamenti diversi degli slot del sistema. */
  | { tipo: 'troppi_filamenti'; filamenti: number; massimo: number }
  /** Cambio manuale: una pausa per ogni cambio, alle quote in mm dal fondo. */
  | { tipo: 'pause'; quoteMm: number[] }
  /** Filamenti di tipo diverso nella stessa stampa, con la Tg dichiarata di ciascuno. */
  | { tipo: 'tipi_diversi'; filamenti: DescrizioneFilamento[] }
  /** Cambi di filamento dove la parete è a sbalzo (quote in mm dal fondo). */
  | { tipo: 'confine_a_sbalzo'; quoteMm: number[] };

export interface IngressoAvvisiZone {
  materiale: Pick<Materiale, 'zone' | 'personalizzati' | 'stampa'>;
  sistema: SistemaMultimateriale | undefined;
  /** Altezza del paralume (mm), per scrivere i confini come quote. */
  altezzaMm: number;
  /** Parete del worker; null finché non c'è (o per i modelli importati): niente avviso sbalzi. */
  parete: PareteFisica | null;
  database?: readonly Filamento[];
}

/** Avvisi di stampa delle zone colore, nell'ordine in cui si mostrano. */
export function avvisiZone({
  materiale,
  sistema,
  altezzaMm,
  parete,
  database = FILAMENTI,
}: IngressoAvvisiZone): AvvisoZone[] {
  const { zone } = materiale;
  if (zone.length < 2) return [];
  const avvisi: AvvisoZone[] = [];
  const distinti = filamentiDistinti(zone);
  const cambi = confiniConCambio(zone);
  const inMm = (c: number) => Math.round(c * altezzaMm * 10) / 10;

  if (sistema?.numeroMassimoFilamenti != null && distinti.length > sistema.numeroMassimoFilamenti)
    avvisi.push({
      tipo: 'troppi_filamenti',
      filamenti: distinti.length,
      massimo: sistema.numeroMassimoFilamenti,
    });
  if (sistema?.tipo === 'manuale_a_quota' && cambi.length > 0)
    avvisi.push({ tipo: 'pause', quoteMm: cambi.map(inMm) });

  const descritti = distinti.flatMap((id) => descriviFilamento(id, materiale, database) ?? []);
  if (new Set(descritti.map((d) => d.type)).size > 1)
    avvisi.push({ tipo: 'tipi_diversi', filamenti: descritti });

  if (parete && cambi.length > 0) {
    const aSbalzo = confiniASbalzo(parete, cambi, materiale.stampa.altezzaStratoMm);
    if (aSbalzo.length > 0) avvisi.push({ tipo: 'confine_a_sbalzo', quoteMm: aSbalzo.map(inMm) });
  }
  return avvisi;
}
