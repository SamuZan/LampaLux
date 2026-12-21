import type { DefinizioneParametro, ValoriParametri } from './tipi.ts';

/**
 * Valori effettivi dei parametri: quelli salvati nel progetto, oppure il predefinito, sempre
 * limitati a min/max. Un valore salvato fuori range (per esempio da un vecchio file) non rompe la
 * geometria.
 */
export function risolviParametri(
  definizioni: readonly DefinizioneParametro[],
  salvati: ValoriParametri,
): ValoriParametri {
  const valori: ValoriParametri = {};
  for (const d of definizioni) {
    const v = salvati[d.chiave];
    const numero = typeof v === 'number' && Number.isFinite(v) ? v : d.predefinito;
    valori[d.chiave] = Math.min(Math.max(numero, d.min), d.max);
  }
  return valori;
}

/** Valore di un parametro già risolto (con il predefinito come rete di sicurezza). */
export function valore(valori: ValoriParametri, definizione: DefinizioneParametro): number {
  return valori[definizione.chiave] ?? definizione.predefinito;
}
