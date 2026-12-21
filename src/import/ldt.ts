/*
 * Lettore dei file EULUMDAT (.ldt). Struttura riga per riga dalle descrizioni del formato di
 * DIALux (evo.support-en.dial.de, articolo 9000074164) e di AGi32 (Photometric Toolbox, «EULUMDAT
 * File Format»); nessun codice copiato.
 *
 * Righe 1–25 fisse, poi i set di lampade (6 righe ciascuno), 10 rapporti diretti, angoli C, angoli
 * γ e intensità in cd/1000 lm. Rapporti, angoli e intensità si leggono come un flusso di numeri,
 * così vanno bene sia un valore per riga (come prevede il formato) sia più valori per riga.
 */
import {
  ErroreLettura,
  val,
  esitoDa,
  type AvvisoFotometria,
  type EsitoFotometria,
  type Simmetria,
} from './fotometria.ts';

/** Isym (riga 3) → simmetria. */
const SIMMETRIA_LDT: Record<number, Simmetria> = {
  0: 'nessuna',
  1: 'rotazionale',
  2: 'c0_c180',
  3: 'c90_c270',
  4: 'quadranti',
};

/** Numero con la virgola o il punto decimale (molti file europei usano la virgola). */
function numeroLdt(testo: string | undefined, campo: string): number {
  if (testo === undefined) throw new ErroreLettura('dati_incompleti', [campo]);
  const pulito = testo.trim().replace(',', '.');
  const valore = pulito === '' ? Number.NaN : Number(pulito);
  if (!Number.isFinite(valore))
    throw new ErroreLettura('numero_non_valido', [`${campo}: «${testo.trim()}»`]);
  return valore;
}

function interoLdt(testo: string | undefined, campo: string, minimo: number): number {
  const valore = numeroLdt(testo, campo);
  if (!Number.isInteger(valore) || valore < minimo) {
    throw new ErroreLettura('numero_non_valido', [`${campo}: ${valore}`]);
  }
  return valore;
}

const testoLdt = (riga: string | undefined) => riga?.trim() || null;

/**
 * Indici (0-based, sull'elenco degli Mc angoli C) dei piani memorizzati per ogni Isym. Per Isym 3
 * i piani vanno da C270 a C90 passando per C0 (Mc1 = 3·Mc/4 + 1, Mc2 = Mc1 + Mc/2).
 */
function indiciPiani(isym: number, mc: number): number[] {
  const da = (inizio: number, quanti: number) =>
    Array.from({ length: quanti }, (_, k) => (inizio + k) % mc);
  const divisibile = (n: number) => {
    if (mc % n !== 0) throw new ErroreLettura('angoli_non_validi', [`Mc = ${mc} con Isym ${isym}`]);
  };
  switch (isym) {
    case 0:
      return da(0, mc);
    case 1:
      return [0];
    case 2:
      divisibile(2);
      return da(0, mc / 2 + 1);
    case 3:
      divisibile(4);
      return da((3 * mc) / 4, mc / 2 + 1);
    default:
      divisibile(4);
      return da(0, mc / 4 + 1);
  }
}

export function leggiLdt(testo: string): EsitoFotometria {
  return esitoDa(() => {
    const righe = testo.split(/\r\n|\n|\r/);
    const riga = (n: number) => righe[n - 1];
    const avvisi: AvvisoFotometria[] = [];

    const isym = interoLdt(riga(3), 'Isym (riga 3)', 0);
    const simmetria = SIMMETRIA_LDT[isym];
    if (simmetria === undefined) throw new ErroreLettura('numero_non_valido', [`Isym: ${isym}`]);
    const mc = interoLdt(riga(4), 'Mc (riga 4)', 1);
    const ng = interoLdt(riga(6), 'Ng (riga 6)', 2);
    const lor = numeroLdt(riga(23), 'LORL (riga 23)');
    if (numeroLdt(riga(24), 'fattore di conversione (riga 24)') !== 1) {
      // Il formato non dice come applicarlo: si segnala invece di indovinare.
      avvisi.push('fattore_conversione_ignorato');
    }
    const set = interoLdt(riga(26), 'numero di set di lampade (riga 26)', 1);
    if (set > 1) avvisi.push('piu_set_lampade');
    // Si usa il primo set: gli altri sono equipaggiamenti alternativi dello stesso apparecchio.
    const lampade = numeroLdt(riga(27), 'numero di lampade (riga 26a)');
    const flusso = numeroLdt(riga(29), 'flusso delle lampade (riga 26c)');
    const watt = numeroLdt(riga(32), 'potenza (riga 26f)');
    if (flusso <= 0)
      throw new ErroreLettura('dati_incompleti', ['flusso delle lampade (riga 26c)']);

    const numeri = righe
      .slice(26 + 6 * set)
      .join(' ')
      .split(/\s+/)
      .filter(Boolean);
    let pos = 0;
    const elenco = (quanti: number, campo: string) =>
      Array.from({ length: quanti }, (_, i) =>
        numeroLdt(numeri[pos++], `${campo} ${i + 1}/${quanti}`),
      );

    elenco(10, 'rapporto diretto');
    const angoliC = elenco(mc, 'angolo C');
    const gamma = elenco(ng, 'angolo γ');
    const indici = indiciPiani(isym, mc);
    // Intensità relative (cd/1000 lm) → candele assolute. Con il numero di lampade negativo
    // (fotometria assoluta) il flusso della riga 26c è quello dell'apparecchio: stesso calcolo.
    const scala = flusso / 1000;
    let piani = indici.map((i, k) => ({
      c: val(angoliC, i),
      valori: elenco(ng, `intensità piano ${k + 1}`).map((v) => v * scala),
    }));
    if (simmetria === 'c90_c270') {
      // I piani C270…C360/C0…C90 si riflettono su C90…C270 (C → 180° − C) per averli crescenti.
      piani = piani.map((p) => ({ ...p, c: (((180 - p.c) % 360) + 360) % 360 }));
      piani.sort((a, b) => a.c - b.c);
    }

    return {
      fotometria: {
        formato: 'ldt',
        produttore: testoLdt(riga(1)),
        apparecchio: testoLdt(riga(9)),
        lampada: testoLdt(riga(28)),
        simmetria,
        pianiCDeg: piani.map((p) => p.c),
        gammaDeg: gamma,
        candela: piani.map((p) => p.valori),
        flussoLampadeLm: lampade > 0 ? flusso : null,
        potenzaW: watt > 0 ? watt : null,
      },
      avvisi,
      // Flusso atteso dall'apparecchio: LORL × flusso delle lampade (o il flusso stesso se assoluta).
      ...(lor > 0 ? { flussoAttesoLm: lampade > 0 ? (lor / 100) * flusso : flusso } : {}),
    };
  });
}
