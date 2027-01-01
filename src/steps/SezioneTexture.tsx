import { useRef } from 'react';
import { consiglioStrato } from '../export/3mf/guida.ts';
import { BORDO_ZOCCOLO_MM } from '../geometry/supporto/parametri.ts';
import { MARGINE_LISCIO_MM } from '../geometry/texture/rilievo.ts';
import { formatta } from '../i18n/formatta.ts';
import testi from '../i18n/testi.ts';
import { useEsitoGeometria } from '../store/esitoGeometria.ts';
import { useApp } from '../store/progetto.ts';
import { formattaNumero } from '../ui/numeri.ts';
import { Richiudibile } from '../ui/Richiudibile.tsx';
import { TestoConTermini } from '../ui/TestoConTermini.tsx';
import { fiancoSenzaRilievo } from './base/baseProgetto.ts';
import { MISURE_LAMPADA } from './misure.ts';
import { NotaStampa } from './NotaStampa.tsx';
import { riassuntoTexture } from './riassunti.ts';
import { SceltaTexture } from './SceltaTexture.tsx';
import { SliderParametro } from './SliderParametro.tsx';
import { cambiaTexture } from './textureProgetto.ts';
import { misureConsigliate } from './vociTexture.ts';

const t = testi.passoTipo.texture;

/** Sotto questa altezza del fianco si avvisa che il disegno quasi non si vede. */
const ALTEZZA_BASSA_MM = 15;

function cambiaBase(altezzaMm: number) {
  const { progetto, aggiornaSezione } = useApp.getState();
  aggiornaSezione('lampada', { base: { ...progetto.lampada.base, altezzaMm } });
}

/**
 * Step 1, texture a rilievo sul fianco della base o dello zoccolo (compito 13.3): la scelta comune
 * (SceltaTexture.tsx) più profondità, misure e aiuti della base. La geometria la applica il worker
 * (src/geometry/texture/); la sezione non si mostra con la sospensione, che non ha base.
 */
export function SezioneTexture() {
  const lampada = useApp((s) => s.progetto.lampada);
  const altezzaStratoMm = useApp((s) => s.progetto.materiale.stampa.altezzaStratoMm);
  const dati = useEsitoGeometria((s) => s.datiSupporto);
  const titoloScelta = useRef<HTMLParagraphElement>(null);

  const { texture } = lampada.base;
  const zoccolo = lampada.tipo === 'terra';
  // Lo zoccolo può essere più alto del valore scelto, se il cavo non ci passa: vale quello vero.
  const altezzaMm =
    zoccolo && dati ? dati.quotaParalumeMm + BORDO_ZOCCOLO_MM : lampada.base.altezzaMm;
  const disegnata = lampada.base.modo === 'personalizzata';
  const senzaRilievo = fiancoSenzaRilievo(lampada);
  const strato = consiglioStrato(texture.profonditaMm, altezzaStratoMm);
  const altezzaConsigliata = MISURE_LAMPADA.altezzaBase.predefinito;

  return (
    <Richiudibile
      livello={3}
      className="gruppo-parametri"
      titolo={zoccolo ? t.titoloZoccolo : t.titolo}
      riassunto={riassuntoTexture(lampada)}
    >
      <p className="nota">
        <TestoConTermini testo={t.introduzione} />
      </p>
      <SceltaTexture
        texture={texture}
        applica={cambiaTexture}
        rifTitolo={titoloScelta}
        misura={
          dati?.texture && (
            <p className="nota">
              {formatta(t.misura, {
                larghezza: formattaNumero(dati.texture.larghezzaMm, 1),
                altezza: formattaNumero(dati.texture.altezzaMm, 1),
                n: dati.texture.ripetizioni,
              })}{' '}
              {/* Con il fianco disegnato la fascia non è un numero solo: lo dicono le note qui sotto. */}
              {!disegnata &&
                formatta(t.fascia, {
                  fascia: formattaNumero(Math.max(0, altezzaMm - 2 * MARGINE_LISCIO_MM), 0),
                })}
            </p>
          )
        }
      >
        {altezzaMm < ALTEZZA_BASSA_MM && (
          <div className="texture-bassa">
            <p>
              {formatta(zoccolo ? t.zoccoloBasso : t.baseBassa, {
                altezza: formattaNumero(altezzaMm, 0),
              })}
            </p>
            <button
              type="button"
              onClick={() => {
                cambiaBase(altezzaConsigliata);
                // La nota sparisce con il pulsante: il focus non deve perdersi.
                titoloScelta.current?.focus();
              }}
            >
              {formatta(t.alza, { altezza: altezzaConsigliata })}
            </button>
          </div>
        )}
        <SliderParametro
          definizione={{
            ...MISURE_LAMPADA.profonditaTexture,
            predefinito: misureConsigliate(texture.sorgente).profonditaMm,
          }}
          valori={{ profonditaTextureMm: texture.profonditaMm }}
          onCambia={(_, profonditaMm) => cambiaTexture({ profonditaMm })}
        />
      </SceltaTexture>
      {texture.sorgente.tipo !== 'nessuna' && (
        <>
          {senzaRilievo.ripiani && <p className="nota">{t.ripiani}</p>}
          {senzaRilievo.sbalzi && <p className="nota">{t.sbalzi}</p>}
          <p className="nota">{t.strati}</p>
          {strato && <NotaStampa testo={strato} fonti={['prusa-help-altezza-strato']} />}
        </>
      )}
    </Richiudibile>
  );
}
