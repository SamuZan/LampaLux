import testi from '../i18n/testi.ts';
import { formatta } from '../i18n/formatta.ts';
import { SCALE, type IdScala } from '../render/scalaLux.ts';
import { formattaNumero } from './numeri.ts';
import { TestoConTermini } from './TestoConTermini.tsx';

const t = testi.ui.legendaLux;

export interface LegendaLuxProps {
  /** Classe in più (es. per il riquadro sopra l'anteprima 3D). */
  className?: string;
  /**
   * `colonna` (predefinito): una riga per fascia con l'intervallo scritto per intero.
   * `riga`: barra orizzontale compatta con l'inizio di ogni fascia sotto il colore (per
   * l'anteprima 3D); i lettori di schermo leggono comunque l'intervallo intero.
   */
  aspetto?: 'colonna' | 'riga';
  /** Scala della heatmap (predefinita: la notte). */
  scala?: IdScala;
}

/**
 * Legenda della heatmap (compito 5.3c; scale del giorno dal 7.0a): un riquadro di colore e
 * l'intervallo scritto per ogni fascia della scala (`SCALE` in scalaLux.ts), dalla più buia alla più
 * luminosa. Il colore non è l'unica informazione: ogni fascia ha il suo testo.
 *
 * Esempio: <LegendaLux scala="giorno" />
 */
export function LegendaLux({ className, aspetto = 'colonna', scala = 'notte' }: LegendaLuxProps) {
  const { fasce, decimali, grandezza } = SCALE[scala];
  const tt = grandezza === 'fld' ? t.fld : t;
  // 0,5 con un decimale, 1 senza: i limiti interi non mostrano «,0».
  const lux = (v: number) => formattaNumero(v, Number.isInteger(v) ? 0 : decimali);
  return (
    <figure className={`legenda-lux legenda-lux--${aspetto}${className ? ` ${className}` : ''}`}>
      <figcaption className="legenda-lux__titolo">
        <TestoConTermini testo={aspetto === 'riga' ? tt.titoloRiga : tt.titolo} />
      </figcaption>
      <ul className="legenda-lux__fasce" aria-label={tt.etichetta}>
        {fasce.map((f) => (
          <li key={f.colore} className="legenda-lux__fascia">
            <span
              className="legenda-lux__colore"
              style={{ backgroundColor: f.colore }}
              aria-hidden="true"
            />
            <span className={aspetto === 'riga' ? 'solo-lettori' : undefined}>
              {f.da === 0 && f.a !== null
                ? formatta(tt.primaFascia, { a: lux(f.a) })
                : f.a === null
                  ? formatta(tt.ultimaFascia, { da: lux(f.da) })
                  : formatta(tt.fascia, { da: lux(f.da), a: lux(f.a) })}
            </span>
            {aspetto === 'riga' && (
              <span className="legenda-lux__inizio" aria-hidden="true">
                {lux(f.da)}
              </span>
            )}
          </li>
        ))}
      </ul>
    </figure>
  );
}
