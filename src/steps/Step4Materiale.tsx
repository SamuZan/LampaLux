import { CalibrazioneMateriale } from './CalibrazioneMateriale.tsx';
import { ControlloTermico } from './ControlloTermico.tsx';
import { FilamentoDiffusore } from './FilamentoDiffusore.tsx';
import { Step4Filamento } from './Step4Filamento.tsx';
import { ZoneColore } from './ZoneColore.tsx';
import './Step4Materiale.css';

/** Step 4: scelta del filamento (4.3), più colori (7.1b), filamento del diffusore (9.2c), controllo termico e calibrazione (4.4). */
export function Step4Materiale() {
  return (
    <Step4Filamento>
      <ZoneColore />
      <FilamentoDiffusore />
      <ControlloTermico />
      <CalibrazioneMateriale />
    </Step4Filamento>
  );
}
