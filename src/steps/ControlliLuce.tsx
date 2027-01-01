import type { Lampadina } from '../data/schemaLampadina.ts';
import testi from '../i18n/testi.ts';
import { formatta } from '../i18n/formatta.ts';
import { useApp } from '../store/progetto.ts';
import {
  applicaPreset,
  cctEffettiva,
  frazioneDaColore,
  lumenStimati,
  presetDisponibili,
  regolazioni,
  scegliCct,
  scegliColore,
  SOGLIA_AVVISO_COLORE,
  type StatoLuce,
} from '../store/luce.ts';
import { PRESET_LUCE } from '../store/schema.ts';
import { ColorWheel } from '../ui/ColorWheel.tsx';
import { Interruttore } from '../ui/Interruttore.tsx';
import { formattaNumero } from '../ui/numeri.ts';
import { Slider } from '../ui/Slider.tsx';
import { SourceLink } from '../ui/SourceLink.tsx';
import { TestoConTermini } from '../ui/TestoConTermini.tsx';
import { Warning } from '../ui/Warning.tsx';

const t = testi.passoLampadina.luce;

/** Controlli della luce secondo il campo `control` della lampadina (logica in store/luce.ts). */
export function ControlliLuce({ lampadina: l }: { lampadina: Lampadina }) {
  const stato = useApp((s) => s.progetto.lampadina);
  const aggiorna = useApp((s) => s.aggiornaSezione);
  const r = regolazioni(l.control);

  // Una regolazione a mano non corrisponde più al predefinito scelto.
  const cambia = (modifiche: Partial<StatoLuce>) =>
    aggiorna('lampadina', { ...modifiche, preset: null });

  const cct = cctEffettiva(l, stato);
  const lumen = formattaNumero(lumenStimati(l, stato), 0);
  const frazioneColore = frazioneDaColore(l, stato);
  const disattivo = !stato.acceso;

  return (
    <div className="controlli-luce">
      <Interruttore
        etichetta={t.acceso}
        attivo={stato.acceso}
        onCambia={(acceso) => cambia({ acceso })}
      />

      {l.control === 'fixed' && (
        <p className="nota">
          <TestoConTermini testo={t.fissa} />
        </p>
      )}

      {presetDisponibili(l) && (
        <fieldset className="preset-luce">
          <legend>{t.preset.titolo}</legend>
          <p className="nota">{t.preset.aiuto}</p>
          <div className="preset-luce-pulsanti">
            {PRESET_LUCE.map((preset) => (
              <button
                key={preset}
                type="button"
                className="pulsante-secondario"
                aria-pressed={stato.preset === preset}
                onClick={() => aggiorna('lampadina', applicaPreset(l, preset))}
              >
                {t.preset[preset]}
              </button>
            ))}
          </div>
        </fieldset>
      )}

      {/* Per le lampadine a colori la luminosità è lo slider della ruota. */}
      {r.intensita && !r.colore && (
        <Slider
          etichetta={t.intensita}
          etichettaTesto={t.intensita}
          aiuto={t.aiutoIntensita}
          valore={Math.round(stato.intensita * 100)}
          min={0}
          max={100}
          passo={1}
          unita="%"
          disabilitato={disattivo}
          onCambia={(valore) => cambia({ intensita: valore / 100 })}
        />
      )}

      {l.control === 'dim_to_warm' && l.cctRangeK && (
        <p className="nota">
          <TestoConTermini testo={formatta(t.dimToWarm, { min: l.cctRangeK[0] })} />
        </p>
      )}

      {r.colore && (
        <div className="controllo-colore">
          <p className="etichetta-controllo">{t.colore}</p>
          <ColorWheel
            etichetta={t.colore}
            colore={{ ...stato.colore, v: stato.intensita }}
            disabilitato={disattivo}
            onCambia={({ h, s: saturazione, v }) => cambia(scegliColore(stato, h, saturazione, v))}
          />
        </div>
      )}

      {r.bianco && (
        <Slider
          etichetta={t.bianco}
          etichettaTesto={t.bianco}
          aiuto={t.aiutoBianco}
          valore={Math.round(stato.bianco * 100)}
          min={0}
          max={100}
          passo={1}
          unita="%"
          disabilitato={disattivo}
          onCambia={(valore) => cambia({ bianco: valore / 100 })}
        />
      )}

      {r.cct && l.cctRangeK && cct !== null && (
        <Slider
          etichetta={t.cctTesto}
          etichettaTesto={t.cctTesto}
          aiuto={
            <TestoConTermini
              testo={formatta(t.aiutoCct, { min: l.cctRangeK[0], max: l.cctRangeK[1] })}
            />
          }
          valore={cct}
          min={l.cctRangeK[0]}
          max={l.cctRangeK[1]}
          passo={100}
          unita="K"
          disabilitato={disattivo}
          onCambia={(cctK) => cambia(scegliCct(stato, r, cctK))}
        />
      )}

      {r.colore && stato.acceso && frazioneColore < SOGLIA_AVVISO_COLORE && (
        <Warning livello="attenzione" titolo={t.avvisoColore.titolo}>
          <TestoConTermini
            testo={formatta(t.avvisoColore.testo, {
              percento: formattaNumero(frazioneColore * 100, 0),
            })}
          />{' '}
          <SourceLink id="w3c-wcag22-luminanza-relativa" />
        </Warning>
      )}

      <p className="risultato-luce" aria-live="polite">
        {!stato.acceso
          ? t.spenta
          : cct === null || (r.colore && frazioneColore < 1)
            ? formatta(t.risultato, { lumen })
            : formatta(t.risultatoCct, { lumen, cct: formattaNumero(cct, 0) })}
      </p>
    </div>
  );
}
