/**
 * Step 7 – Esporta e stampa.
 * In evidenza i file da stampare; sotto le impostazioni di stampa, gli altri file e le istruzioni
 * per lo slicer.
 */
import { lazy, Suspense, useState } from 'react';
import { useApp } from '../store/progetto.ts';
import { useEsitoGeometria } from '../store/esitoGeometria.ts';
import { useMappaParalume } from '../render/useMappaParalume.ts';
import {
  multimaterialeDopoCambioStampante,
  SISTEMI_MULTIMATERIALE,
  FAMIGLIE_3MF,
} from '../data/multimateriale.ts';
import { nomeFamiglia, nomeSistema } from '../i18n/nomiMultimateriale.ts';
import { stampantePerId, STAMPANTI, UGELLO_SE_NON_DICHIARATO_MM } from '../data/stampante.ts';
import { guidaStampa } from '../export/3mf/guida.ts';
import { filamentiProgetto, modoColore } from '../export/3mf/index.ts';
import { vaniFatti } from '../export/alimentazione.ts';
import { scaricaFile } from '../export/scarica.ts';
import { baseNomeFile } from '../store/fileProgetto.ts';
import { immagineSalvabile, salvaImmagine, useRealistica } from '../store/realistica.ts';
import { esportaPezzi, esporta3mf, esportaProgettoCorrente } from '../store/azioniProgetto.ts';
import {
  campionaGriglia,
  intensitaLampada,
  type DatiFileFotometrico,
} from '../export/fotometria.ts';
import { fileIes } from '../export/ies.ts';
import { fileLdt } from '../export/ldt.ts';
import { lampadinaScelta } from '../render/luceLampadina.ts';
import { lampadinaInUso } from '../store/alimentazione.ts';
import type { Progetto } from '../store/schema.ts';
import { formatta } from '../i18n/formatta.ts';
import { formattaNumero } from '../ui/numeri.ts';
import testi from '../i18n/testi.ts';
import { GlossaryTerm } from '../ui/GlossaryTerm.tsx';
import { Richiudibile } from '../ui/Richiudibile.tsx';
import { Interruttore } from '../ui/Interruttore.tsx';
import { SceltaOpzioni } from '../ui/SceltaOpzioni.tsx';
import { Tooltip } from '../ui/Tooltip.tsx';
import { TestoConTermini } from '../ui/TestoConTermini.tsx';
import { SourceLink } from '../ui/SourceLink.tsx';
import { AvvisiGeometria } from './AvvisiGeometria.tsx';
import { TestoRigaGuida } from './TestoRigaGuida.tsx';
import { IntestazioneStep } from './IntestazioneStep.tsx';
import { FinestraGuidaStampa } from '../app/FinestraGuidaStampa.tsx';

// Porta con sé i calcoli del confronto: si carica solo quando si apre.
const SchedaLampada = lazy(() => import('../app/SchedaLampada.tsx'));

const mm = (n: number) => formattaNumero(n, 0);

/** Lampadina scelta, anche dell'utente, con i lumen dell'alimentazione in uso; campi nulli se manca. */
const lampadinaPerFile = ({ lampada, lampadina }: Progetto) =>
  lampadinaInUso(lampadinaScelta(lampadina), lampada) ?? {
    model: '',
    code: '',
    lumen: null,
    watt: null,
  };

/** Marca e modello, senza ripetere la marca se il modello la dice già. */
const nomeCompleto = ({ marca, modello }: (typeof STAMPANTI)[number]) =>
  modello.includes(marca.split(' ')[0] ?? marca) ? modello : `${marca} ${modello}`;

export function Step7Export() {
  const progetto = useApp((s) => s.progetto);
  const aggiorna = useApp((s) => s.aggiornaSezione);
  const esportazione = progetto.export;
  const { stampante, sistemaMultimateriale, slicer, dividiInParti } = esportazione;

  const esiti = useEsitoGeometria();
  const { datiSupporto } = esiti;
  const mappa = useMappaParalume();

  const [scaricando, setScaricando] = useState<Record<string, boolean>>({});
  const [guida, setGuida] = useState<ReturnType<typeof guidaStampa> | null>(null);
  const [mostraGuida, setMostraGuida] = useState(false);
  // Esito dell'ultimo export 3MF: se è riuscito va in cima alla guida, se è fallito sotto il pulsante.
  const [avvisoGuida, setAvvisoGuida] = useState('');
  const [errore3mf, setErrore3mf] = useState('');
  // Esito dell'ultimo export STL e nota del PNG, scritti sotto il pulsante (niente alert).
  const [esitoStl, setEsitoStl] = useState('');
  const [notaPng, setNotaPng] = useState('');
  const [mostraScheda, setMostraScheda] = useState(false);

  // Isole sospese: bloccano l'STL.
  const isole = esiti.paralume.errore ? null : (esiti.isole?.numero ?? 0) > 0 ? esiti.isole : null;
  const bloccatoStl = isole != null;

  // La luce è pronta solo se il gobo ha calcolato la mappa.
  const luceDisponibile = mappa.ok;
  // Il motivo vero (lampadina, spenta, materiale…), come nel pannello dei risultati.
  const motivoSenzaLuce = mappa.ok
    ? null
    : testi.passoSimulazione.risultati.luce.motivi[mappa.motivo];

  const modello = stampantePerId(stampante.id);
  const nomeStampante = modello ? nomeCompleto(modello) : testi.passoTipo.stampante.personalizzata;
  const nomeSlicer = nomeFamiglia(slicer);

  // ── Stampa ──────────────────────────────────────────────────────

  const cambiaStampante = (id: string) => {
    aggiorna('export', {
      stampante: { ...stampante, id },
      ...multimaterialeDopoCambioStampante(id, {
        sistemaMultimateriale,
        slicer,
      }),
    });
  };

  const STAMPANTI_MARCA = [...new Set(STAMPANTI.map((s) => s.marca))].map((marca) => ({
    marca,
    stampanti: STAMPANTI.filter((s) => s.marca === marca),
  }));

  // ── Download: STL ──────────────────────────────────────────────

  const scaricaStl = async () => {
    if (scaricando.stl) return;
    setScaricando((p) => ({ ...p, stl: true }));
    setEsitoStl('');
    try {
      setEsitoStl(await esportaPezzi());
    } finally {
      setScaricando((p) => ({ ...p, stl: false }));
    }
  };

  // ── Download: 3MF ──────────────────────────────────────────────

  const scarica3mf = async () => {
    if (scaricando.treMf) return;
    setScaricando((p) => ({ ...p, treMf: true }));
    setErrore3mf('');
    try {
      const { messaggio, guida: g } = await esporta3mf();
      if (g) {
        setGuida(g);
        setAvvisoGuida(messaggio);
        setMostraGuida(true);
      } else {
        setErrore3mf(messaggio);
      }
    } finally {
      setScaricando((p) => ({ ...p, treMf: false }));
    }
  };

  // ── Download: IES ──────────────────────────────────────────────

  const scaricaIes = async () => {
    if (!luceDisponibile || scaricando.ies) return;
    setScaricando((p) => ({ ...p, ies: true }));
    try {
      if (!mappa.ok) return;
      const luce = intensitaLampada(mappa);
      const griglia = campionaGriglia(luce);
      const db = lampadinaPerFile(progetto);
      const ingombro = {
        x: progetto.paralume.diametroMm,
        y: progetto.paralume.diametroMm,
        z: progetto.paralume.altezzaMm,
      };
      const dati: DatiFileFotometrico = {
        nomeProgetto: progetto.meta.nome,
        lampadina: db.model || db.code || '—',
        flussoLampadinaLm: db.lumen ?? 0,
        potenzaW: db.watt,
        ingombroMm: ingombro,
        data: new Date(progetto.meta.modificatoIl),
      };
      const contenuto = fileIes(griglia, dati);
      const blob = new Blob([contenuto], { type: 'text/plain' });
      scaricaFile(blob, `${baseNomeFile(progetto)}.ies`);
    } finally {
      setScaricando((p) => ({ ...p, ies: false }));
    }
  };

  // ── Download: LDT ──────────────────────────────────────────────

  const scaricaLdt = async () => {
    if (!luceDisponibile || scaricando.ldt) return;
    setScaricando((p) => ({ ...p, ldt: true }));
    try {
      if (!mappa.ok) return;
      const luce = intensitaLampada(mappa);
      const griglia = campionaGriglia(luce);
      const db = lampadinaPerFile(progetto);
      const ingombro = {
        x: progetto.paralume.diametroMm,
        y: progetto.paralume.diametroMm,
        z: progetto.paralume.altezzaMm,
      };
      const dati: DatiFileFotometrico = {
        nomeProgetto: progetto.meta.nome,
        lampadina: db.model || db.code || '—',
        flussoLampadinaLm: db.lumen ?? 0,
        potenzaW: db.watt,
        ingombroMm: ingombro,
        data: new Date(progetto.meta.modificatoIl),
      };
      const contenuto = fileLdt(griglia, dati);
      const blob = new Blob([contenuto], { type: 'text/plain' });
      scaricaFile(blob, `${baseNomeFile(progetto)}.ldt`);
    } finally {
      setScaricando((p) => ({ ...p, ldt: false }));
    }
  };

  // ── Download: PNG ──────────────────────────────────────────────

  // Stesso salvataggio del pulsante «Salva immagine (PNG)» sopra l'anteprima (store/realistica):
  // nello step 7 l'anteprima è sempre la vista veloce. Senza anteprima 3D il pulsante è spento.
  const pngSalvabile = useRealistica(immagineSalvabile);
  const scaricaPng = async () => {
    if (scaricando.png) return;
    setScaricando((p) => ({ ...p, png: true }));
    try {
      const esito = await salvaImmagine();
      setNotaPng(
        esito === testi.anteprima.realistica.salvaErrore
          ? esito
          : `${esito} ${testi.passoExport.pngNota}`,
      );
    } finally {
      setScaricando((p) => ({ ...p, png: false }));
    }
  };

  // ── Download: JSON ─────────────────────────────────────────────

  const scaricaJson = () => {
    esportaProgettoCorrente();
  };

  // ── Istruzioni nello slicer ────────────────────────────────────

  const generaGuida = () => {
    // Usa guidaStampa con i parametri attuali.
    return guidaStampa({
      progetto,
      modo: modoColore(progetto),
      filamenti: filamentiProgetto(progetto, datiSupporto?.parti ?? []),
      piatti: [],
      lunghezzaTuboMm: null,
      capovolta: progetto.lampada.tipo === 'sospensione' || progetto.lampada.tipo === 'piantana',
      diviso: dividiInParti,
      // Il diffusore si stampa se è acceso e la geometria ha trovato posto per la guida.
      diffusoreStampato:
        progetto.paralume.diffusore.attivo &&
        !esiti.paralume.avvisi.includes('diffusore_senza_guida'),
      vani: vaniFatti(datiSupporto?.parti ?? []),
    });
  };

  return (
    <section className="step" aria-labelledby="titolo-step-export">
      <IntestazioneStep id="export" />

      {/* ── File da stampare, in evidenza ────────────────────── */}
      <section className="gruppo-parametri export-principale" aria-labelledby="titolo-file-stampa">
        <h3 id="titolo-file-stampa">{testi.passoExport.titoloPrincipale}</h3>
        <p className="nota">
          {formatta(testi.passoExport.perChi, { stampante: nomeStampante, slicer: nomeSlicer })}
        </p>
        <AvvisiGeometria parti={['paralume']} />
        {/* 3MF */}
        <div className="export-item">
          <div>
            <strong>
              <GlossaryTerm id="3mf">{testi.passoExport.treMfNome}</GlossaryTerm>
            </strong>
            <Tooltip argomento={testi.passoExport.treMfAiuto}>
              {testi.passoExport.treMfAiuto}
            </Tooltip>
          </div>
          <button className="primario" onClick={scarica3mf} disabled={scaricando.treMf}>
            {scaricando.treMf ? testi.progetto.treMfInCorso : testi.progetto.esporta3mf}
          </button>
          {errore3mf && (
            <p className="motivo-scarica" role="alert">
              {errore3mf}
            </p>
          )}
        </div>
        {/* STL */}
        <div className="export-item">
          <div>
            <strong>
              <GlossaryTerm id="stl">{testi.passoExport.stlNome}</GlossaryTerm>
            </strong>
            <Tooltip argomento={testi.passoExport.stlAiuto}>{testi.passoExport.stlAiuto}</Tooltip>
          </div>
          <button onClick={scaricaStl} disabled={bloccatoStl || scaricando.stl}>
            {scaricando.stl
              ? testi.progetto.stlInCorso
              : bloccatoStl
                ? testi.passoExport.stlBloccato
                : testi.progetto.esportaStl}
          </button>
          {esitoStl && (
            <p className="motivo-scarica" role="status">
              {esitoStl}
            </p>
          )}
        </div>
        {/* Scheda riepilogativa */}
        <div className="export-item">
          <div>
            <strong>{testi.scheda.apriNome}</strong>
            <Tooltip argomento={testi.scheda.apriNome}>{testi.scheda.apriAiuto}</Tooltip>
          </div>
          <button onClick={() => setMostraScheda(true)}>{testi.scheda.apri}</button>
        </div>
      </section>

      {/* ── Sezione: Stampa ──────────────────────────────────── */}
      <Richiudibile
        livello={3}
        className="gruppo-parametri"
        titolo={testi.passoExport.titoloStampa}
        riassunto={nomeStampante}
      >
        <p className="nota">{testi.passoExport.introduzioneStampa}</p>

        {/* Scelta stampante */}
        <div className="campo-stampante">
          <label htmlFor="export-stampante">{testi.passoTipo.stampante.etichetta}</label>
          <select
            id="export-stampante"
            value={stampante.id}
            onChange={(e) => cambiaStampante(e.target.value)}
          >
            {STAMPANTI_MARCA.map(({ marca, stampanti }) => (
              <optgroup key={marca} label={marca}>
                {stampanti.map((s) => (
                  <option key={s.id} value={s.id}>
                    {nomeCompleto(s)}
                  </option>
                ))}
              </optgroup>
            ))}
            <option value="personalizzata">{testi.passoTipo.stampante.personalizzata}</option>
          </select>
        </div>

        {/* Scheda stampante */}
        {(() => {
          const s = stampantePerId(stampante.id);
          if (!s) return null;
          return (
            <p className="scheda-stampante">
              {formatta(testi.passoTipo.stampante.volume, {
                x: mm(s.volumeMm.x),
                y: mm(s.volumeMm.y),
                z: mm(s.volumeMm.z),
              })}{' '}
              {s.ugelloMm === null
                ? formatta(testi.passoTipo.stampante.ugelloNonDichiarato, {
                    ugello: formattaNumero(UGELLO_SE_NON_DICHIARATO_MM, 1),
                  })
                : formatta(testi.passoTipo.stampante.ugello, {
                    ugello: formattaNumero(s.ugelloMm, 1),
                  })}
              {s.sourceIds.map((fonte) => (
                <SourceLink key={fonte} id={fonte} />
              ))}
            </p>
          );
        })()}

        {/* Sistema multimateriale */}
        <SceltaOpzioni
          legenda={testi.passoExport.sistemaMultimateriale}
          valore={sistemaMultimateriale}
          opzioni={SISTEMI_MULTIMATERIALE.map((sistema) => ({
            valore: sistema.id,
            etichetta: nomeSistema(sistema),
            aiuto: sistema.note ?? '',
          }))}
          onCambia={(id: string) =>
            aggiorna('export', {
              sistemaMultimateriale: id,
            })
          }
          aspetto="schede"
        />

        {/* Slicer */}
        <SceltaOpzioni
          legenda={testi.passoExport.slicer}
          valore={slicer}
          opzioni={FAMIGLIE_3MF.map((id) => ({ valore: id, etichetta: nomeFamiglia(id) }))}
          onCambia={(val: 'bambu_orca' | 'prusaslicer' | '3mf_standard') =>
            aggiorna('export', { slicer: val })
          }
          aspetto="compatta"
        />

        {/* Dividi in parti */}
        <Interruttore
          etichetta={testi.passoExport.dividi}
          attivo={dividiInParti}
          onCambia={(v: boolean) => aggiorna('export', { dividiInParti: v })}
          aiuto={testi.passoExport.dividiAiuto}
        />
      </Richiudibile>

      {/* ── Sezione: Download ──────────────────────────────────── */}
      <Richiudibile
        livello={3}
        className="gruppo-parametri"
        titolo={testi.passoExport.titoloDownload}
      >
        <p className="nota">{testi.passoExport.introduzioneDownload}</p>

        <div className="export-lista">
          {/* IES */}
          <div className="export-item">
            <div>
              <strong>
                <GlossaryTerm id="ies">{testi.passoExport.iesNome}</GlossaryTerm>
              </strong>
              <Tooltip argomento={testi.passoExport.iesAiuto}>{testi.passoExport.iesAiuto}</Tooltip>
            </div>
            <button
              onClick={scaricaIes}
              disabled={!luceDisponibile || scaricando.ies}
              aria-describedby={!luceDisponibile ? 'ies-motivo' : undefined}
            >
              {scaricando.ies
                ? testi.passoExport.iesInCorso
                : !luceDisponibile
                  ? testi.passoExport.iesBloccato
                  : testi.passoExport.iesScarica}
            </button>
            {motivoSenzaLuce && (
              <p id="ies-motivo" className="motivo-scarica">
                <TestoConTermini testo={motivoSenzaLuce} />
              </p>
            )}
          </div>

          {/* LDT / EULUMDAT */}
          <div className="export-item">
            <div>
              <strong>
                <GlossaryTerm id="eulumdat">{testi.passoExport.ldtNome}</GlossaryTerm>
              </strong>
              <Tooltip argomento={testi.passoExport.ldtAiuto}>{testi.passoExport.ldtAiuto}</Tooltip>
            </div>
            <button
              onClick={scaricaLdt}
              disabled={!luceDisponibile || scaricando.ldt}
              aria-describedby={!luceDisponibile ? 'ldt-motivo' : undefined}
            >
              {scaricando.ldt
                ? testi.passoExport.ldtInCorso
                : !luceDisponibile
                  ? testi.passoExport.ldtBloccato
                  : testi.passoExport.ldtScarica}
            </button>
            {motivoSenzaLuce && (
              <p id="ldt-motivo" className="motivo-scarica">
                <TestoConTermini testo={motivoSenzaLuce} />
              </p>
            )}
          </div>

          {/* PNG */}
          <div className="export-item">
            <div>
              <strong>
                <GlossaryTerm id="png">{testi.passoExport.pngNome}</GlossaryTerm>
              </strong>
              <Tooltip argomento={testi.passoExport.pngAiuto}>{testi.passoExport.pngAiuto}</Tooltip>
            </div>
            <button onClick={scaricaPng} disabled={!pngSalvabile || scaricando.png}>
              {scaricando.png ? '…' : testi.passoExport.pngScarica}
            </button>
            {notaPng && (
              <p className="motivo-scarica" role="status">
                {notaPng}
              </p>
            )}
          </div>

          {/* JSON */}
          <div className="export-item">
            <div>
              <strong>
                <GlossaryTerm id="json">{testi.passoExport.jsonNome}</GlossaryTerm>
              </strong>
              <Tooltip argomento={testi.passoExport.jsonAiuto}>
                {testi.passoExport.jsonAiuto}
              </Tooltip>
            </div>
            <button onClick={scaricaJson}>{testi.passoExport.jsonScarica}</button>
          </div>
        </div>
      </Richiudibile>

      {/* ── Sezione: Nello slicer ──────────────────────────────── */}
      <Richiudibile
        livello={3}
        className="gruppo-parametri"
        titolo={testi.passoExport.titoloSlicer}
      >
        <p className="nota">{testi.passoExport.introduzioneSlicer}</p>
        {(() => {
          const g = generaGuida();
          if (!g) return null;
          return (
            <div className="slicer-istruzioni">
              {g.sezioni.map((sez, i) => {
                const righe = sez.righe.map((riga, j) => (
                  <p key={j} className="nota" style={{ marginLeft: riga.rientro ? '1.5rem' : 0 }}>
                    <TestoRigaGuida riga={riga} />
                  </p>
                ));
                // La prima parte della guida non ha titolo: si legge subito, senza un pulsante vuoto.
                return sez.titolo ? (
                  <Richiudibile key={i} livello={4} titolo={sez.titolo}>
                    {righe}
                  </Richiudibile>
                ) : (
                  <div key={i}>{righe}</div>
                );
              })}
            </div>
          );
        })()}
        <button
          onClick={() => {
            const g = generaGuida();
            if (g) {
              setGuida(g);
              setAvvisoGuida('');
              setMostraGuida(true);
            }
          }}
        >
          {testi.passoExport.vediGuida}
        </button>
      </Richiudibile>

      {mostraScheda && (
        <Suspense fallback={null}>
          <SchedaLampada onChiudi={() => setMostraScheda(false)} />
        </Suspense>
      )}

      {/* Finestra guida stampa */}
      {mostraGuida && guida && (
        <FinestraGuidaStampa
          guida={guida}
          avviso={avvisoGuida}
          onChiudi={() => setMostraGuida(false)}
        />
      )}
    </section>
  );
}
