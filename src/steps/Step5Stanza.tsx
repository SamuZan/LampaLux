import { useEffect, useId, useState } from 'react';
import './Step5Stanza.css';
import testi from '../i18n/testi.ts';
import { formatta } from '../i18n/formatta.ts';
import { ID_STEP, useApp } from '../store/progetto.ts';
import { lampadinaScelta } from '../render/luceLampadina.ts';
import {
  aggiornaApertura,
  aggiornaArredo,
  aggiungiApertura,
  aggiungiArredo,
  applicaPreset,
  hexDaHsv,
  hsvDaHex,
  impostaGeo,
  impostaMisure,
  impostaSuperficie,
  LIMITI_STANZA,
  limitiApertura,
  limitiPosizione,
  rimuoviApertura,
  rimuoviArredo,
  spostaLampada,
} from '../store/azioniStanza.ts';
import { ARREDI, PARETI } from '../store/schema.ts';
import {
  PRESET_STANZE,
  presetRiflettanzaPer,
  presetRiflettanzaPerId,
  SUPERFICI,
  type Superficie,
} from '../data/presetStanza.ts';
import {
  apertureSovrapposte,
  direzioneAzimut,
  type Apertura,
  type Arredo,
  type TipoArredo,
} from '../render/stanza.ts';
import { formattaNumero, leggiNumero } from '../ui/numeri.ts';
import { ColorWheel } from '../ui/ColorWheel.tsx';
import { Interruttore } from '../ui/Interruttore.tsx';
import { LinkEsterno } from '../ui/LinkEsterno.tsx';
import { Richiudibile } from '../ui/Richiudibile.tsx';
import { SceltaOpzioni } from '../ui/SceltaOpzioni.tsx';
import { Slider } from '../ui/Slider.tsx';
import { SourceLink } from '../ui/SourceLink.tsx';
import { TestoConTermini } from '../ui/TestoConTermini.tsx';
import { TendinaColori } from '../ui/TendinaColori.tsx';
import { Tooltip } from '../ui/Tooltip.tsx';
import { Warning } from '../ui/Warning.tsx';
import { ControlliLuce } from './ControlliLuce.tsx';
import { coordinateDaIndirizzoOsm, indirizzoRicercaOsm } from './coordinateOsm.ts';
import { IntestazioneStep } from './IntestazioneStep.tsx';
import {
  riassuntoAperture,
  riassuntoArredi,
  riassuntoLuce,
  riassuntoLuogo,
  riassuntoStanza,
} from './riassunti.ts';

const t = testi.passoStanza;

/** Titolo di un'apertura: «Finestra 1 – parete di fondo». */
function nomeApertura(a: Apertura, indice: number): string {
  return formatta(t.aperture.nomeApertura, {
    tipo: t.aperture.tipi[a.tipo],
    numero: indice + 1,
    parete: t.aperture.pareti[a.parete],
  });
}

function nomeArredo(a: Arredo, indice: number): string {
  return formatta(t.arredi.nomeArredo, { tipo: t.arredi.tipi[a.tipo], numero: indice + 1 });
}

// ── Tipo di stanza ──────────────────────────────────────────────────────────

function SezionePreset() {
  const preset = useApp((s) => s.progetto.stanza.preset);
  const opzioni = PRESET_STANZE.map((p) => ({
    valore: p.id,
    etichetta: t.preset[p.id].nome,
    descrizione: t.preset[p.id].descrizione,
  }));

  return (
    <Richiudibile
      livello={3}
      className="gruppo-parametri stanza-sezione stanza-preset"
      titolo={t.preset.legenda}
      apertoIniziale
    >
      <p className="nota">{t.preset.aiuto}</p>
      <SceltaOpzioni
        legenda={t.preset.legenda}
        opzioni={opzioni}
        // Progetto nuovo: nessuna scheda scelta.
        valore={preset ?? ''}
        onCambia={(valore) => {
          if (valore) applicaPreset(valore);
        }}
        aspetto="schede"
      />
      <p className="nota">{t.preset.avviso}</p>
      <p className="nota">
        {t.preset.nota} <SourceLink id="lampalux-stima-stanze-tipo" />
      </p>
    </Richiudibile>
  );
}

// ── Misure ──────────────────────────────────────────────────────────────────

const MISURE = ['larghezzaM', 'profonditaM', 'altezzaM'] as const;
const TESTI_MISURE = {
  larghezzaM: t.misure.larghezza,
  profonditaM: t.misure.profondita,
  altezzaM: t.misure.altezza,
} as const;

function SezioneMisure() {
  const stanza = useApp((s) => s.progetto.stanza);
  return (
    <Richiudibile
      livello={3}
      className="gruppo-parametri stanza-sezione"
      titolo={t.misure.titolo}
      riassunto={riassuntoStanza(stanza)}
    >
      {MISURE.map((chiave) => (
        <Slider
          key={chiave}
          etichetta={TESTI_MISURE[chiave].etichetta}
          etichettaTesto={TESTI_MISURE[chiave].etichetta}
          valore={stanza[chiave]}
          {...LIMITI_STANZA[chiave]}
          unita={t.unita.metri}
          aiuto={TESTI_MISURE[chiave].aiuto}
          onCambia={(v) => impostaMisure({ [chiave]: v })}
        />
      ))}
    </Richiudibile>
  );
}

// ── Colori e superfici ──────────────────────────────────────────────────────

/** LRV da 0 a 100 (come sulle schede tecniche); undefined se non è un numero in quei limiti. */
function leggiLrv(testo: string): number | undefined {
  const n = leggiNumero(testo);
  return n !== null && n >= 0 && n <= 100 ? n : undefined;
}

/** Colore HEX di 6 o 3 cifre, con o senza «#» → «#rrggbb»; undefined se non è valido. */
function leggiHex(testo: string): string | undefined {
  const pulito = testo.trim().replace(/^#/, '').toLowerCase();
  if (/^[0-9a-f]{6}$/.test(pulito)) return `#${pulito}`;
  if (/^[0-9a-f]{3}$/.test(pulito)) return `#${[...pulito].map((c) => c + c).join('')}`;
  return undefined;
}

function SezioneSuperficie({ superficie }: { superficie: Superficie }) {
  const sup = useApp((s) => s.progetto.stanza.superfici[superficie]);
  const nome = t.superfici[superficie];
  const nomeMinuscolo = nome.toLowerCase();
  const preset = sup.presetId ? presetRiflettanzaPerId(sup.presetId) : undefined;
  const fonte = preset?.sourceIds[0];

  // «Personalizzato» mostra il colore scritto a mano; i preset il loro colore d'anteprima.
  const opzioni = [
    { valore: '', etichetta: t.superfici.personalizzato, colore: sup.presetId ? null : sup.colore },
    ...presetRiflettanzaPer(superficie).map((p) => ({
      valore: p.id,
      etichetta: t.riflettanze[p.id as keyof typeof t.riflettanze],
      colore: p.colore,
    })),
  ];
  const lrv = sup.riflettanza * 100;

  return (
    <div className="stanza-superficie">
      <h4>{nome}</h4>
      <div className="stanza-riga stanza-materiale">
        <TendinaColori
          etichetta={formatta(t.superfici.materiale, { superficie: nomeMinuscolo })}
          opzioni={opzioni}
          valore={sup.presetId ?? ''}
          onCambia={(presetId) => {
            // «Personalizzato» non cambia nulla: i valori a mano si scrivono qui sotto.
            if (presetId) impostaSuperficie(superficie, { presetId });
          }}
        />
        {fonte && <SourceLink id={fonte} />}
      </div>

      <Richiudibile titolo={t.superfici.ruota} className="stanza-sottomenu">
        <ColorWheel
          etichetta={formatta(t.superfici.colore, { superficie: nomeMinuscolo })}
          colore={hsvDaHex(sup.colore)}
          onCambia={(c) => impostaSuperficie(superficie, { colore: hexDaHsv(c) })}
        />
        <p className="nota">{t.superfici.aiutoColore}</p>
      </Richiudibile>

      <Richiudibile titolo={t.superfici.schedaTecnica.lrv.titolo} className="stanza-sottomenu">
        <p className="nota">
          <TestoConTermini testo={t.superfici.schedaTecnica.lrv.introduzione} />
        </p>
        <CampoValore
          etichetta={formatta(t.superfici.schedaTecnica.lrv.etichetta, {
            superficie: nomeMinuscolo,
          })}
          aiuto={t.superfici.schedaTecnica.lrv.aiuto}
          valore={lrv}
          testoDa={(v) => formattaNumero(v, 1).replace(/,0$/, '')}
          leggi={leggiLrv}
          onCambia={(v) => impostaSuperficie(superficie, { riflettanza: v / 100 })}
          messaggioErrore={t.superfici.schedaTecnica.lrv.nonValido}
          inputMode="decimal"
        />
      </Richiudibile>

      <Richiudibile titolo={t.superfici.schedaTecnica.hex.titolo} className="stanza-sottomenu">
        <p className="nota">
          <TestoConTermini testo={t.superfici.schedaTecnica.hex.introduzione} />
        </p>
        <CampoValore
          etichetta={formatta(t.superfici.schedaTecnica.hex.etichetta, {
            superficie: nomeMinuscolo,
          })}
          aiuto={t.superfici.schedaTecnica.hex.aiuto}
          valore={sup.colore}
          testoDa={(v) => v.toUpperCase()}
          leggi={leggiHex}
          onCambia={(colore) => impostaSuperficie(superficie, { colore })}
          messaggioErrore={t.superfici.schedaTecnica.hex.nonValido}
        />
      </Richiudibile>

      <Slider
        etichetta={
          <TestoConTermini
            testo={formatta(t.superfici.riflettanza.etichetta, { superficie: nomeMinuscolo })}
          />
        }
        etichettaTesto={formatta(t.superfici.riflettanza.etichettaTesto, {
          superficie: nomeMinuscolo,
        })}
        valore={sup.riflettanza}
        {...LIMITI_STANZA.riflettanza}
        aiuto={t.superfici.riflettanza.aiuto}
        onCambia={(v) => impostaSuperficie(superficie, { riflettanza: v })}
      />
      {preset && (
        <p className="nota">
          {formatta(t.superfici.valoreTabella, { valore: formattaNumero(preset.riflettanza, 2) })}
        </p>
      )}
    </div>
  );
}

function SezioneSuperfici() {
  return (
    <Richiudibile
      livello={3}
      className="gruppo-parametri stanza-sezione"
      titolo={t.superfici.titolo}
    >
      <p>
        <TestoConTermini testo={t.superfici.introduzione} />
      </p>
      {SUPERFICI.map((s) => (
        <SezioneSuperficie key={s} superficie={s} />
      ))}
    </Richiudibile>
  );
}

// ── Finestre e porte ────────────────────────────────────────────────────────

const VETRI = ['nessuno', 'singolo', 'doppio', 'triplo'] as const;
const OSCURANTI = ['nessuno', 'tenda', 'tapparella'] as const;

function SchedaApertura({ apertura: a, indice }: { apertura: Apertura; indice: number }) {
  const stanza = useApp((s) => s.progetto.stanza);
  const limiti = limitiApertura(a, stanza);
  const nome = nomeApertura(a, indice);
  const aggiorna = (m: Parameters<typeof aggiornaApertura>[1]) => aggiornaApertura(a.id, m);

  return (
    <Richiudibile titolo={nome} className="stanza-elemento">
      <SceltaOpzioni
        legenda={t.aperture.parete}
        opzioni={PARETI.map((p) => ({ valore: p, etichetta: t.aperture.pareti[p] }))}
        valore={a.parete}
        onCambia={(parete) => aggiorna({ parete })}
        aspetto="compatta"
      />
      <Slider
        etichetta={t.aperture.posizione.etichetta}
        etichettaTesto={t.aperture.posizione.etichetta}
        valore={a.posizioneM}
        {...limiti.posizioneM}
        unita={t.unita.metri}
        aiuto={t.aperture.posizione.aiuto}
        onCambia={(posizioneM) => aggiorna({ posizioneM })}
      />
      <Slider
        etichetta={t.aperture.larghezza.etichetta}
        etichettaTesto={t.aperture.larghezza.etichetta}
        valore={a.larghezzaM}
        {...limiti.larghezzaM}
        unita={t.unita.metri}
        aiuto={t.aperture.larghezza.aiuto}
        onCambia={(larghezzaM) => aggiorna({ larghezzaM })}
      />
      <Slider
        etichetta={t.aperture.altezza.etichetta}
        etichettaTesto={t.aperture.altezza.etichetta}
        valore={a.altezzaM}
        {...limiti.altezzaM}
        unita={t.unita.metri}
        aiuto={t.aperture.altezza.aiuto}
        onCambia={(altezzaM) => aggiorna({ altezzaM })}
      />
      {/* Le porte partono sempre dal pavimento: il campo serve solo alle finestre. */}
      {a.tipo === 'finestra' && (
        <Slider
          etichetta={t.aperture.altezzaDalPavimento.etichetta}
          etichettaTesto={t.aperture.altezzaDalPavimento.etichetta}
          valore={a.altezzaDalPavimentoM}
          {...limiti.altezzaDalPavimentoM}
          unita={t.unita.metri}
          aiuto={t.aperture.altezzaDalPavimento.aiuto}
          onCambia={(altezzaDalPavimentoM) => aggiorna({ altezzaDalPavimentoM })}
        />
      )}

      <SceltaOpzioni
        legenda={t.aperture.vetro.legenda}
        opzioni={VETRI.map((v) => ({ valore: v, etichetta: t.aperture.vetro[v] }))}
        valore={a.vetro}
        onCambia={(vetro) => aggiorna({ vetro })}
        aspetto="compatta"
      />
      <p className="nota">
        <TestoConTermini testo={t.aperture.vetro.spiegazione} />
      </p>

      <SceltaOpzioni
        legenda={t.aperture.oscurante.legenda}
        opzioni={OSCURANTI.map((o) => ({ valore: o, etichetta: t.aperture.oscurante[o] }))}
        valore={a.oscurante.tipo}
        onCambia={(tipo) => aggiorna({ oscurante: { tipo } })}
        aspetto="compatta"
      />
      <p className="nota">
        <TestoConTermini testo={t.aperture.oscurante.spiegazione} />
      </p>
      {a.oscurante.tipo !== 'nessuno' && (
        // Nello stato è una frazione 0–1, qui si mostra in percentuale.
        <Slider
          etichetta={t.aperture.oscurante.apertura.etichetta}
          etichettaTesto={t.aperture.oscurante.apertura.etichetta}
          valore={Math.round(a.oscurante.apertura * 100)}
          min={LIMITI_STANZA.aperturaOscurante.min * 100}
          max={LIMITI_STANZA.aperturaOscurante.max * 100}
          passo={LIMITI_STANZA.aperturaOscurante.passo * 100}
          unita={t.unita.percento}
          aiuto={t.aperture.oscurante.apertura.aiuto}
          onCambia={(v) => aggiorna({ oscurante: { apertura: v / 100 } })}
        />
      )}

      {a.tipo === 'porta' && (
        <Interruttore
          etichetta={t.aperture.aperta.etichetta}
          attivo={a.aperta}
          aiuto={t.aperture.aperta.aiuto}
          onCambia={(aperta) => aggiorna({ aperta })}
        />
      )}

      <button
        type="button"
        className="stanza-rimuovi"
        aria-label={formatta(t.aperture.rimuoviEtichetta, { nome })}
        onClick={() => rimuoviApertura(a.id)}
      >
        {t.aperture.rimuovi}
      </button>
    </Richiudibile>
  );
}

function SezioneFinestrePorte() {
  const stanza = useApp((s) => s.progetto.stanza);
  const { aperture } = stanza;
  const indice = (idApertura: string) => aperture.findIndex((a) => a.id === idApertura);

  return (
    <Richiudibile
      livello={3}
      className="gruppo-parametri stanza-sezione"
      titolo={t.aperture.titolo}
      riassunto={riassuntoAperture(stanza)}
    >
      <p>{t.aperture.introduzione}</p>
      {aperture.length === 0 ? (
        <p className="nota">{t.aperture.nessuna}</p>
      ) : (
        <div className="stanza-elenco">
          {aperture.map((a, i) => (
            <SchedaApertura key={a.id} apertura={a} indice={i} />
          ))}
        </div>
      )}

      {apertureSovrapposte(stanza).map(([idA, idB]) => {
        const ia = indice(idA);
        const ib = indice(idB);
        const a = aperture[ia];
        const b = aperture[ib];
        if (!a || !b) return null;
        return (
          <Warning
            key={`${idA}-${idB}`}
            livello="attenzione"
            titolo={t.aperture.sovrapposte.titolo}
          >
            {formatta(t.aperture.sovrapposte.testo, {
              a: nomeApertura(a, ia),
              b: nomeApertura(b, ib),
            })}
          </Warning>
        );
      })}

      <div className="stanza-azioni">
        <button type="button" onClick={() => aggiungiApertura('finestra')}>
          {t.aperture.aggiungiFinestra}
        </button>
        <button type="button" onClick={() => aggiungiApertura('porta')}>
          {t.aperture.aggiungiPorta}
        </button>
      </div>
    </Richiudibile>
  );
}

// ── Mobili ──────────────────────────────────────────────────────────────────

const MISURE_ARREDO = ['larghezzaM', 'profonditaM', 'altezzaM'] as const;
const TESTI_MISURE_ARREDO = {
  larghezzaM: t.arredi.larghezza,
  profonditaM: t.arredi.profondita,
  altezzaM: t.arredi.altezza,
} as const;

interface SchedaArredoProps {
  arredo: Arredo;
  indice: number;
  aperto: boolean;
  onCambia: (aperto: boolean) => void;
}

function SchedaArredo({ arredo: a, indice, aperto, onCambia }: SchedaArredoProps) {
  const limiti = limitiPosizione(useApp((s) => s.progetto.stanza));
  const nome = nomeArredo(a, indice);

  return (
    <Richiudibile titolo={nome} className="stanza-elemento" aperto={aperto} onCambia={onCambia}>
      {/* Prima le misure del mobile, poi la rotazione, infine dove sta nella stanza. */}
      {MISURE_ARREDO.map((chiave) => (
        <Slider
          key={chiave}
          etichetta={TESTI_MISURE_ARREDO[chiave].etichetta}
          etichettaTesto={TESTI_MISURE_ARREDO[chiave].etichetta}
          valore={a[chiave]}
          {...LIMITI_STANZA.misuraArredoM}
          unita={t.unita.metri}
          aiuto={TESTI_MISURE_ARREDO[chiave].aiuto}
          onCambia={(v) => aggiornaArredo(a.id, { [chiave]: v })}
        />
      ))}
      <Slider
        etichetta={t.arredi.rotazione.etichetta}
        etichettaTesto={t.arredi.rotazione.etichetta}
        valore={a.rotazioneDeg}
        {...LIMITI_STANZA.rotazioneDeg}
        unita={t.unita.gradi}
        aiuto={t.arredi.rotazione.aiuto}
        onCambia={(rotazioneDeg) => aggiornaArredo(a.id, { rotazioneDeg })}
      />
      <Slider
        etichetta={t.arredi.x.etichetta}
        etichettaTesto={t.arredi.x.etichetta}
        valore={a.xM}
        {...limiti.xM}
        unita={t.unita.metri}
        aiuto={t.arredi.x.aiuto}
        onCambia={(xM) => aggiornaArredo(a.id, { xM })}
      />
      <Slider
        etichetta={t.arredi.y.etichetta}
        etichettaTesto={t.arredi.y.etichetta}
        valore={a.yM}
        {...limiti.yM}
        unita={t.unita.metri}
        aiuto={t.arredi.y.aiuto}
        onCambia={(yM) => aggiornaArredo(a.id, { yM })}
      />
      <button
        type="button"
        className="stanza-rimuovi"
        aria-label={formatta(t.arredi.rimuoviEtichetta, { nome })}
        onClick={() => rimuoviArredo(a.id)}
      >
        {t.arredi.rimuovi}
      </button>
    </Richiudibile>
  );
}

function SezioneArredi() {
  const id = useId();
  const stanza = useApp((s) => s.progetto.stanza);
  const { arredi } = stanza;
  // Una scheda aperta alla volta: l'elenco resta corto anche con molti mobili.
  const [apertoId, setApertoId] = useState<string | null>(null);

  const aggiungi = (tipo: TipoArredo) => {
    aggiungiArredo(tipo);
    // Il mobile nuovo è l'ultimo dell'elenco: si apre subito la sua scheda.
    setApertoId(useApp.getState().progetto.stanza.arredi.at(-1)?.id ?? null);
  };

  return (
    <Richiudibile
      livello={3}
      className="gruppo-parametri stanza-sezione"
      titolo={t.arredi.titolo}
      riassunto={riassuntoArredi(stanza)}
    >
      <p>{t.arredi.introduzione}</p>

      <div className="stanza-aggiungi" role="group" aria-labelledby={`${id}-aggiungi`}>
        <span id={`${id}-aggiungi`} className="stanza-aggiungi-titolo">
          {t.arredi.tipoNuovo}
        </span>
        <div className="stanza-aggiungi-pulsanti">
          {ARREDI.map((tipo) => (
            <button
              key={tipo}
              type="button"
              aria-label={formatta(t.arredi.aggiungiEtichetta, { tipo: t.arredi.tipi[tipo] })}
              onClick={() => aggiungi(tipo)}
            >
              {formatta(t.arredi.aggiungiTipo, { tipo: t.arredi.tipi[tipo] })}
            </button>
          ))}
        </div>
        <p className="nota">{t.arredi.suggerimento}</p>
      </div>

      {arredi.length === 0 ? (
        <p className="nota">{t.arredi.nessuno}</p>
      ) : (
        <div className="stanza-elenco">
          {arredi.map((a, i) => (
            <SchedaArredo
              key={a.id}
              arredo={a}
              indice={i}
              aperto={apertoId === a.id}
              onCambia={(aperto) => setApertoId(aperto ? a.id : null)}
            />
          ))}
        </div>
      )}
    </Richiudibile>
  );
}

// ── Posizione della lampada ─────────────────────────────────────────────────

function SezionePosizioneLampada() {
  const stanza = useApp((s) => s.progetto.stanza);
  const appesa = useApp((s) => s.progetto.lampada.tipo === 'sospensione');
  const { lampada } = stanza;
  const limiti = limitiPosizione(stanza);

  return (
    <Richiudibile livello={3} className="gruppo-parametri stanza-sezione" titolo={t.lampada.titolo}>
      <p>{t.lampada.introduzione}</p>
      <Slider
        etichetta={t.lampada.x.etichetta}
        etichettaTesto={t.lampada.x.etichetta}
        valore={lampada.xM}
        {...limiti.xM}
        unita={t.unita.metri}
        aiuto={t.lampada.x.aiuto}
        onCambia={(xM) => spostaLampada({ xM })}
      />
      <Slider
        etichetta={t.lampada.y.etichetta}
        etichettaTesto={t.lampada.y.etichetta}
        valore={lampada.yM}
        {...limiti.yM}
        unita={t.unita.metri}
        aiuto={t.lampada.y.aiuto}
        onCambia={(yM) => spostaLampada({ yM })}
      />
      <Slider
        etichetta={t.lampada.rotazione.etichetta}
        etichettaTesto={t.lampada.rotazione.etichetta}
        valore={lampada.rotazioneDeg}
        {...LIMITI_STANZA.rotazioneDeg}
        unita={t.unita.gradi}
        aiuto={t.lampada.rotazione.aiuto}
        onCambia={(rotazioneDeg) => spostaLampada({ rotazioneDeg })}
      />
      <p className="nota" aria-live="polite">
        {formatta(appesa ? t.lampada.quotaSoffitto : t.lampada.quota, {
          valore: formattaNumero(lampada.zM, 2),
        })}
      </p>
    </Richiudibile>
  );
}

// ── Luce della lampada ──────────────────────────────────────────────────────

/** Le regolazioni della luce dello step 3, per provarle direttamente nella stanza. */
function SezioneLuce() {
  const luce = useApp((s) => s.progetto.lampadina);
  const scelta = lampadinaScelta(luce);
  const vaiAStep = useApp((s) => s.vaiAStep);
  const l = testi.passoLampadina.luce;

  return (
    <Richiudibile
      livello={3}
      className="gruppo-parametri stanza-sezione"
      titolo={t.lampada.luce.titolo}
      riassunto={riassuntoLuce(luce)}
    >
      {scelta ? (
        <>
          <p>{t.lampada.luce.introduzione}</p>
          <p className="lampadina-scelta">
            {formatta(l.lampadinaScelta, { nome: `${scelta.brand} ${scelta.model}` })}
          </p>
          <ControlliLuce lampadina={scelta} />
        </>
      ) : (
        <>
          <p className="nota">{t.lampada.luce.nessuna}</p>
          <button type="button" onClick={() => vaiAStep(ID_STEP.indexOf('lampadina'))}>
            {t.lampada.luce.vaiAllaLampadina}
          </button>
        </>
      )}
    </Richiudibile>
  );
}

// ── Posizione geografica e orientamento ─────────────────────────────────────

interface CampoValoreProps<T> {
  etichetta: string;
  aiuto: string;
  valore: T;
  /** Testo mostrato per un valore (anche dopo l'uscita dal campo). */
  testoDa: (valore: T) => string;
  /** Valore letto dal testo; undefined se il testo non è valido. */
  leggi: (testo: string) => T | undefined;
  onCambia: (valore: T) => void;
  messaggioErrore: string;
  /** Nota sotto il campo quando non c'è errore (es. «Non indicata» per un campo vuoto). */
  nota?: string;
  inputMode?: 'decimal' | 'text';
}

/**
 * Campo di testo con un valore controllato: il testo scritto resta com'è mentre si digita (anche
 * a metà, es. «41,» o «#F4»), nello stato va solo un valore valido. Usato per coordinate, LRV e
 * colori HEX.
 */
function CampoValore<T>({
  etichetta,
  aiuto,
  valore,
  testoDa,
  leggi,
  onCambia,
  messaggioErrore,
  nota,
  inputMode = 'text',
}: CampoValoreProps<T>) {
  const id = useId();
  const [testo, setTesto] = useState(() => testoDa(valore));
  const [valoreVisto, setValoreVisto] = useState(valore);

  // Valore cambiato da fuori (progetto caricato, valore riportato nei limiti, preset scelto): si
  // riallinea il testo durante il render, come suggerisce React per lo stato derivato.
  if (valore !== valoreVisto) {
    setValoreVisto(valore);
    if (leggi(testo) !== valore) setTesto(testoDa(valore));
  }
  const errore = leggi(testo) === undefined;

  return (
    <div className={`stanza-campo${errore ? ' stanza-campo--errore' : ''}`}>
      <span className="stanza-riga">
        <label htmlFor={id}>{etichetta}</label>
        <Tooltip argomento={etichetta}>{aiuto}</Tooltip>
      </span>
      <input
        id={id}
        type="text"
        inputMode={inputMode}
        autoComplete="off"
        spellCheck={false}
        value={testo}
        aria-invalid={errore}
        aria-describedby={`${id}-stato`}
        onChange={(e) => {
          setTesto(e.target.value);
          const letto = leggi(e.target.value);
          if (letto !== undefined) onCambia(letto);
        }}
        onBlur={() => setTesto(testoDa(valore))}
      />
      <span id={`${id}-stato`} className={errore ? 'campo-errore' : 'nota'}>
        {errore ? messaggioErrore : (nota ?? '')}
      </span>
    </div>
  );
}

/** Coordinata in gradi: vuoto = null (non indicata). */
const testoCoordinata = (v: number | null) =>
  v === null ? '' : formattaNumero(v, 4).replace(/,?0+$/, '');
const leggiCoordinata = (testo: string): number | null | undefined =>
  testo.trim() === '' ? null : (leggiNumero(testo) ?? undefined);

const DIREZIONI = ['n', 'ne', 'e', 'se', 's', 'so', 'o', 'no'] as const;
const PUNTI_CARDINALI = [
  ['nord', 0],
  ['est', 90],
  ['sud', 180],
  ['ovest', 270],
] as const;

/**
 * Bussola vista dall'alto, disposta come la pianta dell'anteprima: la stanza è ferma con la
 * parete frontale in basso (segmento spesso, dello stesso colore del contorno nel 3D) e i punti
 * cardinali girano intorno. Con orientamento 90° (parete frontale verso est) la «E» sta in basso,
 * davanti alla parete frontale.
 */
function Bussola({ gradi }: { gradi: number }) {
  // Ottavo più vicino: 0 = nord, 1 = nord-est, …
  const direzione = t.geo.bussola.direzioni[DIREZIONI[Math.round(gradi / 45) % 8] ?? 'n'];
  // Dalla stanza (y verso la parete di fondo) allo schermo (y verso il basso).
  const punto = (azimut: number, raggio: number) => {
    const [dx, dy] = direzioneAzimut(gradi, azimut);
    return { x: 60 + raggio * dx, y: 60 - raggio * dy };
  };
  const nord = punto(0, 34);
  const base1 = punto(-12, 14);
  const base2 = punto(12, 14);

  return (
    <svg
      className="stanza-bussola"
      role="img"
      aria-label={formatta(t.geo.bussola.etichetta, { direzione, gradi: Math.round(gradi) })}
      viewBox="0 0 120 120"
      width="140"
      height="140"
    >
      <circle cx="60" cy="60" r="56" className="stanza-bussola-cerchio" />
      <rect x="44" y="44" width="32" height="32" className="stanza-bussola-stanza" />
      <line x1="44" y1="76" x2="76" y2="76" className="stanza-bussola-parete" />
      <polygon
        points={`${nord.x},${nord.y} ${base1.x},${base1.y} ${base2.x},${base2.y}`}
        className="stanza-bussola-nord"
      />
      {PUNTI_CARDINALI.map(([chiave, azimut]) => {
        const p = punto(azimut, 47);
        return (
          <text
            key={chiave}
            x={p.x}
            y={p.y}
            textAnchor="middle"
            dominantBaseline="central"
            className={chiave === 'nord' ? 'stanza-bussola-lettera--nord' : undefined}
          >
            {t.geo.bussola[chiave]}
          </text>
        );
      })}
    </svg>
  );
}

/**
 * Coordinate da OpenStreetMap su richiesta dell'utente: il pulsante apre la ricerca della città
 * sul sito (nessuna chiamata automatica da Lampalux), e l'indirizzo della mappa incollato qui
 * compila latitudine e longitudine.
 */
function CoordinateDaOsm({ citta }: { citta: string }) {
  const id = useId();
  const [indirizzo, setIndirizzo] = useState('');
  const [lette, setLette] = useState<{ lat: number; lon: number } | null>(null);
  const o = t.geo.osm;
  const errore = indirizzo.trim() !== '' && lette === null;

  return (
    <div className="stanza-osm">
      <LinkEsterno
        className="stanza-osm-link"
        href={indirizzoRicercaOsm(citta)}
        aria-label={formatta(o.apriEtichetta, { citta })}
      >
        {formatta(o.apri, { citta })}
      </LinkEsterno>
      <p className="nota">{o.nota}</p>
      <div className={`stanza-campo${errore ? ' stanza-campo--errore' : ''}`}>
        <span className="stanza-riga">
          <label htmlFor={id}>{o.incolla.etichetta}</label>
          <Tooltip argomento={o.incolla.etichetta}>{o.incolla.aiuto}</Tooltip>
        </span>
        <input
          id={id}
          type="url"
          inputMode="url"
          autoComplete="off"
          spellCheck={false}
          value={indirizzo}
          aria-invalid={errore}
          aria-describedby={`${id}-stato`}
          onChange={(e) => {
            setIndirizzo(e.target.value);
            const coordinate = coordinateDaIndirizzoOsm(e.target.value);
            setLette(coordinate);
            if (coordinate) impostaGeo({ latitudine: coordinate.lat, longitudine: coordinate.lon });
          }}
        />
        <span id={`${id}-stato`} className={errore ? 'campo-errore' : 'nota'} aria-live="polite">
          {errore
            ? o.nonValido
            : lette
              ? formatta(o.lette, {
                  lat: testoCoordinata(lette.lat),
                  lon: testoCoordinata(lette.lon),
                })
              : ''}
        </span>
      </div>
    </div>
  );
}

function SezioneGeo() {
  const id = useId();
  const geo = useApp((s) => s.progetto.stanza.geo);
  // Sezione aperta = nella stanza 3D si vedono la parete frontale illuminata e il nord.
  const aperta = useApp((s) => s.evidenziaOrientamento);
  const imposta = useApp((s) => s.impostaEvidenziaOrientamento);
  useEffect(() => () => imposta(false), [imposta]);

  return (
    <Richiudibile
      livello={3}
      className="gruppo-parametri stanza-sezione"
      titolo={t.geo.titolo}
      riassunto={riassuntoLuogo({ geo })}
      aperto={aperta}
      onCambia={imposta}
    >
      <p>{t.geo.introduzione}</p>

      <div className="stanza-campo">
        <span className="stanza-riga">
          <label htmlFor={`${id}-citta`}>{t.geo.citta.etichetta}</label>
          <Tooltip argomento={t.geo.citta.etichetta}>{t.geo.citta.aiuto}</Tooltip>
        </span>
        <input
          id={`${id}-citta`}
          type="text"
          autoComplete="address-level2"
          value={geo.citta}
          onChange={(e) => impostaGeo({ citta: e.target.value })}
        />
      </div>
      {geo.citta.trim() !== '' && <CoordinateDaOsm citta={geo.citta.trim()} />}
      <CampoValore
        etichetta={t.geo.latitudine.etichetta}
        aiuto={t.geo.latitudine.aiuto}
        valore={geo.latitudine}
        testoDa={testoCoordinata}
        leggi={leggiCoordinata}
        onCambia={(latitudine) => impostaGeo({ latitudine })}
        messaggioErrore={t.geo.numeroNonValido}
        nota={geo.latitudine === null ? t.geo.campoVuoto : undefined}
        inputMode="decimal"
      />
      <CampoValore
        etichetta={t.geo.longitudine.etichetta}
        aiuto={t.geo.longitudine.aiuto}
        valore={geo.longitudine}
        testoDa={testoCoordinata}
        leggi={leggiCoordinata}
        onCambia={(longitudine) => impostaGeo({ longitudine })}
        messaggioErrore={t.geo.numeroNonValido}
        nota={geo.longitudine === null ? t.geo.campoVuoto : undefined}
        inputMode="decimal"
      />

      <Slider
        etichetta={<TestoConTermini testo={t.geo.orientamento.etichetta} />}
        etichettaTesto={t.geo.orientamento.etichettaTesto}
        valore={geo.orientamentoNordDeg}
        {...LIMITI_STANZA.orientamentoNordDeg}
        unita={t.unita.gradi}
        aiuto={t.geo.orientamento.aiuto}
        onCambia={(orientamentoNordDeg) => impostaGeo({ orientamentoNordDeg })}
      />
      <Bussola gradi={geo.orientamentoNordDeg} />
      <p className="nota">{t.geo.bussola.legenda}</p>
    </Richiudibile>
  );
}

// ── Step ────────────────────────────────────────────────────────────────────

/** Step 5: tipo di stanza, misure, superfici, aperture, mobili, lampada, posizione geografica. */
export function Step5Stanza() {
  return (
    <section className="step" aria-labelledby="titolo-step-stanza">
      <IntestazioneStep id="stanza" />
      <SezionePreset />
      <SezioneMisure />
      <SezioneSuperfici />
      <SezioneFinestrePorte />
      <SezioneArredi />
      <SezionePosizioneLampada />
      <SezioneLuce />
      <SezioneGeo />
    </section>
  );
}
