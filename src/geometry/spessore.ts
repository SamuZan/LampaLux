import { giraUnaVolta, punto, type Griglia } from './superficie.ts';
import { ErroreGeometria, type CodiceAvviso, type Punto3 } from './tipi.ts';

/**
 * Fase «spessore»: superficie interna della parete.
 *
 * Ogni punto si sposta verso l'interno in orizzontale, lungo il proprio raggio (verso l'asse).
 * Lo spostamento è spessore / cos(φ), dove φ è l'angolo tra la normale della parete e la
 * direzione radiale: così lo spessore misurato perpendicolarmente alla parete è quello richiesto,
 * e ogni anello resta alla stessa quota. I bordi in basso e in alto restano piatti (il bordo in basso appoggia sul
 * piatto di stampa).
 *
 * Su pareti quasi orizzontali lo spostamento crescerebbe senza limite: lo si limita a
 * MASSIMO_FATTORE volte lo spessore e si segnala con l'avviso «spessore_limitato».
 *
 * Lo spessore può cambiare da punto a punto (rilievo / litofania): in quel caso si passa una
 * funzione (anello i, punto j) → spessore in mm.
 */

export const MASSIMO_FATTORE = 4;

const sottrai = (a: Punto3, b: Punto3): Punto3 => ({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z });

/** Area con segno di un anello proiettato sul piano (positiva se antiorario). */
export function areaAnello(griglia: Griglia, i: number): number {
  let area = 0;
  for (let j = 0; j < griglia.segmenti; j++) {
    const a = punto(griglia, i, j);
    const b = punto(griglia, i, j + 1);
    area += a.x * b.y - b.x * a.y;
  }
  return area / 2;
}

export function superficieInterna(
  esterna: Griglia,
  spessore: number | ((i: number, j: number) => number),
  avvisi: Set<CodiceAvviso>,
): Griglia {
  const { anelli, segmenti } = esterna;
  const spessoreIn = typeof spessore === 'number' ? () => spessore : spessore;
  const punti: Punto3[] = [];

  for (let i = 0; i < anelli; i++) {
    for (let j = 0; j < segmenti; j++) {
      const p = punto(esterna, i, j);
      const spessoreMm = spessoreIn(i, j);
      // Tangenti con differenze centrali (in alto e in basso, differenze in avanti/indietro).
      const tu = sottrai(punto(esterna, i, j + 1), punto(esterna, i, j - 1));
      const tv = sottrai(
        punto(esterna, Math.min(i + 1, anelli - 1), j),
        punto(esterna, Math.max(i - 1, 0), j),
      );
      // Normale esterna = tu × tv (anelli antiorari, v verso l'alto).
      const nx = tu.y * tv.z - tu.z * tv.y;
      const ny = tu.z * tv.x - tu.x * tv.z;
      const nz = tu.x * tv.y - tu.y * tv.x;
      const lunghezza = Math.hypot(nx, ny, nz);
      const raggio = Math.hypot(p.x, p.y);
      if (lunghezza === 0 || raggio === 0) {
        throw new ErroreGeometria('misure_non_valide', `normale nulla all'anello ${i}, punto ${j}`);
      }
      // Il punto si sposta lungo il suo raggio (verso l'asse), non lungo la normale: così i punti
      // interni restano nello stesso ordine angolare e l'anello non si annoda vicino agli spigoli
      // (rientranze delle stelle, nervature), cosa che succedeva con molti punti per giro.
      // Spostamento = spessore / cos(angolo tra normale e direzione radiale): lo spessore misurato
      // perpendicolarmente alla parete resta quello richiesto. Sulle forme rotonde normale e
      // raggio coincidono (in pianta) e il risultato è quello di sempre.
      const rx = p.x / raggio;
      const ry = p.y / raggio;
      const coseno = (nx * rx + ny * ry) / lunghezza;
      let distanza = coseno > 1 / MASSIMO_FATTORE ? spessoreMm / coseno : Infinity;
      if (distanza > spessoreMm * MASSIMO_FATTORE) {
        distanza = spessoreMm * MASSIMO_FATTORE;
        avvisi.add('spessore_limitato');
      }
      punti.push({ x: p.x - rx * distanza, y: p.y - ry * distanza, z: p.z });
    }
  }

  const interna: Griglia = { anelli, segmenti, punti };
  // Se la parete è più spessa del paralume, l'anello interno supera l'asse e si ribalta. Un
  // poligono ribaltato può avere ancora area positiva (un n-gono regolare ruotato di 180°), quindi
  // si controlla anche che ogni lato interno vada nello stesso verso del lato esterno.
  for (let i = 0; i < anelli; i++) {
    const areaInterna = areaAnello(interna, i);
    if (!(areaInterna > 0) || areaInterna >= areaAnello(esterna, i)) {
      throw new ErroreGeometria(
        'parete_troppo_spessa',
        `anello ${i}: area interna ${areaInterna.toFixed(2)} mm²`,
      );
    }
    for (let j = 0; j < segmenti; j++) {
      const lato = sottrai(punto(esterna, i, j + 1), punto(esterna, i, j));
      const latoInterno = sottrai(punto(interna, i, j + 1), punto(interna, i, j));
      if (lato.x * latoInterno.x + lato.y * latoInterno.y <= 0) {
        throw new ErroreGeometria(
          'parete_troppo_spessa',
          `anello ${i}: la parete interna si ribalta`,
        );
      }
    }
    // Sulle punte strette (stelle, nervature) l'anello interno può incrociarsi senza che nessun
    // lato si ribalti: si richiede anche qui un solo giro intorno all'asse.
    const anelloInterno = interna.punti.slice(i * segmenti, (i + 1) * segmenti);
    if (!giraUnaVolta(anelloInterno)) {
      throw new ErroreGeometria(
        'parete_troppo_spessa',
        `anello ${i}: la parete interna si incrocia`,
      );
    }
  }
  return interna;
}
