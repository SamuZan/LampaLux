import type { Lampadina, ModuloLed } from '../data/schemaLampadina.ts';
import { distanzaLampadinaDiffusore } from '../geometry/attacco.ts';
import { misureDiffusore, PARAMETRI_DIFFUSORE } from '../geometry/diffusore.ts';
import testi from '../i18n/testi.ts';
import { CHIUSURE_DIFFUSORE, INCASTRI_DIFFUSORE, type Progetto } from '../store/schema.ts';
import { Interruttore } from '../ui/Interruttore.tsx';
import { SceltaOpzioni } from '../ui/SceltaOpzioni.tsx';
import { TestoConTermini } from '../ui/TestoConTermini.tsx';
import { Warning } from '../ui/Warning.tsx';
import { AvvisiGeometria } from './AvvisiGeometria.tsx';
import { AVVISI_DIFFUSORE } from './misure.ts';
import { SliderParametri } from './SliderParametro.tsx';

type Paralume = Progetto['paralume'];
type Diffusore = Paralume['diffusore'];
type CampoMisura = keyof typeof PARAMETRI_DIFFUSORE;

const CAMPI = Object.keys(PARAMETRI_DIFFUSORE) as CampoMisura[];
const DEFINIZIONI = CAMPI.map((c) => PARAMETRI_DIFFUSORE[c]);
const t = testi.passoForma.diffusore;

interface SezioneDiffusoreProps {
  paralume: Paralume;
  lampadina: Lampadina | null;
  modulo: ModuloLed | null;
  onCambia: (modifiche: Partial<Diffusore>) => void;
}

/**
 * Step 2, sotto l'attacco (compito 9.2c): diffusore acceso o spento, misure, chiusura, incastro e
 * i suoi avvisi, compresa la distanza dalla lampadina (`distanzaLampadinaDiffusore`), che la
 * geometria non controlla perché non conosce la lampadina.
 */
export function SezioneDiffusore({ paralume, lampadina, modulo, onCambia }: SezioneDiffusoreProps) {
  const d = paralume.diffusore;
  const misure = misureDiffusore(d);
  const valori = Object.fromEntries(CAMPI.map((c) => [PARAMETRI_DIFFUSORE[c].chiave, d[c]]));
  const cambiaMisura = (chiave: string, valore: number) => {
    const campo = CAMPI.find((c) => PARAMETRI_DIFFUSORE[c].chiave === chiave);
    if (campo) onCambia({ [campo]: valore });
  };

  const size = lampadina?.sizeMm;
  const ingombro = size && size.h !== null ? { d: size.d, h: size.h } : null;
  const distanza = lampadina ? distanzaLampadinaDiffusore(paralume, ingombro, modulo) : null;
  // Senza misure della lampadina la distanza non si calcola (il kit e la striscia non le usano).
  const senzaMisure = d.attivo && lampadina !== null && distanza === null;
  const appesoSenzaDentino =
    d.attivo && paralume.attacco.posizione === 'alto' && d.incastro === 'pressione' && !d.dentino;

  return (
    <>
      <p className="nota">
        <TestoConTermini testo={t.introduzione} />
      </p>
      <Interruttore
        etichetta={t.attivo}
        aiuto={t.aiutoAttivo}
        attivo={d.attivo}
        onCambia={(attivo) => onCambia({ attivo })}
      />
      {d.attivo && (
        <>
          {!paralume.attacco.integrato && <p className="nota">{t.senzaAttacco}</p>}
          <SliderParametri definizioni={DEFINIZIONI} valori={valori} onCambia={cambiaMisura} />
          <SceltaOpzioni
            aspetto="compatta"
            legenda={t.chiusura}
            valore={d.chiusura}
            onCambia={(chiusura) => onCambia({ chiusura })}
            opzioni={CHIUSURE_DIFFUSORE.map((c) => ({ valore: c, etichetta: t.chiusure[c] }))}
          />
          <p className="nota">{t.aiutoChiusura}</p>
          <SceltaOpzioni
            aspetto="compatta"
            legenda={t.incastro}
            valore={d.incastro}
            onCambia={(incastro) => onCambia({ incastro })}
            opzioni={INCASTRI_DIFFUSORE.map((i) => ({ valore: i, etichetta: t.incastri[i] }))}
          />
          <p className="nota">{t.aiutoIncastro}</p>
          {d.incastro === 'pressione' && (
            <Interruttore
              etichetta={t.dentino}
              aiuto={t.aiutoDentino}
              attivo={d.dentino}
              onCambia={(dentino) => onCambia({ dentino })}
            />
          )}
          {misure.vaseMode && (
            <p className="nota">
              <TestoConTermini testo={t.vaseMode} />
            </p>
          )}
          <p className="nota">{t.filamento}</p>

          <AvvisiGeometria parti={['paralume', 'supporto']} solo={AVVISI_DIFFUSORE} />
          {distanza && distanza.distanzaMm <= 0 ? (
            <Warning livello="problema">
              <TestoConTermini testo={t.toccaLampadina} />
            </Warning>
          ) : (
            distanza?.vicino && (
              <Warning livello="attenzione">
                <TestoConTermini testo={testi.geometria.avvisi.diffusore_vicino_lampadina} />
              </Warning>
            )
          )}
          {appesoSenzaDentino && (
            <Warning livello="attenzione">
              <TestoConTermini testo={t.appesoSenzaDentino} />
            </Warning>
          )}
          {senzaMisure && <p className="nota">{t.senzaMisureLampadina}</p>}
        </>
      )}
    </>
  );
}
