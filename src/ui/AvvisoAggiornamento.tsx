import { useState } from 'react';
import testi from '../i18n/testi.ts';
import { usePwa } from '../store/pwa.ts';

const t = testi.pwa.aggiornamento;

/**
 * Avviso «Nuova versione disponibile» (compito 8.1b): barra in basso, non modale. «Aggiorna»
 * chiama `usePwa.aggiorna()` (salva il progetto, attiva il nuovo service worker, ricarica);
 * «Più tardi» lo nasconde fino al prossimo avvio. La pagina non si ricarica mai da sola.
 */
export function AvvisoAggiornamento() {
  const disponibile = usePwa((s) => s.aggiornamentoDisponibile);
  const aggiorna = usePwa((s) => s.aggiorna);
  const [rimandato, setRimandato] = useState(false);
  const [inCorso, setInCorso] = useState(false);
  const [nonSalvato, setNonSalvato] = useState(false);

  if (!disponibile || rimandato) return null;

  return (
    <div className="avviso-aggiornamento" role="status">
      <p>
        <strong>{t.titolo}</strong> {nonSalvato ? t.nonSalvato : t.dettaglio}
      </p>
      <div className="avviso-aggiornamento-azioni">
        <button
          type="button"
          className="primario"
          disabled={inCorso}
          onClick={() => {
            setInCorso(true);
            void aggiorna().then((avviato) => {
              if (avviato) return;
              setNonSalvato(true);
              setInCorso(false);
            });
          }}
        >
          {t.aggiorna}
        </button>
        <button type="button" disabled={inCorso} onClick={() => setRimandato(true)}>
          {t.piuTardi}
        </button>
      </div>
    </div>
  );
}
