import { describe, expect, it } from 'vitest';
import {
  ClienteIlluminamento,
  type PortaIlluminamento,
  type RichiestaIlluminamento,
  type RispostaIlluminamento,
} from '../src/physics/clienteIlluminamento.ts';
import {
  distribuzioneDaFascio,
  distribuzioneIsotropa,
  type Vec3,
} from '../src/physics/distribuzione.ts';
import { mediaSfera, N_FACCE, type MappaTrasmissione } from '../src/physics/gobo.ts';
import {
  calcolaIlluminamento,
  mappaDaDistribuzione,
  PARETI_STANZA,
  SUPERFICI_STANZA,
  type AperturaStanza,
  type GrigliaLux,
  type IngressoIlluminamento,
  type PareteStanza,
  type SorgenteStanza,
} from '../src/physics/illuminamento.ts';
import { angoloSolidoTriangolo } from '../src/physics/paralume.ts';
import { N_BANDE } from '../src/physics/spettro.ts';

const QUOTE_UNIFORMI = new Array<number>(N_BANDE).fill(1 / N_BANDE);
const ISOTROPA = mappaDaDistribuzione(distribuzioneIsotropa, 4);

/** Ingresso di prova: sempre con la lampada. */
type IngressoProva = IngressoIlluminamento & { sorgente: SorgenteStanza };

function ingresso(parziale: Partial<IngressoProva> = {}): IngressoProva {
  return {
    misure: { larghezzaM: 4, profonditaM: 3, altezzaM: 2.7 },
    riflettanze: { pareti: 0, soffitto: 0, pavimento: 0 },
    aperture: [],
    sorgente: {
      posizioneM: [1.3, 1.1, 1.6],
      rotazioneDeg: 0,
      flussoLm: 1000,
      mappa: ISOTROPA,
      quoteBande: QUOTE_UNIFORMI,
    },
    altezzaPianoLavoroM: 0.75,
    passoGrigliaM: 0.25,
    latoCellaM: 0.25,
    ...parziale,
  };
}

/** Punto e normale (verso l'interno) del punto (iu, iv) di una griglia. */
function punto(
  superficie: PareteStanza | 'pavimento' | 'piano',
  g: GrigliaLux,
  iu: number,
  iv: number,
  m: IngressoIlluminamento['misure'],
  hPiano = 0,
): { p: Vec3; n: Vec3 } {
  const u = ((iu + 0.5) * g.lunghezzaUM) / g.nU;
  const v = ((iv + 0.5) * g.lunghezzaVM) / g.nV;
  switch (superficie) {
    case 'pavimento':
      return { p: [u, v, 0], n: [0, 0, 1] };
    case 'piano':
      return { p: [u, v, hPiano], n: [0, 0, 1] };
    case 'frontale':
      return { p: [u, 0, v], n: [0, 1, 0] };
    case 'posteriore':
      return { p: [u, m.profonditaM, v], n: [0, -1, 0] };
    case 'sinistra':
      return { p: [0, u, v], n: [1, 0, 0] };
    case 'destra':
      return { p: [m.larghezzaM, u, v], n: [-1, 0, 0] };
  }
}

/** Legge dell'inverso del quadrato per una sorgente isotropa: Φ/4π · cos θ / d². */
function luxIsotropa(flusso: number, sorgente: Vec3, p: Vec3, n: Vec3): number {
  const d: Vec3 = [sorgente[0] - p[0], sorgente[1] - p[1], sorgente[2] - p[2]];
  const r = Math.hypot(...d);
  const cos = (d[0] * n[0] + d[1] * n[1] + d[2] * n[2]) / r;
  return (Math.max(0, cos) * (flusso / (4 * Math.PI))) / (r * r);
}

function media(g: GrigliaLux, valori: Float32Array = g.lux): number {
  return valori.reduce((s, v) => s + v, 0) / valori.length;
}

/** Generatore pseudo-casuale ripetibile (mulberry32). */
function casuale(seme: number): () => number {
  let a = seme;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

describe('illuminamento: stanza nera e sorgente isotropa', () => {
  const ing = ingresso();
  const r = calcolaIlluminamento(ing);
  const { posizioneM, flussoLm } = ing.sorgente;

  it('ogni punto delle griglie segue la legge dell inverso del quadrato × coseno', () => {
    const casi: [Parameters<typeof punto>[0], GrigliaLux][] = [
      ['pavimento', r.pavimento],
      ['piano', r.pianoLavoro],
      ...PARETI_STANZA.map((p) => [p, r.pareti[p]] as [PareteStanza, GrigliaLux]),
    ];
    for (const [nome, g] of casi) {
      for (let iv = 0; iv < g.nV; iv++) {
        for (let iu = 0; iu < g.nU; iu++) {
          const { p, n } = punto(nome, g, iu, iv, ing.misure, ing.altezzaPianoLavoroM);
          const atteso = luxIsotropa(flussoLm, posizioneM, p, n);
          const k = iv * g.nU + iu;
          expect(g.luxDiretti[k]).toBeCloseTo(atteso, 4);
          // Stanza nera: niente interriflessioni.
          expect(g.lux[k]).toBe(g.luxDiretti[k]);
        }
      }
    }
  });

  it('punto sotto la lampada: Φ / (4π h²)', () => {
    const ing2 = ingresso({
      sorgente: { ...ing.sorgente, posizioneM: [2.125, 1.625, 2] },
    });
    const g = calcolaIlluminamento(ing2).pavimento;
    // Il centro della cella (8, 6) è (2,125; 1,625).
    expect(g.luxDiretti[6 * g.nU + 8]).toBeCloseTo(1000 / (4 * Math.PI * 4), 5);
  });

  it('tutta la luce arriva sulle superfici e viene assorbita', () => {
    const totale = SUPERFICI_STANZA.reduce((s, n) => s + r.superfici[n].direttoLm, 0);
    expect(totale).toBeCloseTo(flussoLm, 6);
    expect(r.bilancio.emessiLm).toBeCloseTo(flussoLm, 6);
    expect(r.bilancio.assorbitiLm).toBeCloseTo(flussoLm, 6);
    expect(r.bilancio.rimbalzi).toBe(0);
  });

  it('il flusso sul pavimento è la media dei lux per l area (entro il 2%)', () => {
    const fine = calcolaIlluminamento(ingresso({ passoGrigliaM: 0.05 }));
    const area = r.superfici.pavimento.areaM2;
    const rapporto = (media(fine.pavimento) * area) / r.superfici.pavimento.direttoLm;
    expect(Math.abs(rapporto - 1)).toBeLessThan(0.02);
  });
});

describe('illuminamento: distribuzione e cubemap', () => {
  it('fascio da 60° verso il basso: sull asse E = Φ·D(asse)/h²', () => {
    const d = distribuzioneDaFascio(60);
    const ing = ingresso({
      sorgente: {
        ...ingresso().sorgente,
        posizioneM: [2.125, 1.625, 2],
        mappa: mappaDaDistribuzione(d, 64),
      },
    });
    const g = calcolaIlluminamento(ing).pavimento;
    const atteso = (1000 * d([0, 0, -1])) / 4;
    expect(g.luxDiretti[6 * g.nU + 8] ?? 0).toBeCloseTo(atteso, -1);
    expect(Math.abs((g.luxDiretti[6 * g.nU + 8] ?? 0) / atteso - 1)).toBeLessThan(2e-3);
    // Il soffitto non riceve quasi nulla, il pavimento quasi tutto.
    const r = calcolaIlluminamento(ing);
    expect(r.superfici.pavimento.direttoLm).toBeGreaterThan(0.7 * 1000);
    expect(r.superfici.soffitto.direttoLm).toBeLessThan(0.01 * 1000);
  });

  it('la luce emessa è Φ · Σ quota·(media della cubemap sulla sfera)', () => {
    const rnd = casuale(7);
    const lato = 8;
    const mappa: MappaTrasmissione = {
      lato,
      bande: Float32Array.from({ length: N_FACCE * lato * lato * N_BANDE }, () => rnd()),
    };
    const quote = [0.05, 0.1, 0.15, 0.2, 0.2, 0.15, 0.1, 0.05];
    const r = calcolaIlluminamento(
      ingresso({ sorgente: { ...ingresso().sorgente, mappa, quoteBande: quote } }),
    );
    const attesa = 1000 * mediaSfera(mappa).reduce((s, m, b) => s + m * (quote[b] ?? 0), 0);
    expect(r.bilancio.emessiLm).toBeCloseTo(attesa, 6);
  });

  it('la rotazione della lampada ruota la luce nella stanza', () => {
    // Fascio stretto verso +x nel sistema del paralume.
    const mappa = mappaDaDistribuzione(distribuzioneDaFascio(30, [1, 0, 0]), 32);
    const base = ingresso({
      misure: { larghezzaM: 4, profonditaM: 4, altezzaM: 2.7 },
      sorgente: { ...ingresso().sorgente, posizioneM: [2, 2, 1.35], mappa },
    });
    const dritta = calcolaIlluminamento(base).superfici;
    const ruotata = calcolaIlluminamento({
      ...base,
      sorgente: { ...base.sorgente, rotazioneDeg: 90 },
    }).superfici;
    expect(dritta.destra.direttoLm).toBeGreaterThan(0.7 * 1000);
    // +90° (antiorario visto dall'alto): +x diventa +y, la parete posteriore.
    expect(ruotata.posteriore.direttoLm).toBeGreaterThan(0.7 * 1000);
    expect(ruotata.posteriore.direttoLm).toBeCloseTo(dritta.destra.direttoLm, 0);
  });
});

describe('illuminamento: aperture', () => {
  const finestra: AperturaStanza = {
    id: 'f1',
    parete: 'frontale',
    u0M: 1,
    u1M: 2.2,
    z0M: 0.9,
    z1M: 2.3,
    riflettanza: 0,
  };

  it('stanza nera: i lumen usciti sono Φ·Ω/4π (angolo solido della finestra)', () => {
    const ing = ingresso({ aperture: [finestra] });
    const r = calcolaIlluminamento(ing);
    const s = ing.sorgente.posizioneM;
    const angolo = (u: number, z: number): Vec3 => [u - s[0], -s[1], z - s[2]];
    const [a, b, c, d] = [angolo(1, 0.9), angolo(2.2, 0.9), angolo(2.2, 2.3), angolo(1, 2.3)];
    const omega = angoloSolidoTriangolo(a, b, c) + angoloSolidoTriangolo(a, c, d);
    const atteso = (1000 * omega) / (4 * Math.PI);
    expect(Math.abs((r.aperture[0]?.lumenUsciti ?? 0) / atteso - 1)).toBeLessThan(0.01);
    expect(r.bilancio.uscitiLm).toBeCloseTo(r.aperture[0]?.lumenUsciti ?? 0, 9);
    // I punti della griglia sulla finestra sono segnati.
    const g = r.pareti.frontale;
    expect(g.escluso?.some((v) => v === 1)).toBe(true);
    expect(r.pareti.destra.escluso?.every((v) => v === 0)).toBe(true);
  });

  it('una finestra che riflette tutto non lascia uscire luce', () => {
    const r = calcolaIlluminamento(ingresso({ aperture: [{ ...finestra, riflettanza: 1 }] }));
    expect(r.aperture[0]?.lumenUsciti).toBe(0);
  });

  it('con pareti chiare esce più luce che in una stanza nera', () => {
    const nera = calcolaIlluminamento(ingresso({ aperture: [finestra] }));
    const chiara = calcolaIlluminamento(
      ingresso({
        aperture: [finestra],
        riflettanze: { pareti: 0.8, soffitto: 0.85, pavimento: 0.3 },
      }),
    );
    expect(chiara.aperture[0]?.lumenUsciti ?? 0).toBeGreaterThan(
      1.5 * (nera.aperture[0]?.lumenUsciti ?? 0),
    );
  });
});

describe('illuminamento: interriflessioni', () => {
  it('stanza chiusa con riflettanza uniforme ρ: luce arrivata in totale = Φ / (1 − ρ)', () => {
    for (const rho of [0.3, 0.6, 0.85]) {
      const r = calcolaIlluminamento(
        ingresso({ riflettanze: { pareti: rho, soffitto: rho, pavimento: rho } }),
      );
      const totale = SUPERFICI_STANZA.reduce((s, n) => s + r.superfici[n].totaleLm, 0);
      expect(Math.abs(totale / (1000 / (1 - rho)) - 1)).toBeLessThan(1e-5);
      // Media dell'indiretto su tutte le superfici: Φ ρ / ((1 − ρ) A).
      const area = SUPERFICI_STANZA.reduce((s, n) => s + r.superfici[n].areaM2, 0);
      const indiretto = totale - 1000;
      expect(indiretto / area).toBeCloseTo((1000 * rho) / ((1 - rho) * area), 3);
    }
  });

  it('le griglie aggiungono l indiretto (stesso ordine di grandezza della media della stanza)', () => {
    const rho = 0.6;
    const r = calcolaIlluminamento(
      ingresso({ riflettanze: { pareti: rho, soffitto: rho, pavimento: rho } }),
    );
    const area = SUPERFICI_STANZA.reduce((s, n) => s + r.superfici[n].areaM2, 0);
    const indirettoMedio = (1000 * rho) / ((1 - rho) * area);
    const g = r.pavimento;
    const indirettoPavimento = media(g) - media(g, g.luxDiretti);
    expect(indirettoPavimento / indirettoMedio).toBeGreaterThan(0.85);
    expect(indirettoPavimento / indirettoMedio).toBeLessThan(1.15);
  });

  it('piano di lavoro sopra la lampada: niente diretta, solo luce riflessa dal soffitto e dalle pareti', () => {
    const base = ingresso({
      sorgente: { ...ingresso().sorgente, posizioneM: [2, 1.5, 0.5] },
      altezzaPianoLavoroM: 0.75,
    });
    const nera = calcolaIlluminamento(base).pianoLavoro;
    expect(nera.lux.every((v) => v === 0)).toBe(true);
    const chiara = calcolaIlluminamento({
      ...base,
      riflettanze: { pareti: 0.7, soffitto: 0.8, pavimento: 0.2 },
    }).pianoLavoro;
    expect(chiara.luxDiretti.every((v) => v === 0)).toBe(true);
    expect(media(chiara)).toBeGreaterThan(5);
  });
});

describe('illuminamento: conservazione dell energia', () => {
  it('stanze casuali: emessi = assorbiti + usciti + non distribuiti, lux finiti e non negativi', () => {
    const rnd = casuale(42);
    for (let prova = 0; prova < 12; prova++) {
      const misure = {
        larghezzaM: 2 + 5 * rnd(),
        profonditaM: 2 + 5 * rnd(),
        altezzaM: 2.4 + rnd(),
      };
      const aperture: AperturaStanza[] = PARETI_STANZA.filter(() => rnd() < 0.6).map(
        (parete, k) => {
          const lato =
            parete === 'frontale' || parete === 'posteriore'
              ? misure.larghezzaM
              : misure.profonditaM;
          const u0M = rnd() * (lato - 1);
          const z0M = rnd() * (misure.altezzaM - 1.2);
          return {
            id: `a${k}`,
            parete,
            u0M,
            u1M: u0M + 0.4 + 0.5 * rnd(),
            z0M,
            z1M: z0M + 0.5 + 0.6 * rnd(),
            riflettanza: 0.3 * rnd(),
          };
        },
      );
      const mappa = mappaDaDistribuzione(
        distribuzioneDaFascio(20 + 340 * rnd(), [rnd() - 0.5, rnd() - 0.5, rnd() - 0.5]),
        16,
      );
      const r = calcolaIlluminamento({
        misure,
        riflettanze: { pareti: 0.9 * rnd(), soffitto: 0.9 * rnd(), pavimento: 0.9 * rnd() },
        aperture,
        sorgente: {
          posizioneM: [
            (0.1 + 0.8 * rnd()) * misure.larghezzaM,
            (0.1 + 0.8 * rnd()) * misure.profonditaM,
            (0.1 + 0.8 * rnd()) * misure.altezzaM,
          ],
          rotazioneDeg: 360 * rnd(),
          flussoLm: 100 + 2000 * rnd(),
          mappa,
          quoteBande: QUOTE_UNIFORMI,
        },
        altezzaPianoLavoroM: 0.75,
        passoGrigliaM: 0.5,
        latoCellaM: 0.4,
      });
      const { emessiLm, assorbitiLm, uscitiLm, nonDistribuitiLm } = r.bilancio;
      expect(assorbitiLm + uscitiLm + nonDistribuitiLm).toBeCloseTo(emessiLm, 6);
      expect(nonDistribuitiLm).toBeLessThan(1e-5 * emessiLm);
      expect(uscitiLm).toBeLessThanOrEqual(emessiLm);
      const diretto = SUPERFICI_STANZA.reduce((s, n) => s + r.superfici[n].direttoLm, 0);
      expect(diretto).toBeCloseTo(emessiLm, 6);
      for (const ap of r.aperture) expect(ap.lumenUsciti).toBeLessThanOrEqual(ap.lumenIncidenti);
      const griglie = [r.pavimento, r.pianoLavoro, ...PARETI_STANZA.map((p) => r.pareti[p])];
      for (const g of griglie) {
        for (const v of g.lux) expect(Number.isFinite(v) && v >= 0).toBe(true);
        g.lux.forEach((v, k) => expect(v).toBeGreaterThanOrEqual(g.luxDiretti[k] ?? 0));
      }
    }
  });
});

describe('illuminamento: ingressi non validi', () => {
  it('lampadina fuori dalla stanza, piano di lavoro sopra il soffitto, apertura rovesciata', () => {
    const base = ingresso();
    expect(() =>
      calcolaIlluminamento({ ...base, sorgente: { ...base.sorgente, posizioneM: [5, 1, 1] } }),
    ).toThrow(RangeError);
    expect(() => calcolaIlluminamento({ ...base, altezzaPianoLavoroM: 3 })).toThrow(RangeError);
    expect(() =>
      calcolaIlluminamento({
        ...base,
        aperture: [{ id: 'x', parete: 'destra', u0M: 2, u1M: 1, z0M: 0, z1M: 1, riflettanza: 0 }],
      }),
    ).toThrow(RangeError);
  });
});

/** Finto worker che calcola subito, ma risponde solo quando glielo si chiede. */
class FintoWorker implements PortaIlluminamento {
  ricevute: RichiestaIlluminamento[] = [];
  onmessage: ((evento: MessageEvent<RispostaIlluminamento>) => void) | null = null;
  onerror: ((evento: ErrorEvent) => void) | null = null;
  postMessage(messaggio: RichiestaIlluminamento) {
    this.ricevute.push(messaggio);
  }
  terminate() {}
  rispondi(k: number) {
    const { id, ingresso: ing } = this.ricevute[k] ?? { id: -1, ingresso: ingresso() };
    let risposta: RispostaIlluminamento;
    try {
      risposta = { id, ok: true, risultato: calcolaIlluminamento(ing) };
    } catch (e) {
      risposta = { id, ok: false, dettagli: (e as Error).message };
    }
    this.onmessage?.({ data: risposta } as MessageEvent<RispostaIlluminamento>);
  }
}

describe('cliente del worker dell illuminamento', () => {
  it('tiene solo l ultima richiesta in attesa e riporta gli errori', async () => {
    const worker = new FintoWorker();
    const cliente = new ClienteIlluminamento(worker);
    const prima = cliente.calcola(ingresso({ passoGrigliaM: 1, latoCellaM: 1 }));
    const seconda = cliente.calcola(ingresso());
    const terza = cliente.calcola(ingresso({ altezzaPianoLavoroM: 10 }));
    expect(await seconda).toEqual({ stato: 'superata' });
    worker.rispondi(0);
    expect((await prima).stato).toBe('pronto');
    expect(worker.ricevute).toHaveLength(2);
    worker.rispondi(1);
    const esito = await terza;
    expect(esito.stato).toBe('errore');
  });
});
