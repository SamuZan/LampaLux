import { ATTACCHI_PORTALAMPADA } from '../data/attacchi.ts';
import {
  profiloDiSerie,
  profiloStampa,
  SBALZO_FONTI,
  SBALZO_MASSIMO_GRADI,
  stampantePerId,
  UGELLI_PROPOSTI_MM,
} from '../data/stampante.ts';
import { parametriAttacco } from '../geometry/attacco.ts';
import { sviluppoParalume } from '../geometry/livelli.ts';
import { MODIFICATORI } from '../geometry/modificatori/index.ts';
import { PATTERN } from '../geometry/pattern/index.ts';
import { PROFILI } from '../geometry/profili/index.ts';
import { SEZIONI } from '../geometry/sezioni/index.ts';
import type { CodiceAvviso, DefinizioneParametro } from '../geometry/tipi.ts';
import testi from '../i18n/testi.ts';
import { formatta } from '../i18n/formatta.ts';
import {
  aggiungiLivello,
  duplicaLivello,
  eliminaLivello,
  modificaLivello,
  spostaLivello,
} from '../store/azioniLivelli.ts';
import { useApp } from '../store/progetto.ts';
import {
  ATTACCHI,
  FISSAGGI,
  MODIFICATORI as TIPI_MODIFICATORE,
  PATTERN as TIPI_PATTERN,
  PROFILI as TIPI_PROFILO,
  SEZIONI as TIPI_SEZIONE,
  type Progetto,
} from '../store/schema.ts';
import { lampadinaScelta, moduloScelto } from '../render/luceLampadina.ts';
import { useEsitoGeometria } from '../store/esitoGeometria.ts';
import { CaricaImmagine } from '../ui/CaricaImmagine.tsx';
import { EditorCurva } from '../ui/EditorCurva.tsx';
import { EditorLivelli, type AzioniLivelli } from '../ui/EditorLivelli.tsx';
import { Interruttore } from '../ui/Interruttore.tsx';
import { Richiudibile } from '../ui/Richiudibile.tsx';
import { SceltaOpzioni } from '../ui/SceltaOpzioni.tsx';
import { formattaNumero } from '../ui/numeri.ts';
import { TestoConTermini } from '../ui/TestoConTermini.tsx';
import { AvvisiGeometria } from './AvvisiGeometria.tsx';
import { ModelloImportato } from './ModelloImportato.tsx';
import { NotaStampa } from './NotaStampa.tsx';
import { IntestazioneStep } from './IntestazioneStep.tsx';
import { InsertoModulo } from './InsertoModulo.tsx';
import {
  riassuntoAttacco,
  riassuntoDecorazioni,
  riassuntoDiffusore,
  riassuntoFori,
  riassuntoMisure,
  riassuntoParete,
  riassuntoProfilo,
  riassuntoSezione,
  riassuntoStampa,
} from './riassunti.ts';
import { SezioneDiffusore } from './SezioneDiffusore.tsx';
import {
  AVVISI_DIFFUSORE,
  CHIAVI_INSERTO,
  MISURE_PARALUME,
  misuraSpessore,
  spessoreSuUgello,
} from './misure.ts';
import { patternConOmbra, patternSenzaOmbra, scenaOmbra } from './ombraProgetto.ts';
import { PannelloOmbra } from './PannelloOmbra.tsx';
import { PannelloTextureParalume } from './PannelloTextureParalume.tsx';
import { SliderParametri, SliderParametro } from './SliderParametro.tsx';

type Paralume = Progetto['paralume'];
type TipoModificatore = (typeof TIPI_MODIFICATORE)[number];

// Solo le voci dello schema che la geometria sa già costruire, nell'ordine dello schema.
const PROFILI_DISPONIBILI = TIPI_PROFILO.filter((id) => PROFILI[id]);
const SEZIONI_DISPONIBILI = TIPI_SEZIONE.filter((id) => SEZIONI[id]);
const MODIFICATORI_DISPONIBILI = TIPI_MODIFICATORE.filter((id) => MODIFICATORI[id]);
const PATTERN_DISPONIBILI = TIPI_PATTERN.filter((id) => id === 'nessuno' || PATTERN[id]);
/** «Ricrea un'ombra» non è un pattern del registro: è il pattern «immagine» con la maschera calcolata. */
const OMBRA = 'ombra';
type SceltaFori = (typeof TIPI_PATTERN)[number] | typeof OMBRA;

/** In vase mode questi avvisi li spiega già la sezione «Come lo stamperai?». */
const AVVISI_SPIEGATI_VASE: readonly CodiceAvviso[] = [
  'pattern_ignorato_vase_mode',
  'rilievo_ignorato_vase_mode',
  'attacco_ignorato_vase_mode',
];

/** La scelta del fissaggio ha senso solo per gli attacchi che hanno la ghiera (non GU10 e LED). */
const haGhiera = (tipo: Paralume['attacco']['tipo']) =>
  Boolean(ATTACCHI_PORTALAMPADA.attacchi.find((a) => a.id === tipo)?.ghiera);

const AZIONI_LIVELLI: AzioniLivelli = {
  aggiungi: aggiungiLivello,
  modifica: modificaLivello,
  sposta: spostaLivello,
  duplica: duplicaLivello,
  elimina: eliminaLivello,
};

/** 0,4 mm ma 0,25 mm: un ugello personalizzato può avere due decimali. */
const decimaliUgello = (mm: number) => (Number.isInteger(mm * 10) ? 1 : 2);

const parametriDi = (definizione: { parametri: readonly DefinizioneParametro[] } | undefined) =>
  definizione?.parametri ?? [];

/**
 * Step 2, in ordine: come si stampa (parete con spessore o vase mode), misure, profilo, sezione,
 * decorazioni; poi, solo con la parete con spessore, fori, spessore e rilievo, attacco.
 */
export function Step2Forma() {
  const p = useApp((s) => s.progetto.paralume);
  const aggiorna = useApp((s) => s.aggiornaSezione);
  const sceltaStampante = useApp((s) => s.progetto.export.stampante);
  const modulo = useApp((s) => moduloScelto(s.progetto.lampadina));
  const lampadina = useApp((s) => lampadinaScelta(s.progetto.lampadina));
  const t = testi.passoForma;
  const g = testi.geometria;
  const tp = testi.precauzioni;

  // Misure della stampante scelta per le note di stampa, con le sue fonti (nessuna per una
  // stampante personalizzata o per l'ugello non dichiarato, che è una scelta dell'app).
  const stampa = profiloStampa(sceltaStampante);
  const stampante = stampantePerId(sceltaStampante.id);
  const fontiStampante = stampante?.sourceIds ?? [];
  const ugelloDiSerie = profiloDiSerie(sceltaStampante).ugelloMm;
  // Le fonti valgono solo per l'ugello di serie dichiarato dal produttore.
  const fontiUgello =
    stampante?.ugelloMm != null && stampa.ugelloMm === ugelloDiSerie ? fontiStampante : [];
  const ugelli = [...new Set([...UGELLI_PROPOSTI_MM, ugelloDiSerie])].sort((a, b) => a - b);

  const cambia = (modifiche: Partial<Paralume>) => aggiorna('paralume', modifiche);
  const cambiaParete = (modifiche: Partial<Paralume['parete']>) =>
    cambia({ parete: { ...p.parete, ...modifiche } });
  /** L'ugello sta nella scelta della stampante; lo spessore passa al multiplo più vicino. */
  const cambiaUgello = (ugelloMm: number) => {
    const ugelloMontatoMm = ugelloMm === ugelloDiSerie ? undefined : ugelloMm;
    aggiorna('export', { stampante: { ...sceltaStampante, ugelloMontatoMm } });
    cambiaParete({ spessoreMm: spessoreSuUgello(p.parete.spessoreMm, ugelloMm) });
  };
  const cambiaAttacco = (modifiche: Partial<Paralume['attacco']>) =>
    cambia({ attacco: { ...p.attacco, ...modifiche } });
  const cambiaPattern = (modifiche: Partial<Paralume['pattern']>) =>
    cambia({ pattern: { ...p.pattern, ...modifiche } });
  const quotaParalumeMm = useEsitoGeometria((s) => s.datiSupporto?.quotaParalumeMm ?? null);
  const scegliFori = (scelta: SceltaFori) => {
    // Letto al momento del clic: lo step non si ridisegna a ogni modifica della stanza.
    const progetto = useApp.getState().progetto;
    cambia({
      pattern:
        scelta === OMBRA
          ? patternConOmbra(
              p.pattern,
              scenaOmbra(progetto, quotaParalumeMm, lampadinaScelta(progetto.lampadina)),
            )
          : patternSenzaOmbra(p.pattern, scelta),
    });
  };

  // Un modificatore attivato per la prima volta entra nell'elenco; l'ordine resta quello dello
  // schema, così il risultato non dipende dall'ordine dei clic.
  const impostaModificatore = (
    tipo: TipoModificatore,
    modifiche: Partial<Paralume['modificatori'][number]>,
  ) => {
    const esistente = p.modificatori.some((m) => m.tipo === tipo);
    const elenco = esistente
      ? p.modificatori.map((m) => (m.tipo === tipo ? { ...m, ...modifiche } : m))
      : [...p.modificatori, { id: tipo, tipo, attivo: true, parametri: {}, ...modifiche }];
    elenco.sort((a, b) => TIPI_MODIFICATORE.indexOf(a.tipo) - TIPI_MODIFICATORE.indexOf(b.tipo));
    cambia({ modificatori: elenco });
  };

  const vaseMode = p.parete.modalita === 'vase_mode';
  const definizionePattern = p.pattern.tipo === 'nessuno' ? undefined : PATTERN[p.pattern.tipo];

  return (
    <section className="step" aria-labelledby="titolo-step-forma">
      <IntestazioneStep id="forma" />
      <AvvisiGeometria
        parti={['paralume']}
        nascondi={
          // Quelli del diffusore li mostra la sua sezione, che c'è solo con la parete con spessore.
          vaseMode ? AVVISI_SPIEGATI_VASE : p.modello ? [] : AVVISI_DIFFUSORE
        }
      />
      {p.modello && <ModelloImportato />}

      {/* Con un modello importato la forma parametrica non si usa: le sue impostazioni restano salvate. */}
      {!p.modello && (
        <>
          {/* 1. Come lo stamperai: decide quali sezioni compaiono dopo. */}
          <Richiudibile
            livello={3}
            className="gruppo-parametri"
            titolo={t.stampa.titolo}
            riassunto={riassuntoStampa(p)}
          >
            <p className="nota">{t.stampa.introduzione}</p>
            <SceltaOpzioni
              legenda={t.parete.legenda}
              valore={p.parete.modalita}
              onCambia={(modalita) => cambiaParete({ modalita })}
              opzioni={(['spessore', 'vase_mode'] as const).map((m) => ({
                valore: m,
                etichetta: t.parete.modalita[m].nome,
                descrizione: t.parete.modalita[m].descrizione,
              }))}
            />
            <p className="nota" aria-live="polite">
              <TestoConTermini testo={vaseMode ? t.stampa.conVase : t.stampa.conSpessore} />
            </p>
            {vaseMode && (
              <p className="nota">
                <TestoConTermini testo={t.parete.notaVase} />
              </p>
            )}
            {vaseMode && <NotaStampa testo={tp.vaseMode} />}
          </Richiudibile>

          {/* Misure */}
          <Richiudibile
            livello={3}
            className="gruppo-parametri"
            titolo={t.misure}
            riassunto={riassuntoMisure(p)}
            apertoIniziale
          >
            <SliderParametro
              definizione={MISURE_PARALUME.altezza}
              valori={{ altezzaParalumeMm: p.altezzaMm }}
              onCambia={(_, altezzaMm) => cambia({ altezzaMm })}
            />
            <SliderParametro
              definizione={MISURE_PARALUME.diametro}
              valori={{ diametroParalumeMm: p.diametroMm }}
              onCambia={(_, diametroMm) => cambia({ diametroMm })}
            />
            <NotaStampa
              testo={formatta(tp.piatto, {
                x: formattaNumero(stampa.volumeMm.x, 0),
                y: formattaNumero(stampa.volumeMm.y, 0),
                z: formattaNumero(stampa.volumeMm.z, 0),
              })}
              fonti={fontiStampante}
            />
          </Richiudibile>

          {/* Profilo */}
          <Richiudibile
            livello={3}
            className="gruppo-parametri"
            titolo={t.profilo.titolo}
            riassunto={riassuntoProfilo(p)}
            apertoIniziale
          >
            <SceltaOpzioni
              aspetto="compatta"
              legenda={t.profilo.legenda}
              valore={p.profilo.tipo}
              onCambia={(tipo) => cambia({ profilo: { ...p.profilo, tipo } })}
              opzioni={PROFILI_DISPONIBILI.map((id) => ({ valore: id, etichetta: g.profili[id] }))}
            />
            <SliderParametri
              definizioni={parametriDi(PROFILI[p.profilo.tipo])}
              valori={p.profilo.parametri}
              onCambia={(chiave, valore) =>
                cambia({
                  profilo: {
                    ...p.profilo,
                    parametri: { ...p.profilo.parametri, [chiave]: valore },
                  },
                })
              }
            />
            {p.profilo.tipo === 'spline' && (
              <>
                <p className="nota">{t.profilo.curva}</p>
                <EditorCurva
                  punti={p.profilo.puntiControllo}
                  altezzaMm={p.altezzaMm}
                  raggioMm={p.diametroMm / 2}
                  onCambia={(puntiControllo) =>
                    cambia({ profilo: { ...p.profilo, puntiControllo } })
                  }
                />
              </>
            )}
            <NotaStampa
              testo={formatta(tp.sbalzi, { gradi: formattaNumero(SBALZO_MASSIMO_GRADI, 0) })}
              fonti={SBALZO_FONTI}
            />
          </Richiudibile>

          {/* Sezione */}
          <Richiudibile
            livello={3}
            className="gruppo-parametri"
            titolo={t.sezione.titolo}
            riassunto={riassuntoSezione(p)}
          >
            <SceltaOpzioni
              aspetto="compatta"
              legenda={t.sezione.legenda}
              valore={p.sezione.tipo}
              onCambia={(tipo) => cambia({ sezione: { ...p.sezione, tipo } })}
              opzioni={SEZIONI_DISPONIBILI.map((id) => ({ valore: id, etichetta: g.sezioni[id] }))}
            />
            <SliderParametri
              definizioni={parametriDi(SEZIONI[p.sezione.tipo])}
              valori={p.sezione.parametri}
              onCambia={(chiave, valore) =>
                cambia({
                  sezione: {
                    ...p.sezione,
                    parametri: { ...p.sezione.parametri, [chiave]: valore },
                  },
                })
              }
            />
          </Richiudibile>

          {/* Decorazioni */}
          <Richiudibile
            livello={3}
            className="gruppo-parametri"
            titolo={t.decorazioni.titolo}
            riassunto={riassuntoDecorazioni(p)}
          >
            <p className="nota">{t.decorazioni.intro}</p>
            {MODIFICATORI_DISPONIBILI.map((tipo) => {
              const voce = p.modificatori.find((m) => m.tipo === tipo);
              const attivo = voce?.attivo ?? false;
              return (
                <div key={tipo} className="decorazione">
                  <Interruttore
                    etichetta={g.modificatori[tipo as keyof typeof g.modificatori]}
                    attivo={attivo}
                    onCambia={(acceso) => impostaModificatore(tipo, { attivo: acceso })}
                  />
                  {attivo && (
                    <div className="decorazione-parametri">
                      <SliderParametri
                        definizioni={parametriDi(MODIFICATORI[tipo])}
                        valori={voce?.parametri ?? {}}
                        onCambia={(chiave, valore) =>
                          impostaModificatore(tipo, {
                            parametri: { ...voce?.parametri, [chiave]: valore },
                          })
                        }
                      />
                    </div>
                  )}
                </div>
              );
            })}
          </Richiudibile>

          {!vaseMode && (
            <>
              {/* Fori */}
              <Richiudibile
                livello={3}
                className="gruppo-parametri"
                titolo={t.fori.titolo}
                riassunto={riassuntoFori(p)}
              >
                <SceltaOpzioni<SceltaFori>
                  aspetto="compatta"
                  legenda={t.fori.legenda}
                  valore={p.pattern.ombra ? OMBRA : p.pattern.tipo}
                  onCambia={scegliFori}
                  opzioni={[
                    ...PATTERN_DISPONIBILI.map((id) => ({
                      valore: id as SceltaFori,
                      etichetta: g.pattern[id],
                    })),
                    { valore: OMBRA, etichetta: t.fori.ombra.opzione },
                  ]}
                />
                {p.pattern.ombra && <PannelloOmbra ombra={p.pattern.ombra} />}
                {definizionePattern && !p.pattern.ombra && (
                  <>
                    {definizionePattern.richiedeImmagine && (
                      <>
                        <CaricaImmagine
                          etichetta={t.fori.immagine}
                          valore={p.pattern.immagineDataUrl}
                          onCambia={(immagineDataUrl) => cambiaPattern({ immagineDataUrl })}
                        />
                        <p className="nota">{t.fori.aiutoImmagine}</p>
                      </>
                    )}
                    <SliderParametro
                      definizione={MISURE_PARALUME.densitaBasso}
                      valori={{ densitaBasso: p.pattern.densitaBasso }}
                      onCambia={(_, densitaBasso) => cambiaPattern({ densitaBasso })}
                    />
                    <SliderParametro
                      definizione={MISURE_PARALUME.densitaAlto}
                      valori={{ densitaAlto: p.pattern.densitaAlto }}
                      onCambia={(_, densitaAlto) => cambiaPattern({ densitaAlto })}
                    />
                    <SliderParametri
                      definizioni={definizionePattern.parametri}
                      valori={p.pattern.parametri}
                      onCambia={(chiave, valore) =>
                        cambiaPattern({ parametri: { ...p.pattern.parametri, [chiave]: valore } })
                      }
                    />
                    <NotaStampa testo={tp.fori} />
                  </>
                )}
              </Richiudibile>

              {/* Parete: spessore e rilievo */}
              <Richiudibile
                livello={3}
                className="gruppo-parametri"
                titolo={t.parete.titolo}
                riassunto={riassuntoParete(p)}
              >
                <SceltaOpzioni
                  aspetto="compatta"
                  legenda={t.parete.ugello.legenda}
                  valore={String(stampa.ugelloMm)}
                  onCambia={(valore) => cambiaUgello(Number(valore))}
                  opzioni={ugelli.map((u) => ({
                    valore: String(u),
                    etichetta: formatta(
                      u === ugelloDiSerie ? t.parete.ugello.diSerie : t.parete.ugello.opzione,
                      { ugello: formattaNumero(u, decimaliUgello(u)) },
                    ),
                  }))}
                />
                <p className="nota">{t.parete.ugello.nota}</p>
                <SliderParametro
                  definizione={misuraSpessore(stampa.ugelloMm)}
                  valori={{ spessoreParetiMm: p.parete.spessoreMm }}
                  onCambia={(_, spessoreMm) => cambiaParete({ spessoreMm })}
                />
                <NotaStampa
                  testo={formatta(tp.spessore, {
                    ugello: formattaNumero(stampa.ugelloMm, 1),
                    linee: formattaNumero(Math.round(p.parete.spessoreMm / stampa.ugelloMm), 0),
                  })}
                  fonti={fontiUgello}
                />
                <Interruttore
                  etichetta={t.parete.rilievo}
                  aiuto={t.parete.aiutoRilievo}
                  attivo={p.parete.rilievo.attivo}
                  onCambia={(attivo) =>
                    cambiaParete({
                      rilievo: {
                        ...p.parete.rilievo,
                        attivo,
                        // Al primo uso la profondità è 0: si parte da un valore che si vede.
                        profonditaMm:
                          p.parete.rilievo.profonditaMm ||
                          MISURE_PARALUME.profonditaRilievo.predefinito,
                      },
                    })
                  }
                />
                {p.parete.rilievo.attivo && (
                  <>
                    <SliderParametro
                      definizione={MISURE_PARALUME.profonditaRilievo}
                      valori={{ profonditaRilievoMm: p.parete.rilievo.profonditaMm }}
                      onCambia={(_, profonditaMm) =>
                        cambiaParete({ rilievo: { ...p.parete.rilievo, profonditaMm } })
                      }
                    />
                    <EditorLivelli
                      livelli={p.parete.rilievo.livelli}
                      sviluppo={sviluppoParalume(p)}
                      azioni={AZIONI_LIVELLI}
                      pannelloTexture={(livello, modifica) => (
                        <PannelloTextureParalume
                          livello={livello}
                          profonditaMm={p.parete.rilievo.profonditaMm}
                          sviluppo={sviluppoParalume(p)}
                          modifica={modifica}
                        />
                      )}
                    />
                  </>
                )}
              </Richiudibile>

              {/* Attacco */}
              <Richiudibile
                livello={3}
                className="gruppo-parametri"
                titolo={t.attacco.titolo}
                riassunto={riassuntoAttacco(p)}
              >
                <Interruttore
                  etichetta={t.attacco.integrato}
                  aiuto={t.attacco.aiutoIntegrato}
                  attivo={p.attacco.integrato}
                  onCambia={(integrato) => cambiaAttacco({ integrato })}
                />
                {p.attacco.integrato && (
                  <>
                    <SceltaOpzioni
                      aspetto="compatta"
                      legenda={t.attacco.tipo}
                      valore={p.attacco.tipo}
                      onCambia={(tipo) =>
                        // Senza ghiera resta solo il raccordo: la scelta sparisce e non resta un avviso.
                        cambiaAttacco(haGhiera(tipo) ? { tipo } : { tipo, fissaggio: 'raccordo' })
                      }
                      opzioni={ATTACCHI.map((a) => ({
                        valore: a,
                        etichetta: t.attacco.tipi[a],
                      }))}
                    />
                    {haGhiera(p.attacco.tipo) && (
                      <SceltaOpzioni
                        aspetto="compatta"
                        legenda={t.attacco.fissaggio}
                        valore={p.attacco.fissaggio}
                        onCambia={(fissaggio) => cambiaAttacco({ fissaggio })}
                        opzioni={FISSAGGI.map((f) => ({
                          valore: f,
                          etichetta: t.attacco.fissaggi[f],
                        }))}
                      />
                    )}
                    <SceltaOpzioni
                      aspetto="compatta"
                      legenda={t.attacco.posizione}
                      valore={p.attacco.posizione}
                      onCambia={(posizione) => cambiaAttacco({ posizione })}
                      opzioni={(['basso', 'alto'] as const).map((v) => ({
                        valore: v,
                        etichetta: t.attacco.posizioni[v],
                      }))}
                    />
                    {p.attacco.posizione === 'alto' && <NotaStampa testo={tp.capovolto} />}
                    <Interruttore
                      etichetta={t.attacco.passacavo}
                      attivo={p.attacco.passacavo}
                      onCambia={(passacavo) => cambiaAttacco({ passacavo })}
                    />
                    <Interruttore
                      etichetta={t.attacco.aerazione}
                      aiuto={t.attacco.aiutoAerazione}
                      attivo={p.attacco.aerazione}
                      onCambia={(aerazione) => cambiaAttacco({ aerazione })}
                    />
                    <SliderParametro
                      definizione={MISURE_PARALUME.distanzaMinima}
                      valori={{ distanzaMinimaMm: p.attacco.distanzaMinimaMm }}
                      onCambia={(_, distanzaMinimaMm) => cambiaAttacco({ distanzaMinimaMm })}
                    />
                    {p.attacco.tipo === 'MODULO_LED' && modulo && lampadina && (
                      <InsertoModulo
                        attacco={p.attacco}
                        lampadina={lampadina}
                        modulo={modulo}
                        onCambiaAttacco={cambiaAttacco}
                      />
                    )}
                    <Richiudibile className="gruppo" titolo={t.attacco.avanzate}>
                      <SliderParametri
                        definizioni={parametriAttacco(p.attacco.tipo, modulo).filter(
                          (d) =>
                            p.attacco.tipo !== 'MODULO_LED' ||
                            !modulo ||
                            !CHIAVI_INSERTO.includes(d.chiave),
                        )}
                        valori={p.attacco.parametri}
                        onCambia={(chiave, valore) =>
                          cambiaAttacco({ parametri: { ...p.attacco.parametri, [chiave]: valore } })
                        }
                      />
                    </Richiudibile>
                  </>
                )}
              </Richiudibile>

              {/* Diffusore: si incastra sulla guida dell'attacco (compito 9.2c). */}
              <Richiudibile
                livello={3}
                className="gruppo-parametri"
                titolo={t.diffusore.titolo}
                riassunto={riassuntoDiffusore(p)}
              >
                <SezioneDiffusore
                  paralume={p}
                  lampadina={lampadina}
                  modulo={modulo}
                  onCambia={(modifiche) => cambia({ diffusore: { ...p.diffusore, ...modifiche } })}
                />
              </Richiudibile>
            </>
          )}

          {/* In fondo: serve solo a chi ha già disegnato il paralume altrove. */}
          <ModelloImportato />
        </>
      )}
    </section>
  );
}
