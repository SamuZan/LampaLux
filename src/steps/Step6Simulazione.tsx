import { useState } from 'react';
import {
  LIVELLO_LUCE_PREDEFINITO,
  livelloLucePerId,
  type AttivitaLuce,
} from '../data/livelliLuce.ts';
import { useApp } from '../store/progetto.ts';
import { AvvisoScelteMancanti } from './AvvisoScelteMancanti.tsx';
import { ControlliGiorno } from './ControlliGiorno.tsx';
import { IntestazioneStep } from './IntestazioneStep.tsx';
import { AvvisiGiorno, PannelloGiorno } from './PannelloGiorno.tsx';
import { PannelloCircadiano } from './PannelloCircadiano.tsx';
import { PannelloLuceStanza } from './PannelloLuceStanza.tsx';
import { PannelloRisultati } from './PannelloRisultati.tsx';
import { useLuceParalume } from './useLuceParalume.ts';

/**
 * Step 6: controlli giorno/notte (6.2), pannello «Luce nella stanza» (5.3d, 7.0a), parte «Giorno» (6.3), indicatore circadiano (8.4) e pannello dei risultati (4.5). La luce del paralume si chiede
 * una volta sola al worker (vince l'ultima richiesta) e va a entrambi i pannelli che la usano.
 */
export function Step6Simulazione() {
  const modalita = useApp((s) => s.progetto.simulazione.modalita);
  // Livello indicativo scelto in «Luce nella stanza», usato anche dalla parte «Giorno» (non salvato).
  const [attivita, setAttivita] = useState<AttivitaLuce>(LIVELLO_LUCE_PREDEFINITO);
  const livello = livelloLucePerId(attivita);
  const luceParalume = useLuceParalume();
  return (
    <section className="step" aria-labelledby="titolo-step-simulazione">
      <IntestazioneStep id="simulazione" />
      <AvvisoScelteMancanti />
      <ControlliGiorno />
      {modalita === 'giorno' && <AvvisiGiorno />}
      <PannelloLuceStanza livello={livello} onCambiaLivello={setAttivita} />
      {modalita === 'giorno' && <PannelloGiorno livello={livello} />}
      <PannelloCircadiano luce={luceParalume.luce} />
      <PannelloRisultati luceParalume={luceParalume} />
    </section>
  );
}
