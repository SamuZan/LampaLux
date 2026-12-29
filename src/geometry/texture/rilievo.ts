import type { CrossSection, Manifold, ManifoldToplevel } from 'manifold-3d';
import { manifoldDaMesh } from '../solido.ts';
import type {
  MeshIndicizzata,
  ParametriLampada,
  PassoTexture,
  Punto2,
  TextureApplicata,
} from '../tipi.ts';
import {
  contaGiri,
  creaFianco,
  creaGiri,
  MARGINE_LISCIO_MM,
  type FiancoTexture,
  type GiriFianco,
  type NodoFianco,
} from './fianco.ts';
import type { TextureRisolta } from './sorgente.ts';

/**
 * Rilievo della texture sul fianco di base e zoccolo (compiti 13.2 e 14.2b): il contorno si
 * ricampiona, si divide lungo il fianco e si sposta verso l'esterno, lungo la normale della
 * superficie, di `profondità × altezza della texture`. Il fianco può cambiare raggio (fianco.ts);
 * quello verticale è il caso più semplice della stessa strada.
 * Il rilievo può solo sporgere: ciò che si sottrae dopo (cavità, canale, sedi) non cambia e le
 * pareti non si assottigliano.
 */

export { MARGINE_LISCIO_MM };

type ImpostazioniTexture = ParametriLampada['base']['texture'];

/** Limiti usati dalla geometria e dagli slider: un valore salvato fuori da qui si riporta dentro. */
export const LIMITI_TEXTURE = {
  profonditaMm: { min: 0.2, max: 2 },
  ripetizioneMm: { min: 5, max: 100 },
} as const;

/**
 * Quota dello spazio libero davanti a un punto che il rilievo può occupare: sotto 1, così due
 * fianchi affacciati (angolo rientrante) non arrivano a toccarsi.
 */
const QUOTA_SPAZIO_LIBERO = 0.8;

/** Sotto questa distanza due vertici del contorno sono lo stesso punto. */
const DISTANZA_DOPPIONI_MM = 0.01;

const limita = (v: number, { min, max }: { min: number; max: number }) =>
  Math.min(Math.max(v, min), max);

// ── Contorno ────────────────────────────────────────────────────────────────

export interface PuntoContorno extends Punto2 {
  /** Distanza lungo il giro dal punto di partenza (mm). */
  s: number;
  /** Normale verso l'esterno, lunga 1; sugli spigoli è quella media dei due lati. */
  nx: number;
  ny: number;
}

const areaDoppia = (p: readonly Punto2[]) =>
  p.reduce((somma, a, i) => {
    const b = p[(i + 1) % p.length] ?? a;
    return somma + a.x * b.y - b.x * a.y;
  }, 0);

const piuGrande = (poligoni: readonly Punto2[][]) =>
  poligoni.reduce((a, b) => (areaDoppia(b) > areaDoppia(a) ? b : a));

/** Il contorno che racchiude gli altri. */
export const contornoEsterno = (contorno: CrossSection): Punto2[] =>
  piuGrande(contorno.toPolygons().map((p) => p.map(([x, y]) => ({ x, y }))));

const lunghezzaLato = (p: readonly Punto2[], i: number) => {
  const a = p[i];
  const b = p[(i + 1) % p.length];
  return a && b ? Math.hypot(b.x - a.x, b.y - a.y) : 0;
};

const perimetro = (p: readonly Punto2[]) =>
  p.reduce((somma, _, i) => somma + lunghezzaLato(p, i), 0);

/**
 * Toglie i vertici quasi doppi che le operazioni sui contorni lasciano negli angoli rientranti:
 * il lato minuscolo tra i due avrebbe una direzione qualsiasi, e con lei la normale.
 */
export function senzaDoppioni(p: readonly Punto2[]): Punto2[] {
  const puliti: Punto2[] = [];
  const vicini = (a: Punto2 | undefined, b: Punto2) =>
    a !== undefined && Math.hypot(a.x - b.x, a.y - b.y) < DISTANZA_DOPPIONI_MM;
  for (const v of p) if (!vicini(puliti.at(-1), v)) puliti.push(v);
  while (puliti.length > 3 && vicini(puliti[0], puliti.at(-1) as Punto2)) puliti.pop();
  return puliti;
}

/** Punti che avrà il contorno con questo passo (ogni lato diviso in parti uguali). */
const contaPunti = (p: readonly Punto2[], passoMm: number) =>
  p.reduce((n, _, i) => n + Math.max(1, Math.ceil(lunghezzaLato(p, i) / passoMm)), 0);

/**
 * Contorno antiorario con un punto almeno ogni `passoMm`. I vertici originali restano tutti: la
 * forma del bordo liscio è esattamente quella di partenza.
 */
export function ricampiona(vertici: readonly Punto2[], passoMm: number): PuntoContorno[] {
  // Normale di ogni lato: con il giro antiorario l'esterno sta a destra.
  const normali = vertici.map((a, i) => {
    const b = vertici[(i + 1) % vertici.length] ?? a;
    const l = lunghezzaLato(vertici, i) || 1;
    return { x: (b.y - a.y) / l, y: (a.x - b.x) / l };
  });
  const punti: PuntoContorno[] = [];
  let s = 0;
  vertici.forEach((a, i) => {
    const b = vertici[(i + 1) % vertici.length] ?? a;
    const n = normali[i] ?? { x: 0, y: 0 };
    const prima = normali[(i + vertici.length - 1) % vertici.length] ?? n;
    const l = lunghezzaLato(vertici, i);
    const parti = Math.max(1, Math.ceil(l / passoMm));
    for (let k = 0; k < parti; k++) {
      const t = k / parti;
      let nx = n.x;
      let ny = n.y;
      if (k === 0) {
        const m = Math.hypot(n.x + prima.x, n.y + prima.y);
        if (m > 1e-6) [nx, ny] = [(n.x + prima.x) / m, (n.y + prima.y) / m];
      }
      punti.push({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, s: s + l * t, nx, ny });
    }
    s += l;
  });
  return punti;
}

/**
 * Sporgenza massima di ogni punto. Vale `profonditaMm` dove davanti c'è spazio; negli angoli
 * rientranti cala fino quasi a zero, in proporzione allo spazio libero: il raggio del cerchio più
 * grande che tocca il contorno in quel punto da fuori senza contenere altri punti. Restando
 * dentro quei cerchi la superficie spostata non può incrociarsi.
 */
export function sporgenzaMassima(punti: readonly PuntoContorno[], profonditaMm: number): number[] {
  const lati = punti.map((p, j) => {
    const q = punti[(j + 1) % punti.length] ?? p;
    const l = Math.hypot(q.x - p.x, q.y - p.y) || 1;
    return { p, dx: (q.x - p.x) / l, dy: (q.y - p.y) / l, l };
  });
  // Oltre questa distanza un altro lato non può stringere il cerchio sotto il raggio che serve.
  const latoMassimo = lati.reduce((m, { l }) => Math.max(m, l), 0);
  const vicino = (2 * profonditaMm) / QUOTA_SPAZIO_LIBERO + latoMassimo;
  // In ordine di x bastano i vicini nella lista: niente confronto di tutti con tutti.
  const ordine = lati.map((lato, j) => ({ lato, j })).sort((a, b) => a.lato.p.x - b.lato.p.x);
  const massime = new Array<number>(punti.length).fill(profonditaMm);

  /** Raggio del cerchio tangente in `p` che tocca il lato (nel suo inizio o all'interno). */
  const raggioVerso = (p: PuntoContorno, { p: q, dx, dy, l }: (typeof lati)[number]) => {
    const wx = q.x - p.x;
    const wy = q.y - p.y;
    const davanti = wx * p.nx + wy * p.ny;
    const raggio = davanti > 1e-6 ? (wx * wx + wy * wy) / (2 * davanti) : Infinity;
    // Il lato guarda verso (dy, −dx): distanza di p dalla sua retta, positiva se p gli sta davanti.
    const distanza = -(wx * dy - wy * dx);
    const apertura = 1 - (p.nx * dy - p.ny * dx);
    if (distanza <= 1e-6 || apertura < 1e-6) return raggio;
    const r = distanza / apertura;
    const lungo = (p.nx * r - wx) * dx + (p.ny * r - wy) * dy;
    return lungo > 0 && lungo < l ? Math.min(raggio, r) : raggio;
  };

  ordine.forEach(({ lato: { p }, j }, i) => {
    let raggio = Infinity;
    for (const verso of [-1, 1]) {
      for (let k = i + verso; ; k += verso) {
        const lato = ordine[k]?.lato;
        if (!lato || Math.abs(lato.p.x - p.x) > vicino) break;
        raggio = Math.min(raggio, raggioVerso(p, lato));
      }
    }
    massime[j] = Math.min(profonditaMm, raggio * QUOTA_SPAZIO_LIBERO);
  });
  return massime;
}

// ── Sbalzi ──────────────────────────────────────────────────────────────────

/**
 * Limita la sporgenza (in orizzontale) perché fianco e rilievo insieme non superino i 45°, salendo
 * nel verso di stampa. Calare può sempre. Non aumenta mai una sporgenza. Modifica `sporgenze`,
 * dove `sporgenze[j * giri + i]` è il punto j del contorno al giro i; `quote` è crescente.
 *
 * Con q = quanto il contorno si allarga per ogni mm di salita, P il punto e n la sua normale:
 * - **in salita** il rilievo cresce al massimo di √(1 − (q P·t)²) − q P·n per mm. Vale 1 se il
 *   fianco è verticale, 0 se si allarga già a 45°, più di 1 se si stringe;
 * - **lungo il giro** conta solo dove il fianco si stringe molto e il punto scivola di lato
 *   (|q P·t| > 1): lì una parete del disegno rivolta verso il centro resterebbe sospesa, quindi il
 *   rilievo può crescere solo piano allontanandosi dal centro.
 *
 * Ogni giro dipende solo da quello sotto e da sé stesso: basta un passaggio.
 */
export function limitaSbalzi(
  sporgenze: Float64Array,
  punti: readonly PuntoContorno[],
  { quote, scale }: Pick<GiriFianco, 'quote' | 'scale'>,
  capovolta: boolean,
): Float64Array {
  const giri = quote.length;
  const n = punti.length;
  const distanze = punti.map((p) => p.x * p.nx + p.y * p.ny);
  const laterali = punti.map((p) => p.y * p.nx - p.x * p.ny);
  /** Lato dal punto j al successivo: lunghezza e posizione dei due capi lungo il lato. */
  const lati = punti.map((p, j) => {
    const b = punti[(j + 1) % n] ?? p;
    const [dx, dy] = [b.x - p.x, b.y - p.y];
    const l = Math.hypot(dx, dy) || 1;
    return { l, da: (p.x * dx + p.y * dy) / l, a: (b.x * dx + b.y * dy) / l };
  });
  /** Allargamento del contorno per mm di salita, tra il giro `i` e quello `sotto`. */
  const allargamento = (i: number, sotto: number) =>
    ((scale[i] ?? 0) - (scale[sotto] ?? 0)) / Math.abs((quote[i] ?? 0) - (quote[sotto] ?? 0));

  const limitaGiro = (i: number, q: number) => {
    const k = scale[i] ?? 0;
    const stringi = (da: number, a: number, salto: number) => {
      const [u, v] = [da * giri + i, a * giri + i];
      sporgenze[v] = Math.min(sporgenze[v] ?? 0, (sporgenze[u] ?? 0) + salto);
    };
    const salti = lati.map(({ l, da, a }) => {
      const c = q * Math.max(Math.abs(da), Math.abs(a));
      return c > 1 ? (k * l) / Math.sqrt(c * c - 1) : Infinity;
    });
    // Due giri per verso: il contorno è chiuso e il limite può passare dalla partenza.
    for (let m = 0; m < 2 * n; m++) {
      const j = m % n;
      if ((lati[j]?.da ?? 0) + (lati[j]?.a ?? 0) > 0) stringi(j, (j + 1) % n, salti[j] ?? 0);
    }
    for (let m = 2 * n - 1; m >= 0; m--) {
      const j = m % n;
      if ((lati[j]?.da ?? 0) + (lati[j]?.a ?? 0) < 0) stringi((j + 1) % n, j, salti[j] ?? 0);
    }
  };
  const lontano = lati.reduce((m, { da, a }) => Math.max(m, Math.abs(da), Math.abs(a)), 0);

  for (let passo = 0; passo < giri; passo++) {
    const i = capovolta ? giri - 1 - passo : passo;
    const verso = capovolta ? -1 : 1;
    const qSotto = passo > 0 ? allargamento(i, i - verso) : 0;
    const qSopra = passo < giri - 1 ? allargamento(i + verso, i) : 0;
    if (passo > 0) {
      const salita = Math.abs((quote[i] ?? 0) - (quote[i - verso] ?? 0));
      for (let j = 0; j < n; j++) {
        const lato = qSotto * (laterali[j] ?? 0);
        const crescita = Math.sqrt(Math.max(0, 1 - lato * lato)) - qSotto * (distanze[j] ?? 0);
        const v = j * giri + i;
        sporgenze[v] = Math.min(
          sporgenze[v] ?? 0,
          (sporgenze[v - verso] ?? 0) + Math.max(0, crescita) * salita,
        );
      }
    }
    const stretta = -Math.min(qSotto, qSopra);
    if (stretta * lontano > 1) limitaGiro(i, stretta);
  }
  return sporgenze;
}

// ── Ripetizioni e passo della mesh ──────────────────────────────────────────

/** Ripetizioni intere sul giro: la larghezza vera si adatta e la giunta non si vede. */
export function ripetizioniSulGiro(
  perimetroMm: number,
  { ripetizioneMm, ruotata }: Pick<ImpostazioniTexture, 'ripetizioneMm' | 'ruotata'>,
  aspetto: number,
): Pick<TextureApplicata, 'ripetizioni' | 'larghezzaMm' | 'altezzaMm'> {
  const voluta = limita(ripetizioneMm, LIMITI_TEXTURE.ripetizioneMm);
  const ripetizioni = Math.max(1, Math.round(perimetroMm / voluta));
  const larghezzaMm = perimetroMm / ripetizioni;
  return {
    ripetizioni,
    larghezzaMm,
    altezzaMm: ruotata ? larghezzaMm / aspetto : larghezzaMm * aspetto,
  };
}

interface Campionamento {
  passoMm: number;
  /** Il tetto ai triangoli ha allargato il passo oltre un quarto della ripetizione. */
  pocoDefinita: boolean;
}

/**
 * Passo della mesh: quello della qualità, più fitto se il disegno lo chiede (metà del dettaglio
 * più fine, un quarto della ripetizione), più largo se si supera il tetto ai triangoli.
 */
export function passoMesh(
  vertici: readonly Punto2[],
  fianco: FiancoTexture,
  ripetizione: Pick<TextureApplicata, 'larghezzaMm' | 'altezzaMm'>,
  dettaglioMm: number,
  { passoMm, passoMinimoMm, triangoliMassimi }: PassoTexture,
): Campionamento {
  const quarto = Math.min(ripetizione.larghezzaMm, ripetizione.altezzaMm) / 4;
  const voluto = Math.max(passoMinimoMm, Math.min(passoMm, quarto, dettaglioMm / 2));
  const triangoli = (passo: number) =>
    2 * contaPunti(vertici, passo) * (contaGiri(fianco, passo) - 1);
  let passo = voluto;
  while (triangoli(passo) > triangoliMassimi && passo < fianco.lunghezzaMm) passo *= 1.03;
  return { passoMm: passo, pocoDefinita: passo > voluto && passo > quarto };
}

// ── Solido ──────────────────────────────────────────────────────────────────

/**
 * Mesh chiusa da anelli sovrapposti: `contorni` sono i vertici di un anello (il primo è quello
 * esterno, antiorario; gli altri interni, orari), `posizioni` gli stessi vertici a ogni anello, dal
 * basso. I tappi seguono la forma di `contorni`: il primo e l'ultimo anello possono esserne copie
 * più grandi o più piccole.
 */
export function meshAnelli(
  wasm: ManifoldToplevel,
  contorni: readonly (readonly Punto2[])[],
  anelli: number,
  posizioni: Float32Array,
): MeshIndicizzata {
  const n = contorni.reduce((somma, c) => somma + c.length, 0);
  const tappo = wasm.triangulate(
    contorni.map((c) => c.map(({ x, y }): [number, number] => [x, y])),
  );
  const indici = new Uint32Array((2 * n * (anelli - 1) + 2 * tappo.length) * 3);
  let k = 0;
  const triangolo = (a: number, b: number, c: number) => {
    indici[k++] = a;
    indici[k++] = b;
    indici[k++] = c;
  };
  let inizio = 0;
  for (const { length } of contorni) {
    for (let i = 0; i < anelli - 1; i++) {
      const sotto = i * n + inizio;
      for (let j = 0; j < length; j++) {
        const a = sotto + j;
        const b = sotto + ((j + 1) % length);
        triangolo(a, b, b + n);
        triangolo(a, b + n, a + n);
      }
    }
    inizio += length;
  }
  const alto = (anelli - 1) * n;
  for (const [a, b, c] of tappo) {
    triangolo(c, b, a);
    triangolo(alto + a, alto + b, alto + c);
  }
  return { posizioni, indici };
}

/**
 * Mesh chiusa dal contorno esterno spostato e dagli eventuali contorni interni, lisci. I giri
 * restano in piano: ogni triangolo del fianco ha un lato orizzontale e uno lungo una colonna, ed è
 * su quei due che lavora `limitaSbalzi`. Non si usa `extrude` + `warpBatch` di manifold-3d: riordina i vertici e ne
 * arrotonda le coordinate, e ritrovare il punto del giro sarebbe fragile.
 */
function meshTubo(
  wasm: ManifoldToplevel,
  esterno: readonly PuntoContorno[],
  interni: readonly (readonly Punto2[])[],
  { quote, scale }: GiriFianco,
  sporgenze: Float64Array,
): MeshIndicizzata {
  const base: Punto2[] = [...esterno, ...interni.flat()];
  const n = base.length;
  const anelli = quote.length;
  const posizioni = new Float32Array(n * anelli * 3);
  let k = 0;
  for (let i = 0; i < anelli; i++) {
    const scala = scale[i] ?? 0;
    for (let j = 0; j < n; j++) {
      const p = base[j] as Punto2;
      const e = esterno[j];
      const d = e ? (sporgenze[j * anelli + i] ?? 0) : 0;
      posizioni[k++] = p.x * scala + (e ? e.nx * d : 0);
      posizioni[k++] = p.y * scala + (e ? e.ny * d : 0);
      posizioni[k++] = quote[i] ?? 0;
    }
  }
  return meshAnelli(wasm, [esterno, ...interni], anelli, posizioni);
}

/** Quanto si allarga il contorno (dk/dz) tra un giro e quello sopra. */
const pendenzeGiri = (quote: readonly number[], scale: readonly number[]) =>
  quote.slice(1).map((z, i) => ((scale[i + 1] ?? 0) - (scale[i] ?? 0)) / (z - (quote[i] ?? 0)));

/**
 * Sposta ogni punto lungo la normale della superficie e riporta il risultato sui giri della mesh.
 * `rilievi` è lo spostamento lungo la normale (stessa disposizione di `limitaSbalzi`) e diventa la
 * sporgenza orizzontale alla quota di ogni giro. Dove il fianco spostato si piega su sé stesso
 * vale la parte più esterna. Con il fianco verticale non cambia niente.
 */
function sporgenzeInPiano(
  rilievi: Float64Array,
  punti: readonly PuntoContorno[],
  { quote, scale }: GiriFianco,
): Float64Array {
  const giri = quote.length;
  const pendenze = pendenzeGiri(quote, scale);
  if (pendenze.every((d) => d === 0)) return rilievi;
  const sporgenze = new Float64Array(rilievi.length);
  const alte = new Float64Array(giri);
  const fuori = new Float64Array(giri);
  punti.forEach((p, j) => {
    const distanza = p.x * p.nx + p.y * p.ny;
    const colonna = rilievi.subarray(j * giri, (j + 1) * giri);
    const esito = sporgenze.subarray(j * giri, (j + 1) * giri);
    for (let i = 0; i < giri; i++) {
      // Inclinazione al giro: media dei due tratti vicini.
      const sotto = Math.atan(distanza * (pendenze[i - 1] ?? pendenze[i] ?? 0));
      const sopra = Math.atan(distanza * (pendenze[i] ?? pendenze[i - 1] ?? 0));
      const angolo = (sotto + sopra) / 2;
      const d = colonna[i] ?? 0;
      alte[i] = (quote[i] ?? 0) - d * Math.sin(angolo);
      fuori[i] = d * Math.cos(angolo);
    }
    for (let i = 0; i < giri - 1; i++) {
      if (!colonna[i] && !colonna[i + 1]) continue;
      const [za, zb] = [alte[i] ?? 0, alte[i + 1] ?? 0];
      const [basso, alto] = za < zb ? [za, zb] : [zb, za];
      let r = i;
      while (r > 0 && (quote[r - 1] ?? 0) >= basso) r--;
      while (r < giri && (quote[r] ?? 0) < basso) r++;
      for (; r < giri && (quote[r] ?? 0) <= alto; r++) {
        const f = za === zb ? 0 : ((quote[r] ?? 0) - za) / (zb - za);
        const liscio = distanza * (scale[r] ?? 0);
        const a = (fuori[i] ?? 0) + distanza * (scale[i] ?? 0) - liscio;
        const b = (fuori[i + 1] ?? 0) + distanza * (scale[i + 1] ?? 0) - liscio;
        esito[r] = Math.max(esito[r] ?? 0, a * (1 - f) + b * f);
      }
    }
  });
  return sporgenze;
}

export interface RichiestaRilievo {
  texture: TextureRisolta;
  impostazioni: ImpostazioniTexture;
  /**
   * Il fianco dal basso alla cima: a ogni quota il contorno è quello dato, moltiplicato per `k`.
   * `spigoli`: i punti sono spigoli vivi; altrimenti sono una curva già divisa in tratti corti.
   */
  fianco: { punti: readonly NodoFianco[]; spigoli: boolean };
  /** La parte si stampa con la faccia superiore sul piatto (la base). */
  capovolta: boolean;
  passo: PassoTexture;
  /**
   * Uscita del cavo, dal pavimento verso `gradi`: lì il fianco resta liscio. Il rilievo nato dentro
   * l'apertura, dove il fianco è di sbieco (punta di una stella), ne supererebbe il bordo e, tolto
   * il materiale sotto, resterebbe una scheggia sospesa. null = la parte non ha il cavo.
   */
  uscitaCavo: { gradi: number; semilarghezzaMm: number; altezzaMm: number } | null;
  /** Passo dell'export: l'avviso riguarda il pezzo stampato, anche mentre si guarda l'anteprima. */
  passoStampa: PassoTexture;
}

/**
 * Solido pieno di `contorno` lungo `fianco`, con la texture sul fianco esterno. Eventuali contorni
 * interni restano lisci. Il chiamante libera il solido.
 */
export function estrudiConTexture(
  wasm: ManifoldToplevel,
  contorno: CrossSection,
  {
    texture,
    impostazioni,
    fianco: scelto,
    capovolta,
    uscitaCavo,
    passo,
    passoStampa,
  }: RichiestaRilievo,
): { solido: Manifold; applicata: TextureApplicata; pocoDefinita: boolean } {
  const poligoni = contorno.toPolygons().map((p) => p.map(([x, y]) => ({ x, y })));
  const esterno = piuGrande(poligoni);
  const interni = poligoni.filter((p) => p !== esterno);
  const vertici = senzaDoppioni(esterno);

  const giroPieno = perimetro(vertici);
  // Le ripetizioni si contano dove il fianco è più largo: lì la larghezza è quella dichiarata.
  const scalaMassima = Math.max(...scelto.punti.map((p) => p.k));
  // Area doppia / perimetro = distanza media dei lati dal centro.
  const fianco = creaFianco(scelto.punti, areaDoppia(vertici) / giroPieno, scelto.spigoli);
  const { ruotata, invertita } = impostazioni;
  const profonditaMm = limita(impostazioni.profonditaMm, LIMITI_TEXTURE.profonditaMm);
  const ripetizione = ripetizioniSulGiro(giroPieno * scalaMassima, impostazioni, texture.aspetto);
  const { larghezzaMm, altezzaMm: altezzaRipetizione } = ripetizione;
  // Il dettaglio è in frazioni della larghezza del disegno, che ruotato sta in verticale.
  const dettaglioMm = texture.dettaglio * (ruotata ? altezzaRipetizione : larghezzaMm);
  const passoCon = (p: PassoTexture) => passoMesh(vertici, fianco, ripetizione, dettaglioMm, p);
  const { passoMm } = passoCon(passo);

  const punti = ricampiona(vertici, passoMm);
  const giri = creaGiri(fianco, passoMm);
  const { quote, scale, lungo, pesi } = giri;
  const anelli = quote.length;
  const cima = (quote.at(-1) ?? 0) - MARGINE_LISCIO_MM - DISTANZA_DOPPIONI_MM;
  /** Giri che possono avere rilievo: non i margini, né i ripiani. */
  const lavorati = quote.map(
    (z, i) => z > MARGINE_LISCIO_MM + DISTANZA_DOPPIONI_MM && z < cima && (pesi[i] ?? 0) > 0,
  );
  // Negli angoli rientranti lo spazio cala con il contorno, e su un fianco inclinato la sporgenza
  // in piano è più della profondità: a grandezza piena si guarda lontano quanto serve al giro
  // peggiore. Con il fianco verticale il fattore è 1.
  const lontano = Math.max(...punti.map((p) => p.x * p.nx + p.y * p.ny));
  const pendenze = pendenzeGiri(quote, scale);
  const fattore = scale.reduce((m, k, i) => {
    const pendenza = Math.max(Math.abs(pendenze[i - 1] ?? 0), Math.abs(pendenze[i] ?? 0));
    return lavorati[i] ? Math.max(m, ((pesi[i] ?? 0) * Math.hypot(1, lontano * pendenza)) / k) : m;
  }, 1);
  const massime = sporgenzaMassima(punti, profonditaMm * fattore);

  const uscita = ((uscitaCavo?.gradi ?? 0) * Math.PI) / 180;
  const [cosUscita, senUscita] = [Math.cos(uscita), Math.sin(uscita)];

  // Rilievo lungo la normale, per colonna: rilievi[j * anelli + i] = punto j del giro, anello i.
  const rilievi = new Float64Array(punti.length * anelli);
  punti.forEach((p, j) => {
    const giroU = (p.s * scalaMassima) / larghezzaMm;
    for (let i = 0; i < anelli; i++) {
      if (!lavorati[i]) continue;
      const giuV = (fianco.lunghezzaMm - (lungo[i] ?? 0)) / altezzaRipetizione;
      // Ruotata: un quarto di giro in senso orario visto da fuori (il disegno non si specchia).
      const h = ruotata ? texture.campiona(giuV, -giroU) : texture.campiona(giroU, giuV);
      const massima = Math.min(profonditaMm, (massime[j] ?? 0) * (scale[i] ?? 0)) * (pesi[i] ?? 0);
      rilievi[j * anelli + i] = massima * limita(invertita ? 1 - h : h, { min: 0, max: 1 });
    }
  });

  const sporgenze = sporgenzeInPiano(rilievi, punti, giri);
  punti.forEach((p, j) => {
    const avanti = p.x * cosUscita + p.y * senUscita;
    const diLato = Math.abs(p.y * cosUscita - p.x * senUscita);
    for (let i = 0; i < anelli; i++) {
      const scala = scale[i] ?? 0;
      const v = j * anelli + i;
      const suUscita =
        uscitaCavo !== null &&
        avanti > 0 &&
        diLato * scala <= uscitaCavo.semilarghezzaMm &&
        (quote[i] ?? 0) <= uscitaCavo.altezzaMm;
      if (!lavorati[i] || suUscita) sporgenze[v] = 0;
      else sporgenze[v] = Math.min(sporgenze[v] ?? 0, (massime[j] ?? 0) * scala);
    }
  });
  limitaSbalzi(sporgenze, punti, giri, capovolta);

  const solido = manifoldDaMesh(wasm, meshTubo(wasm, punti, interni, giri, sporgenze));
  return {
    solido,
    applicata: { ...ripetizione, passoMm },
    pocoDefinita: passoCon(passoStampa).pocoDefinita,
  };
}
