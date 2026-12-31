import { useId, useState } from 'react';
import testi from '../i18n/testi.ts';

const t = testi.anteprima.nota;

/**
 * Nota d'aiuto sotto l'anteprima 3D (compito 7.0a, da R5): si apre e si chiude con un pulsante
 * (`aria-expanded`). Parte chiusa: aperta coprirebbe la scena e le quote del disegno.
 */
export function NotaAnteprima({ testo }: { testo: string }) {
  const [aperta, setAperta] = useState(false);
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
