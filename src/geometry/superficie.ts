import { risolviParametri } from './parametri.ts';
import { ErroreGeometria } from './tipi.ts';
import type {
  CodiceAvviso,
  Contesto,
  ImpostazioniQualita,
  ParametriParalume,
  Punto3,
  Registri,
} from './tipi.ts';

/**
 * Prime tre fasi della pipeline: profilo → sezione → modificatori.
 * Il risultato è la superficie esterna campionata su una griglia di anelli (dal basso in alto)
 * per segmenti (in senso antiorario visti dall'alto).
 */

export interface Griglia {
  /** Numero di anelli (righe), almeno 2: base e bordo alto. */
  anelli: number;
  /** Punti per anello (colonne). */
  segmenti: number;
  /** punti[i * segmenti + j] = punto j dell'anello i. */
  punti: Punto3[];
}

export function punto(griglia: Griglia, i: number, j: number): Punto3 {
  const p =
    griglia.punti[
      i * griglia.segmenti + (((j % griglia.segmenti) + griglia.segmenti) % griglia.segmenti)
    ];
  if (!p) throw new Error(`Punto fuori griglia: ${i}, ${j}`);
  return p;
}

const lerp = (a: Punto3, b: Punto3, t: number): Punto3 => ({
  x: a.x + (b.x - a.x) * t,
  y: a.y + (b.y - a.y) * t,
  z: a.z + (b.z - a.z) * t,
});

/**
 * Punto della griglia alle coordinate di parete, con interpolazione bilineare: `u` lungo il giro
 * (0–1, si ripete, con la misura dell'indice dei punti dell'anello, come i fori dei pattern) e `h`
 * in altezza (0 = primo anello, 1 = ultimo, limitata).
 */
export function puntoSullaGriglia(g: Griglia, u: number, h: number): Punto3 {
  const fi = Math.min(Math.max(h, 0), 1) * (g.anelli - 1);
  const i0 = Math.min(Math.floor(fi), g.anelli - 2);
  const fj = (((u % 1) + 1) % 1) * g.segmenti;
  const j0 = Math.floor(fj);
  const ti = fi - i0;
  const tj = fj - j0;
  const sotto = lerp(punto(g, i0, j0), punto(g, i0, j0 + 1), tj);
  const sopra = lerp(punto(g, i0 + 1, j0), punto(g, i0 + 1, j0 + 1), tj);
  return lerp(sotto, sopra, ti);
}

export function superficieEsterna(
  parametri: ParametriParalume,
  registri: Registri,
  qualita: ImpostazioniQualita,
  avvisi: Set<CodiceAvviso>,
): Griglia {
  const contesto: Contesto = { altezzaMm: parametri.altezzaMm, raggioMm: parametri.diametroMm / 2 };

  // Tipi non ancora implementati: si usa la forma di base e lo si segnala.
  let profilo = registri.profili[parametri.profilo.tipo];
  if (!profilo) {
    avvisi.add('profilo_non_disponibile');
    profilo = registri.profili['cilindro'];
  }
  let sezione = registri.sezioni[parametri.sezione.tipo];
  if (!sezione) {
    avvisi.add('sezione_non_disponibile');
    sezione = registri.sezioni['cerchio'];
  }
  if (!profilo || !sezione) throw new Error('Registri senza cilindro o cerchio');

  const modificatori = parametri.modificatori
    .filter((m) => m.attivo)
    .flatMap((m) => {
      const definizione = registri.modificatori[m.tipo];
      if (!definizione) {
        avvisi.add('modificatore_non_disponibile');
        return [];
      }
      return [{ definizione, valori: risolviParametri(definizione.parametri, m.parametri) }];
    });

  // Un profilo lineare senza modificatori è esatto con due soli anelli; altrimenti un anello ogni
  // passoVerticaleMm.
  const intervalli =
    profilo.lineare && modificatori.length === 0 && !qualita.campionaSempre
      ? 1
      : Math.max(2, Math.ceil(parametri.altezzaMm / qualita.passoVerticaleMm));
  const valoriSezione = risolviParametri(sezione.parametri, parametri.sezione.parametri);
  const segmenti = puntiPerGiro(
    qualita.segmenti,
    sezione.spigoli?.(valoriSezione) ?? 1,
    Math.max(0, ...modificatori.map((m) => m.definizione.ondePerGiro?.(m.valori) ?? 0)),
  );
  const valoriProfilo = risolviParametri(profilo.parametri, parametri.profilo.parametri);
  const sagoma = sezione.punti(segmenti, valoriSezione);
  if (sagoma.length !== segmenti) {
    throw new Error(
      `La sezione ${sezione.id} ha restituito ${sagoma.length} punti invece di ${segmenti}`,
    );
  }

  const punti: Punto3[] = [];
  for (let i = 0; i <= intervalli; i++) {
    const h = i / intervalli;
    const raggio =
      profilo.raggio(h, valoriProfilo, parametri.profilo.puntiControllo) * contesto.raggioMm;
    let anello: Punto3[] = sagoma.map((p) => ({
      x: p.x * raggio,
      y: p.y * raggio,
      z: h * contesto.altezzaMm,
    }));
    for (const { definizione, valori } of modificatori) {
      anello = definizione.applica(anello, h, valori, contesto);
      if (anello.length !== segmenti) {
        throw new Error(`Il modificatore ${definizione.id} ha cambiato il numero di punti`);
      }
    }
    if (!giraUnaVolta(anello)) {
      throw new ErroreGeometria('forma_autointersecante', `anello ${i} (h = ${h.toFixed(3)})`);
    }
    punti.push(...anello);
  }
  return { anelli: intervalli + 1, segmenti, punti };
}

/**
 * Un anello è valido se, visto dall'asse, i suoi punti hanno angoli sempre crescenti e fanno
 * esattamente un giro: allora il bordo non si incrocia (è «stellato» rispetto all'asse).
 * Il controllo topologico della mesh non basta: un anello che si sovrappone dà comunque una mesh
 * chiusa, ma con pareti che si compenetrano.
 */
/** Punti minimi per ogni onda o costola dei modificatori. */
export const PUNTI_PER_ONDA = 12;
/** Oltre questo numero di punti per giro la mesh diventa troppo pesante. */
export const PUNTI_MASSIMI_PER_GIRO = 1024;

/**
 * Punti per giro: almeno quelli della qualità, almeno PUNTI_PER_ONDA per onda dei modificatori,
 * arrotondati al multiplo degli spigoli della sezione (ogni spigolo cade su un punto).
 */
export function puntiPerGiro(base: number, spigoli: number, onde: number): number {
  const minimo = Math.min(PUNTI_MASSIMI_PER_GIRO, Math.max(base, Math.ceil(onde * PUNTI_PER_ONDA)));
  const passo = Math.max(1, Math.round(spigoli));
  const multiplo = Math.ceil(minimo / passo) * passo;
  return multiplo <= PUNTI_MASSIMI_PER_GIRO
    ? multiplo
    : Math.floor(PUNTI_MASSIMI_PER_GIRO / passo) * passo;
}

export function giraUnaVolta(anello: readonly Punto3[]): boolean {
  let totale = 0;
  for (let j = 0; j < anello.length; j++) {
    const a = anello[j];
    const b = anello[(j + 1) % anello.length];
    if (!a || !b) return false;
    // Angolo tra i due punti visti dall'asse, nell'intervallo (−π, π].
    const passo = Math.atan2(a.x * b.y - a.y * b.x, a.x * b.x + a.y * b.y);
    if (!(passo > 0)) return false;
    totale += passo;
  }
  return Math.abs(totale - 2 * Math.PI) < 1e-6;
}
