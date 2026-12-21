import { useId, type ReactNode } from 'react';
import { Tooltip } from './Tooltip.tsx';

export interface InterruttoreProps {
  etichetta: string;
  attivo: boolean;
  onCambia: (attivo: boolean) => void;
  /** Testo del tooltip (?) accanto all'etichetta. */
  aiuto?: ReactNode;
  disabilitato?: boolean;
}

/**
 * Interruttore acceso/spento: una casella nativa con ruolo «switch» (tastiera: Spazio), disegnata
 * come un cursore. Lo stato è detto anche dalla posizione del pallino, non solo dal colore.
 *
 * Esempio:
 *   <Interruttore etichetta="Passaggio per il cavo" attivo={passacavo} onCambia={setPassacavo} />
 */
export function Interruttore({
  etichetta,
  attivo,
  onCambia,
  aiuto,
  disabilitato,
}: InterruttoreProps) {
  const id = useId();
  return (
    <div className="interruttore">
      <input
        id={id}
        type="checkbox"
        role="switch"
        className="interruttore-casella"
        checked={attivo}
        disabled={disabilitato}
        onChange={(evento) => onCambia(evento.target.checked)}
      />
      <label htmlFor={id} className="interruttore-etichetta">
        {etichetta}
      </label>
      {aiuto && <Tooltip argomento={etichetta}>{aiuto}</Tooltip>}
    </div>
  );
}
