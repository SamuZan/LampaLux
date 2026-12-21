import { useId, type ReactNode } from 'react';

export interface Opzione<V extends string> {
  valore: V;
  etichetta: string;
  descrizione?: ReactNode;
  /** Disegno decorativo accanto al testo (aspetto «schede»), es. la sagoma di un tipo di lampada. */
  illustrazione?: ReactNode;
}

export interface SceltaOpzioniProps<V extends string> {
  legenda: string;
  opzioni: readonly Opzione<V>[];
  valore: V;
  onCambia: (valore: V) => void;
  /** «schede»: riquadri con descrizione; «compatta»: pulsanti in riga per scelte brevi. */
  aspetto?: 'schede' | 'compatta';
}

/**
 * Scelta di una sola opzione tra poche: radio nativi dentro un fieldset, quindi tastiera
 * (frecce) e lettori di schermo funzionano da soli. Il riquadro scelto è evidenziato.
 *
 * Esempio:
 *   <SceltaOpzioni legenda="Forma della base" valore={forma} onCambia={setForma}
 *     opzioni={[{ valore: 'rotonda', etichetta: 'Rotonda' }, { valore: 'quadrata', etichetta: 'Quadrata' }]} />
 */
export function SceltaOpzioni<V extends string>({
  legenda,
  opzioni,
  valore,
  onCambia,
  aspetto = 'schede',
}: SceltaOpzioniProps<V>) {
  const nome = useId();
  return (
    <fieldset className={`scelta scelta--${aspetto}`}>
      <legend className="scelta-legenda">{legenda}</legend>
      <div className="scelta-opzioni">
        {opzioni.map((o) => (
          <label key={o.valore} className="scelta-opzione">
            <input
              type="radio"
              name={nome}
              value={o.valore}
              checked={o.valore === valore}
              onChange={() => onCambia(o.valore)}
            />
            {o.illustrazione && <span className="scelta-illustrazione">{o.illustrazione}</span>}
            <span className="scelta-testo">
              <span className="scelta-etichetta">{o.etichetta}</span>
              {o.descrizione && <span className="scelta-descrizione">{o.descrizione}</span>}
            </span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
