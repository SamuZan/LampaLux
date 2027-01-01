import { useState } from 'react';
import testi from '../../i18n/testi.ts';
import { disegnoPersonale, MODELLI_BASE, modelloDi } from '../../store/basiPronte.ts';
import { useApp } from '../../store/progetto.ts';
import type { Progetto } from '../../store/schema.ts';
import { Richiudibile } from '../../ui/Richiudibile.tsx';
import { SceltaOpzioni } from '../../ui/SceltaOpzioni.tsx';
import { riassuntoBase } from '../riassunti.ts';
import { conModello } from './baseProgetto.ts';
import { useContestoBase } from './contestoBase.ts';
import { ControlliProgetto } from './ControlliProgetto.tsx';
import { CreaBase } from './CreaBase.tsx';
import { AltezzaBase, LarghezzaBase, ZavorraBase } from './MisureBase.tsx';
import { SceltaAlimentazione } from './SceltaAlimentazione.tsx';
import { SceltaModello, type IdModello } from './SceltaModello.tsx';
import './SezioneBase.css';

const t = testi.passoTipo.base;

/**
 * Step 1, sezione «Base» per terra, tavolo e piantana (compito 14.3): una base pronta (la Classica o
 * un modello di basi.json) oppure una disegnata dall'utente. I modelli sono basi personalizzate come
 * le altre: «Personalizza» li apre in «Crea la tua» senza cambiare niente.
 */
export function SezioneBase() {
  const lampada = useApp((s) => s.progetto.lampada);
  const aggiorna = useApp((s) => s.aggiornaSezione);
  const contesto = useContestoBase();
  const { base } = lampada;
  const modello = modelloDi(base.personalizzata);
  // Un modello pronto si può vedere in tutti e due i modi: qui si ricorda in quale.
  const [aperto, setAperto] = useState<'no' | 'si' | 'da_pulsante'>(modello ? 'no' : 'si');
  const [sabbiaTolta, setSabbiaTolta] = useState(false);
  const crea = base.modo === 'personalizzata' && (!modello || aperto !== 'no');

  const cambia = (modifiche: Partial<Progetto['lampada']['base']>) => {
    setSabbiaTolta(false);
    aggiorna('lampada', { base: { ...base, ...modifiche } });
  };

  const cambiaInizio = (inizio: 'pronta' | 'crea') => {
    setAperto(inizio === 'crea' ? 'si' : 'no');
    // Il disegno resta salvato: tornando a «Crea la tua» si ritrova com'era.
    if (inizio === 'crea') cambia({ modo: 'personalizzata' });
    else if (!modello) cambia({ modo: 'standard' });
  };

  const scegli = (id: IdModello) => {
    const scelto = MODELLI_BASE.find((m) => m.id === id);
    if (!scelto) {
      cambia({ modo: 'standard' });
      return;
    }
    if (disegnoPersonale(base.personalizzata) && !window.confirm(t.confermaModello)) return;
    // Scelto fra le basi pronte si resta lì; da «Ricomincia da un modello» si resta nell'editor.
    setAperto(crea ? 'si' : 'no');
    const nuova = conModello(lampada, scelto, contesto);
    cambia(nuova.base);
    setSabbiaTolta(nuova.base.zavorra !== base.zavorra);
  };

  return (
    <Richiudibile
      livello={3}
      className="gruppo-parametri"
      titolo={t.titolo}
      riassunto={riassuntoBase(lampada)}
      apertoIniziale
    >
      <SceltaOpzioni
        legenda={t.inizio.legenda}
        valore={crea ? 'crea' : 'pronta'}
        onCambia={cambiaInizio}
        opzioni={(['pronta', 'crea'] as const).map((v) => ({
          valore: v,
          etichetta: t.inizio[v].nome,
          descrizione: t.inizio[v].descrizione,
        }))}
      />

      {crea ? (
        <>
          <Richiudibile className="gruppo" titolo={t.ricomincia}>
            <SceltaModello valore={modello?.id ?? null} classica={null} onCambia={scegli} />
          </Richiudibile>
          <CreaBase
            lampada={lampada}
            contesto={contesto}
            conFocus={aperto === 'da_pulsante'}
            onCambia={cambia}
          />
        </>
      ) : (
        <>
          <SceltaModello
            valore={base.modo === 'standard' ? 'classica' : (modello?.id ?? null)}
            classica={lampada.tipo === 'terra' ? t.modelli.classicaTerra : t.modelli.classica}
            onCambia={scegli}
          />
          {base.modo === 'personalizzata' && (
            <div className="base-azioni">
              <button type="button" onClick={() => setAperto('da_pulsante')}>
                {t.personalizza}
              </button>
              <span className="nota">{t.aiutoPersonalizza}</span>
            </div>
          )}
          {base.modo === 'standard' && lampada.tipo !== 'terra' && (
            <SceltaOpzioni
              aspetto="compatta"
              legenda={t.forma}
              valore={base.forma}
              onCambia={(forma) => cambia({ forma })}
              opzioni={(['rotonda', 'quadrata'] as const).map((f) => ({
                valore: f,
                etichetta: t.forme[f],
              }))}
            />
          )}
          <LarghezzaBase lampada={lampada} onCambia={cambia} />
          <AltezzaBase lampada={lampada} onCambia={cambia} />
          <ZavorraBase lampada={lampada} onCambia={cambia} />
          <SceltaAlimentazione />
        </>
      )}
      <p role="status" className="nota">
        {sabbiaTolta && t.sabbiaTolta}
      </p>
      <ControlliProgetto contesto={contesto} />
    </Richiudibile>
  );
}
