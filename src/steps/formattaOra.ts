import { formatta } from '../i18n/formatta.ts';
import testi from '../i18n/testi.ts';

/** Minuti dalla mezzanotte come «ore:minuti», minuti a due cifre. */
export function formattaOra(minuti: number): string {
  return formatta(testi.passoSimulazione.giorno.ora.valore, {
    ore: String(Math.floor(minuti / 60)),
    minuti: String(minuti % 60).padStart(2, '0'),
  });
}
