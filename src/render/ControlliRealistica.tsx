import { LOCALE } from '../i18n/lingua.ts';
import { useEffect, useId, useMemo, useState } from 'react';
import testi from '../i18n/testi.ts';
import { formatta } from '../i18n/formatta.ts';
import { ID_STEP, useApp } from '../store/progetto.ts';
import {
  avviaRealistica,
  immagineSalvabile,
  impostaObiettivo,
  impostaRisoluzione,
  salvaImmagine,
  tornaVeloce,
  useRealistica,
} from '../store/realistica.ts';
import { GlossaryTerm } from '../ui/GlossaryTerm.tsx';
import { SceltaOpzioni } from '../ui/SceltaOpzioni.tsx';
import {
  OBIETTIVI_CAMPIONI,
  rilevaDispositivo,
  risoluzioniPermesse,
  valutaCapacita,
  type Risoluzione,
} from './realistica/capacita.ts';

const t = testi.anteprima.realistica;

const numero = (v: number, cifre = 0) =>
  v.toLocaleString(LOCALE, { maximumFractionDigits: cifre, minimumFractionDigits: cifre });

/**
 * Pulsanti «Realistica» e «Salva immagine» sopra l'anteprima e, in modalità realistica, il riquadro
 * con i campioni, l'obiettivo, la risoluzione e le misure (compito 7.3). Il path tracer vero e
 * proprio (src/render/realistica/PathTracerStanza.tsx) si carica solo quando si preme il pulsante.
 */
export function PulsantiImmagine({ realisticaPossibile }: { realisticaPossibile: boolean }) {
  const modalita = useRealistica((s) => s.modalita);
  const [messaggio, setMessaggio] = useState<string | null>(null);
  const idMotivo = useId();
  const capacita = useMemo(() => valutaCapacita(rilevaDispositivo()), []);
  const realistica = modalita === 'realistica';

  // Ogni modifica del progetto, dello step o della vista riporta alla modalità veloce.
  useEffect(() => {
    if (!realistica) return;
    return useApp.subscribe((s, prima) => {
      if (
        s.progetto !== prima.progetto ||
        s.stepCorrente !== prima.stepCorrente ||
        s.vistaPianta !== prima.vistaPianta ||
        s.vistaDaFuori !== prima.vistaDaFuori
      )
        tornaVeloce();
    });
  }, [realistica]);
  useEffect(() => {
    if (realistica && !realisticaPossibile) tornaVeloce();
  }, [realistica, realisticaPossibile]);
  useEffect(() => {
    if (!messaggio) return;
    const timer = setTimeout(() => setMessaggio(null), 4000);
    return () => clearTimeout(timer);
  }, [messaggio]);

  const salvabile = useRealistica(immagineSalvabile);
  const salva = async () => setMessaggio(await salvaImmagine());

  const motivoRealistica = !capacita.ok ? t.nonDisponibile[capacita.motivo] : null;

  return (
    <>
      {realisticaPossibile && (
        <button
          type="button"
          className="anteprima-pianta"
          aria-pressed={realistica}
          disabled={!capacita.ok}
          aria-describedby={motivoRealistica ? idMotivo : undefined}
          onClick={() => (realistica ? tornaVeloce() : avviaRealistica())}
        >
          {t.pulsante}
        </button>
      )}
      <button
        type="button"
        className="anteprima-pianta anteprima-salva"
        title={t.salva}
        disabled={!salvabile}
        onClick={() => void salva()}
      >
        {t.salva}
      </button>
      {realisticaPossibile && motivoRealistica && (
        <div className="anteprima-riga">
          <p id={idMotivo} className="anteprima-motivo">
            {motivoRealistica}
          </p>
        </div>
      )}
      {messaggio && (
        <div className="anteprima-riga">
          <p className="anteprima-motivo" role="status">
            {messaggio}
          </p>
        </div>
      )}
    </>
  );
}

/** Riquadro della modalità realistica: avanzamento, obiettivo, risoluzione, misure. */
export function RiquadroRealistica() {
  const fase = useRealistica((s) => s.fase);
  const campioni = useRealistica((s) => s.campioni);
  const obiettivo = useRealistica((s) => s.obiettivo);
  const risoluzione = useRealistica((s) => s.risoluzione);
  const misura = useRealistica((s) => s.misura);
  const touch = useMemo(() => rilevaDispositivo().touch, []);
  const risoluzioni = risoluzioniPermesse(touch);
  // Di notte senza lampadina accesa la stanza è buia: lo si dice, invece di un'immagine nera muta.
  const notte = useApp(
    (s) => s.progetto.simulazione.modalita === 'notte' || ID_STEP[s.stepCorrente] !== 'simulazione',
  );
  const luce = useApp((s) => s.progetto.lampadina.acceso && s.progetto.lampadina.bulbId !== null);
  const buio = notte && !luce;

  const stato =
    fase === 'preparazione'
      ? t.fasi.preparazione
      : fase === 'errore'
        ? t.fasi.errore
        : formatta(fase === 'pronto' ? t.fasi.pronto : t.fasi.calcolo, {
            campioni: numero(Math.min(campioni, obiettivo)),
            obiettivo: numero(obiettivo),
          });

  return (
    <section className="anteprima-realistica" aria-label={t.titolo}>
      <p className="anteprima-realistica-titolo">
        {t.titoloPrima}
        <GlossaryTerm id="path-tracing">{t.termine}</GlossaryTerm>
      </p>
      <p role="status" aria-live="polite">
        {stato}
      </p>
      <progress max={obiettivo} value={Math.min(campioni, obiettivo)} aria-hidden="true" />
      {buio && <p className="anteprima-realistica-nota">{t.buio}</p>}
      {/* Chiuso all'inizio: il riquadro non deve coprire la scena. */}
      <details className="anteprima-realistica-dettagli">
        <summary>{t.impostazioni}</summary>
        <SceltaOpzioni
          legenda={t.obiettivo}
          aspetto="compatta"
          valore={String(obiettivo)}
          onCambia={(v) => impostaObiettivo(Number(v))}
          opzioni={OBIETTIVI_CAMPIONI.map((n) => ({ valore: String(n), etichetta: numero(n) }))}
        />
        <SceltaOpzioni<Risoluzione>
          legenda={t.risoluzione}
          aspetto="compatta"
          valore={risoluzione}
          onCambia={impostaRisoluzione}
          opzioni={risoluzioni.map((r) => ({ valore: r, etichetta: t.risoluzioni[r] }))}
        />
        {misura.larghezzaPx > 0 && (
          <p className="anteprima-realistica-misura">
            {formatta(t.misura.pixel, {
              larghezza: numero(misura.larghezzaPx),
              altezza: numero(misura.altezzaPx),
            })}
            {misura.memoriaMb !== null &&
              ` · ${formatta(t.misura.memoria, { mb: numero(misura.memoriaMb) })}`}
            {misura.msPreparazione !== null &&
              ` · ${formatta(t.misura.preparazione, { secondi: numero(misura.msPreparazione / 1000, 1) })}`}
            {misura.msPer100 !== null &&
              ` · ${formatta(t.misura.tempo, { secondi: numero(misura.msPer100 / 1000, 1) })}`}
          </p>
        )}
        <p className="anteprima-realistica-nota">{t.nota}</p>
      </details>
    </section>
  );
}
