import type { Lampadina } from '../data/schemaLampadina.ts';
import { passaggioStriscia } from '../geometry/passaggioStriscia.ts';
import { formatta } from '../i18n/formatta.ts';
import testi from '../i18n/testi.ts';
import { alimentazioneInUso, alimentazioniLampadina } from '../store/alimentazione.ts';
import { ID_STEP, useApp } from '../store/progetto.ts';
import { formattaNumero } from '../ui/numeri.ts';
import { Warning } from '../ui/Warning.tsx';

const t = testi.passoLampadina.alimentazione.passaggio;

/** Con il power bank la striscia sale dal vano: ci vogliono la colonna e un foro abbastanza largo. */
export function AvvisoPassaggio({ lampadina }: { lampadina: Lampadina }) {
  const lampada = useApp((s) => s.progetto.lampada);
  const paralume = useApp((s) => s.progetto.paralume);
  const aggiorna = useApp((s) => s.aggiornaSezione);
  const vaiAStep = useApp((s) => s.vaiAStep);
  const { base, sizeMm } = lampadina;
  if (
    base !== 'LED_STRIP' ||
    !sizeMm ||
    alimentazioneInUso(lampada) !== 'power_bank' ||
    !alimentazioniLampadina(lampadina).includes('power_bank')
  )
    return null;
  const { colonna, passa, foroMm, servonoMm, correzione } = passaggioStriscia(
    lampada,
    paralume,
    sizeMm,
  );
  if (colonna && passa) return null;
  const allarga = () => {
    if (!correzione) return;
    aggiorna('lampada', { parametri: correzione.lampada });
    aggiorna('paralume', {
      attacco: { ...paralume.attacco, passacavo: true, parametri: correzione.paralume },
    });
  };
  const servono = formattaNumero(servonoMm, 1);
  return (
    <Warning livello="attenzione" titolo={t.titolo}>
      {!colonna ? (
        <p>{t.attacco}</p>
      ) : (
        <p>
          {foroMm > 0
            ? formatta(t.stretto, { foro: formattaNumero(foroMm, 1), servono })
            : formatta(t.chiuso, { servono })}
          {!correzione && ` ${t.nonPassa}`}
        </p>
      )}
      <div className="lampadina-uscite">
        {!colonna ? (
          <button type="button" onClick={() => vaiAStep(ID_STEP.indexOf('forma'))}>
            {t.vaiForma}
          </button>
        ) : (
          correzione && (
            <button type="button" onClick={allarga}>
              {t.allarga}
            </button>
          )
        )}
      </div>
    </Warning>
  );
}
