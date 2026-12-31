import { forwardRef } from 'react';
import testi from '../i18n/testi.ts';
import { formatta } from '../i18n/formatta.ts';
import { impostaLampadaAccesa } from '../store/azioniSimulazione.ts';
import { useApp } from '../store/progetto.ts';
import type { Progetto } from '../store/schema.ts';
import { PulsanteGira } from '../ui/PulsanteGira.tsx';
import { formattaNumero } from '../ui/numeri.ts';
import { lampadinaScelta } from './luceLampadina.ts';
import { inDisegno, puoIlluminare } from './vistaDisegno.ts';

type Paralume = Progetto['paralume'];
const t = testi.anteprima.disegno;

/** «Accendi la lampada» / «Torna al disegno» e la rotazione, sopra l'anteprima della lampada. */
export function ComandiDisegno({
  gira,
  onGira,
}: {
  gira: boolean;
  onGira: (gira: boolean) => void;
}) {
  const illuminata = useApp((s) => puoIlluminare(s) && !inDisegno(s, 'lampada'));
  const conLampadina = useApp((s) => lampadinaScelta(s.progetto.lampadina) !== null);
  const interruttore = useApp((s) => s.progetto.lampadina.acceso);
  const impostaVistaDisegno = useApp((s) => s.impostaVistaDisegno);

  const cambia = () => {
    impostaVistaDisegno(illuminata);
    if (!illuminata && !interruttore) impostaLampadaAccesa(true);
  };

  return (
    <>
      {!conLampadina && <p className="anteprima-motivo">{t.senzaLampadina}</p>}
      <button
        type="button"
        className={`anteprima-pianta${illuminata ? '' : ' anteprima-accendi'}`}
        disabled={!conLampadina}
        onClick={cambia}
      >
        {illuminata ? t.spegni : t.accendi}
      </button>
      <PulsanteGira gira={gira} onGira={onGira} />
    </>
  );
}

/**
 * Quote sopra il disegno a linee. Qui ci sono solo i numeri; linee e posizioni le scrive
 * DisegnoLinee a ogni fotogramma, perché seguono la camera.
 */
export const QuoteDisegno = forwardRef<
  SVGSVGElement,
  { paralume: Pick<Paralume, 'altezzaMm' | 'diametroMm'> }
>(function QuoteDisegno({ paralume }, ref) {
  const mm = (valore: number) => formattaNumero(valore, 0);
  return (
    <svg ref={ref} className="disegno-quote" aria-hidden="true">
      <path data-quota="asse" className="disegno-asse" />
      <path data-quota="linee" className="disegno-linee" />
      <text data-quota="altezza" dominantBaseline="middle">
        {formatta(t.altezza, { mm: mm(paralume.altezzaMm) })}
      </text>
      <text data-quota="diametro" textAnchor="middle">
        {formatta(t.diametro, { mm: mm(paralume.diametroMm) })}
      </text>
      <text data-quota="totale" textAnchor="end" dominantBaseline="middle" />
    </svg>
  );
});
