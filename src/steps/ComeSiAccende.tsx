import type { Lampadina } from '../data/schemaLampadina.ts';
import { righeAccensione } from '../export/alimentazione.ts';
import { formatta } from '../i18n/formatta.ts';
import testi from '../i18n/testi.ts';
import { alimentazioneInUso, lumenABatteriaIgnoti } from '../store/alimentazione.ts';
import { useApp } from '../store/progetto.ts';
import { formattaNumero } from '../ui/numeri.ts';
import { TestoConTermini } from '../ui/TestoConTermini.tsx';
import { TestoRigaGuida } from './TestoRigaGuida.tsx';

const t = testi.passoLampadina.alimentazione;

/** «Come si accende» e, a batteria, autonomia e lumen usati: solo ciò che la scheda dichiara. */
export function ComeSiAccende({ lampadina }: { lampadina: Lampadina }) {
  const lampada = useApp((s) => s.progetto.lampada);
  const r = lampadina.ricaricabile;
  const righe = righeAccensione(lampadina, lampada);
  if (righe.length === 0) return null;
  const aBatteria = r !== null && alimentazioneInUso(lampada) === 'lampadina_ricaricabile';
  return (
    <>
      <p className="nota">
        <strong>{testi.esportazioneAlimentazione.sezioneAccensione}:</strong>{' '}
        {righe.map((riga) => (
          <span key={riga.testo}>
            <TestoRigaGuida riga={riga} />{' '}
          </span>
        ))}
      </p>
      {aBatteria && r.lumenABatteria !== null && (
        <p className="nota">
          <TestoRigaGuida
            riga={{
              testo: formatta(t.lumenABatteria, { lumen: formattaNumero(r.lumenABatteria, 0) }),
              rientro: 0,
              sourceIds: r.sourceIds,
            }}
          />
        </p>
      )}
      {lumenABatteriaIgnoti(lampadina, lampada) && (
        <p className="nota">
          <TestoConTermini testo={t.lumenIgnoti} />
        </p>
      )}
    </>
  );
}
