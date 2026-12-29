import type { CrossSection, Manifold, ManifoldToplevel } from 'manifold-3d';
import { manifoldDaMesh } from '../solido.ts';
import type {
  MeshIndicizzata,
  ParametriLampada,
  PassoTexture,
  Punto2,
  TextureApplicata,
} from '../tipi.ts';
import type { TextureRisolta } from './sorgente.ts';

/**
 * Rilievo della texture sul fianco di base e zoccolo (compito 13.2): il contorno si ricampiona,
 * si divide in altezza e si sposta verso l'esterno di `profondità × altezza della texture`.
 * Il rilievo può solo sporgere: ciò che si sottrae dopo (cavità, canale, sedi) non cambia e le
 * pareti non si assottigliano.
 */

type ImpostazioniTexture = ParametriLampada['base']['texture'];

/** Limiti usati dalla geometria e dagli slider: un valore salvato fuori da qui si riporta dentro. */
export const LIMITI_TEXTURE = {
  profonditaMm: { min: 0.2, max: 2 },
  ripetizioneMm: { min: 5, max: 100 },
} as const;

/** Fascia liscia in alto e in basso: il bordo sul piatto e l'appoggio a terra non cambiano. */
export const MARGINE_LISCIO_MM = 1;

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
 * Limita la sporgenza lungo una colonna di punti a 45°: salendo nel verso di stampa può crescere
 * al massimo di quanto si sale. Calare può sempre. `quote` è crescente; con `capovolta` la
 * stampa parte dalla quota più alta. Non aumenta mai una sporgenza. Modifica `sporgenze`.
 */
export function limitaSbalzi(
  sporgenze: Float64Array,
  quote: readonly number[],
  capovolta: boolean,
): Float64Array {
  const n = quote.length;
  for (let k = 1; k < n; k++) {
    const i = capovolta ? n - 1 - k : k;
    const sotto = capovolta ? i + 1 : i - 1;
    const salita = Math.abs((quote[i] ?? 0) - (quote[sotto] ?? 0));
    sporgenze[i] = Math.min(sporgenze[i] ?? 0, (sporgenze[sotto] ?? 0) + salita);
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

/** Quote degli anelli: i due bordi, i due margini lisci e in mezzo un anello ogni `passoMm`. */
function quoteAnelli(altezzaMm: number, passoMm: number): number[] {
  const fascia = altezzaMm - 2 * MARGINE_LISCIO_MM;
  const parti = Math.max(2, Math.ceil(fascia / passoMm));
  return [
    0,
    ...Array.from({ length: parti + 1 }, (_, i) => MARGINE_LISCIO_MM + (fascia * i) / parti),
    altezzaMm,
  ];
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
  altezzaBaseMm: number,
  ripetizione: Pick<TextureApplicata, 'larghezzaMm' | 'altezzaMm'>,
  dettaglioMm: number,
  { passoMm, passoMinimoMm, triangoliMassimi }: PassoTexture,
): Campionamento {
  const quarto = Math.min(ripetizione.larghezzaMm, ripetizione.altezzaMm) / 4;
  const voluto = Math.max(passoMinimoMm, Math.min(passoMm, quarto, dettaglioMm / 2));
  const triangoli = (passo: number) =>
    2 * contaPunti(vertici, passo) * (quoteAnelli(altezzaBaseMm, passo).length - 1);
  let passo = voluto;
  while (triangoli(passo) > triangoliMassimi && passo < altezzaBaseMm) passo *= 1.03;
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
 * Mesh chiusa dal contorno esterno spostato e dagli eventuali contorni interni, lisci. Ogni
 * triangolo del fianco ha un lato lungo una colonna, dove vale il limite a 45°: così vale per
 * tutta la superficie. Non si usa `extrude` + `warpBatch` di manifold-3d: riordina i vertici e ne
 * arrotonda le coordinate, e ritrovare il punto del giro sarebbe fragile.
 */
function meshTubo(
  wasm: ManifoldToplevel,
  esterno: readonly PuntoContorno[],
  interni: readonly (readonly Punto2[])[],
  quote: readonly number[],
  sporgenze: Float64Array,
): MeshIndicizzata {
  const base: Punto2[] = [...esterno, ...interni.flat()];
  const n = base.length;
  const anelli = quote.length;
  const posizioni = new Float32Array(n * anelli * 3);
  let k = 0;
  for (let i = 0; i < anelli; i++) {
    for (let j = 0; j < n; j++) {
      const p = base[j] as Punto2;
      const e = esterno[j];
      const d = e ? (sporgenze[j * anelli + i] ?? 0) : 0;
      posizioni[k++] = p.x + (e ? e.nx * d : 0);
      posizioni[k++] = p.y + (e ? e.ny * d : 0);
      posizioni[k++] = quote[i] ?? 0;
    }
  }
  return meshAnelli(wasm, [esterno, ...interni], anelli, posizioni);
}

export interface RichiestaRilievo {
  texture: TextureRisolta;
  impostazioni: ImpostazioniTexture;
  /** La parte si stampa con la faccia superiore sul piatto (la base). */
  capovolta: boolean;
  passo: PassoTexture;
  /**
   * Uscita del cavo, dal pavimento sul lato +x: lì il fianco resta liscio. Il rilievo nato dentro
   * l'apertura, dove il fianco è di sbieco (punta di una stella), ne supererebbe il bordo e, tolto
   * il materiale sotto, resterebbe una scheggia sospesa.
   */
  uscitaCavo: { semilarghezzaMm: number; altezzaMm: number };
  /** Passo dell'export: l'avviso riguarda il pezzo stampato, anche mentre si guarda l'anteprima. */
  passoStampa: PassoTexture;
}

/**
 * `extrude(contorno, altezza)` con la texture sul fianco esterno. Eventuali contorni interni
 * restano lisci. Il chiamante libera il solido.
 */
export function estrudiConTexture(
  wasm: ManifoldToplevel,
  contorno: CrossSection,
  altezzaMm: number,
  { texture, impostazioni, capovolta, uscitaCavo, passo, passoStampa }: RichiestaRilievo,
): { solido: Manifold; applicata: TextureApplicata; pocoDefinita: boolean } {
  const poligoni = contorno.toPolygons().map((p) => p.map(([x, y]) => ({ x, y })));
  const esterno = piuGrande(poligoni);
  const interni = poligoni.filter((p) => p !== esterno);
  const vertici = senzaDoppioni(esterno);

  const giro = perimetro(vertici);
  const { ruotata, invertita } = impostazioni;
  const profonditaMm = limita(impostazioni.profonditaMm, LIMITI_TEXTURE.profonditaMm);
  const ripetizione = ripetizioniSulGiro(giro, impostazioni, texture.aspetto);
  const { larghezzaMm, altezzaMm: altezzaRipetizione } = ripetizione;
  // Il dettaglio è in frazioni della larghezza del disegno, che ruotato sta in verticale.
  const dettaglioMm = texture.dettaglio * (ruotata ? altezzaRipetizione : larghezzaMm);
  const passoCon = (p: PassoTexture) => passoMesh(vertici, altezzaMm, ripetizione, dettaglioMm, p);
  const { passoMm } = passoCon(passo);

  const punti = ricampiona(vertici, passoMm);
  const massime = sporgenzaMassima(punti, profonditaMm);
  const quote = quoteAnelli(altezzaMm, passoMm);
  const anelli = quote.length;

  // Sporgenze per colonna: sporgenze[j * anelli + i] = punto j del giro, anello i.
  const sporgenze = new Float64Array(punti.length * anelli);
  punti.forEach((p, j) => {
    const colonna = sporgenze.subarray(j * anelli, (j + 1) * anelli);
    const giroU = p.s / larghezzaMm;
    const suUscita = p.x > 0 && Math.abs(p.y) <= uscitaCavo.semilarghezzaMm;
    // I due anelli in basso e i due in alto delimitano i margini lisci e restano a zero.
    for (let i = 2; i < anelli - 2; i++) {
      if (suUscita && (quote[i] ?? 0) <= uscitaCavo.altezzaMm) continue;
      const giuV = (altezzaMm - (quote[i] ?? 0)) / altezzaRipetizione;
      // Ruotata: un quarto di giro in senso orario visto da fuori (il disegno non si specchia).
      const h = ruotata ? texture.campiona(giuV, -giroU) : texture.campiona(giroU, giuV);
      colonna[i] = (massime[j] ?? 0) * limita(invertita ? 1 - h : h, { min: 0, max: 1 });
    }
    limitaSbalzi(colonna, quote, capovolta);
  });

  const solido = manifoldDaMesh(wasm, meshTubo(wasm, punti, interni, quote, sporgenze));
  return {
    solido,
    applicata: { ...ripetizione, passoMm },
    pocoDefinita: passoCon(passoStampa).pocoDefinita,
  };
}
