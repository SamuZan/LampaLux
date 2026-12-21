import type { DefinizioneParametro, DefinizionePattern, Foro, Punto2 } from '../tipi.ts';
import { costola, FORO_MINIMO_MM, margine } from './comune.ts';

const celle: DefinizioneParametro = {
  chiave: 'celle',
  predefinito: 80,
  min: 10,
  max: 400,
  passo: 1,
  unita: 'numero',
};

const seme: DefinizioneParametro = {
  chiave: 'seme',
  predefinito: 1,
  min: 0,
  max: 999,
  passo: 1,
  unita: 'numero',
};

/** Generatore pseudocasuale con seme (mulberry32): stesso seme, stesso disegno. */
function casuale(semeIniziale: number): () => number {
  let a = semeIniziale >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Taglia il poligono convesso con il semipiano (p − o)·d ≤ 0 (Sutherland–Hodgman). */
function taglia(poligono: Punto2[], o: Punto2, d: Punto2): Punto2[] {
  const lato = (p: Punto2) => (p.x - o.x) * d.x + (p.y - o.y) * d.y;
  const risultato: Punto2[] = [];
  for (let k = 0; k < poligono.length; k++) {
    const a = poligono[k] as Punto2;
    const b = poligono[(k + 1) % poligono.length] as Punto2;
    const la = lato(a);
    const lb = lato(b);
    if (la <= 0) risultato.push(a);
    if (la * lb < 0) {
      const t = la / (la - lb);
      risultato.push({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
    }
  }
  return risultato;
}

function areaECentro(poligono: Punto2[]): { area: number; centro: Punto2 } {
  let area = 0;
  let cx = 0;
  let cy = 0;
  for (let k = 0; k < poligono.length; k++) {
    const a = poligono[k] as Punto2;
    const b = poligono[(k + 1) % poligono.length] as Punto2;
    const c = a.x * b.y - b.x * a.y;
    area += c;
    cx += (a.x + b.x) * c;
    cy += (a.y + b.y) * c;
  }
  area /= 2;
  return area > 0
    ? { area, centro: { x: cx / (6 * area), y: cy / (6 * area) } }
    : { area: 0, centro: poligono[0] ?? { x: 0, y: 0 } };
}

/**
 * Cella di Voronoi del seme `s` su una striscia larga W che si richiude su sé stessa (il giro del
 * paralume): ogni altro seme conta anche spostato di ±W. `rientro` sposta ogni confine verso il
 * seme: così tra due celle resta una costola larga 2 × rientro.
 */
function cella(
  s: Punto2,
  semi: readonly Punto2[],
  W: number,
  basso: number,
  alto: number,
  rientro: number,
): Punto2[] {
  let poligono: Punto2[] = [
    { x: s.x - W / 2, y: basso },
    { x: s.x + W / 2, y: basso },
    { x: s.x + W / 2, y: alto },
    { x: s.x - W / 2, y: alto },
  ];
  const vicini = semi
    .flatMap((q) => [-W, 0, W].map((dx) => ({ x: q.x + dx, y: q.y })))
    .filter((q) => q.x !== s.x || q.y !== s.y)
    .map((q) => ({ q, distanza: Math.hypot(q.x - s.x, q.y - s.y) }))
    .sort((a, b) => a.distanza - b.distanza);
  for (const { q, distanza } of vicini) {
    // Un seme più lontano del doppio del vertice più lontano non può tagliare la cella.
    const raggio = Math.max(...poligono.map((p) => Math.hypot(p.x - s.x, p.y - s.y)));
    if (distanza > 2 * raggio + 2 * rientro || poligono.length === 0) break;
    if (distanza === 0) continue;
    const d = { x: (q.x - s.x) / distanza, y: (q.y - s.y) / distanza };
    const meta = distanza / 2 - rientro;
    poligono = taglia(poligono, { x: s.x + d.x * meta, y: s.y + d.y * meta }, d);
  }
  return poligono;
}

/**
 * Voronoi: celle irregolari come quelle di una spugna o di una foglia. I semi sono casuali (con
 * seme ripetibile) e vengono «rilassati» due volte verso il centro della propria cella, così le
 * celle hanno grandezze simili. Il disegno è calcolato sulla parete srotolata, larga quanto il
 * perimetro medio; dove il paralume è più stretto le celle si stringono in proporzione.
 */
export const voronoi: DefinizionePattern = {
  id: 'voronoi',
  parametri: [celle, seme, costola, margine],
  disponi(contesto, valori) {
    const H = contesto.altezzaMm;
    const m = valori['margineMm'] ?? margine.predefinito;
    if (H - 2 * m <= 0) return [];
    const n = Math.round(valori['celle'] ?? celle.predefinito);
    const c = valori['costolaMm'] ?? costola.predefinito;
    let W = 0;
    for (let k = 0; k <= 10; k++) W += contesto.perimetroMm(k / 10) / 11;

    const caso = casuale(Math.round(valori['seme'] ?? seme.predefinito) + 1);
    let semi: Punto2[] = Array.from({ length: n }, () => ({
      x: caso() * W,
      y: m + caso() * (H - 2 * m),
    }));
    for (let iterazione = 0; iterazione < 2; iterazione++) {
      semi = semi.map((s) => {
        const { area, centro } = areaECentro(cella(s, semi, W, m, H - m, 0));
        return area > 0 ? { x: ((centro.x % W) + W) % W, y: centro.y } : s;
      });
    }

    const fori: Foro[] = [];
    for (const s of semi) {
      const poligono = cella(s, semi, W, m, H - m, c / 2);
      const { area, centro } = areaECentro(poligono);
      if (poligono.length < 3 || area <= 0) continue;
      const h = centro.y / H;
      const scala = Math.sqrt(Math.min(Math.max(contesto.densita(h), 0), 1));
      // Lato equivalente: un foro con meno area di un quadrato di FORO_MINIMO_MM non si stampa.
      if (Math.sqrt(area) * scala < FORO_MINIMO_MM) continue;
      const orizzontale = contesto.perimetroMm(h) / W;
      fori.push({
        u: (((centro.x / W) % 1) + 1) % 1,
        h,
        contorno: poligono.map((p) => ({
          x: (p.x - centro.x) * scala * orizzontale,
          y: (p.y - centro.y) * scala,
        })),
      });
    }
    return fori;
  },
};
