import file from '../data/presets/lampade.json';
import testi from '../i18n/testi.ts';
import { leggiProgetto } from './fileProgetto.ts';
import { nuovoId } from './predefiniti.ts';
import type { Progetto } from './schema.ts';

/**
 * Galleria di esempi (compito 7.5): progetti completi in src/data/presets/lampade.json, letti con
 * `leggiProgetto` come un file importato (migrazione alla versione corrente, poi schema). Un
 * esempio non valido ferma l'app all'avvio, come un file del database rovinato: lo scoprono i test.
 */

export interface Esempio {
  /** Chiave dei testi in it.json → `galleria.descrizioni`. */
  id: string;
  progetto: Progetto;
}

export function caricaEsempi(dati: unknown): Esempio[] {
  const voci =
    typeof dati === 'object' && dati !== null && 'esempi' in dati && Array.isArray(dati.esempi)
      ? (dati.esempi as unknown[])
      : [];
  return voci.map((voce, i) => {
    const id =
      typeof voce === 'object' && voce !== null && 'id' in voce && typeof voce.id === 'string'
        ? voce.id
        : '';
    const esito = leggiProgetto(
      typeof voce === 'object' && voce !== null && 'progetto' in voce ? voce.progetto : null,
    );
    if (!id || !esito.ok) {
      const dettagli = esito.ok ? 'id mancante' : esito.dettagli.join('; ') || esito.errore;
      throw new Error(`Esempio ${i} (${id || '?'}) non valido: ${dettagli}`);
    }
    return { id, progetto: esito.progetto };
  });
}

/** Il nome nel file è quello italiano: si mostra (e si copia nel progetto) quello della lingua scelta. */
const NOMI: Record<string, string> = testi.galleria.nomi;

export const ESEMPI: readonly Esempio[] = caricaEsempi(file).map((esempio) => ({
  ...esempio,
  progetto: {
    ...esempio.progetto,
    meta: { ...esempio.progetto.meta, nome: NOMI[esempio.id] ?? esempio.progetto.meta.nome },
  },
}));

function oggiIso(adesso: Date): string {
  const mese = String(adesso.getMonth() + 1).padStart(2, '0');
  const giorno = String(adesso.getDate()).padStart(2, '0');
  return `${adesso.getFullYear()}-${mese}-${giorno}`;
}

/**
 * Progetto nuovo copiato da un esempio: id nuovo (non sovrascrive mai un progetto salvato), date
 * di oggi, simulazione alla data di oggi. Il resto è identico all'esempio.
 */
export function progettoDaEsempio(esempio: Esempio, adesso: Date = new Date()): Progetto {
  const copia = structuredClone(esempio.progetto);
  const istante = adesso.toISOString();
  return {
    ...copia,
    meta: { ...copia.meta, id: nuovoId(), creatoIl: istante, modificatoIl: istante },
    simulazione: { ...copia.simulazione, data: oggiIso(adesso) },
  };
}
