import type { DefinizioneParametro, ValoriParametri } from '../geometry/tipi.ts';
import testi from '../i18n/testi.ts';
import { Slider } from '../ui/Slider.tsx';

type TestoParametro = { etichetta: string; aiuto: string };
const TESTI = testi.geometria.parametri as Record<string, TestoParametro | undefined>;

export interface SliderParametroProps {
  definizione: DefinizioneParametro;
  /** Valori salvati: se la chiave manca si mostra il predefinito. */
  valori: ValoriParametri;
  onCambia: (chiave: string, valore: number) => void;
  disabilitato?: boolean;
}

/**
 * Slider costruito da una DefinizioneParametro della geometria: etichetta e aiuto da it.json
 * (geometria.parametri.<chiave>), unità da geometria.unita, limiti e predefinito dalla definizione.
 */
export function SliderParametro({
  definizione: d,
  valori,
  onCambia,
  disabilitato,
}: SliderParametroProps) {
  const testo = TESTI[d.chiave];
  const etichetta = testo?.etichetta ?? d.chiave;
  const unita = testi.geometria.unita[d.unita] || undefined;
  return (
    <Slider
      etichetta={etichetta}
      etichettaTesto={etichetta}
      aiuto={testo?.aiuto}
      valore={valori[d.chiave] ?? d.predefinito}
      min={d.min}
      max={d.max}
      passo={d.passo}
      unita={unita}
      predefinito={d.predefinito}
      disabilitato={disabilitato}
      onCambia={(valore) => onCambia(d.chiave, valore)}
    />
  );
}

/** Più parametri della stessa definizione (profilo, sezione, modificatore, pattern…). */
export function SliderParametri({
  definizioni,
  valori,
  onCambia,
  disabilitato,
}: {
  definizioni: readonly DefinizioneParametro[];
  valori: ValoriParametri;
  onCambia: (chiave: string, valore: number) => void;
  disabilitato?: boolean;
}) {
  return (
    <>
      {definizioni.map((d) => (
        <SliderParametro
          key={d.chiave}
          definizione={d}
          valori={valori}
          onCambia={onCambia}
          disabilitato={disabilitato}
        />
      ))}
    </>
  );
}
