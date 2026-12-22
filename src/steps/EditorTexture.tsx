import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent,
} from 'react';
import { profiloStampa } from '../data/stampante.ts';
import { clienteGeometria } from '../geometry/cliente.ts';
import { LATO_MASSIMO } from '../geometry/decodificaImmagine.ts';
import type { RisultatoTextureWorker } from '../geometry/protocollo.ts';
import { riduci } from '../geometry/texture/campiona.ts';
import { QUOTA_DETTAGLI_FINI, quotaDettagliFini } from '../geometry/texture/editor/dettagli.ts';
import type { PunteggioGiunta } from '../geometry/texture/editor/giunta.ts';
import {
  applicaRicetta,
  LIMITI_RICETTA,
  RICETTA_NEUTRA,
  STRISCIA_PREDEFINITA,
  type RicettaTexture,
} from '../geometry/texture/editor/ricetta.ts';
import { ruota, type Ritaglio, type Rotazione } from '../geometry/texture/editor/ritaglio.ts';
import type { MappaGrigi } from '../geometry/tipi.ts';
import { formatta } from '../i18n/formatta.ts';
import testi from '../i18n/testi.ts';
import { useGlossario } from '../store/glossario.ts';
import { useApp } from '../store/progetto.ts';
import { disegnaMappa } from '../ui/anteprimaLitofania.ts';
import { disegnaRipetuta } from '../ui/anteprimaTexture.ts';
import { Interruttore } from '../ui/Interruttore.tsx';
import { formattaNumero } from '../ui/numeri.ts';
import {
  ANGOLI,
  conMisure,
  giraRiquadro,
  LATO_MINIMO,
  larghezzaMassima,
  rendiQuadrato,
  ridimensiona,
  sposta,
  type Angolo,
} from '../ui/riquadroRitaglio.ts';
import { SceltaOpzioni } from '../ui/SceltaOpzioni.tsx';
import { Slider } from '../ui/Slider.tsx';
import { TestoConTermini } from '../ui/TestoConTermini.tsx';
import { Warning } from '../ui/Warning.tsx';
import { MISURE_LAMPADA } from './misure.ts';
import { SliderParametro } from './SliderParametro.tsx';
import { applicaESalva, type ApplicaTexture, type Esito } from './textureProgetto.ts';
import './EditorTexture.css';

const t = testi.passoTipo.texture.editor;

/** Partenze pronte: tutto tranne ritaglio e rotazione, che restano quelli scelti. */
const PARTENZE = {
  foto: {
    ...RICETTA_NEUTRA,
    uniformaLuce: 1,
    ripetizione: { tipo: 'sfuma', striscia: STRISCIA_PREDEFINITA },
  },
  disegno: { ...RICETTA_NEUTRA, gradini: 2 },
  ripetibile: RICETTA_NEUTRA,
} satisfies Record<string, RicettaTexture>;
type Partenza = keyof typeof PARTENZE;
const NOMI_PARTENZE = Object.keys(PARTENZE) as Partenza[];

/** Parte dei pixel, tra i più scuri e tra i più chiari, che non conta per il contrasto. */
const CODA = 0.01;

/**
 * Tolte le ombre, di una foto resta una fascia stretta di grigi e quindi un rilievo basso: nero e
 * bianco si mettono dove i grigi cominciano e finiscono davvero, così usa tutta la profondità.
 */
function perFoto(originale: MappaGrigi): RicettaTexture {
  const grigi = applicaRicetta(originale, PARTENZE.foto).valori.sort();
  const nero = Math.floor((grigi[Math.floor(CODA * grigi.length)] ?? 0) * 100);
  const bianco = Math.ceil((grigi[Math.floor((1 - CODA) * grigi.length)] ?? 1) * 100);
  // Una foto quasi uniforme resta com'è: si alzerebbe solo la grana.
  if (bianco - nero < 10) return PARTENZE.foto;
  return { ...PARTENZE.foto, livelli: { nero: nero / 100, bianco: bianco / 100, mezzitoni: 1 } };
}

const conPartenza = (r: RicettaTexture, partenza: RicettaTexture): RicettaTexture => ({
  ...partenza,
  rotazione: r.rotazione,
  ritaglio: r.ritaglio,
});
const uguali = (a: RicettaTexture, b: RicettaTexture) => JSON.stringify(a) === JSON.stringify(b);

/** Differenza di altezza sotto cui il rilievo in pratica non c'è. */
const RILIEVO_MINIMO = 0.02;

const inPercento = (frazione: number) => Math.round(frazione * 100);

function piatta({ valori }: MappaGrigi): boolean {
  let min = 1;
  let max = 0;
  for (const v of valori) {
    if (v < min) min = v;
    if (v > max) max = v;
  }
  return max - min < RILIEVO_MINIMO;
}

function giudizio({ siRipeteBene, orizzontale, verticale }: PunteggioGiunta): string {
  if (siRipeteBene) return t.giunta.buona;
  // `orizzontale` confronta i bordi destro e sinistro: la giunta che si vede è una riga verticale.
  if (orizzontale > 2 * verticale) return t.giunta.lati;
  if (verticale > 2 * orizzontale) return t.giunta.sopraSotto;
  return t.giunta.ovunque;
}

const FRECCE: Readonly<Record<string, readonly [number, number]>> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
};

/** L'immagine in grigio, già girata, con il riquadro da trascinare. */
function RiquadroRitaglio({
  mappa,
  ritaglio,
  onCambia,
}: {
  mappa: MappaGrigi;
  ritaglio: Ritaglio;
  onCambia: (ritaglio: Ritaglio) => void;
}) {
  const id = useId();
  const tela = useRef<HTMLCanvasElement>(null);
  const area = useRef<HTMLDivElement>(null);
  const gesto = useRef<{
    puntatore: number;
    x: number;
    y: number;
    angolo: Angolo | undefined;
    ritaglio: Ritaglio;
  } | null>(null);
  const proporzione = mappa.larghezza / mappa.altezza;

  useEffect(() => {
    if (tela.current) disegnaMappa(tela.current, mappa);
  }, [mappa]);

  const inizia = (evento: PointerEvent<HTMLDivElement>) => {
    if (evento.button !== 0 || gesto.current) return;
    evento.currentTarget.setPointerCapture(evento.pointerId);
    gesto.current = {
      puntatore: evento.pointerId,
      x: evento.clientX,
      y: evento.clientY,
      angolo: ANGOLI.find((a) => a === (evento.target as HTMLElement).dataset.angolo),
      ritaglio,
    };
  };
  const muovi = (evento: PointerEvent) => {
    const g = gesto.current;
    const misure = area.current?.getBoundingClientRect();
    if (!g || g.puntatore !== evento.pointerId || !misure?.width || !misure.height) return;
    const dx = (evento.clientX - g.x) / misure.width;
    const dy = (evento.clientY - g.y) / misure.height;
    const { ritaglio: r, angolo } = g;
    if (!angolo) return onCambia(sposta(r, dx, dy));
    const x = r.x + (angolo.endsWith('destra') ? r.larghezza : 0);
    const y = r.y + (angolo.startsWith('basso') ? r.altezza : 0);
    onCambia(ridimensiona(r, angolo, x + dx, y + dy, proporzione));
  };
  const finisci = (evento: PointerEvent) => {
    if (gesto.current?.puntatore === evento.pointerId) gesto.current = null;
  };
  const suTasto = (evento: KeyboardEvent) => {
    const freccia = FRECCE[evento.key];
    if (!freccia) return;
    evento.preventDefault();
    const passo = evento.shiftKey ? 0.1 : 0.01;
    onCambia(sposta(ritaglio, freccia[0] * passo, freccia[1] * passo));
  };

  const intero = ritaglio.larghezza === 1 && ritaglio.altezza === 1;
  return (
    <figure className="editor-texture-vista editor-texture-originale">
      <figcaption>{t.originale}</figcaption>
      <div
        ref={area}
        className="editor-texture-immagine"
        style={{ '--proporzione': proporzione } as React.CSSProperties}
      >
        <canvas ref={tela} aria-hidden="true" />
        <div
          className={`editor-texture-riquadro${intero ? ' editor-texture-riquadro--intero' : ''}`}
          role="application"
          tabIndex={0}
          aria-label={t.riquadro}
          aria-describedby={`${id}-aiuto ${id}-posizione`}
          style={{
            left: `${ritaglio.x * 100}%`,
            top: `${ritaglio.y * 100}%`,
            width: `${ritaglio.larghezza * 100}%`,
            height: `${ritaglio.altezza * 100}%`,
          }}
          onPointerDown={inizia}
          onPointerMove={muovi}
          onPointerUp={finisci}
          onPointerCancel={finisci}
          onKeyDown={suTasto}
        >
          {ANGOLI.map((a) => (
            <span key={a} className={`editor-texture-angolo ${a}`} data-angolo={a} />
          ))}
        </div>
      </div>
      <p id={`${id}-aiuto`} className="nota">
        {t.aiutoRiquadro}
      </p>
      <p id={`${id}-posizione`} className="solo-lettori" role="status">
        {formatta(t.posizione, {
          x: inPercento(ritaglio.x),
          y: inPercento(ritaglio.y),
          larghezza: inPercento(ritaglio.larghezza),
          altezza: inPercento(ritaglio.altezza),
        })}
      </p>
    </figure>
  );
}

/** Texture ripetuta 3×3 con luce radente, giudizio sulla giunta e avvisi. */
function AnteprimaRipetuta({
  risultato: { mappa, giunta },
  ripetizioneMm,
  profonditaMm,
}: {
  risultato: RisultatoTextureWorker;
  ripetizioneMm: number;
  profonditaMm: number;
}) {
  const tela = useRef<HTMLCanvasElement>(null);
  const ugelloMm = useApp((s) => profiloStampa(s.progetto.export.stampante).ugelloMm);

  useEffect(() => {
    if (tela.current) disegnaRipetuta(tela.current, mappa, profonditaMm / ripetizioneMm);
  }, [mappa, profonditaMm, ripetizioneMm]);

  const senzaRilievo = useMemo(() => piatta(mappa), [mappa]);
  // Lo specchio è grande il doppio: si salva, e quindi si stampa, ridotto.
  const ridotta = useMemo(() => riduci(mappa, LATO_MASSIMO), [mappa]);
  const ugelloPx = Math.floor((ugelloMm / ripetizioneMm) * ridotta.larghezza);
  const troppoFini = useMemo(
    () => quotaDettagliFini(ridotta, ugelloPx) > QUOTA_DETTAGLI_FINI,
    [ridotta, ugelloPx],
  );

  return (
    <>
      <figure className="editor-texture-vista editor-texture-ripetuta">
        <figcaption>{t.anteprima}</figcaption>
        <canvas
          ref={tela}
          role="img"
          aria-label={t.descrizioneAnteprima}
          style={{ '--proporzione': mappa.larghezza / mappa.altezza } as React.CSSProperties}
        />
      </figure>
      <div className="editor-texture-giudizi">
        <p
          role="status"
          className={`editor-texture-giudizio${giunta.siRipeteBene ? ' editor-texture-giudizio--buono' : ''}`}
        >
          <span aria-hidden="true">{giunta.siRipeteBene ? '✓' : '⚠'}</span> {giudizio(giunta)}
        </p>
        {senzaRilievo && (
          <Warning livello="attenzione" titolo={t.piatta.titolo}>
            {t.piatta.testo}
          </Warning>
        )}
        {troppoFini && (
          <Warning livello="attenzione" titolo={t.fini.titolo}>
            {formatta(t.fini.testo, { ugello: formattaNumero(ugelloMm, 2) })}
          </Warning>
        )}
      </div>
    </>
  );
}

type Cambia = (modifiche: Partial<RicettaTexture>) => void;

function GruppoRitaglia({
  mappa,
  ricetta: { rotazione, ritaglio },
  onCambia,
}: {
  mappa: MappaGrigi;
  ricetta: RicettaTexture;
  onCambia: Cambia;
}) {
  const proporzione = mappa.larghezza / mappa.altezza;
  const misura = (chiave: 'larghezza' | 'altezza', max: number) => (
    <Slider
      etichetta={t.ritaglio[chiave]}
      etichettaTesto={t.ritaglio[chiave]}
      unita="%"
      min={inPercento(LATO_MINIMO)}
      max={Math.max(inPercento(LATO_MINIMO), inPercento(max))}
      passo={1}
      valore={inPercento(ritaglio[chiave])}
      onCambia={(v) =>
        onCambia({ ritaglio: conMisure(ritaglio, { [chiave]: v / 100 }, proporzione) })
      }
    />
  );
  return (
    <section>
      <h3>{t.ritaglio.titolo}</h3>
      <div className="editor-texture-pulsanti">
        <button
          type="button"
          onClick={() =>
            onCambia({
              rotazione: ((rotazione + 90) % 360) as Rotazione,
              ritaglio: giraRiquadro(ritaglio),
            })
          }
        >
          {t.ritaglio.ruota}
        </button>
        <button type="button" onClick={() => onCambia({ ritaglio: RICETTA_NEUTRA.ritaglio })}>
          {t.ritaglio.intera}
        </button>
      </div>
      <Interruttore
        etichetta={t.ritaglio.quadrato}
        attivo={ritaglio.quadrato}
        onCambia={(quadrato) =>
          onCambia({
            ritaglio: quadrato
              ? rendiQuadrato(ritaglio, mappa.larghezza, mappa.altezza)
              : { ...ritaglio, quadrato },
          })
        }
      />
      {misura('larghezza', larghezzaMassima(ritaglio.quadrato, proporzione))}
      {!ritaglio.quadrato && misura('altezza', 1)}
    </section>
  );
}

function GruppoRilievo({ ricetta, onCambia }: { ricetta: RicettaTexture; onCambia: Cambia }) {
  const { livelli, gradini } = ricetta;
  const { nero, bianco } = livelli;
  const cambiaLivelli = (modifiche: Partial<typeof livelli>) =>
    onCambia({ livelli: { ...livelli, ...modifiche } });
  const percento = { min: 0, max: 100, passo: 1, unita: '%' };
  const r = t.rilievo;
  return (
    <section>
      <h3>{r.titolo}</h3>
      <Slider
        {...percento}
        etichetta={r.luce}
        etichettaTesto={r.luce}
        aiuto={r.aiutoLuce}
        valore={inPercento(ricetta.uniformaLuce)}
        onCambia={(v) => onCambia({ uniformaLuce: v / 100 })}
      />
      <Slider
        {...percento}
        etichetta={r.nero}
        etichettaTesto={r.nero}
        aiuto={r.aiutoNero}
        valore={inPercento(nero)}
        predefinito={0}
        // Il nero resta sempre sotto il bianco.
        onCambia={(v) => cambiaLivelli({ nero: Math.min(v, inPercento(bianco) - 1) / 100 })}
      />
      <Slider
        {...percento}
        etichetta={r.bianco}
        etichettaTesto={r.bianco}
        aiuto={r.aiutoBianco}
        valore={inPercento(bianco)}
        predefinito={100}
        onCambia={(v) => cambiaLivelli({ bianco: Math.max(v, inPercento(nero) + 1) / 100 })}
      />
      <Slider
        {...LIMITI_RICETTA.mezzitoni}
        etichetta={r.mezzitoni}
        etichettaTesto={r.mezzitoni}
        aiuto={r.aiutoMezzitoni}
        passo={0.1}
        valore={livelli.mezzitoni}
        predefinito={1}
        onCambia={(mezzitoni) => cambiaLivelli({ mezzitoni })}
      />
      <Slider
        {...LIMITI_RICETTA.sfocaturaPx}
        etichetta={r.sfocatura}
        etichettaTesto={r.sfocatura}
        aiuto={r.aiutoSfocatura}
        unita="px"
        passo={0.5}
        valore={ricetta.sfocaturaPx}
        predefinito={0}
        onCambia={(sfocaturaPx) => onCambia({ sfocaturaPx })}
      />
      <Interruttore
        etichetta={r.inverti}
        aiuto={r.aiutoInverti}
        attivo={ricetta.invertita}
        onCambia={(invertita) => onCambia({ invertita })}
      />
      <Interruttore
        etichetta={r.gradini}
        aiuto={r.aiutoGradini}
        attivo={gradini !== null}
        onCambia={(attivi) => onCambia({ gradini: attivi ? LIMITI_RICETTA.gradini.min : null })}
      />
      {gradini !== null && (
        <Slider
          {...LIMITI_RICETTA.gradini}
          etichetta={r.altezze}
          etichettaTesto={r.altezze}
          passo={1}
          valore={gradini}
          onCambia={(n) => onCambia({ gradini: n })}
        />
      )}
    </section>
  );
}

function GruppoRipetizione({
  ricetta: { ripetizione },
  onCambia,
  ripetizioneMm,
  onRipetizioneMm,
}: {
  ricetta: RicettaTexture;
  onCambia: Cambia;
  ripetizioneMm: number;
  onRipetizioneMm: (mm: number) => void;
}) {
  const r = t.ripetizione;
  const { striscia } = LIMITI_RICETTA;
  return (
    <section>
      <h3>{r.titolo}</h3>
      <SceltaOpzioni
        legenda={r.legenda}
        valore={ripetizione.tipo}
        opzioni={(['sfuma', 'specchio', 'nessuna'] as const).map((valore) => ({
          valore,
          ...r.modi[valore],
        }))}
        onCambia={(tipo) =>
          onCambia({
            ripetizione: tipo === 'sfuma' ? { tipo, striscia: STRISCIA_PREDEFINITA } : { tipo },
          })
        }
      />
      {ripetizione.tipo === 'sfuma' && (
        <Slider
          etichetta={r.striscia}
          etichettaTesto={r.striscia}
          aiuto={r.aiutoStriscia}
          unita="%"
          min={inPercento(striscia.min)}
          max={inPercento(striscia.max)}
          passo={1}
          valore={inPercento(ripetizione.striscia)}
          predefinito={inPercento(STRISCIA_PREDEFINITA)}
          onCambia={(v) => onCambia({ ripetizione: { tipo: 'sfuma', striscia: v / 100 } })}
        />
      )}
      {ripetizione.tipo === 'specchio' && <p className="nota">{r.notaSpecchio}</p>}
      <SliderParametro
        definizione={MISURE_LAMPADA.ripetizioneTexture}
        valori={{ ripetizioneTextureMm: ripetizioneMm }}
        onCambia={(_, mm) => onRipetizioneMm(mm)}
      />
    </section>
  );
}

/** Immagine da elaborare: appena caricata, oppure una texture propria da modificare (`id`). */
export interface ImmagineDaElaborare {
  dataUrl: string;
  nome: string;
  id?: string;
}

interface EditorTextureProps {
  immagine: ImmagineDaElaborare;
  /** Misure della texture nel progetto: la ripetizione da cui partire e la profondità. */
  misure: { ripetizioneMm: number; profonditaMm: number };
  applica: ApplicaTexture;
  /** Con l'esito se si è salvato, senza se si è annullato. */
  onChiudi: (esito?: Esito) => void;
}

/**
 * Finestra «Crea una texture da un'immagine» (compito 13.5b). Si monta solo mentre è aperta e si
 * carica a parte. Finché non si preme «Salva e usa» tutto resta qui dentro: progetto e raccolta non
 * cambiano. I calcoli sono quelli di src/geometry/texture/editor/, nel worker.
 */
export default function EditorTexture({ immagine, misure, applica, onChiudi }: EditorTextureProps) {
  const { dataUrl, nome, id } = immagine;
  const finestra = useRef<HTMLDialogElement>(null);
  const titolo = useRef<HTMLHeadingElement>(null);
  const avviso = useRef<HTMLParagraphElement>(null);
  const [prima] = useState(() => document.activeElement);
  const [ripetizioneIniziale] = useState(misure.ripetizioneMm);
  const [ripetizioneMm, setRipetizioneMm] = useState(ripetizioneIniziale);
  /** L'immagine com'è, con la partenza che le si addice; null finché il worker non l'ha letta. */
  const [analisi, setAnalisi] = useState<{
    originale: MappaGrigi;
    partenze: Record<Partenza, RicettaTexture>;
    consigliata: Partenza;
  } | null>(null);
  const [iniziale, setIniziale] = useState(RICETTA_NEUTRA);
  const [ricetta, setRicetta] = useState(RICETTA_NEUTRA);
  const [risultato, setRisultato] = useState<RisultatoTextureWorker | null>(null);
  const [errore, setErrore] = useState('');
  const [salvando, setSalvando] = useState(false);

  useEffect(() => {
    const d = finestra.current;
    if (d && !d.open) d.showModal();
    titolo.current?.focus();
    return () => {
      // La finestra sparisce senza `close()`: il focus va riportato a mano.
      if (prima instanceof HTMLElement) prima.focus();
    };
  }, [prima]);

  useEffect(() => {
    let valido = true;
    void clienteGeometria('texture')
      .elaboraTexture(dataUrl, RICETTA_NEUTRA)
      .then((esito) => {
        if (!valido || esito.stato === 'superata') return;
        if (esito.stato === 'errore')
          return setErrore(testi.passoTipo.texture.mie.immagineNonLetta);
        const consigliata = esito.risultato.giunta.siRipeteBene ? 'ripetibile' : 'foto';
        // Una texture già salvata si riapre com'è: riparte da lì, non da una partenza.
        const { mappa: originale } = esito.risultato;
        const partenze = { ...PARTENZE, foto: perFoto(originale) };
        const partenza = partenze[id === undefined ? consigliata : 'ripetibile'];
        setAnalisi({ originale, partenze, consigliata });
        setIniziale(partenza);
        setRicetta(partenza);
      });
    return () => {
      valido = false;
    };
  }, [dataUrl, id]);

  // Trascinando arrivano molte ricette: il worker salta quelle intermedie, e ogni risultato pronto
  // si mostra anche se nel frattempo ne è partito un altro, così l'anteprima segue il gesto.
  const montato = useRef(false);
  useEffect(() => {
    montato.current = true;
    return () => {
      montato.current = false;
    };
  }, []);
  useEffect(() => {
    // Durante il salvataggio il worker lavora solo per quello.
    if (!analisi || salvando) return;
    void clienteGeometria('texture')
      .elaboraTexture(dataUrl, ricetta)
      .then((esito) => {
        if (!montato.current || esito.stato === 'superata') return;
        if (esito.stato === 'errore') return setErrore(t.erroreCalcolo);
        setErrore('');
        setRisultato(esito.risultato);
      });
  }, [analisi, dataUrl, ricetta, salvando]);

  const girata = useMemo(
    () => analisi && ruota(analisi.originale, ricetta.rotazione),
    [analisi, ricetta.rotazione],
  );

  const modificata = !uguali(ricetta, iniziale) || ripetizioneMm !== ripetizioneIniziale;

  const cambiaRicetta = (nuova: RicettaTexture) => {
    // Lo specchio mette 2 × 2 immagini in una ripetizione: la si raddoppia per tenere la scala.
    const prima = ricetta.ripetizione.tipo === 'specchio';
    const dopo = nuova.ripetizione.tipo === 'specchio';
    if (prima !== dopo) {
      const { min, max } = MISURE_LAMPADA.ripetizioneTexture;
      const mm = dopo ? ripetizioneMm * 2 : Math.round(ripetizioneMm / 2);
      setRipetizioneMm(Math.min(Math.max(mm, min), max));
    }
    setRicetta(nuova);
  };
  const cambia: Cambia = (modifiche) => cambiaRicetta({ ...ricetta, ...modifiche });

  const chiudi = () => {
    if (salvando) return;
    if (!modificata || window.confirm(t.confermaChiudi)) onChiudi();
    // Il browser può averla chiusa da solo (vedi onClose): si riapre con il lavoro intatto.
    else if (finestra.current && !finestra.current.open) finestra.current.showModal();
  };
  const suTasto = (evento: KeyboardEvent) => {
    if (evento.key !== 'Escape' || evento.defaultPrevented) return;
    evento.preventDefault();
    // Esc chiude prima ciò che sta sopra (glossario, aiuto) o annulla il numero che si sta scrivendo.
    const bersaglio = evento.target as HTMLElement;
    if (useGlossario.getState().aperto || finestra.current?.querySelector('[role=tooltip]')) return;
    if (bersaglio.matches('input[type=text]')) return;
    chiudi();
  };

  const salva = async () => {
    setSalvando(true);
    const { applicata, ...esito } = await applicaESalva(applica, dataUrl, nome, {
      ricetta,
      sostituisce: id,
      // Rotazione e inversione sono già nell'immagine: sulla lampada si vede ciò che si vede qui.
      misure: { ripetizioneMm, ruotata: false, invertita: false },
    });
    if (applicata) return onChiudi(esito);
    setSalvando(false);
    setErrore(esito.testo);
    avviso.current?.focus();
  };

  const partenza =
    analisi &&
    NOMI_PARTENZE.find((p) => uguali(ricetta, conPartenza(ricetta, analisi.partenze[p])));

  return (
    <dialog
      ref={finestra}
      className="editor-texture"
      aria-labelledby="titolo-editor-texture"
      data-ospita-glossario
      onKeyDown={suTasto}
      onCancel={(evento) => {
        // Gesto «indietro» di Android; se non si può fermare arriva subito dopo onClose.
        if (!evento.cancelable) return;
        evento.preventDefault();
        chiudi();
      }}
      onClose={chiudi}
    >
      <header>
        <h2 id="titolo-editor-texture" ref={titolo} tabIndex={-1}>
          {t.titolo}
        </h2>
        <p className="nota">{id === undefined ? nome : formatta(t.riparti, { nome })}</p>
      </header>
      <div className="editor-texture-corpo">
        <p ref={avviso} tabIndex={-1} role="alert" className="editor-texture-errore">
          {errore}
        </p>
        {!analisi && !errore && <p role="status">{t.lettura}</p>}
        {analisi && girata && (
          <>
            <div className="editor-texture-partenze">
              <SceltaOpzioni
                legenda={t.partenze.legenda}
                // Con regolazioni proprie nessuna è accesa: sceglierne una riparte da lì.
                valore={partenza ?? 'propria'}
                opzioni={NOMI_PARTENZE.map((valore) => ({
                  valore: valore as Partenza | 'propria',
                  etichetta:
                    valore === analisi.consigliata
                      ? formatta(t.partenze.consigliata, { nome: t.partenze[valore].etichetta })
                      : t.partenze[valore].etichetta,
                  descrizione: t.partenze[valore].descrizione,
                }))}
                onCambia={(p) => {
                  if (p !== 'propria') cambiaRicetta(conPartenza(ricetta, analisi.partenze[p]));
                }}
              />
            </div>
            <div className="editor-texture-viste">
              <RiquadroRitaglio
                mappa={girata}
                ritaglio={ricetta.ritaglio}
                onCambia={(ritaglio) => cambia({ ritaglio })}
              />
              {risultato && (
                <AnteprimaRipetuta
                  risultato={risultato}
                  ripetizioneMm={ripetizioneMm}
                  profonditaMm={misure.profonditaMm}
                />
              )}
            </div>
            <p className="nota">
              <TestoConTermini testo={t.spiegazione} />
            </p>
            <div className="editor-texture-gruppi">
              <GruppoRitaglia mappa={girata} ricetta={ricetta} onCambia={cambia} />
              <GruppoRilievo ricetta={ricetta} onCambia={cambia} />
              <GruppoRipetizione
                ricetta={ricetta}
                onCambia={cambia}
                ripetizioneMm={ripetizioneMm}
                onRipetizioneMm={setRipetizioneMm}
              />
            </div>
          </>
        )}
      </div>
      <footer>
        <p className="nota">{id === undefined ? t.siSalva : formatta(t.sostituisce, { nome })}</p>
        <button type="button" disabled={salvando} onClick={chiudi}>
          {t.annulla}
        </button>
        <button
          type="button"
          className="primario"
          disabled={!analisi || salvando}
          onClick={() => void salva()}
        >
          {t.salva}
        </button>
      </footer>
    </dialog>
  );
}
