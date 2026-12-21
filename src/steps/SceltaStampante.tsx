import { useId } from 'react';
import { multimaterialeDopoCambioStampante } from '../data/multimateriale.ts';
import {
  STAMPANTE_PERSONALIZZATA,
  STAMPANTI,
  stampantePerId,
  UGELLO_SE_NON_DICHIARATO_MM,
  type SceltaStampante,
} from '../data/stampante.ts';
import testi from '../i18n/testi.ts';
import { formatta } from '../i18n/formatta.ts';
import { useApp } from '../store/progetto.ts';
import { Richiudibile } from '../ui/Richiudibile.tsx';
import { formattaNumero } from '../ui/numeri.ts';
import { Slider } from '../ui/Slider.tsx';
import { SourceLink } from '../ui/SourceLink.tsx';

const t = testi.passoTipo.stampante;

/** Marche nell'ordine dell'elenco, ognuna con le sue stampanti (per i gruppi della tendina). */
const PER_MARCA = [...new Set(STAMPANTI.map((s) => s.marca))].map((marca) => ({
  marca,
  stampanti: STAMPANTI.filter((s) => s.marca === marca),
}));

const mm = (n: number) => formattaNumero(n, 0);

/** «Bambu Lab A1», ma «Original Prusa MK4S» invece di «Prusa Research Original Prusa MK4S». */
const nomeStampante = (s: { marca: string; modello: string }) =>
  s.modello.includes(s.marca.split(' ')[0] ?? s.marca) ? s.modello : `${s.marca} ${s.modello}`;

/**
 * Scelta della stampante: il volume di stampa decide se i pezzi entrano o vanno divisi, l'ugello
 * lo spessore minimo delle pareti. «Altra stampante» permette di scrivere le misure a mano.
 */
export function SceltaStampanteGruppo() {
  const esportazione = useApp((s) => s.progetto.export);
  const scelta = esportazione.stampante;
  const aggiorna = useApp((s) => s.aggiornaSezione);
  const id = useId();
  const cambia = (modifiche: Partial<SceltaStampante>) =>
    aggiorna('export', { stampante: { ...scelta, ...modifiche } });
  /** Il sistema multimateriale scelto deve funzionare con la nuova stampante (multimateriale.ts). */
  const cambiaStampante = (nuova: string) =>
    aggiorna('export', {
      stampante: { ...scelta, id: nuova },
      ...multimaterialeDopoCambioStampante(nuova, {
        sistemaMultimateriale: esportazione.sistemaMultimateriale,
        slicer: esportazione.slicer,
      }),
    });
  const cambiaVolume = (asse: 'x' | 'y' | 'z', valore: number) =>
    cambia({
      personalizzata: {
        ...scelta.personalizzata,
        volumeMm: { ...scelta.personalizzata.volumeMm, [asse]: valore },
      },
    });

  const stampante = stampantePerId(scelta.id);
  const personalizzata = scelta.id === STAMPANTE_PERSONALIZZATA;

  return (
    <Richiudibile livello={3} className="gruppo-parametri" titolo={t.titolo}>
      <p className="nota">{t.introduzione}</p>
      <div className="campo-stampante">
        <label htmlFor={id}>{t.etichetta}</label>
        <select id={id} value={scelta.id} onChange={(e) => cambiaStampante(e.target.value)}>
          {PER_MARCA.map(({ marca, stampanti }) => (
            <optgroup key={marca} label={marca}>
              {stampanti.map((s) => (
                <option key={s.id} value={s.id}>
                  {nomeStampante(s)}
                </option>
              ))}
            </optgroup>
          ))}
          <option value={STAMPANTE_PERSONALIZZATA}>{t.personalizzata}</option>
        </select>
      </div>

      {stampante && (
        <p className="scheda-stampante">
          {formatta(t.volume, {
            x: mm(stampante.volumeMm.x),
            y: mm(stampante.volumeMm.y),
            z: mm(stampante.volumeMm.z),
          })}{' '}
          {stampante.ugelloMm === null
            ? formatta(t.ugelloNonDichiarato, {
                ugello: formattaNumero(UGELLO_SE_NON_DICHIARATO_MM, 1),
              })
            : formatta(t.ugello, { ugello: formattaNumero(stampante.ugelloMm, 1) })}{' '}
          {stampante.sourceIds.map((fonte) => (
            <SourceLink key={fonte} id={fonte} />
          ))}
        </p>
      )}

      {personalizzata && (
        <>
          <p className="nota">{t.personalizzataNota}</p>
          {(['x', 'y', 'z'] as const).map((asse) => (
            <Slider
              key={asse}
              etichetta={t.assi[asse]}
              etichettaTesto={t.assi[asse]}
              aiuto={t.aiutoAsse}
              valore={scelta.personalizzata.volumeMm[asse]}
              min={80}
              max={1000}
              passo={1}
              unita="mm"
              onCambia={(valore) => cambiaVolume(asse, valore)}
            />
          ))}
          <Slider
            etichetta={t.assi.ugello}
            etichettaTesto={t.assi.ugello}
            aiuto={t.aiutoUgello}
            valore={scelta.personalizzata.ugelloMm}
            min={0.2}
            max={1.2}
            passo={0.05}
            unita="mm"
            onCambia={(ugelloMm) =>
              cambia({ personalizzata: { ...scelta.personalizzata, ugelloMm } })
            }
          />
        </>
      )}
    </Richiudibile>
  );
}
