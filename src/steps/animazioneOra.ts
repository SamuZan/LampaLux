/**
 * Passi dell'animazione dell'ora (compito 7.0a). Prima l'ora avanzava di un passo intero al
 * secondo (a 60 min/s il sole saltava di circa 15°, ombre comprese): ora la scena avanza a passi
 * piccoli, almeno 4 al secondo e al massimo 10 (`PASSI_MASSIMI_AL_SECONDO`), sempre di minuti
 * interi (l'ora del progetto è in minuti interi) e con la stessa velocità media. I lux non seguono
 * ogni passo: si ricalcolano quando il worker è libero (src/render/useIlluminamentoStanza.ts).
 */

/** Più passi al secondo renderebbero la scena più fluida ma ricalcolerebbero ombre e ingressi più spesso. */
export const PASSI_MASSIMI_AL_SECONDO = 10;

export interface PassoAnimazione {
  /** Minuti simulati per passo (interi, almeno 1). */
  minuti: number;
  /** Tempo reale tra due passi (ms). */
  intervalloMs: number;
}

/**
 * Passo per una velocità in minuti simulati al secondo: il più piccolo numero intero di minuti che
 * non supera `PASSI_MASSIMI_AL_SECONDO` passi al secondo. Da 4 min/s in su i passi sono almeno 4 al
 * secondo.
 */
export function passoAnimazione(minutiAlSecondo: number): PassoAnimazione {
  if (!(minutiAlSecondo > 0) || !Number.isFinite(minutiAlSecondo)) {
    throw new RangeError(`Velocità non valida: ${minutiAlSecondo}`);
  }
  const minuti = Math.max(1, Math.ceil(minutiAlSecondo / PASSI_MASSIMI_AL_SECONDO));
  return { minuti, intervalloMs: (1000 * minuti) / minutiAlSecondo };
}
