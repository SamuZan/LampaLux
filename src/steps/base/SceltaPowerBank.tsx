import { useId, useState } from 'react';
import { POWER_BANK } from '../../data/powerbank.ts';
import { righePowerBank } from '../../export/alimentazione.ts';
import { PARAMETRI_POWER_BANK } from '../../geometry/supporto/postoVano.ts';
import { formatta } from '../../i18n/formatta.ts';
import testi from '../../i18n/testi.ts';
import { lampadinaScelta } from '../../render/luceLampadina.ts';
import {
  alimentazioniLampadina,
  datiPowerBank,
  modelloPowerBank,
} from '../../store/alimentazione.ts';
import { useApp } from '../../store/progetto.ts';
import type { DatiPowerBank } from '../../store/schema.ts';
import { Interruttore } from '../../ui/Interruttore.tsx';
import { formattaNumero } from '../../ui/numeri.ts';
import { Richiudibile } from '../../ui/Richiudibile.tsx';
import { Slider } from '../../ui/Slider.tsx';
import { SourceLink } from '../../ui/SourceLink.tsx';
import { TestoConTermini } from '../../ui/TestoConTermini.tsx';
import { SliderParametri } from '../SliderParametro.tsx';
import { TestoRigaGuida } from '../TestoRigaGuida.tsx';

const t = testi.passoTipo.base.alimentazione.powerBank;

const PROPRIO = 'proprio';
/** Limiti degli slider: scelte di progetto, più larghi dei modelli in elenco. */
const MISURE = [
  { chiave: 'l', etichetta: t.lunghezza, min: 60, max: 220 },
  { chiave: 'w', etichetta: t.larghezza, min: 30, max: 110 },
  { chiave: 'h', etichetta: t.spessore, min: 5, max: 40 },
] as const;
/** Punto di partenza quando l'utente dice di conoscere la capacità in uscita. */
const CAPACITA_INIZIALE_MAH = 5000;

/** Modello o misure proprie, quanto dura e le misure da controllare (compito 14.4d). */
export function SceltaPowerBank({ powerBank }: { powerBank: DatiPowerBank }) {
  const id = useId();
  const aggiorna = useApp((s) => s.aggiornaSezione);
  const parametri = useApp((s) => s.progetto.lampada.parametri);
  const luce = useApp((s) => lampadinaScelta(s.progetto.lampadina));
  const modello = modelloPowerBank(powerBank);
  // Chi sceglie «Un altro» parte dalle misure del modello che c'era.
  const [proprio, setProprio] = useState(modello === null);
  const scelto = proprio ? null : modello;
  const { misureMm, massaG, energia } = powerBank;
  const cambia = (modifiche: Partial<DatiPowerBank>) =>
    aggiorna('lampada', {
      alimentazione: { tipo: 'power_bank', misureMm, massaG, energia, ...modifiche },
    });
  const mm = (v: number) => formattaNumero(v, v % 1 ? 1 : 0);
  const conLuce = luce !== null && alimentazioniLampadina(luce).includes('power_bank');

  return (
    <div className="base-power-bank">
      <label htmlFor={id}>{t.modello}</label>{' '}
      <select
        id={id}
        value={scelto?.id ?? PROPRIO}
        onChange={(e) => {
          const nuovo = POWER_BANK.find((p) => p.id === e.target.value);
          setProprio(!nuovo);
          if (nuovo) cambia(datiPowerBank(nuovo));
        }}
      >
        {POWER_BANK.map((p) => (
          <option key={p.id} value={p.id}>
            {`${p.brand} ${p.model}`}
          </option>
        ))}
        <option value={PROPRIO}>{t.proprio}</option>
      </select>
      {scelto ? (
        <p className="nota">
          {formatta(t.misure, {
            l: mm(misureMm.l),
            w: mm(misureMm.w),
            h: mm(misureMm.h),
            massa: formattaNumero(massaG, 0),
          })}
          {scelto.sourceIds.map((fonte) => (
            <span key={fonte}>
              {' '}
              <SourceLink id={fonte} />
            </span>
          ))}
        </p>
      ) : (
        <>
          <p className="nota">{t.aiutoProprio}</p>
          {MISURE.map(({ chiave, etichetta, min, max }) => (
            <Slider
              key={chiave}
              etichetta={etichetta}
              etichettaTesto={etichetta}
              valore={misureMm[chiave]}
              min={min}
              max={max}
              passo={0.1}
              unita="mm"
              onCambia={(v) => cambia({ misureMm: { ...misureMm, [chiave]: v } })}
            />
          ))}
          <Slider
            etichetta={t.peso}
            etichettaTesto={t.peso}
            valore={massaG}
            min={50}
            max={800}
            passo={1}
            unita="g"
            onCambia={(v) => cambia({ massaG: v })}
          />
          <Interruttore
            etichetta={t.conCapacita}
            aiuto={<TestoConTermini testo={t.aiutoCapacita} />}
            attivo={energia !== null}
            onCambia={(nota) => cambia({ energia: nota ? CAPACITA_INIZIALE_MAH : null })}
          />
          {energia !== null && (
            <Slider
              etichetta={t.capacita}
              etichettaTesto={t.capacita}
              valore={energia}
              min={500}
              max={30000}
              passo={10}
              unita="mAh"
              onCambia={(v) => cambia({ energia: v })}
            />
          )}
        </>
      )}
      {righePowerBank(conLuce ? luce : null, { ...powerBank, modello: scelto }).map((riga) => (
        <p key={riga.testo} className="nota">
          <TestoRigaGuida riga={riga} />
        </p>
      ))}
      {!conLuce && <p className="nota">{t.senzaLuce}</p>}
      <Richiudibile className="gruppo" titolo={t.daMisurare}>
        <p className="nota">{t.introMisurare}</p>
        <SliderParametri
          definizioni={PARAMETRI_POWER_BANK}
          valori={parametri}
          onCambia={(chiave, valore) =>
            aggiorna('lampada', { parametri: { ...parametri, [chiave]: valore } })
          }
        />
      </Richiudibile>
    </div>
  );
}
