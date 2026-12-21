import { useId, type ReactNode } from 'react';
import testi from '../i18n/testi.ts';
import { Richiudibile } from '../ui/Richiudibile.tsx';
import './MenuFiltri.css';
import { QUALSIASI, tendineVisibili, type Scelte } from './filtriProgressivi.ts';

const t = testi.ui.filtri;

interface TendinaProps {
  etichetta: string;
  valore: string;
  opzioni: readonly (readonly [string, string])[];
  onCambia: (valore: string) => void;
}

/** Tendina di un filtro: «Scegli…» finché non si sceglie, poi «Tutti» o un valore. */
function Tendina({ etichetta, valore, opzioni, onCambia }: TendinaProps) {
  const id = useId();
  return (
    <div className="filtro">
      <label htmlFor={id}>{etichetta}</label>
      <select id={id} value={valore} onChange={(e) => onCambia(e.target.value)}>
        <option value="">{t.scegli}</option>
        <option value={QUALSIASI}>{t.tutti}</option>
        {opzioni.map(([v, testo]) => (
          <option key={v} value={v}>
            {testo}
          </option>
        ))}
      </select>
    </div>
  );
}

export interface MenuFiltriProps<C extends string> {
  campi: readonly C[];
  scelte: Scelte<C>;
  etichette: Record<C, string>;
  /** Opzioni di una tendina come [valore, testo], già ristrette dalle scelte precedenti. */
  opzioni: (campo: C) => readonly (readonly [string, string])[];
  onScegli: (campo: C, valore: string) => void;
  onAzzera: () => void;
  aperto: boolean;
  onCambiaAperto: (aperto: boolean) => void;
  /** Altri controlli dopo le tendine (es. i cursori dei lumen). */
  children?: ReactNode;
}

/**
 * Menu richiudibile dei filtri progressivi (step 3 e 4): mostra le tendine già scelte più la
 * prima ancora da scegliere (regole in filtriProgressivi.ts).
 */
export function MenuFiltri<C extends string>({
  campi,
  scelte,
  etichette,
  opzioni,
  onScegli,
  onAzzera,
  aperto,
  onCambiaAperto,
  children,
}: MenuFiltriProps<C>) {
  return (
    <Richiudibile
      className="gruppo menu-filtri"
      titolo={t.titolo}
      aperto={aperto}
      onCambia={onCambiaAperto}
    >
      <p className="nota">{t.aiuto}</p>
      <div className="filtri">
        {campi.slice(0, tendineVisibili(campi, scelte)).map((campo) => (
          <Tendina
            key={campo}
            etichetta={etichette[campo]}
            valore={scelte[campo]}
            opzioni={opzioni(campo)}
            onCambia={(valore) => onScegli(campo, valore)}
          />
        ))}
        {children}
        {scelte[campi[0] as C] !== '' && (
          <button type="button" onClick={onAzzera}>
            {t.azzera}
          </button>
        )}
      </div>
    </Richiudibile>
  );
}
