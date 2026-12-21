import { LINGUA, LINGUE, cambiaLingua } from '../i18n/lingua.ts';
import { testiLingua } from '../i18n/testi.ts';
import { salvaSubito } from '../store/autosalvataggio.ts';

interface Props {
  /** Classe in più, per posizionarlo (in alto a destra nelle pagine senza intestazione). */
  className?: string;
}

/**
 * Pulsante della lingua: mostra il codice dell'altra lingua (EN / IT) e la spiega nella lingua
 * di destinazione, così lo capisce anche chi non legge quella attuale. Con più di due lingue
 * diventerà un menu (fase 10).
 */
export function SceltaLingua({ className }: Props) {
  const altra = LINGUE.find((lingua) => lingua !== LINGUA) ?? LINGUA;
  const destinazione = testiLingua(altra);
  return (
    <button
      type="button"
      lang={altra}
      className={`pulsante-lingua${className ? ` ${className}` : ''}`}
      title={destinazione.passaA}
      aria-label={destinazione.passaA}
      onClick={() => void cambiaLingua(altra, salvaSubito)}
    >
      {destinazione.codice}
    </button>
  );
}
