/**
 * Limite di tempo di un test (ms). Le macchine di GitHub (CI) sono più lente e condivise: lì vale
 * il triplo, e ferma solo un rallentamento vero.
 */
export const limiteTempoMs = (ms: number): number => (process.env['CI'] ? 3 * ms : ms);
