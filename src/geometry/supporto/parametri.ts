import { DIAMETRO_TUBETTO_MM } from '../../data/attacchi.ts';
import { LARGHEZZA_LINEA_MM } from '../pattern/comune.ts';
import { risolviParametri } from '../parametri.ts';
import type { DefinizioneParametro, ParametriLampada } from '../tipi.ts';

/**
 * Parametri di base, zoccolo e stelo (`lampada.parametri`). Etichette e aiuto in it.json →
 * geometria.parametri. Sono misure di progetto, non dati di prodotto: il cavo e il dado si
 * misurano, il gioco si regola dopo una prova di stampa.
 */
export const PARAMETRI_SUPPORTO: DefinizioneParametro[] = [
  { chiave: 'diametroPassacavoMm', predefinito: 8, min: 4, max: 12, passo: 0.5, unita: 'mm' },
  { chiave: 'giocoMm', predefinito: 0.3, min: 0, max: 1, passo: 0.05, unita: 'mm' },
  { chiave: 'lunghezzaIncastroMm', predefinito: 15, min: 8, max: 40, passo: 1, unita: 'mm' },
  { chiave: 'passoFilettoMm', predefinito: 3, min: 2, max: 6, passo: 0.5, unita: 'mm' },
  { chiave: 'diametroIncassoMm', predefinito: 22, min: 12, max: 40, passo: 0.5, unita: 'mm' },
  { chiave: 'profonditaIncassoMm', predefinito: 8, min: 3, max: 20, passo: 0.5, unita: 'mm' },
  { chiave: 'spessorePareteBaseMm', predefinito: 3, min: 1.6, max: 10, passo: 0.2, unita: 'mm' },
];

/** Misure risolte (con min/max) e costanti di costruzione, in mm. */
export interface MisureSupporto {
  passacavo: number;
  gioco: number;
  incastro: number;
  passo: number;
  incasso: { diametro: number; profondita: number };
  parete: number;
  /** Profondità del filetto: metà passo con fianchi a circa 50° dall'orizzontale, senza sbalzi. */
  profonditaFiletto: number;
  /**
   * Raggio del foro per il tubetto M10×1 sopra lo stelo e nella base da tavolo. Con il power bank ci
   * passa la striscia LED (passaggioStriscia.ts): un passacavo più largo del tubetto allarga anche lui.
   */
  raggioRaccordo: number;
}

/** Spessore minimo di una parete stampata: quattro linee. */
export const PARETE_MINIMA_MM = 4 * LARGHEZZA_LINEA_MM;
/** Profondità del bordo dello zoccolo in cui si appoggia il paralume. */
export const BORDO_ZOCCOLO_MM = 3;
/** Coperchio che chiude da sotto un vano della base. */
export const SPESSORE_COPERCHIO_MM = 2;
/** Adattatore per il tubo commerciale: altezza dell'innesto e spessore del cappello. */
export const INNESTO_TUBO_MM = 20;
export const CAPPELLO_TUBO_MM = 4;

export function misureSupporto(lampada: ParametriLampada): MisureSupporto {
  const v = risolviParametri(PARAMETRI_SUPPORTO, lampada.parametri);
  const passo = v['passoFilettoMm'] ?? 3;
  const gioco = v['giocoMm'] ?? 0.3;
  const passacavo = v['diametroPassacavoMm'] ?? 8;
  const powerBank = lampada.alimentazione.tipo === 'power_bank';
  return {
    passacavo,
    gioco,
    incastro: v['lunghezzaIncastroMm'] ?? 15,
    passo,
    incasso: { diametro: v['diametroIncassoMm'] ?? 22, profondita: v['profonditaIncassoMm'] ?? 8 },
    parete: v['spessorePareteBaseMm'] ?? 3,
    profonditaFiletto: passo * 0.4,
    raggioRaccordo: (Math.max(DIAMETRO_TUBETTO_MM, powerBank ? passacavo : 0) + gioco) / 2,
  };
}
