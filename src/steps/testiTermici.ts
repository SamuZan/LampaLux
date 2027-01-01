import { formatta } from '../i18n/formatta.ts';
import testi from '../i18n/testi.ts';
import { MARGINE_TG_K } from '../physics/constants.ts';
import { formattaNumero } from '../ui/numeri.ts';
import type { DatiTermici } from './termicoProgetto.ts';

/** I motivi del controllo termico a parole: step 4 e scheda riepilogativa. */
export function motiviTermici(dati: Extract<DatiTermici, { ok: true }>): string[] {
  const t = testi.passoMateriale.termico;
  const { esito, lampadina, modulo } = dati;
  return esito.motivi.map((m) =>
    formatta(t.motivi[m], {
      margine: MARGINE_TG_K,
      temperatura: formattaNumero(lampadina.maxTempC ?? 0, 0),
      modulo: formattaNumero(modulo?.temperaturaC ?? 0, 0),
      stima: modulo?.stimata ? t.stimaModulo : '',
      diffusore: formattaNumero(esito.temperaturaDiffusoreC ?? 0, 0),
    }),
  );
}
