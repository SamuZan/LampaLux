import { useId, useState } from 'react';
import testi from '../i18n/testi.ts';

const t = testi.anteprima.nota;

/** Schermo stretto (stesso limite di app.css): lì la nota coprirebbe gran parte della scena. */
const schermoStretto = () =>
  typeof window !== 'undefined' && window.matchMedia('(max-width: 720px)').matches;

/**
 * Nota d'aiuto sotto l'anteprima 3D (compito 7.0a, da R5): si chiude e si riapre con un pulsante
 * (`aria-expanded`). Su smartphone parte chiusa, perché copriva quasi tutta la scena; sugli schermi
 * larghi parte aperta.
 */
export function NotaAnteprima({ testo }: { testo: string }) {
  const [aperta, setAperta] = useState(() => !schermoStretto());
  const id = useId();
  return (
    <div className={`anteprima-nota${aperta ? '' : ' anteprima-nota--chiusa'}`}>
      <button
        type="button"
        className="anteprima-nota__pulsante"
        aria-expanded={aperta}
        aria-controls={id}
        onClick={() => setAperta((a) => !a)}
      >
        {aperta ? t.chiudi : t.apri}
      </button>
      <p id={id} hidden={!aperta}>
        {testo}
      </p>
    </div>
  );
}
