import type { Lampadina } from '../data/schemaLampadina.ts';
import testi from '../i18n/testi.ts';
import { alimentazioneInUso, alimentazioniLampadina } from '../store/alimentazione.ts';
import { useApp } from '../store/progetto.ts';
import { Warning } from '../ui/Warning.tsx';

const t = testi.passoLampadina.alimentazione;
const cambia = testi.passoTipo.base.controlli.cambiaAlimentazione;

export interface AvvisoAlimentazioneProps {
  lampadina: Lampadina;
  /** Mostra nell'elenco le sole ricaricabili, oppure tutte. */
  onMostra: (soloRicaricabili: boolean) => void;
}

/**
 * La lampadina scelta non funziona con l'alimentazione della lampada (regola `luce`): due uscite,
 * cambiare lampadina o alimentazione. Niente si cambia da solo.
 */
export function AvvisoAlimentazione({ lampadina, onMostra }: AvvisoAlimentazioneProps) {
  const lampada = useApp((s) => s.progetto.lampada);
  const aggiorna = useApp((s) => s.aggiornaSezione);
  const adatte = alimentazioniLampadina(lampadina);
  if (adatte.includes(alimentazioneInUso(lampada))) return null;
  const adatta = adatte.find((a) => a !== 'power_bank');
  const servonoRicaricabili = lampadina.ricaricabile === null;
  return (
    <Warning livello="attenzione" titolo={t.titolo}>
      <p>{servonoRicaricabili ? t.nonRicaricabile : t.soloBatteria}</p>
      <div className="lampadina-uscite">
        <button type="button" onClick={() => onMostra(servonoRicaricabili)}>
          {servonoRicaricabili ? t.mostraRicaricabili : t.mostraTutte}
        </button>
        {/* La sospensione pende dal suo cavo: lì la scelta «a batteria» non c'è. */}
        {adatta && lampada.tipo !== 'sospensione' && (
          <button
            type="button"
            onClick={() => aggiorna('lampada', { alimentazione: { tipo: adatta } })}
          >
            {cambia[adatta]}
          </button>
        )}
      </div>
    </Warning>
  );
}
