import { mappaDaRgba } from './immagine.ts';
import { campionaMappa } from './texture/campiona.ts';
import { ripetizioniSulGiro } from './texture/rilievo.ts';
import type { EsitoTexture, TextureRisolta } from './texture/sorgente.ts';
import type { CodiceAvviso, MappaGrigi, ParametriParalume } from './tipi.ts';

/**
 * Livelli del rilievo (litofania): immagini, testi e texture messi sul paralume sviluppato e
 * composti in una sola MappaGrigi, che la pipeline usa come prima usava l'immagine unica
 * (`spessoreMm + profonditaMm · (1 − grigio)`).
 *
 * - **Paralume sviluppato**: rettangolo `giroMm × altezzaMm` (giro del diametro massimo). `u` va
 *   da sinistra a destra vista da fuori e si ripete (0 e 1 sono la cucitura), `v` dal basso (0)
 *   all'alto (1). Misure e rotazioni dei livelli sono in mm veri, così un livello ruotato di 90°
 *   non si deforma.
 * - **Composizione**: si parte dal bianco (nessun effetto); dove i livelli si sovrappongono vince
 *   il più scuro, quindi l'ordine dei livelli non cambia il risultato (serve solo all'editor).
 *   Un livello che attraversa la cucitura continua dall'altra parte.
 * - **Texture** (compito 13.6): copre tutto il paralume con un numero intero di ripetizioni sul
 *   giro. Come sulla base 1 = sporge; qui ciò che sporge è scuro (parete più spessa).
 * - **Rasterizzazione** (immagini decodificate, testi disegnati su un canvas): le funzioni che
 *   toccano il browser arrivano come `DipendenzeLivelli`, così i test girano in Node. Nel worker:
 *   `decodificaImmagine.ts` e `fontLivelli.ts`.
 *
 * Spiegazione e guida per l'editor: docs/architettura.md, «Litofania a livelli» ed «Editor dei livelli della litofania».
 */

export type LivelloRilievo = ParametriParalume['parete']['rilievo']['livelli'][number];
type LivelloTesto = Extract<LivelloRilievo, { tipo: 'testo' }>;
type LivelloTexture = Extract<LivelloRilievo, { tipo: 'texture' }>;

/** Dimensioni vere del paralume sviluppato. */
export interface Sviluppo {
  giroMm: number;
  altezzaMm: number;
}

/**
 * Il giro è quello del diametro massimo (`π · diametroMm`): per i profili che si stringono o le
 * sezioni non circolari è un'approssimazione, come per la vecchia immagine unica, che era stirata
 * allo stesso modo su ogni anello.
 */
export function sviluppoParalume(paralume: Pick<ParametriParalume, 'diametroMm' | 'altezzaMm'>) {
  return { giroMm: Math.PI * paralume.diametroMm, altezzaMm: paralume.altezzaMm };
}

/** Lato lungo massimo della mappa composta e risoluzione massima (più fine non si stampa). */
export const LATO_COMPOSIZIONE = 1024;
export const PX_PER_MM_MASSIMI = 2;
/** I testi si disegnano a una risoluzione doppia della mappa, poi si ricampionano. */
const SOVRACAMPIONAMENTO_TESTO = 2;
const LATO_MASSIMO_TESTO = 2048;
/** Letture per pixel, in ogni verso, di una ripetizione: fa la media dei dettagli più fini. */
const LETTURE_TEXTURE = 4;
/**
 * Parte della profondità che usa una texture insieme a immagini o testi: vince il più scuro, quindi
 * con la profondità intera un testo sparirebbe dove la texture sporge.
 */
export const QUOTA_TEXTURE_CON_ALTRI = 0.5;

export function dimensioniComposizione(sviluppo: Sviluppo) {
  const pxPerMm = Math.min(
    PX_PER_MM_MASSIMI,
    LATO_COMPOSIZIONE / Math.max(sviluppo.giroMm, sviluppo.altezzaMm),
  );
  return {
    larghezza: Math.max(1, Math.round(sviluppo.giroMm * pxPerMm)),
    altezza: Math.max(1, Math.round(sviluppo.altezzaMm * pxPerMm)),
    pxPerMm,
  };
}

/** Un livello già trasformato in grigi: la mappa è stirata sul suo rettangolo. */
export interface LivelloRaster {
  mappa: MappaGrigi;
  u: number;
  v: number;
  larghezza: number;
  altezza: number;
  rotazioneDeg: number;
}

/** Lettura bilineare con i bordi bloccati (un livello non si ripete, la mappa composta sì). */
function campiona(mappa: MappaGrigi, s: number, t: number): number {
  const { larghezza: l, altezza: a, valori } = mappa;
  const x = Math.min(Math.max(s * l - 0.5, 0), l - 1);
  const y = Math.min(Math.max(t * a - 0.5, 0), a - 1);
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const x1 = Math.min(x0 + 1, l - 1);
  const y1 = Math.min(y0 + 1, a - 1);
  const fx = x - x0;
  const fy = y - y0;
  const at = (c: number, r: number) => valori[r * l + c] ?? 1;
  const sopra = at(x0, y0) * (1 - fx) + at(x1, y0) * fx;
  const sotto = at(x0, y1) * (1 - fx) + at(x1, y1) * fx;
  return sopra * (1 - fy) + sotto * fy;
}

/**
 * Compone i livelli in una mappa `larghezza × altezza` (riga 0 = bordo alto, come le immagini e
 * come la legge `grigio()`). Restituisce null senza livelli.
 */
export function componiLivelli(
  livelli: readonly LivelloRaster[],
  sviluppo: Sviluppo,
  dimensioni: { larghezza: number; altezza: number } = dimensioniComposizione(sviluppo),
): MappaGrigi | null {
  if (livelli.length === 0) return null;
  const { larghezza: W, altezza: H } = dimensioni;
  const { giroMm: G, altezzaMm: A } = sviluppo;
  const valori = new Float32Array(W * H).fill(1);
  const mmPerPxX = G / W;
  const mmPerPxY = A / H;

  for (const livello of livelli) {
    const cx = livello.u * G;
    const cy = livello.v * A;
    const w = livello.larghezza * G;
    const h = livello.altezza * A;
    const angolo = (livello.rotazioneDeg * Math.PI) / 180;
    const cos = Math.cos(angolo);
    const sin = Math.sin(angolo);
    // Ingombro del rettangolo ruotato, in mm.
    const ex = (Math.abs(w * cos) + Math.abs(h * sin)) / 2;
    const ey = (Math.abs(w * sin) + Math.abs(h * cos)) / 2;
    const xDa = Math.floor((cx - ex) / mmPerPxX);
    const xA = Math.ceil((cx + ex) / mmPerPxX);
    // Righe dall'alto: y_mm (dal basso) = A − (riga + 0,5) · mmPerPxY.
    const rDa = Math.max(0, Math.floor((A - (cy + ey)) / mmPerPxY));
    const rA = Math.min(H - 1, Math.ceil((A - (cy - ey)) / mmPerPxY));

    for (let r = rDa; r <= rA; r++) {
      const dy = A - (r + 0.5) * mmPerPxY - cy;
      const riga = r * W;
      // Le colonne non si limitano a 0…W−1: quelle fuori continuano dall'altra parte della cucitura.
      for (let c = xDa; c <= xA; c++) {
        const dx = (c + 0.5) * mmPerPxX - cx;
        // Coordinate nel livello (rotazione inversa), poi s da sinistra e t dall'alto.
        const lx = dx * cos + dy * sin;
        const ly = -dx * sin + dy * cos;
        if (Math.abs(lx) > w / 2 || Math.abs(ly) > h / 2) continue;
        const g = campiona(livello.mappa, lx / w + 0.5, 0.5 - ly / h);
        const k = riga + (((c % W) + W) % W);
        if (g < (valori[k] ?? 1)) valori[k] = g;
      }
    }
  }
  return { larghezza: W, altezza: H, valori };
}

// ── Rasterizzazione ─────────────────────────────────────────────────────────

/** La parte di un contesto 2D (OffscreenCanvas) che serve per scrivere un testo. */
export interface Contesto2D {
  font: string;
  textAlign: CanvasTextAlign;
  textBaseline: CanvasTextBaseline;
  fillStyle: string | CanvasGradient | CanvasPattern;
  fillText(testo: string, x: number, y: number): void;
  getImageData(
    x: number,
    y: number,
    larghezza: number,
    altezza: number,
  ): { data: Uint8ClampedArray };
}

export interface DipendenzeLivelli {
  decodifica: (dataUrl: string) => Promise<MappaGrigi>;
  /** Un contesto 2D trasparente delle dimensioni date. */
  creaContesto: (larghezza: number, altezza: number) => Contesto2D;
  /** Nome della famiglia CSS pronta da usare; se fallisce si usa un font generico. */
  famigliaFont: (font: LivelloTesto['font']) => Promise<string>;
  /** La texture scelta (`risolviTexture`); null con un avviso se non è disponibile. */
  texture: (sorgente: LivelloTexture['sorgente']) => Promise<EsitoTexture>;
}

/** Ripiego se il font del progetto non si carica. */
export const FONT_DI_RIPIEGO = 'sans-serif';

/**
 * Disegna il testo nero su trasparente nel rettangolo del livello: righe separate da «\n», il
 * blocco centrato in verticale, allineato a sinistra, al centro o a destra; ciò che esce si taglia.
 */
export function rasterizzaTesto(
  livello: LivelloTesto,
  sviluppo: Sviluppo,
  pxPerMm: number,
  creaContesto: DipendenzeLivelli['creaContesto'],
  famiglia: string,
): MappaGrigi {
  const wMm = livello.larghezza * sviluppo.giroMm;
  const hMm = livello.altezza * sviluppo.altezzaMm;
  const k = Math.min(pxPerMm * SOVRACAMPIONAMENTO_TESTO, LATO_MASSIMO_TESTO / Math.max(wMm, hMm));
  const larghezza = Math.max(1, Math.ceil(wMm * k));
  const altezza = Math.max(1, Math.ceil(hMm * k));
  const ctx = creaContesto(larghezza, altezza);
  const corpo = livello.dimensioneMm * k;
  ctx.font = `${livello.grassetto ? 700 : 400} ${corpo}px "${famiglia}", ${FONT_DI_RIPIEGO}`;
  ctx.fillStyle = '#000000';
  ctx.textBaseline = 'middle';
  ctx.textAlign =
    livello.allineamento === 'sinistra'
      ? 'left'
      : livello.allineamento === 'destra'
        ? 'right'
        : 'center';
  const x =
    livello.allineamento === 'sinistra'
      ? 0
      : livello.allineamento === 'destra'
        ? larghezza
        : larghezza / 2;
  const righe = livello.contenuto.split('\n');
  const passo = corpo * livello.interlinea;
  righe.forEach((riga, i) => {
    ctx.fillText(riga, x, altezza / 2 + (i - (righe.length - 1) / 2) * passo);
  });
  return mappaDaRgba(ctx.getImageData(0, 0, larghezza, altezza).data, larghezza, altezza);
}

/**
 * Texture su tutto il paralume, nella mappa di grigi della composizione. Prima si disegna una sola
 * ripetizione alla risoluzione della mappa, facendo la media di più letture per pixel (un'immagine
 * di 512 px finisce spesso in 40), poi la si ripete: giro e giunta sono esatti.
 * `quota`: parte della profondità da usare (0–1).
 */
export function rasterizzaTexture(
  { ripetizioneMm, ruotata, invertita }: LivelloTexture,
  { campiona: altezzaTexture, aspetto }: TextureRisolta,
  sviluppo: Sviluppo,
  { larghezza: W, altezza: H }: { larghezza: number; altezza: number },
  quota = 1,
): MappaGrigi {
  const { giroMm, altezzaMm } = sviluppo;
  const giro = ripetizioniSulGiro(giroMm, { ripetizioneMm, ruotata }, aspetto);
  const lato = (mm: number, pxPerMm: number) =>
    Math.min(LATO_COMPOSIZIONE, Math.max(1, Math.round(mm * pxPerMm)));
  const l = lato(giro.larghezzaMm, W / giroMm);
  const a = lato(giro.altezzaMm, H / altezzaMm);
  const n = LETTURE_TEXTURE;
  const una = new Float32Array(l * a);
  for (let k = 0; k < una.length; k++) {
    let somma = 0;
    for (let q = 0; q < n * n; q++) {
      const u = ((k % l) + ((q % n) + 0.5) / n) / l;
      const v = (Math.floor(k / l) + (Math.floor(q / n) + 0.5) / n) / a;
      // Ruotata come sulla base: un quarto di giro in senso orario visto da fuori.
      somma += ruotata ? altezzaTexture(v, -u) : altezzaTexture(u, v);
    }
    const h = Math.min(1, Math.max(0, somma / (n * n)));
    una[k] = 1 - quota * (invertita ? 1 - h : h);
  }
  const ripeti = campionaMappa({ larghezza: l, altezza: a, valori: una });
  const valori = new Float32Array(W * H);
  for (let k = 0; k < valori.length; k++)
    valori[k] = ripeti(
      (((k % W) + 0.5) / W) * giro.ripetizioni,
      (((Math.floor(k / W) + 0.5) / H) * altezzaMm) / giro.altezzaMm,
    );
  return { larghezza: W, altezza: H, valori };
}

/**
 * Dai livelli del progetto alla mappa composta: salta i nascosti, le immagini mancanti, i testi
 * vuoti e le texture «nessuna». Se ci sono anche immagini o testi, le texture usano solo
 * `QUOTA_TEXTURE_CON_ALTRI` della profondità. Un'immagine illeggibile non blocca la forma (avviso `immagine_non_leggibile`), un font
 * che non si carica nemmeno (avviso `font_non_disponibile`, si scrive con un font generico).
 * Restituisce null se non resta nessun livello da disegnare.
 */
export async function mappaRilievo(
  livelli: readonly LivelloRilievo[],
  sviluppo: Sviluppo,
  dipendenze: DipendenzeLivelli,
): Promise<{ mappa: MappaGrigi | null; avvisi: CodiceAvviso[] }> {
  const avvisi = new Set<CodiceAvviso>();
  const dimensioni = dimensioniComposizione(sviluppo);
  const raster: LivelloRaster[] = [];
  const texture: { livello: LivelloTexture; risolta: TextureRisolta }[] = [];
  for (const livello of livelli) {
    if (!livello.visibile) continue;
    if (livello.tipo === 'texture') {
      const esito = await dipendenze.texture(livello.sorgente);
      esito.avvisi.forEach((a) => avvisi.add(a));
      if (esito.texture) texture.push({ livello, risolta: esito.texture });
      continue;
    }
    let mappa: MappaGrigi;
    if (livello.tipo === 'immagine') {
      if (!livello.immagineDataUrl) continue;
      try {
        mappa = await dipendenze.decodifica(livello.immagineDataUrl);
      } catch {
        avvisi.add('immagine_non_leggibile');
        continue;
      }
    } else {
      if (!livello.contenuto.trim()) continue;
      let famiglia = FONT_DI_RIPIEGO;
      try {
        famiglia = await dipendenze.famigliaFont(livello.font);
      } catch {
        avvisi.add('font_non_disponibile');
      }
      mappa = rasterizzaTesto(
        livello,
        sviluppo,
        dimensioni.pxPerMm,
        dipendenze.creaContesto,
        famiglia,
      );
    }
    const { u, v, larghezza, altezza, rotazioneDeg } = livello;
    raster.push({ mappa, u, v, larghezza, altezza, rotazioneDeg });
  }
  const quota = raster.length > 0 ? QUOTA_TEXTURE_CON_ALTRI : 1;
  for (const { livello, risolta } of texture) {
    const mappa = rasterizzaTexture(livello, risolta, sviluppo, dimensioni, quota);
    raster.push({ mappa, u: 0.5, v: 0.5, larghezza: 1, altezza: 1, rotazioneDeg: 0 });
  }
  return { mappa: componiLivelli(raster, sviluppo, dimensioni), avvisi: [...avvisi] };
}
