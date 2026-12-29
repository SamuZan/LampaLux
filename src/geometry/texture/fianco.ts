/**
 * Fianco su cui sta la texture (compito 14.2b): lo stesso contorno a ogni quota, più grande o più
 * piccolo. Qui si misura la lunghezza lungo il fianco, si scelgono le quote dei giri della mesh e
 * si decide dove il rilievo si spegne. Funzioni pure, senza manifold.
 */

/** Fascia liscia in alto e in basso: il bordo sul piatto e l'appoggio a terra non cambiano. */
export const MARGINE_LISCIO_MM = 1;

/**
 * Inclinazione dalla verticale in cui il rilievo comincia a spegnersi e in cui è finito: oltre,
 * il fianco è faccia superiore, che resta liscia. Scelta di progetto.
 */
export const SPEGNIMENTO_GRADI = { da: 55, a: 75 } as const;
/** Accanto a un ripiano il rilievo torna pieno in questa distanza lungo il fianco. */
const FASCIA_SPEGNIMENTO_MM = 2;
/** Sotto questa distanza due quote sono la stessa: niente giri uno sull'altro. */
const DISTANZA_QUOTE_MM = 0.01;

export interface NodoFianco {
  /** Quota (mm). */
  z: number;
  /** Grandezza del contorno a quella quota, rispetto a quella piena. */
  k: number;
}

export interface FiancoTexture {
  /** Dal basso, con la distanza `t` lungo il fianco (mm); tra due nodi il fianco va dritto. */
  nodi: readonly (NodoFianco & { t: number })[];
  lunghezzaMm: number;
  /** I nodi sono spigoli vivi: ognuno vuole un giro della mesh alla sua quota. */
  spigoli: boolean;
  /** Peso del rilievo (0–1) di ogni tratto tra due nodi, dalla sola inclinazione. */
  pesi: readonly number[];
}

const sfuma = (x: number) => {
  const t = Math.min(1, Math.max(0, x));
  return t * t * (3 - 2 * t);
};

/**
 * `distanzaMm`: distanza media dal centro ai lati del contorno a grandezza piena. Con quella la
 * lunghezza lungo il fianco è una sola per tutto il giro, e le righe del disegno restano in piano
 * anche dove la pianta non è tonda.
 */
export function creaFianco(
  punti: readonly NodoFianco[],
  distanzaMm: number,
  spigoli: boolean,
): FiancoTexture {
  let t = 0;
  const pesi: number[] = [];
  const nodi = punti.map((p, i) => {
    const prima = punti[i - 1];
    if (prima) {
      const dentro = Math.abs(p.k - prima.k) * distanzaMm;
      const gradi = (Math.atan2(dentro, p.z - prima.z) * 180) / Math.PI;
      const { da, a } = SPEGNIMENTO_GRADI;
      pesi.push(1 - sfuma((gradi - da) / (a - da)));
      t += Math.hypot(p.z - prima.z, dentro);
    }
    return { ...p, t };
  });
  return { nodi, lunghezzaMm: t, spigoli, pesi };
}

/** Quota, grandezza e distanza lungo il fianco, cercate con `z` oppure con `t`. */
function trova({ nodi }: FiancoTexture, chiave: 'z' | 't', valore: number) {
  let i = 1;
  while (i < nodi.length - 1 && (nodi[i]?.[chiave] ?? 0) < valore) i++;
  const [a, b] = [nodi[i - 1], nodi[i]];
  if (!a || !b) throw new Error('Fianco senza nodi');
  const f = (valore - a[chiave]) / (b[chiave] - a[chiave]);
  const tra = (c: 'z' | 'k' | 't') => a[c] + (b[c] - a[c]) * f;
  return { z: tra('z'), k: tra('k'), t: tra('t') };
}

/** Tratti tra due giri obbligati (bordi, margini, spigoli) e in quante parti si dividono. */
function dividi(fianco: FiancoTexture, passoMm: number) {
  const { nodi, spigoli, pesi } = fianco;
  const altezzaMm = nodi.at(-1)?.z ?? 0;
  const margini = [MARGINE_LISCIO_MM, altezzaMm - MARGINE_LISCIO_MM];
  const vivi = spigoli ? nodi : nodi.filter((_, i) => i === 0 || i === nodi.length - 1);
  const obbligati = [
    ...vivi,
    ...margini
      .filter((z) => vivi.every((n) => Math.abs(n.z - z) > DISTANZA_QUOTE_MM))
      .map((z) => trova(fianco, 'z', z)),
  ].sort((a, b) => a.z - b.z);
  return obbligati.slice(1).map((b, i) => {
    const a = obbligati[i] ?? b;
    const dentro = pesi.filter((_, s) => (nodi[s]?.t ?? 0) < b.t && (nodi[s + 1]?.t ?? 0) > a.t);
    const liscio =
      b.z <= MARGINE_LISCIO_MM + DISTANZA_QUOTE_MM ||
      a.z >= altezzaMm - MARGINE_LISCIO_MM - DISTANZA_QUOTE_MM ||
      dentro.every((p) => p === 0);
    // Un tratto liscio e dritto non ha bisogno di giri in mezzo.
    const minime = liscio ? 1 : 2;
    const parti =
      liscio && dentro.length === 1 ? 1 : Math.max(minime, Math.ceil((b.t - a.t) / passoMm));
    return { a, b, parti };
  });
}

/** Numero di giri della mesh con questo passo. */
export const contaGiri = (fianco: FiancoTexture, passoMm: number): number =>
  dividi(fianco, passoMm).reduce((n, { parti }) => n + parti, 1);

export interface GiriFianco {
  quote: number[];
  /** Grandezza del contorno a ogni giro. */
  scale: number[];
  /** Distanza lungo il fianco dal basso (mm). */
  lungo: number[];
  /** Quanto rilievo resta a ogni giro: 1 = pieno, 0 = liscio. */
  pesi: number[];
}

/** Giri della mesh, dal basso, uno almeno ogni `passoMm` misurato lungo il fianco. */
export function creaGiri(fianco: FiancoTexture, passoMm: number): GiriFianco {
  const { nodi } = fianco;
  const punti = dividi(fianco, passoMm).flatMap(({ a, b, parti }) =>
    Array.from({ length: parti }, (_, i) =>
      i === 0 ? a : trova(fianco, 't', a.t + ((b.t - a.t) * i) / parti),
    ),
  );
  const cima = nodi.at(-1);
  if (cima) punti.push(cima);
  // Il peso di un tratto inclinato si allarga ai vicini, così il rilievo non finisce di colpo.
  const spenti = fianco.pesi.flatMap((peso, s) =>
    peso < 1 ? [{ peso, da: nodi[s]?.t ?? 0, a: nodi[s + 1]?.t ?? 0 }] : [],
  );
  const pesoA = (t: number) =>
    spenti.reduce((minimo, { peso, da, a }) => {
      const distanza = Math.max(0, da - t, t - a);
      return Math.min(minimo, peso + distanza / FASCIA_SPEGNIMENTO_MM);
    }, 1);
  return {
    quote: punti.map((p) => p.z),
    scale: punti.map((p) => p.k),
    lungo: punti.map((p) => p.t),
    pesi: punti.map((p) => pesoA(p.t)),
  };
}
