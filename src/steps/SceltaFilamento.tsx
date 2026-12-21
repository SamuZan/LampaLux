import { useId } from 'react';
import { FILAMENTI, type Filamento } from '../data/filamenti.ts';
import testi from '../i18n/testi.ts';
import type { Progetto } from '../store/schema.ts';

/** Filamenti del database raggruppati per marca e linea. */
const GRUPPI_FILAMENTI = [...new Set(FILAMENTI.map((f) => `${f.brand} ${f.line}`))].map(
  (gruppo) => ({ gruppo, filamenti: FILAMENTI.filter((f) => `${f.brand} ${f.line}` === gruppo) }),
);

const nomeOpzione = (f: Filamento) => `${f.colorName} (${f.type})`;

export interface SceltaFilamentoProps {
  etichetta: string;
  /** Mostra l'etichetta sopra la tendina; altrimenti resta solo per i lettori di schermo. */
  etichettaVisibile?: boolean;
  /** Id scelto; '' = la voce `vuota`. */
  valore: string;
  personalizzati: Progetto['materiale']['personalizzati'];
  onCambia: (id: string) => void;
  /** Prima voce con valore '' (per esempio «come il paralume»). */
  vuota?: string;
  /** Gruppo in cima con i filamenti consigliati, oltre all'elenco completo. */
  consigliati?: { etichetta: string; filtro: (f: Filamento) => boolean };
}

/**
 * Tendina dei filamenti (step 4): database per marca e linea, poi i materiali calibrati. Usata per
 * le fasce di colore (7.1b) e per il diffusore (9.2c).
 */
export function SceltaFilamento({
  etichetta,
  etichettaVisibile = false,
  valore,
  personalizzati,
  onCambia,
  vuota,
  consigliati,
}: SceltaFilamentoProps) {
  const id = useId();
  const elencoConsigliati = consigliati ? FILAMENTI.filter(consigliati.filtro) : [];
  return (
    <div className="fascia-filamento">
      <label htmlFor={id} className={etichettaVisibile ? undefined : 'solo-lettori'}>
        {etichetta}
      </label>
      <select id={id} value={valore} onChange={(e) => onCambia(e.target.value)}>
        {vuota !== undefined && <option value="">{vuota}</option>}
        {consigliati && elencoConsigliati.length > 0 && (
          <optgroup label={consigliati.etichetta}>
            {elencoConsigliati.map((f) => (
              // Lo stesso filamento compare anche nel suo gruppo: la chiave distingue le due voci.
              <option key={`consigliato-${f.id}`} value={f.id}>
                {`${f.brand} ${f.line} – ${nomeOpzione(f)}`}
              </option>
            ))}
          </optgroup>
        )}
        {GRUPPI_FILAMENTI.map(({ gruppo, filamenti }) => (
          <optgroup key={gruppo} label={gruppo}>
            {filamenti.map((f) => (
              <option key={f.id} value={f.id}>
                {nomeOpzione(f)}
              </option>
            ))}
          </optgroup>
        ))}
        {personalizzati.length > 0 && (
          <optgroup label={testi.passoMateriale.zone.personali}>
            {personalizzati.map((p) => (
              <option key={p.id} value={p.id}>
                {`${p.nome} (${p.type})`}
              </option>
            ))}
          </optgroup>
        )}
      </select>
    </div>
  );
}
