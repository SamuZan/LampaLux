import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { scaricaFile } from '../export/scarica.ts';
import { formatta } from '../i18n/formatta.ts';
import testi from '../i18n/testi.ts';
import { albaTramonto } from '../physics/sole.ts';
import { impostaOra } from '../store/azioniSimulazione.ts';
import { baseNomeFile } from '../store/fileProgetto.ts';
import { useApp } from '../store/progetto.ts';
import { useRealistica } from '../store/realistica.ts';
import { useTelaVideo } from '../store/telaVideo.ts';
import { SceltaOpzioni } from '../ui/SceltaOpzioni.tsx';
import { TestoConTermini } from '../ui/TestoConTermini.tsx';
import { formattaOra } from './formattaOra.ts';
import {
  ambienteBrowser,
  DURATE_VIDEO_S,
  ErroreVideo,
  intervalloVideo,
  LATI_VIDEO_PX,
  nomeFileVideo,
  pianoVideo,
  registraVideo,
  risoluzioneVideo,
  supportoVideo,
  type DurataVideo,
  type LatoVideo,
} from './videoGiorno.ts';

const t = testi.passoSimulazione.giorno.video;

type Stato =
  { fase: 'pronto'; messaggio: string } | { fase: 'registrazione'; frazione: number; ora: number };

interface Props {
  /** Chiamata prima di iniziare: l'animazione dell'ora si ferma. */
  onInizio(): void;
}

/** «Registra video» (compito 8.7): la giornata dall'alba al tramonto in un WebM. */
export function RegistraVideo({ onInizio }: Props) {
  const data = useApp((s) => s.progetto.simulazione.data);
  const { latitudine, longitudine } = useApp((s) => s.progetto.stanza.geo);
  const tela = useTelaVideo((s) => s.tela);
  const realistica = useRealistica((s) => s.modalita === 'realistica');
  const [durata, setDurata] = useState<DurataVideo>('15');
  const [lato, setLato] = useState<LatoVideo>('720');
  const [stato, setStato] = useState<Stato>({ fase: 'pronto', messaggio: '' });
  const controllo = useRef<AbortController | null>(null);
  const idMotivo = useId();
  const supporto = useMemo(() => supportoVideo(ambienteBrowser()), []);

  // Uscendo dallo step (o passando alla notte) la registrazione si annulla.
  useEffect(() => () => controllo.current?.abort(), []);

  const luogo = latitudine !== null && longitudine !== null;
  const intervallo = useMemo(() => {
    if (latitudine === null || longitudine === null) return null;
    const { alba, tramonto } = albaTramonto(data, latitudine, longitudine);
    return intervalloVideo(alba, tramonto);
  }, [data, latitudine, longitudine]);

  const motivo = supporto.motivo
    ? t.motivi[supporto.motivo]
    : !luogo
      ? t.motivi.luogo
      : realistica
        ? t.motivi.realistica
        : !tela
          ? t.motivi.anteprima
          : null;
  const inCorso = stato.fase === 'registrazione';

  const etichettaLato = (v: LatoVideo) => {
    if (!tela) return formatta(t.risoluzioneBreve, { lato: v });
    const r = risoluzioneVideo(Number(v), tela.proporzione);
    return formatta(t.risoluzioneValore, {
      lato: v,
      larghezza: String(r.larghezzaPx),
      altezza: String(r.altezzaPx),
    });
  };

  async function avvia() {
    if (!tela || !supporto.mime || !intervallo) return;
    onInizio();
    const oraIniziale = useApp.getState().progetto.simulazione.minutiDelGiorno;
    const risoluzione = risoluzioneVideo(Number(lato), tela.proporzione);
    const piano = pianoVideo(intervallo.daMinuti, intervallo.aMinuti, Number(durata));
    const annulla = new AbortController();
    controllo.current = annulla;
    setStato({ fase: 'registrazione', frazione: 0, ora: intervallo.daMinuti });
    let messaggio: string;
    try {
      const video = await registraVideo({
        tela,
        mime: supporto.mime,
        risoluzione,
        piano,
        impostaOra,
        telaAttuale: () => useTelaVideo.getState().tela,
        segnale: annulla.signal,
        suAvanzamento: (frazione, ora) => setStato({ fase: 'registrazione', frazione, ora }),
      });
      scaricaFile(
        video,
        nomeFileVideo(baseNomeFile(useApp.getState().progetto), data, risoluzione),
      );
      messaggio = t.fatto;
    } catch (e) {
      messaggio = e instanceof ErroreVideo ? t.errori[e.motivo] : t.errori.registratore;
    } finally {
      controllo.current = null;
      impostaOra(oraIniziale);
    }
    setStato({ fase: 'pronto', messaggio });
  }

  return (
    <fieldset className="registra-video">
      <legend>{t.titolo}</legend>
      <p className="nota">
        <TestoConTermini testo={t.introduzione} />
      </p>
      {intervallo && (
        <p className="nota">
          {formatta(t.intervallo, {
            da: formattaOra(intervallo.daMinuti),
            a: formattaOra(intervallo.aMinuti),
          })}
        </p>
      )}
      <div className="registra-video__scelte">
        <SceltaOpzioni
          legenda={t.durata}
          aspetto="compatta"
          valore={durata}
          onCambia={setDurata}
          opzioni={DURATE_VIDEO_S.map((v) => ({
            valore: v,
            etichetta: formatta(t.durataValore, { secondi: v }),
          }))}
        />
        <SceltaOpzioni
          legenda={t.risoluzione}
          aspetto="compatta"
          valore={lato}
          onCambia={setLato}
          opzioni={LATI_VIDEO_PX.map((v) => ({ valore: v, etichetta: etichettaLato(v) }))}
        />
      </div>
      <p className="nota">{t.notaRisoluzione}</p>

      {inCorso ? (
        <div className="registra-video__corso">
          <label>
            {formatta(t.inCorso, { ora: formattaOra(stato.ora) })}
            <progress value={stato.frazione} max={1} />
          </label>
          <button type="button" onClick={() => controllo.current?.abort()}>
            {t.annulla}
          </button>
        </div>
      ) : (
        <button
          type="button"
          disabled={motivo !== null}
          aria-describedby={motivo ? idMotivo : undefined}
          onClick={() => void avvia()}
        >
          {t.avvia}
        </button>
      )}
      {motivo && !inCorso && (
        <p className="nota" id={idMotivo}>
          <TestoConTermini testo={motivo} />
        </p>
      )}
      <p className="nota" role="status">
        {stato.fase === 'pronto' ? stato.messaggio : ''}
      </p>
    </fieldset>
  );
}
