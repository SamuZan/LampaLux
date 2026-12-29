import type { Progetto } from '../../src/store/schema.ts';

/** La lampada con tutti i campi della versione 8 diversi dai predefiniti (compito 14.1). */
export function conBasePersonalizzata(lampada: Progetto['lampada']): Progetto['lampada'] {
  return {
    ...lampada,
    base: {
      ...lampada.base,
      modo: 'personalizzata',
      personalizzata: {
        pianta: { tipo: 'poligono', parametri: { lati: 8 }, proporzione: 0.7, rotazioneDeg: 22.5 },
        fianco: {
          punti: [
            { h: 0, r: 1 },
            { h: 0.4, r: 0.92 },
            { h: 1, r: 0.6 },
          ],
          raccordo: 'spigolo',
        },
        uscitaCavoDeg: 200,
      },
    },
    alimentazione: {
      tipo: 'power_bank',
      misureMm: { l: 140, w: 70, h: 16 },
      massaG: 220,
      energia: 6000,
    },
  };
}
