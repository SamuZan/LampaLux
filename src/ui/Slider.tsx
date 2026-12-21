import { useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import testi from '../i18n/testi.ts';
import { formatta } from '../i18n/formatta.ts';
import { arrotondaAlPasso, decimaliDelPasso, formattaNumero, leggiNumero } from './numeri.ts';
import { Tooltip } from './Tooltip.tsx';

export interface SliderProps {
  /** Etichetta visibile. Può contenere un <GlossaryTerm>. */
  etichetta: ReactNode;
  /** Etichetta in testo semplice, per il tooltip e i lettori di schermo. */
  etichettaTesto: string;
  valore: number;
  min: number;
  max: number;
  passo: number;
  /** Unità mostrata accanto al valore (mm, lm, K, %…). */
  unita?: string;
  /** Testo del tooltip (?) accanto all'etichetta. */
  aiuto?: ReactNode;
  /** Se indicato compare il pulsante "Ripristina". */
  predefinito?: number;
  disabilitato?: boolean;
  /** Ogni variazione, anche durante il trascinamento: per l'anteprima a bassa risoluzione. */
  onCambia: (valore: number) => void;
  /** Valore definitivo, al rilascio del cursore, con la tastiera o confermando il campo numerico. */
  onCambiaFine?: (valore: number) => void;
}

/**
 * Cursore con etichetta, tooltip, unità e campo numerico per inserire il valore preciso
 * (accetta la virgola). Il valore viene sempre limitato a min/max e portato sul passo.
 *
 * Esempio:
 *   <Slider etichetta="Altezza" etichettaTesto="Altezza" unita="mm" min={50} max={256} passo={1}
 *     valore={altezza} predefinito={220} aiuto="Altezza totale del paralume."
 *     onCambia={setAltezzaAnteprima} onCambiaFine={setAltezza} />
 */
export function Slider({
  etichetta,
  etichettaTesto,
  valore,
  min,
  max,
  passo,
  unita,
  aiuto,
  predefinito,
  disabilitato = false,
  onCambia,
  onCambiaFine,
}: SliderProps) {
  const id = useId();
  const decimali = decimaliDelPasso(passo);
  const testoValore = formattaNumero(valore, decimali);
  const trascinando = useRef(false);
  // Bozza del campo numerico mentre l'utente scrive; null = mostra il valore corrente.
  const [bozza, setBozza] = useState<string | null>(null);

  const applica = (nuovo: number, definitivo: boolean) => {
    const corretto = arrotondaAlPasso(nuovo, min, max, passo);
    if (corretto !== valore) onCambia(corretto);
    if (definitivo) onCambiaFine?.(corretto);
  };

  const confermaBozza = () => {
    if (bozza === null) return;
    const letto = leggiNumero(bozza);
    setBozza(null);
    if (letto !== null) applica(letto, true);
  };

  const fineTrascinamento = () => {
    if (!trascinando.current) return;
    trascinando.current = false;
    onCambiaFine?.(valore);
  };

  const suTastoCampo = (evento: KeyboardEvent<HTMLInputElement>) => {
    if (evento.key === 'Enter') confermaBozza();
    if (evento.key === 'Escape') setBozza(null);
  };

  const testoUnita = unita ? ` ${unita}` : '';

  return (
    <div className={`slider${disabilitato ? ' slider--disabilitato' : ''}`}>
      <div className="slider-intestazione">
        <label htmlFor={`${id}-cursore`} className="slider-etichetta">
          {etichetta}
        </label>
        {aiuto && <Tooltip argomento={etichettaTesto}>{aiuto}</Tooltip>}
      </div>

      <div className="slider-controlli">
        <input
          id={`${id}-cursore`}
          type="range"
          min={min}
          max={max}
          step={passo}
          value={valore}
          disabled={disabilitato}
          aria-valuetext={`${testoValore}${testoUnita}`}
          aria-describedby={`${id}-intervallo`}
          onPointerDown={() => (trascinando.current = true)}
          onPointerUp={fineTrascinamento}
          onPointerCancel={fineTrascinamento}
          onBlur={fineTrascinamento}
          onChange={(evento) => applica(Number(evento.target.value), !trascinando.current)}
        />
        <span className="slider-numero">
          <input
            type="text"
            inputMode="decimal"
            value={bozza ?? testoValore}
            disabled={disabilitato}
            aria-label={
              unita
                ? formatta(testi.ui.slider.campoNumero, { etichetta: etichettaTesto, unita })
                : formatta(testi.ui.slider.campoNumeroSenzaUnita, { etichetta: etichettaTesto })
            }
            onChange={(evento) => setBozza(evento.target.value)}
            onBlur={confermaBozza}
            onKeyDown={suTastoCampo}
          />
          {unita && <span className="slider-unita">{unita}</span>}
        </span>
      </div>

      <div className="slider-piede">
        <span id={`${id}-intervallo`}>
          {formatta(testi.ui.slider.intervallo, {
            min: formattaNumero(min, decimali),
            max: formattaNumero(max, decimali),
          })}
          {testoUnita}
        </span>
        {predefinito !== undefined && (
          <button
            type="button"
            className="slider-ripristina"
            disabled={disabilitato || valore === predefinito}
            aria-label={formatta(testi.ui.slider.ripristinaEtichetta, {
              etichetta: etichettaTesto,
              valore: `${formattaNumero(predefinito, decimali)}${testoUnita}`,
            })}
            onClick={() => applica(predefinito, true)}
          >
            {testi.ui.slider.ripristina}
          </button>
        )}
      </div>
    </div>
  );
}
