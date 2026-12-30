import { scelteMancanti } from '../app/scelteMancanti.ts';
import testi from '../i18n/testi.ts';
import { ID_STEP, useApp } from '../store/progetto.ts';
import { Warning } from '../ui/Warning.tsx';

const t = testi.passoSimulazione.scelteMancanti;

/** In cima allo step 6: senza queste scelte i risultati sono vuoti o non valgono. */
export function AvvisoScelteMancanti() {
  const progetto = useApp((s) => s.progetto);
  const vaiAStep = useApp((s) => s.vaiAStep);
  const mancanti = scelteMancanti(progetto);
  if (mancanti.length === 0) return null;
  return (
    <Warning livello="attenzione" titolo={t.titolo}>
      <p>{t.testo}</p>
      <div className="base-azioni">
        {mancanti.map((id) => (
          <button key={id} type="button" onClick={() => vaiAStep(ID_STEP.indexOf(id))}>
            {id === 'lampadina' ? t.lampadina : t.materiale}
          </button>
        ))}
      </div>
    </Warning>
  );
}
