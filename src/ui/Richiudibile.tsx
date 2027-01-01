import { createElement, useId, useState, type ReactNode, type TransitionEvent } from 'react';

export interface RichiudibileProps {
  /** Testo del pulsante, sempre visibile. */
  titolo: ReactNode;
  children: ReactNode;
  /** Il valore della sezione in poche parole, accanto al titolo: si legge anche da chiusa. */
  riassunto?: ReactNode;
  className?: string;
  /**
   * Con un livello il titolo è un'intestazione (h3 / h4) con il pulsante dentro: si usa per le
   * sezioni degli step, così chi naviga per titoli le trova ancora.
   */
  livello?: 3 | 4;
  /** Aperto alla prima visualizzazione (predefinito: chiuso). */
  apertoIniziale?: boolean;
  /** Per controllarlo da fuori: stato e funzione chiamata a ogni apertura o chiusura. */
  aperto?: boolean;
  onCambia?: (aperto: boolean) => void;
}

/** Con «riduci movimento» le transizioni sono spente (app.css): nessuna fine da aspettare. */
const senzaAnimazioni = () =>
  typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/**
 * Pannello apri/chiudi con il modello «disclosure» delle WAI-ARIA Authoring Practices: un
 * pulsante con `aria-expanded` e `aria-controls`. Si apre e si chiude con un'animazione breve
 * dell'altezza (ui.css), che sparisce con `prefers-reduced-motion`. Da chiuso il contenuto è
 * `visibility: hidden`: non si raggiunge con Tab e i lettori di schermo non lo leggono.
 *
 * Il contenuto viene creato solo alla prima apertura (utile per testi lunghi, come le licenze,
 * che altrimenti appesantirebbero la pagina su smartphone) e poi resta, così anche la chiusura
 * si anima.
 *
 * Esempi:
 *   <Richiudibile titolo="Testo della licenza"><pre>{testo}</pre></Richiudibile>
 *   <Richiudibile livello={3} titolo="Misure" apertoIniziale>…</Richiudibile>
 */
export function Richiudibile({
  titolo,
  children,
  riassunto,
  className,
  livello,
  apertoIniziale = false,
  aperto: apertoEsterno,
  onCambia,
}: RichiudibileProps) {
  const id = useId();
  const [apertoInterno, setApertoInterno] = useState(apertoIniziale);
  const aperto = apertoEsterno ?? apertoInterno;
  const [montato, setMontato] = useState(aperto);
  // Durante l'animazione il contenuto è tagliato (overflow: hidden); a pannello fermo e aperto
  // no, altrimenti si taglierebbero i bordi di focus e i menu che escono dal pannello. Il pannello
  // torna «fermo» alla fine della transizione dell'altezza, o subito se non ci sono animazioni.
  const [fermo, setFermo] = useState(true);
  const [apertoPrima, setApertoPrima] = useState(aperto);

  if (aperto !== apertoPrima) {
    setApertoPrima(aperto);
    setFermo(senzaAnimazioni());
    if (aperto) setMontato(true);
  }

  const fineTransizione = (evento: TransitionEvent<HTMLDivElement>) => {
    if (evento.target === evento.currentTarget && evento.propertyName === 'grid-template-rows') {
      setFermo(true);
    }
  };

  const cambia = () => {
    if (apertoEsterno === undefined) setApertoInterno(!aperto);
    onCambia?.(!aperto);
  };

  const pulsante = (
    <button
      type="button"
      className="richiudibile-pulsante"
      aria-expanded={aperto}
      aria-controls={id}
      onClick={cambia}
      // Il titolo resta su una riga: se non ci sta finisce con «…» (ui.css) e si legge intero qui.
      title={typeof titolo === 'string' ? titolo : undefined}
    >
      <span className="richiudibile-testo">{titolo}</span>
      {riassunto && (
        <>
          {/* Per i lettori di schermo: «Misure: ⌀ 150 × 200 mm», non due parole attaccate. */}
          <span className="solo-lettori">: </span>
          <span className="richiudibile-riassunto">{riassunto}</span>
        </>
      )}
    </button>
  );

  const classi = [
    'richiudibile',
    aperto && 'richiudibile--aperto',
    fermo && 'richiudibile--fermo',
    className,
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <div className={classi}>
      {livello
        ? createElement(`h${livello}`, { className: 'richiudibile-titolo' }, pulsante)
        : pulsante}
      <div className="richiudibile-corpo" id={id} onTransitionEnd={fineTransizione}>
        <div className="richiudibile-contenuto">{montato && children}</div>
      </div>
    </div>
  );
}
