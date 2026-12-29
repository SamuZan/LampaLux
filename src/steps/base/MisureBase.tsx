import { baseConDiametro } from '../../geometry/supporto/regoleBase.ts';
import testi from '../../i18n/testi.ts';
import type { Progetto } from '../../store/schema.ts';
import { SceltaOpzioni } from '../../ui/SceltaOpzioni.tsx';
import { MISURE_LAMPADA } from '../misure.ts';
import { SliderParametro } from '../SliderParametro.tsx';

const t = testi.passoTipo.base;

type Lampada = Progetto['lampada'];

export interface ControlloBaseProps {
  lampada: Lampada;
  onCambia: (modifiche: Partial<Lampada['base']>) => void;
}

/** Misure comuni a base pronta e base disegnata; ognuna compare solo dove conta. */

export function LarghezzaBase({ lampada, onCambia }: ControlloBaseProps) {
  if (!baseConDiametro(lampada)) return null;
  return (
    <SliderParametro
      definizione={MISURE_LAMPADA.diametroBase}
      valori={{ diametroBaseMm: lampada.base.diametroMm }}
      onCambia={(_, diametroMm) => onCambia({ diametroMm })}
    />
  );
}

export function AltezzaBase({ lampada, onCambia }: ControlloBaseProps) {
  return (
    <SliderParametro
      definizione={MISURE_LAMPADA.altezzaBase}
      valori={{ altezzaBaseMm: lampada.base.altezzaMm }}
      onCambia={(_, altezzaMm) => onCambia({ altezzaMm })}
    />
  );
}

export function ZavorraBase({ lampada, onCambia }: ControlloBaseProps) {
  // La lampada da terra sotto il paralume è vuota: la sabbia non ha dove stare.
  if (lampada.tipo === 'terra') return null;
  return (
    <>
      <SceltaOpzioni
        aspetto="compatta"
        legenda={t.zavorra}
        valore={lampada.base.zavorra}
        onCambia={(zavorra) => onCambia({ zavorra })}
        opzioni={(['nessuna', 'cavita_sabbia'] as const).map((z) => ({
          valore: z,
          etichetta: t.zavorre[z],
        }))}
      />
      <p className="nota">{t.aiutoZavorra}</p>
    </>
  );
}
