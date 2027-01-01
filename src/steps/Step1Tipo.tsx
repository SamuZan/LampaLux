import { PARAMETRI_SUPPORTO } from '../geometry/supporto/parametri.ts';
import testi from '../i18n/testi.ts';
import { useEsitoGeometria } from '../store/esitoGeometria.ts';
import { useApp } from '../store/progetto.ts';
import { TIPI_LAMPADA, type Progetto } from '../store/schema.ts';
import { Richiudibile } from '../ui/Richiudibile.tsx';
import { SceltaOpzioni } from '../ui/SceltaOpzioni.tsx';
import { AvvisiGeometria } from './AvvisiGeometria.tsx';
import { conTipo } from './base/baseProgetto.ts';
import { contestoBase, ID_STABILITA, PARTI_BASE } from './base/contestoBase.ts';
import { SezioneBase } from './base/SezioneBase.tsx';
import { IllustrazioneTipo } from './IllustrazioneTipo.tsx';
import { IntestazioneStep } from './IntestazioneStep.tsx';
import { riassuntoCavo, riassuntoStelo } from './riassunti.ts';
import { SceltaStampanteGruppo } from './SceltaStampante.tsx';
import { MISURE_LAMPADA } from './misure.ts';
import { PannelloStabilita } from './PannelloStabilita.tsx';
import { SezioneTexture } from './SezioneTexture.tsx';
import { SliderParametri, SliderParametro } from './SliderParametro.tsx';

type Lampada = Progetto['lampada'];

/** Step 1: tipo di lampada e, secondo il tipo, base, stelo o cavo. */
export function Step1Tipo() {
  const lampada = useApp((s) => s.progetto.lampada);
  const aggiorna = useApp((s) => s.aggiornaSezione);
  const t = testi.passoTipo;

  const cambia = (modifiche: Partial<Lampada>) => aggiorna('lampada', modifiche);
  const cambiaPiantana = (modifiche: Partial<Lampada['piantana']>) =>
    cambia({ piantana: { ...lampada.piantana, ...modifiche } });

  // Appeso al soffitto il paralume si regge dall'alto: l'attacco passa in cima (e viceversa).
  // Nello step 2 si può comunque cambiare.
  const cambiaTipo = (tipo: Lampada['tipo']) => {
    cambia(
      conTipo(lampada, tipo, (l) => contestoBase({ ...useApp.getState().progetto, lampada: l })),
    );
    const { attacco } = useApp.getState().progetto.paralume;
    const posizione = tipo === 'sospensione' ? 'alto' : 'basso';
    if (attacco.posizione !== posizione) {
      aggiorna('paralume', { attacco: { ...attacco, posizione } });
    }
  };

  const conBase = lampada.tipo !== 'sospensione';
  // Della base parlano i «Controlli di progetto»: qui restano gli avvisi delle altre parti.
  const altreFuoriDalPiatto = useEsitoGeometria((s) =>
    s.datiSupporto?.parti.some((p) => !p.entraNelPiatto && !PARTI_BASE.includes(p.tipo)),
  );

  return (
    <section className="step" aria-labelledby="titolo-step-tipo">
      <IntestazioneStep id="tipo" />
      <AvvisiGeometria
        parti={['supporto']}
        nascondi={[
          'base_alzata',
          'power_bank_non_entra',
          'sabbia_non_entra',
          ...(altreFuoriDalPiatto ? [] : (['non_entra_nel_piatto'] as const)),
        ]}
      />

      <SceltaOpzioni
        legenda={t.tipi.legenda}
        valore={lampada.tipo}
        onCambia={cambiaTipo}
        opzioni={TIPI_LAMPADA.map((tipo) => ({
          valore: tipo,
          etichetta: t.tipi[tipo].nome,
          descrizione: t.tipi[tipo].descrizione,
          illustrazione: <IllustrazioneTipo tipo={tipo} />,
        }))}
      />

      <SceltaStampanteGruppo />

      {conBase && <SezioneBase />}

      {conBase && <SezioneTexture />}

      {lampada.tipo === 'piantana' && (
        <Richiudibile
          livello={3}
          className="gruppo-parametri"
          titolo={t.stelo.titolo}
          riassunto={riassuntoStelo(lampada)}
          apertoIniziale
        >
          <SliderParametro
            definizione={MISURE_LAMPADA.altezzaStelo}
            valori={{ altezzaSteloMm: lampada.piantana.altezzaSteloMm }}
            onCambia={(_, altezzaSteloMm) => cambiaPiantana({ altezzaSteloMm })}
          />
          <SliderParametro
            definizione={MISURE_LAMPADA.diametroStelo}
            valori={{ diametroSteloMm: lampada.piantana.diametroSteloMm }}
            onCambia={(_, diametroSteloMm) => cambiaPiantana({ diametroSteloMm })}
          />
          <SceltaOpzioni
            legenda={t.stelo.tipo}
            valore={lampada.piantana.stelo}
            onCambia={(stelo) => cambiaPiantana({ stelo })}
            opzioni={(['segmenti_filetto', 'segmenti_baionetta', 'tubo_commerciale'] as const).map(
              (s) => ({ valore: s, etichetta: t.stelo.tipi[s] }),
            )}
          />
        </Richiudibile>
      )}

      {lampada.tipo === 'sospensione' && (
        <Richiudibile
          livello={3}
          className="gruppo-parametri"
          titolo={t.sospensione.titolo}
          riassunto={riassuntoCavo(lampada)}
          apertoIniziale
        >
          <SliderParametro
            definizione={MISURE_LAMPADA.lunghezzaCavo}
            valori={{ lunghezzaCavoMm: lampada.sospensione.lunghezzaCavoMm }}
            onCambia={(_, lunghezzaCavoMm) => cambia({ sospensione: { lunghezzaCavoMm } })}
          />
        </Richiudibile>
      )}

      {conBase && (
        <Richiudibile className="gruppo" titolo={t.costruzione}>
          <p className="nota">{t.costruzioneIntro}</p>
          <SliderParametri
            definizioni={PARAMETRI_SUPPORTO}
            valori={lampada.parametri}
            onCambia={(chiave, valore) =>
              cambia({ parametri: { ...lampada.parametri, [chiave]: valore } })
            }
          />
        </Richiudibile>
      )}

      <div id={ID_STABILITA}>
        <PannelloStabilita />
      </div>
    </section>
  );
}
