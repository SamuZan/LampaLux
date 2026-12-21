import { useState } from 'react';
import testi from '../i18n/testi.ts';
import { formatta } from '../i18n/formatta.ts';
import type { PuntoControllo } from '../geometry/tipi.ts';
import { EditorCurva } from '../ui/EditorCurva.tsx';
import { GlossaryTerm } from '../ui/GlossaryTerm.tsx';
import { formattaNumero } from '../ui/numeri.ts';
import { Slider } from '../ui/Slider.tsx';
import { SourceLink } from '../ui/SourceLink.tsx';
import { Tooltip } from '../ui/Tooltip.tsx';
import { Warning } from '../ui/Warning.tsx';

/**
 * Pagina di sviluppo con un esempio d'uso per ciascun componente di src/ui.
 * Si apre con http://localhost:5173/#esempi-ui (solo `npm run dev`, esclusa dalla build).
 */
export default function EsempiUI() {
  const t = testi.esempiUi;
  const [altezza, setAltezza] = useState(220);
  const [altezzaFinale, setAltezzaFinale] = useState(220);
  const [spessore, setSpessore] = useState(1.6);
  const [curva, setCurva] = useState<PuntoControllo[]>([]);

  return (
    <main className="esempi-ui">
      <p>
        <a href="#">{t.torna}</a>
      </p>
      <h1>{t.titolo}</h1>
      <p className="nota">{t.intro}</p>

      <section>
        <h2>{t.slider.titolo}</h2>
        <Slider
          etichetta={t.slider.altezza}
          etichettaTesto={t.slider.altezza}
          aiuto={t.slider.altezzaAiuto}
          unita={testi.unita.mm}
          min={50}
          max={256}
          passo={1}
          predefinito={220}
          valore={altezza}
          onCambia={setAltezza}
          onCambiaFine={setAltezzaFinale}
        />
        <p className="nota">
          {formatta(t.slider.valoreFinale, {
            valore: `${formattaNumero(altezzaFinale, 0)} ${testi.unita.mm}`,
          })}
        </p>
        <Slider
          etichetta={t.slider.spessore}
          etichettaTesto={t.slider.spessore}
          aiuto={t.slider.spessoreAiuto}
          unita={testi.unita.mm}
          min={0.4}
          max={4}
          passo={0.1}
          predefinito={1.6}
          valore={spessore}
          onCambia={setSpessore}
        />
      </section>

      <section>
        <h2>{t.editorCurva.titolo}</h2>
        <EditorCurva punti={curva} altezzaMm={220} raggioMm={80} onCambia={setCurva} />
      </section>

      <section>
        <h2>{t.tooltip.titolo}</h2>
        <p>
          {t.tooltip.etichetta} <Tooltip argomento={t.tooltip.etichetta}>{t.tooltip.testo}</Tooltip>
        </p>
      </section>

      <section>
        <h2>{t.glossaryTerm.titolo}</h2>
        <p>
          {t.glossaryTerm.frasePrima} <GlossaryTerm id="lumen">lumen</GlossaryTerm>{' '}
          {t.glossaryTerm.fraseMezzo} <GlossaryTerm id="lux">lux</GlossaryTerm>{' '}
          {t.glossaryTerm.fraseDopo} <GlossaryTerm id="vase-mode" /> {t.glossaryTerm.fraseFine}
        </p>
        <p>
          {t.glossaryTerm.mancante}{' '}
          <GlossaryTerm id="non-esiste">{t.glossaryTerm.parolaMancante}</GlossaryTerm>
        </p>
      </section>

      <section>
        <h2>{t.sourceLink.titolo}</h2>
        <p>
          {t.sourceLink.frase} <SourceLink id="prusa-td-hueforge" />
        </p>
      </section>

      <section>
        <h2>{t.warning.titolo}</h2>
        <Warning livello="attenzione" titolo={t.warning.attenzioneTitolo}>
          {t.warning.attenzioneTesto}
        </Warning>
        <Warning livello="problema" titolo={t.warning.problemaTitolo}>
          {t.warning.problemaTesto}
        </Warning>
      </section>
    </main>
  );
}
