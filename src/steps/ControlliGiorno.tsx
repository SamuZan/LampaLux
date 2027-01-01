import { useEffect, useId, useMemo, useState } from 'react';
import { formatta } from '../i18n/formatta.ts';
import testi from '../i18n/testi.ts';
import { oraLocale } from '../physics/sole.ts';
import {
  avanzaOra,
  impostaCielo,
  impostaData,
  impostaLampadaAccesa,
  impostaModalita,
  impostaOra,
  LIMITI_SIMULAZIONE,
} from '../store/azioniSimulazione.ts';
import { useApp } from '../store/progetto.ts';
import { Interruttore } from '../ui/Interruttore.tsx';
import { Richiudibile } from '../ui/Richiudibile.tsx';
import { SceltaOpzioni } from '../ui/SceltaOpzioni.tsx';
import { Slider } from '../ui/Slider.tsx';
import { TestoConTermini } from '../ui/TestoConTermini.tsx';
import { Tooltip } from '../ui/Tooltip.tsx';
import { passoAnimazione } from './animazioneOra.ts';
import { formattaOra } from './formattaOra.ts';
import { RegistraVideo } from './RegistraVideo.tsx';
import './ControlliGiorno.css';

const t = testi.passoSimulazione.giorno;

/** Nome del fuso del dispositivo (es. «Europe/Rome»), se il browser lo dice. */
function nomeFuso(): string | null {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || null;
  } catch {
    return null;
  }
}

/** Velocità dell'animazione: minuti simulati per secondo reale. */
const VELOCITA = ['5', '15', '30', '60'] as const;
type Velocita = (typeof VELOCITA)[number];

/** Controlli del giorno visibili solo con modalità «giorno»: smontandoli l'animazione si ferma. */
function ControlliOra() {
  const { data, minutiDelGiorno, cielo } = useApp((s) => s.progetto.simulazione);
  const acceso = useApp((s) => s.progetto.lampadina.acceso);
  const idData = useId();
  // Durante il trascinamento solo lo slider si muove: il calcolo riparte al rilascio.
  const [bozzaOra, setBozzaOra] = useState<number | null>(null);
  const [animazione, setAnimazione] = useState(false);
  const [velocita, setVelocita] = useState<Velocita>('15');
  const limiti = LIMITI_SIMULAZIONE.minutiDelGiorno;
  const ora = bozzaOra ?? minutiDelGiorno;
  const fuso = useMemo(() => nomeFuso(), []);
  // Nei giorni del cambio dell'ora alcune ore d'orologio mancano o ci sono due volte.
  const tipoOra = useMemo(() => oraLocale(data, ora).tipo, [data, ora]);

  // L'intervallo si ferma da solo quando il componente si smonta (uscita dallo step o notte).
  // Parte solo con un clic dell'utente, quindi rispetta anche «riduci movimento».
  useEffect(() => {
    if (!animazione) return;
    // Passi piccoli e frequenti (almeno 4 al secondo): sole e ombre si muovono senza scatti.
    const { minuti, intervalloMs } = passoAnimazione(Number(velocita));
    const id = window.setInterval(() => avanzaOra(minuti), intervalloMs);
    return () => window.clearInterval(id);
  }, [animazione, velocita]);

  return (
    <>
      <div className="controlli-giorno__data">
        <div className="controlli-giorno__intestazione">
          <label htmlFor={idData}>{t.data.etichetta}</label>
          <Tooltip argomento={t.data.etichetta}>{t.data.aiuto}</Tooltip>
        </div>
        <input
          id={idData}
          type="date"
          value={data}
          required
          onChange={(e) => impostaData(e.target.value)}
        />
      </div>

      <Slider
        etichetta={
          <>
            {t.ora.etichetta} <output className="controlli-giorno__ora">{formattaOra(ora)}</output>
          </>
        }
        etichettaTesto={t.ora.etichettaTesto}
        unita={t.ora.unita}
        aiuto={`${t.ora.aiuto} ${fuso ? formatta(t.ora.fuso, { fuso }) : t.ora.fusoSconosciuto}`}
        valore={ora}
        min={limiti.min}
        max={limiti.max}
        passo={limiti.passo}
        predefinito={limiti.predefinito}
        onCambia={setBozzaOra}
        onCambiaFine={(v) => {
          setBozzaOra(null);
          impostaOra(v);
        }}
      />
      <p className="nota controlli-giorno__avviso" role="status">
        {tipoOra === 'inesistente' ? t.ora.inesistente : tipoOra === 'doppia' ? t.ora.doppia : ''}
      </p>

      <SceltaOpzioni
        legenda={t.cielo.legendaTesto}
        aspetto="compatta"
        valore={cielo}
        onCambia={impostaCielo}
        opzioni={[
          { valore: 'sereno', etichetta: t.cielo.sereno },
          { valore: 'coperto', etichetta: t.cielo.coperto },
        ]}
      />
      <p className="nota">
        <TestoConTermini testo={t.cielo.aiuto} />
      </p>

      <Interruttore
        etichetta={t.lampada.etichettaTesto}
        attivo={acceso}
        onCambia={impostaLampadaAccesa}
        aiuto={t.lampada.aiuto}
      />

      <Richiudibile
        livello={3}
        className="gruppo-parametri"
        titolo={t.animazione.titolo}
        riassunto={animazione ? t.animazione.inCorso : undefined}
      >
        <div className="controlli-giorno__animazione">
          <button type="button" aria-pressed={animazione} onClick={() => setAnimazione((a) => !a)}>
            {animazione ? t.animazione.ferma : t.animazione.avvia}
          </button>
          <SceltaOpzioni
            legenda={t.animazione.velocita}
            aspetto="compatta"
            valore={velocita}
            onCambia={setVelocita}
            opzioni={VELOCITA.map((v) => ({
              valore: v,
              etichetta: formatta(t.animazione.velocitaValore, { minuti: v }),
            }))}
          />
        </div>

        <RegistraVideo onInizio={() => setAnimazione(false)} />
      </Richiudibile>
    </>
  );
}

/** Controlli dello step 6 (compito 6.2): giorno/notte, data, ora con animazione, cielo, lampada. */
export function ControlliGiorno() {
  const modalita = useApp((s) => s.progetto.simulazione.modalita);
  return (
    <div className="controlli-giorno">
      <SceltaOpzioni
        legenda={t.modalita.legenda}
        aspetto="compatta"
        valore={modalita}
        onCambia={impostaModalita}
        opzioni={[
          { valore: 'notte', etichetta: t.modalita.notte },
          { valore: 'giorno', etichetta: t.modalita.giorno },
        ]}
      />
      {modalita === 'giorno' && <ControlliOra />}
    </div>
  );
}
