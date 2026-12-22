import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type FocusEvent,
  type KeyboardEvent,
  type PointerEvent,
  type ReactNode,
} from 'react';
import type { Sviluppo } from '../geometry/livelli.ts';
import testi from '../i18n/testi.ts';
import { formatta } from '../i18n/formatta.ts';
import {
  LIMITI_LIVELLO,
  limitaLivello,
  type conLivelloModificato,
  type EsitoLivelli,
} from '../store/azioniLivelli.ts';
import {
  livelloImmagineIntero,
  nuovoLivelloTesto,
  nuovoLivelloTexture,
} from '../store/predefiniti.ts';
import {
  ALLINEAMENTI_TESTO,
  FONT_LIVELLO,
  LUNGHEZZA_MASSIMA_TESTO,
  MASSIMO_LIVELLI,
  type LivelloPosizionato,
  type LivelloRilievo,
  type LivelloTesto,
  type LivelloTexture,
} from '../store/schema.ts';
import {
  calcolaAnteprima,
  caricaFontLivelli,
  disegnaMappa,
  rigaPiuLungaSuCorpo,
} from './anteprimaLitofania.ts';
import { CaricaImmagine } from './CaricaImmagine.tsx';
import { Interruttore } from './Interruttore.tsx';
import { formattaNumero } from './numeri.ts';
import { nomeTexture } from './nomiTexture.ts';
import { SceltaOpzioni } from './SceltaOpzioni.tsx';
import { Slider } from './Slider.tsx';
import { TestoConTermini } from './TestoConTermini.tsx';
import {
  adattaAlTesto,
  conMisura,
  geometriaMm,
  misureImmagineNuova,
  pizzica,
  ridimensionaDaAngolo,
  ruotaDi,
  ruotaVerso,
  scalaDi,
  spostaDi,
  type PuntoMm,
} from './trasformaLivelli.ts';
import { Warning } from './Warning.tsx';

type ModificheLivello = Parameters<typeof conLivelloModificato>[2];

/** Le azioni sui livelli (nello step: quelle di src/store/azioniLivelli.ts). */
export interface AzioniLivelli {
  aggiungi: (livello: LivelloRilievo) => EsitoLivelli;
  modifica: (id: string, modifiche: ModificheLivello) => EsitoLivelli;
  sposta: (id: string, indice: number) => void;
  duplica: (id: string) => EsitoLivelli;
  elimina: (id: string) => void;
}

export interface EditorLivelliProps {
  /** Livelli nell'ordine dello schema: il primo sta sotto. */
  livelli: readonly LivelloRilievo[];
  /** Misure vere del paralume aperto (sviluppoParalume). */
  sviluppo: Sviluppo;
  azioni: AzioniLivelli;
  /**
   * Catalogo e regolazioni di un livello texture. `applica` lo modifica subito e dice se si è
   * potuto (false: immagini troppo pesanti, il messaggio lo mostra l'editor).
   */
  pannelloTexture: (
    livello: LivelloTexture,
    applica: (id: string, modifiche: ModificheLivello) => boolean,
  ) => ReactNode;
}

/** Margine intorno al rettangolo, in px: lascia spazio alle maniglie. */
const MARGINE_PX = 28;
const RAGGIO_MANIGLIA_PX = 7;
const PRESA_MANIGLIA_PX = 16;
const DISTANZA_ROTAZIONE_PX = 22;
/** Passi da tastiera: mm, fattore di scala, gradi (con Maiusc i secondi). */
const PASSO_MM = [1, 10] as const;
const PASSO_SCALA = [1.05, 1.25] as const;
const PASSO_GRADI = [1, 15] as const;
const AGGANCIO_GRADI = 15;
/** Il testo scritto va alla forma 3D dopo questa pausa (o quando si esce dal campo). */
const PAUSA_TESTO_MS = 700;
const TASTI_GESTO = new Set([
  'ArrowLeft',
  'ArrowRight',
  'ArrowUp',
  'ArrowDown',
  '+',
  '-',
  '=',
  '_',
  '[',
  ']',
]);

const ANGOLI = [
  { sx: -1, sy: 1 },
  { sx: 1, sy: 1 },
  { sx: 1, sy: -1 },
  { sx: -1, sy: -1 },
] as const;

type Gesto =
  | { tipo: 'sposta'; id: string; inizio: PuntoMm; livello: LivelloPosizionato }
  | { tipo: 'scala'; id: string; angolo: { sx: number; sy: number }; livello: LivelloPosizionato }
  | { tipo: 'ruota'; id: string; livello: LivelloPosizionato }
  | {
      tipo: 'pizzico';
      id: string;
      da: [PuntoMm, PuntoMm];
      ids: [number, number];
      livello: LivelloPosizionato;
    }
  | { tipo: 'vuoto' };

/** I campi che l'editor cambia, da passare a `modifica` (id e tipo non si cambiano). */
function campiModificabili(l: LivelloPosizionato): ModificheLivello {
  const comuni = {
    u: l.u,
    v: l.v,
    larghezza: l.larghezza,
    altezza: l.altezza,
    rotazioneDeg: l.rotazioneDeg,
    proporzioniBloccate: l.proporzioniBloccate,
    visibile: l.visibile,
  };
  if (l.tipo === 'immagine') return comuni;
  const { contenuto, font, dimensioneMm, grassetto, allineamento, interlinea } = l;
  return { ...comuni, contenuto, font, dimensioneMm, grassetto, allineamento, interlinea };
}

function leggiDimensioni(dataUrl: string): Promise<{ l: number; a: number }> {
  return new Promise((risolvi) => {
    const img = new Image();
    img.onload = () => risolvi({ l: img.naturalWidth, a: img.naturalHeight });
    img.onerror = () => risolvi({ l: 1, a: 1 });
    img.src = dataUrl;
  });
}

/** Le texture coprono tutto il paralume: non hanno un riquadro da spostare. */
const conPosizione = (l: LivelloRilievo): l is LivelloPosizionato => l.tipo !== 'texture';

const adatta = (l: LivelloTesto, s: Sviluppo) => adattaAlTesto(l, s, rigaPiuLungaSuCorpo(l));

/**
 * Editor 2D dei livelli del rilievo (litofania): il paralume aperto come rettangolo giro × altezza
 * con le proporzioni vere e la cucitura ai bordi. Sopra l'anteprima in scala di grigi si
 * scelgono, spostano, ridimensionano e ruotano immagini e testi (le texture, che coprono tutto, si
 * scelgono dall'elenco e si regolano con `pannelloTexture`), con il mouse, con le dita
 * (pizzico e rotazione a due dita), con la tastiera o con i campi numerici.
 *
 * Durante un gesto le modifiche restano in una bozza locale (anteprima 2D subito); vanno alle
 * `azioni` solo alla fine (rilascio, tasto lasciato, pausa nella scrittura), così la forma 3D si
 * ricalcola una volta per gesto.
 *
 * Esempio:
 *   <EditorLivelli livelli={rilievo.livelli} sviluppo={sviluppoParalume(paralume)}
 *     azioni={{ aggiungi: aggiungiLivello, modifica: modificaLivello, … }}
 *     pannelloTexture={(livello, applica) => …} />
 */
export function EditorLivelli({ livelli, sviluppo, azioni, pannelloTexture }: EditorLivelliProps) {
  const t = testi.passoForma.parete.livelli;
  const { mm, gradi: unitaGradi } = testi.geometria.unita;
  const id = useId();
  const { giroMm: G, altezzaMm: A } = sviluppo;

  const [selezionato, setSelezionato] = useState<string | null>(null);
  const [bozza, setBozzaStato] = useState<LivelloPosizionato | null>(null);
  const bozzaRef = useRef<LivelloPosizionato | null>(null);
  const [errore, setErrore] = useState<string | null>(null);
  const [mmPerPx, setMmPerPx] = useState(G / 600);
  const [, setFontPronti] = useState(false);

  const tela = useRef<HTMLCanvasElement>(null);
  const svg = useRef<SVGSVGElement>(null);
  const campoTesto = useRef<HTMLTextAreaElement>(null);
  const gesto = useRef<Gesto | null>(null);
  const puntatori = useRef(new Map<number, PuntoMm>());
  const timerTesto = useRef<number | undefined>(undefined);
  const daScrivere = useRef(false);

  const setBozza = (l: LivelloPosizionato | null) => {
    bozzaRef.current = l;
    setBozzaStato(l);
  };

  const visualizzati = useMemo(
    () => livelli.map((l) => (bozza && l.id === bozza.id ? bozza : l)),
    [livelli, bozza],
  );
  const posizionati = visualizzati.filter(conPosizione);
  const livelloDi = (idLivello: string) => posizionati.find((l) => l.id === idLivello) ?? null;
  const scelto = selezionato === null ? null : livelloDi(selezionato);
  const textureScelta = visualizzati.find(
    (l): l is LivelloTexture => l.id === selezionato && l.tipo === 'texture',
  );

  useEffect(() => {
    let attivo = true;
    caricaFontLivelli().finally(() => attivo && setFontPronti(true));
    return () => {
      attivo = false;
      window.clearTimeout(timerTesto.current);
    };
  }, []);

  // Scala del disegno: mm per pixel dello schermo, per tenere le maniglie della stessa misura.
  useEffect(() => {
    const el = tela.current;
    if (!el) return;
    const osserva = new ResizeObserver(() => {
      if (el.clientWidth > 0) setMmPerPx(G / el.clientWidth);
    });
    osserva.observe(el);
    return () => osserva.disconnect();
  }, [G]);

  // Anteprima in scala di grigi: un calcolo alla volta, sempre con gli ultimi livelli. Se cambiano
  // mentre un calcolo è in corso, alla sua fine parte quello nuovo: per questo l'effetto non si
  // annulla (senza componente la tela non c'è e non si disegna).
  const richiesta = useRef<{ livelli: readonly LivelloRilievo[]; sviluppo: Sviluppo } | null>(null);
  const inCorso = useRef(false);
  useEffect(() => {
    richiesta.current = { livelli: visualizzati, sviluppo };
    const avvia = () => {
      const r = richiesta.current;
      if (inCorso.current || !r) return;
      richiesta.current = null;
      inCorso.current = true;
      calcolaAnteprima(r.livelli, r.sviluppo)
        .then((mappa) => {
          if (tela.current) disegnaMappa(tela.current, mappa);
        })
        .catch(() => undefined)
        .finally(() => {
          inCorso.current = false;
          avvia();
        });
    };
    avvia();
  }, [visualizzati, sviluppo]);

  // ── Azioni ────────────────────────────────────────────────────────────────

  const esito = useCallback(
    (e: EsitoLivelli) => {
      setErrore(e.ok ? null : formatta(t.esiti[e.motivo], { massimo: MASSIMO_LIVELLI }));
      return e;
    },
    [t],
  );
  // Sempre la stessa funzione: il catalogo delle texture non si ridisegna a ogni modifica.
  const applicaTexture = useCallback(
    (idLivello: string, modifiche: ModificheLivello) =>
      esito(azioni.modifica(idLivello, modifiche)).ok,
    [azioni, esito],
  );

  /** Manda la bozza alle azioni (fine del gesto). */
  const conferma = () => {
    window.clearTimeout(timerTesto.current);
    const b = bozzaRef.current;
    if (!b) return;
    setBozza(null);
    esito(azioni.modifica(b.id, campiModificabili(b)));
  };

  const scegli = (nuovo: string | null) => {
    if (nuovo !== selezionato) conferma();
    setSelezionato(nuovo);
  };

  /** Cambia la bozza del livello scelto; `definitivo` la conferma subito. */
  const cambia = (l: LivelloPosizionato, definitivo = false) => {
    setBozza(l);
    if (definitivo) conferma();
  };

  const aggiungiImmagine = async (dataUrl: string | null) => {
    if (!dataUrl) return;
    const { l, a } = await leggiDimensioni(dataUrl);
    const livello = {
      ...livelloImmagineIntero(dataUrl),
      ...misureImmagineNuova(sviluppo, l, a),
      proporzioniBloccate: true,
    };
    conferma();
    if (esito(azioni.aggiungi(livello)).ok) setSelezionato(livello.id);
  };

  const aggiungiTesto = () => {
    const livello = adatta(nuovoLivelloTesto(t.testoNuovo), sviluppo);
    conferma();
    if (esito(azioni.aggiungi(livello)).ok) {
      daScrivere.current = true;
      setSelezionato(livello.id);
    }
  };

  const aggiungiTexture = () => {
    const livello = nuovoLivelloTexture();
    conferma();
    if (esito(azioni.aggiungi(livello)).ok) setSelezionato(livello.id);
  };

  // Un testo appena aggiunto si scrive subito: il campo prende il fuoco con il testo selezionato.
  useEffect(() => {
    if (daScrivere.current && campoTesto.current) {
      daScrivere.current = false;
      campoTesto.current.focus();
      campoTesto.current.select();
    }
  }, [selezionato]);

  const duplica = (idLivello: string) => {
    conferma();
    const e = esito(azioni.duplica(idLivello));
    if (e.ok) {
      const da = e.livelli.findIndex((l) => l.id === idLivello);
      const copia = e.livelli[da + 1];
      if (copia) setSelezionato(copia.id);
    }
  };

  const elimina = (idLivello: string) => {
    if (bozzaRef.current?.id === idLivello) setBozza(null);
    else conferma();
    azioni.elimina(idLivello);
    setErrore(null);
    if (selezionato === idLivello) setSelezionato(null);
  };

  const spostaInElenco = (idLivello: string, indice: number) => {
    conferma();
    azioni.sposta(idLivello, indice);
  };

  // ── Puntatore e dita ─────────────────────────────────────────────────────

  /** Da coordinate dello schermo a mm sul paralume (y verso l'alto). */
  const daSchermo = (clientX: number, clientY: number): PuntoMm | null => {
    const matrice = svg.current?.getScreenCTM();
    if (!matrice) return null;
    const p = new DOMPoint(clientX, clientY).matrixTransform(matrice.inverse());
    return { x: p.x, y: A - p.y };
  };

  const iniziaPizzico = (idLivello: string) => {
    const voci = [...puntatori.current.entries()].slice(0, 2);
    const [a, b] = voci;
    const livello = livelloDi(idLivello);
    if (!a || !b || !livello) return;
    gesto.current = {
      tipo: 'pizzico',
      id: idLivello,
      da: [a[1], b[1]],
      ids: [a[0], b[0]],
      livello,
    };
  };

  const giu = (e: PointerEvent<SVGSVGElement>) => {
    const p = daSchermo(e.clientX, e.clientY);
    if (!p) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    puntatori.current.set(e.pointerId, p);

    // Secondo dito: pizzico e rotazione del livello scelto.
    if (puntatori.current.size === 2) {
      const idLivello = gesto.current && 'id' in gesto.current ? gesto.current.id : selezionato;
      if (idLivello) {
        // Il livello riparte da dove l'ha lasciato il primo dito.
        iniziaPizzico(idLivello);
        return;
      }
    }
    if (puntatori.current.size > 1) return;

    const bersaglio = e.target instanceof Element ? e.target : null;
    const maniglia = bersaglio?.closest<SVGElement>('[data-maniglia]');
    const suLivello = bersaglio?.closest<SVGElement>('[data-livello]');
    if (maniglia && selezionato) {
      const livello = livelloDi(selezionato);
      if (!livello) return;
      e.preventDefault();
      const tipo = maniglia.dataset.maniglia;
      if (tipo === 'ruota') gesto.current = { tipo: 'ruota', id: livello.id, livello };
      else {
        const angolo = ANGOLI[Number(tipo)] ?? ANGOLI[1];
        gesto.current = { tipo: 'scala', id: livello.id, angolo, livello };
      }
      return;
    }
    const idLivello = suLivello?.dataset.livello;
    const livello = idLivello ? livelloDi(idLivello) : null;
    if (livello) {
      scegli(livello.id);
      gesto.current = { tipo: 'sposta', id: livello.id, inizio: p, livello };
    } else {
      gesto.current = { tipo: 'vuoto' };
    }
  };

  const muovi = (e: PointerEvent<SVGSVGElement>) => {
    if (!puntatori.current.has(e.pointerId)) return;
    const p = daSchermo(e.clientX, e.clientY);
    if (!p) return;
    puntatori.current.set(e.pointerId, p);
    const g = gesto.current;
    if (!g || g.tipo === 'vuoto') return;
    if (g.tipo === 'sposta') {
      setBozza(spostaDi(g.livello, sviluppo, p.x - g.inizio.x, p.y - g.inizio.y));
    } else if (g.tipo === 'scala') {
      const bloccate = g.livello.proporzioniBloccate || e.shiftKey;
      setBozza(ridimensionaDaAngolo(g.livello, sviluppo, g.angolo, p, bloccate));
    } else if (g.tipo === 'ruota') {
      setBozza(ruotaVerso(g.livello, sviluppo, p, e.shiftKey ? AGGANCIO_GRADI : undefined));
    } else {
      const a = puntatori.current.get(g.ids[0]);
      const b = puntatori.current.get(g.ids[1]);
      if (a && b) setBozza(pizzica(g.livello, sviluppo, g.da, [a, b]));
    }
  };

  const su = (e: PointerEvent<SVGSVGElement>) => {
    if (!puntatori.current.delete(e.pointerId)) return;
    const g = gesto.current;
    if (puntatori.current.size > 0) {
      // Da due dita a una: il pizzico finisce qui, il dito rimasto non sposta più nulla.
      if (g?.tipo === 'pizzico') {
        conferma();
        gesto.current = { tipo: 'vuoto' };
      }
      return;
    }
    gesto.current = null;
    if (g?.tipo === 'vuoto' && e.type === 'pointerup') scegli(null);
    else conferma();
  };

  // ── Tastiera ─────────────────────────────────────────────────────────────

  const tasto = (e: KeyboardEvent<SVGElement>) => {
    const livello = livelloDi(e.currentTarget.dataset.livello ?? '');
    if (!livello) return;
    const grande = e.shiftKey ? 1 : 0;
    const passo = PASSO_MM[grande];
    const scala = PASSO_SCALA[grande];
    const gradi = PASSO_GRADI[grande];
    const azioniTasti: Record<string, () => LivelloPosizionato> = {
      ArrowLeft: () => spostaDi(livello, sviluppo, -passo, 0),
      ArrowRight: () => spostaDi(livello, sviluppo, passo, 0),
      ArrowUp: () => spostaDi(livello, sviluppo, 0, passo),
      ArrowDown: () => spostaDi(livello, sviluppo, 0, -passo),
      '+': () => scalaDi(livello, sviluppo, scala),
      '=': () => scalaDi(livello, sviluppo, scala),
      '-': () => scalaDi(livello, sviluppo, 1 / scala),
      _: () => scalaDi(livello, sviluppo, 1 / scala),
      // Antiorario è positivo: [ gira a sinistra, ] a destra.
      '[': () => ruotaDi(livello, gradi),
      ']': () => ruotaDi(livello, -gradi),
      '{': () => ruotaDi(livello, gradi),
      '}': () => ruotaDi(livello, -gradi),
    };
    const azione = azioniTasti[e.key];
    if (azione) {
      e.preventDefault();
      setBozza(azione());
    } else if (e.key === 'Delete' || e.key === 'Backspace') {
      e.preventDefault();
      elimina(livello.id);
    } else if (e.key === 'Escape') {
      scegli(null);
    } else if (e.key === 'Enter' && livello.tipo === 'testo') {
      e.preventDefault();
      campoTesto.current?.focus();
    }
  };

  const sceltoDalFuoco = (e: FocusEvent<SVGElement>) => {
    const idLivello = e.currentTarget.dataset.livello;
    if (idLivello) scegli(idLivello);
  };

  /** Il tasto lasciato chiude il gesto: tenendo premuta una freccia la forma 3D aspetta. */
  const tastoSu = (e: KeyboardEvent<SVGElement>) => {
    if (TASTI_GESTO.has(e.key) || e.key === '{' || e.key === '}') conferma();
  };

  // ── Disegno ──────────────────────────────────────────────────────────────

  const m = MARGINE_PX * mmPerPx;
  const raggio = RAGGIO_MANIGLIA_PX * mmPerPx;
  const intero = (x: number) => formattaNumero(x, 0);

  const contaImmagini = new Map<string, number>();
  livelli.forEach((l) => {
    if (l.tipo === 'immagine') contaImmagini.set(l.id, contaImmagini.size + 1);
  });
  const nome = (l: LivelloRilievo) => {
    if (l.tipo === 'texture') return formatta(t.texture, { nome: nomeTexture(l.sorgente) });
    if (l.tipo === 'immagine') return formatta(t.immagine, { n: contaImmagini.get(l.id) ?? 1 });
    const riga = l.contenuto.split('\n')[0]?.trim() ?? '';
    if (!riga) return t.testoVuoto;
    return formatta(t.testo, { testo: riga.length > 24 ? `${riga.slice(0, 23)}…` : riga });
  };
  const descrizione = (l: LivelloPosizionato) => {
    const g = geometriaMm(l, sviluppo);
    const testo = formatta(t.livelloSulDisegno, {
      nome: nome(l),
      u: intero(g.cx),
      v: intero(g.cy),
      larghezza: intero(g.w),
      altezza: intero(g.h),
      rotazione: intero(l.rotazioneDeg),
    });
    return l.visibile ? testo : formatta(t.nascostoSulDisegno, { nome: testo });
  };

  /** Trasformazione SVG del livello (y verso il basso, rotazione antioraria → segno meno). */
  const trasforma = (l: LivelloPosizionato, spostamento = 0) => {
    const g = geometriaMm(l, sviluppo);
    return `translate(${g.cx + spostamento} ${A - g.cy}) rotate(${-l.rotazioneDeg})`;
  };

  const sceltoGeo = scelto ? geometriaMm(scelto, sviluppo) : null;
  const distanzaRotazione = DISTANZA_ROTAZIONE_PX * mmPerPx;
  // Presa delle maniglie d'angolo: su un livello piccolo (telefono) non deve coprirne il centro,
  // altrimenti il dito che vuole spostarlo lo ridimensiona.
  // Maniglie d'angolo più piccole sui livelli piccoli, perché si veda ancora il contenuto.
  const latoAngoli = sceltoGeo
    ? Math.min(raggio, Math.max(0.55 * raggio, Math.min(sceltoGeo.w, sceltoGeo.h) / 5))
    : raggio;
  const presaAngoli = sceltoGeo
    ? Math.min(
        PRESA_MANIGLIA_PX * mmPerPx,
        Math.max(raggio, Math.min(sceltoGeo.w, sceltoGeo.h) / 3),
      )
    : raggio;
  const ordineInverso = [...visualizzati].reverse();
  const limiteMm = (frazione: number, misura: number, verso: 'su' | 'giu') => {
    const x = frazione * misura * 2;
    return (verso === 'su' ? Math.ceil(x) : Math.floor(x)) / 2;
  };

  return (
    <div className="editor-livelli" role="group" aria-labelledby={`${id}-titolo`}>
      <p className="editor-livelli-titolo" id={`${id}-titolo`}>
        {t.titolo}
      </p>
      <p className="nota">
        <TestoConTermini testo={t.notaCucitura} />
      </p>
      <p className="nota">
        <TestoConTermini testo={t.anteprima} />
      </p>
      <p className="nota" id={`${id}-istruzioni`}>
        {t.istruzioni}
      </p>

      <div
        className="editor-livelli-tela"
        style={{
          padding: MARGINE_PX,
          width: `min(100%, calc(60svh * ${G / A} + ${2 * MARGINE_PX}px))`,
        }}
      >
        <canvas
          ref={tela}
          className="editor-livelli-anteprima"
          style={{ aspectRatio: `${G} / ${A}` }}
          aria-hidden="true"
        />
        <svg
          ref={svg}
          className="editor-livelli-disegno"
          viewBox={`${-m} ${-m} ${G + 2 * m} ${A + 2 * m}`}
          role="group"
          aria-label={formatta(t.tela, { giro: intero(G), altezza: intero(A) })}
          onPointerDown={giu}
          onPointerMove={muovi}
          onPointerUp={su}
          onPointerCancel={su}
        >
          <defs>
            <clipPath id={`${id}-taglio`}>
              <rect x={0} y={0} width={G} height={A} />
            </clipPath>
          </defs>
          <rect className="editor-livelli-bordo" x={0} y={0} width={G} height={A} />
          <g aria-hidden="true">
            <line className="editor-livelli-cucitura" x1={0} y1={0} x2={0} y2={A} />
            <line className="editor-livelli-cucitura" x1={G} y1={0} x2={G} y2={A} />
            <title>{t.cucitura}</title>
          </g>

          <g clipPath={`url(#${id}-taglio)`}>
            {posizionati.map((l) => {
              const g = geometriaMm(l, sviluppo);
              const classe = `editor-livelli-livello${l.visibile ? '' : ' editor-livelli-livello--nascosto'}${l.id === selezionato ? ' editor-livelli-livello--scelto' : ''}`;
              // Copie a ± giro: un livello che passa la cucitura si vede anche dall'altra parte.
              return [-G, 0, G].map((spostamento) => (
                <rect
                  key={`${l.id}${spostamento}`}
                  className={classe}
                  data-livello={l.id}
                  transform={trasforma(l, spostamento)}
                  x={-g.w / 2}
                  y={-g.h / 2}
                  width={g.w}
                  height={g.h}
                  tabIndex={spostamento === 0 ? 0 : undefined}
                  role={spostamento === 0 ? 'button' : undefined}
                  aria-hidden={spostamento === 0 ? undefined : true}
                  aria-label={spostamento === 0 ? descrizione(l) : undefined}
                  aria-describedby={spostamento === 0 ? `${id}-istruzioni` : undefined}
                  aria-pressed={spostamento === 0 ? l.id === selezionato : undefined}
                  onFocus={sceltoDalFuoco}
                  onKeyDown={tasto}
                  onKeyUp={tastoSu}
                  onBlur={conferma}
                />
              ));
            })}
          </g>

          {scelto && sceltoGeo && (
            <g transform={trasforma(scelto)} aria-hidden="true">
              <line
                className="editor-livelli-asta"
                x1={0}
                y1={-sceltoGeo.h / 2}
                x2={0}
                y2={-sceltoGeo.h / 2 - distanzaRotazione}
              />
              {ANGOLI.map((a, k) => (
                <g key={k} data-maniglia={k} className="editor-livelli-maniglia-scala">
                  <circle
                    className="editor-livelli-presa"
                    cx={(a.sx * sceltoGeo.w) / 2}
                    cy={(-a.sy * sceltoGeo.h) / 2}
                    r={presaAngoli}
                  />
                  <rect
                    className="editor-livelli-maniglia"
                    x={(a.sx * sceltoGeo.w) / 2 - latoAngoli}
                    y={(-a.sy * sceltoGeo.h) / 2 - latoAngoli}
                    width={2 * latoAngoli}
                    height={2 * latoAngoli}
                  />
                </g>
              ))}
              <g data-maniglia="ruota" className="editor-livelli-maniglia-ruota">
                <circle
                  className="editor-livelli-presa"
                  cx={0}
                  cy={-sceltoGeo.h / 2 - distanzaRotazione}
                  r={PRESA_MANIGLIA_PX * mmPerPx}
                />
                <circle
                  className="editor-livelli-maniglia"
                  cx={0}
                  cy={-sceltoGeo.h / 2 - distanzaRotazione}
                  r={raggio}
                />
              </g>
            </g>
          )}
        </svg>
      </div>

      <div className="editor-livelli-aggiungi">
        <CaricaImmagine etichetta={t.aggiungiImmagine} valore={null} onCambia={aggiungiImmagine} />
        <button type="button" onClick={aggiungiTesto}>
          {t.aggiungiTesto}
        </button>
        <button type="button" onClick={aggiungiTexture}>
          {t.aggiungiTexture}
        </button>
      </div>
      {errore && <Warning livello="attenzione">{errore}</Warning>}

      <p className="editor-livelli-sottotitolo" id={`${id}-elenco`}>
        {t.elenco}
      </p>
      {visualizzati.length === 0 ? (
        <p className="nota">{t.vuoto}</p>
      ) : (
        <ol className="editor-livelli-elenco" aria-labelledby={`${id}-elenco`}>
          {ordineInverso.map((l) => {
            const indice = visualizzati.indexOf(l);
            return (
              <li
                key={l.id}
                className={`editor-livelli-voce${l.id === selezionato ? ' editor-livelli-voce--scelta' : ''}`}
              >
                <button
                  type="button"
                  className="editor-livelli-nome"
                  aria-pressed={l.id === selezionato}
                  aria-label={formatta(t.seleziona, { nome: nome(l) })}
                  onClick={() => scegli(l.id)}
                >
                  {nome(l)}
                  {!l.visibile && <span className="nota"> · {t.statoNascosto}</span>}
                </button>
                <div className="editor-livelli-comandi">
                  <button
                    type="button"
                    aria-pressed={!l.visibile}
                    onClick={() => {
                      conferma();
                      esito(azioni.modifica(l.id, { visibile: !l.visibile }));
                    }}
                  >
                    {l.visibile ? t.nascosto : t.visibile}
                  </button>
                  <button
                    type="button"
                    disabled={indice === visualizzati.length - 1}
                    onClick={() => spostaInElenco(l.id, indice + 1)}
                  >
                    {t.suUno}
                  </button>
                  <button
                    type="button"
                    disabled={indice === 0}
                    onClick={() => spostaInElenco(l.id, indice - 1)}
                  >
                    {t.giuUno}
                  </button>
                  <button type="button" onClick={() => duplica(l.id)}>
                    {t.duplica}
                  </button>
                  <button type="button" onClick={() => elimina(l.id)}>
                    {t.elimina}
                  </button>
                </div>
              </li>
            );
          })}
        </ol>
      )}

      {textureScelta && (
        <div className="editor-livelli-proprieta" key={textureScelta.id}>
          <p className="editor-livelli-sottotitolo">
            {formatta(t.selezionato, { nome: nome(textureScelta) })}
          </p>
          {pannelloTexture(textureScelta, applicaTexture)}
        </div>
      )}
      {scelto ? (
        <div className="editor-livelli-proprieta">
          <p className="editor-livelli-sottotitolo">
            {formatta(t.selezionato, { nome: nome(scelto) })}
          </p>
          {scelto.tipo === 'testo' && (
            <div className="editor-livelli-campo">
              <label htmlFor={`${id}-testo`}>{t.contenuto}</label>
              <textarea
                ref={campoTesto}
                id={`${id}-testo`}
                rows={2}
                maxLength={LUNGHEZZA_MASSIMA_TESTO}
                value={scelto.contenuto}
                aria-describedby={`${id}-aiuto-testo`}
                onChange={(e) => {
                  cambia(adatta({ ...scelto, contenuto: e.target.value }, sviluppo));
                  window.clearTimeout(timerTesto.current);
                  timerTesto.current = window.setTimeout(conferma, PAUSA_TESTO_MS);
                }}
                onBlur={conferma}
              />
              <p className="nota" id={`${id}-aiuto-testo`}>
                {t.aiutoTesto}
              </p>
            </div>
          )}
          <Slider
            etichetta={t.posizioneU}
            etichettaTesto={t.posizioneU}
            aiuto={t.aiutoPosizioneU}
            unita={mm}
            min={0}
            max={limiteMm(1, G, 'giu')}
            passo={0.5}
            valore={scelto.u * G}
            onCambia={(x) => cambia(limitaLivello({ ...scelto, u: x / G }))}
            onCambiaFine={(x) => cambia(limitaLivello({ ...scelto, u: x / G }), true)}
          />
          <Slider
            etichetta={t.posizioneV}
            etichettaTesto={t.posizioneV}
            unita={mm}
            min={0}
            max={limiteMm(1, A, 'giu')}
            passo={0.5}
            valore={scelto.v * A}
            onCambia={(x) => cambia(limitaLivello({ ...scelto, v: x / A }))}
            onCambiaFine={(x) => cambia(limitaLivello({ ...scelto, v: x / A }), true)}
          />
          <div className="editor-livelli-misure">
            <div className="editor-livelli-misure-campi">
              {(['larghezza', 'altezza'] as const).map((lato) => {
                const misura = lato === 'larghezza' ? G : A;
                return (
                  <Slider
                    key={lato}
                    etichetta={t[lato]}
                    etichettaTesto={t[lato]}
                    aiuto={t.aiutoMisure}
                    unita={mm}
                    min={limiteMm(LIMITI_LIVELLO[lato].min, misura, 'su')}
                    max={limiteMm(LIMITI_LIVELLO[lato].max, misura, 'giu')}
                    passo={0.5}
                    valore={scelto[lato] * misura}
                    onCambia={(x) => cambia(conMisura(scelto, sviluppo, lato, x))}
                    onCambiaFine={(x) => cambia(conMisura(scelto, sviluppo, lato, x), true)}
                  />
                );
              })}
            </div>
            <button
              type="button"
              className="editor-livelli-lucchetto"
              aria-pressed={scelto.proporzioniBloccate}
              aria-label={t.proporzioniBloccate}
              title={scelto.proporzioniBloccate ? t.lucchettoChiuso : t.lucchettoAperto}
              onClick={() =>
                cambia({ ...scelto, proporzioniBloccate: !scelto.proporzioniBloccate }, true)
              }
            >
              <IconaLucchetto chiuso={scelto.proporzioniBloccate} />
            </button>
          </div>
          <Slider
            etichetta={t.rotazione}
            etichettaTesto={t.rotazione}
            unita={unitaGradi}
            min={LIMITI_LIVELLO.rotazioneDeg.min}
            max={LIMITI_LIVELLO.rotazioneDeg.max}
            passo={LIMITI_LIVELLO.rotazioneDeg.passo}
            valore={scelto.rotazioneDeg}
            onCambia={(rotazioneDeg) => cambia(limitaLivello({ ...scelto, rotazioneDeg }))}
            onCambiaFine={(rotazioneDeg) =>
              cambia(limitaLivello({ ...scelto, rotazioneDeg }), true)
            }
          />
          {scelto.tipo === 'testo' && (
            <>
              <SceltaOpzioni
                legenda={t.font}
                aspetto="compatta"
                valore={scelto.font}
                opzioni={FONT_LIVELLO.map((f) => ({ valore: f, etichetta: t.fonts[f] }))}
                onCambia={(font) => cambia(adatta({ ...scelto, font }, sviluppo), true)}
              />
              <Slider
                etichetta={t.dimensione}
                etichettaTesto={t.dimensione}
                unita={mm}
                min={LIMITI_LIVELLO.dimensioneMm.min}
                max={LIMITI_LIVELLO.dimensioneMm.max}
                passo={LIMITI_LIVELLO.dimensioneMm.passo}
                valore={scelto.dimensioneMm}
                onCambia={(dimensioneMm) => cambia(adatta({ ...scelto, dimensioneMm }, sviluppo))}
                onCambiaFine={(dimensioneMm) =>
                  cambia(adatta({ ...scelto, dimensioneMm }, sviluppo), true)
                }
              />
              <Interruttore
                etichetta={t.grassetto}
                attivo={scelto.grassetto}
                onCambia={(grassetto) => cambia(adatta({ ...scelto, grassetto }, sviluppo), true)}
              />
              <SceltaOpzioni
                legenda={t.allineamento}
                aspetto="compatta"
                valore={scelto.allineamento}
                opzioni={ALLINEAMENTI_TESTO.map((a) => ({
                  valore: a,
                  etichetta: t.allineamenti[a],
                }))}
                onCambia={(allineamento) => cambia({ ...scelto, allineamento }, true)}
              />
              <Slider
                etichetta={t.interlinea}
                etichettaTesto={t.interlinea}
                min={LIMITI_LIVELLO.interlinea.min}
                max={LIMITI_LIVELLO.interlinea.max}
                passo={LIMITI_LIVELLO.interlinea.passo}
                valore={scelto.interlinea}
                onCambia={(interlinea) => cambia(adatta({ ...scelto, interlinea }, sviluppo))}
                onCambiaFine={(interlinea) =>
                  cambia(adatta({ ...scelto, interlinea }, sviluppo), true)
                }
              />
            </>
          )}
        </div>
      ) : (
        !textureScelta && visualizzati.length > 0 && <p className="nota">{t.nessunoSelezionato}</p>
      )}
    </div>
  );
}

/** Lucchetto chiuso o aperto (decorativo: il nome del pulsante è nel suo aria-label). */
function IconaLucchetto({ chiuso }: { chiuso: boolean }) {
  return (
    <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" focusable="false">
      <rect x="5" y="11" width="14" height="10" rx="2" fill="currentColor" />
      <path
        d={chiuso ? 'M8 11V8a4 4 0 0 1 8 0v3' : 'M8 11V8a4 4 0 0 1 7.6-1.7'}
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
      />
    </svg>
  );
}
