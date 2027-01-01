import { useId, useRef, useState, type ChangeEvent } from 'react';
import { leggiFileStl } from '../import/fileStl.ts';
import testi from '../i18n/testi.ts';
import { formatta } from '../i18n/formatta.ts';
import { useApp } from '../store/progetto.ts';
import { formattaNumero } from '../ui/numeri.ts';
import { Richiudibile } from '../ui/Richiudibile.tsx';
import { TestoConTermini } from '../ui/TestoConTermini.tsx';
import { Warning } from '../ui/Warning.tsx';

const t = testi.passoForma.modello;
const ERRORI = t.errori as Record<string, string>;

/**
 * Paralume da un modello STL fatto con un altro programma: sostituisce la forma parametrica (che
 * resta salvata e torna con «Usa la forma di Lampalux»). Le misure del paralume diventano quelle
 * del modello, così anteprima, base, stelo e simulazione restano coerenti.
 */
export function ModelloImportato() {
  const paralume = useApp((s) => s.progetto.paralume);
  const aggiorna = useApp((s) => s.aggiornaSezione);
  const idFile = useId();
  const input = useRef<HTMLInputElement>(null);
  const [stato, setStato] = useState<
    { tipo: 'pronto' | 'lettura' } | { tipo: 'errore'; testo: string }
  >({
    tipo: 'pronto',
  });
  const modello = paralume.modello;

  const carica = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setStato({ tipo: 'lettura' });
    try {
      const esito = await leggiFileStl(file);
      if (!esito.ok) {
        setStato({ tipo: 'errore', testo: ERRORI[esito.errore] ?? esito.errore });
        return;
      }
      const { x, y, z } = esito.ingombroMm;
      aggiorna('paralume', {
        modello: {
          nomeFile: file.name,
          triangoli: esito.triangoli,
          posizioni: esito.posizioni,
          indici: esito.indici,
        },
        altezzaMm: Math.max(1, Math.round(z)),
        diametroMm: Math.max(1, Math.round(Math.max(x, y))),
      });
      setStato({ tipo: 'pronto' });
    } catch {
      setStato({ tipo: 'errore', testo: ERRORI['interno'] ?? '' });
    }
  };

  return (
    <Richiudibile
      livello={3}
      className="gruppo-parametri modello-importato"
      titolo={t.titolo}
      riassunto={modello?.nomeFile}
      apertoIniziale={modello !== null}
    >
      {modello ? (
        <>
          <p>
            {formatta(t.caricato, {
              nome: modello.nomeFile,
              triangoli: formattaNumero(modello.triangoli, 0),
              altezza: formattaNumero(paralume.altezzaMm, 0),
              diametro: formattaNumero(paralume.diametroMm, 0),
            })}
          </p>
          <p className="nota">{t.notaCaricato}</p>
          <div className="modello-importato-azioni">
            <button type="button" onClick={() => input.current?.click()}>
              {t.sostituisci}
            </button>
            <button type="button" onClick={() => aggiorna('paralume', { modello: null })}>
              {t.togli}
            </button>
          </div>
        </>
      ) : (
        <p className="nota">
          <TestoConTermini testo={t.introduzione} />
        </p>
      )}
      <input
        ref={input}
        id={idFile}
        type="file"
        accept=".stl,model/stl"
        className="input-file"
        onChange={(e) => void carica(e)}
      />
      {!modello && (
        <label htmlFor={idFile} className="pulsante-file">
          {t.carica}
        </label>
      )}
      <div aria-live="polite">
        {stato.tipo === 'lettura' && <p>{t.lettura}</p>}
        {stato.tipo === 'errore' && <Warning livello="problema">{stato.testo}</Warning>}
      </div>
    </Richiudibile>
  );
}
