import { beforeEach, describe, expect, it } from 'vitest';
import { luminanzaRelativaCielo } from '../src/physics/cielo.ts';
import { distribuzioneIsotropa, type Vec3 } from '../src/physics/distribuzione.ts';
import {
  calcolaIlluminamento,
  mappaDaDistribuzione,
  PARETI_STANZA,
  type AperturaStanza,
  type CieloAdesso,
  type GrigliaLux,
  type IngressoIlluminamento,
  type RisultatoIlluminamento,
} from '../src/physics/illuminamento.ts';
import { quotaSopraSoglia, statisticheFattoreLuceDiurna } from '../src/physics/riepilogoLux.ts';
import {
  albaTramonto,
  direzioneSoleStanza,
  intervalliSoleSuPunto,
  istanteLocale,
  posizioneSole,
  type AperturaSole,
} from '../src/physics/sole.ts';
import { N_BANDE } from '../src/physics/spettro.ts';
import { trasmissioneVetro } from '../src/physics/vetro.ts';
import { cieloAdesso, ingressoGiorno } from '../src/render/ingressoStanza.ts';
import {
  avanzaOra,
  impostaCielo,
  impostaData,
  impostaLampadaAccesa,
  impostaModalita,
  impostaOra,
} from '../src/store/azioniSimulazione.ts';
import { creaProgettoPredefinito } from '../src/store/predefiniti.ts';
import { useApp } from '../src/store/progetto.ts';

/**
 * Compito 6.1b: luce del cielo e del sole dalle aperture, fattore di luce diurna, somma con la
 * lampada. docs/fisica.md, «Cielo e fattore di luce diurna».
 */

const misure = { larghezzaM: 4, profonditaM: 3, altezzaM: 2.7 };
const RAD = Math.PI / 180;
const EH_COPERTO = (7 * Math.PI) / 9;

/** Finestra sulla parete frontale (y = 0): u = x, z in alto. */
function finestra(
  u0: number,
  u1: number,
  z0: number,
  z1: number,
  vetro: AperturaSole['vetro'] = 'nessuno',
): AperturaSole {
  return { id: 'f', parete: 'frontale', u0M: u0, u1M: u1, z0M: z0, z1M: z1, vetro };
}

/** La stessa apertura per la luce che esce (vano: tutto esce). */
const uscita = (a: AperturaSole, riflettanza = 0): AperturaStanza => ({
  id: a.id,
  parete: a.parete,
  u0M: a.u0M,
  u1M: a.u1M,
  z0M: a.z0M,
  z1M: a.z1M,
  riflettanza,
});

function ingresso(parziale: Partial<IngressoIlluminamento> = {}): IngressoIlluminamento {
  return {
    misure,
    riflettanze: { pareti: 0, soffitto: 0, pavimento: 0 },
    aperture: [],
    sorgente: null,
    altezzaPianoLavoroM: 0.75,
    passoGrigliaM: 0.25,
    latoCellaM: 0.25,
    ...parziale,
  };
}

/** Sole a sud, davanti alla parete frontale, all'altezza data. */
function adessoSereno(altezzaDeg: number, azimutDeg = 180): CieloAdesso {
  return cieloAdesso({ altezzaDeg, azimutDeg }, 180, 'sereno');
}

/** ∫ valori · dA su pavimento e pareti (lm). */
function integrale(r: RisultatoIlluminamento, valori: (g: GrigliaLux) => Float32Array | null) {
  const griglie = [r.pavimento, ...PARETI_STANZA.map((p) => r.pareti[p])];
  return griglie.reduce((s, g) => {
    const v = valori(g);
    const area = (g.lunghezzaUM * g.lunghezzaVM) / (g.nU * g.nV);
    return s + (v ? v.reduce((t, x) => t + x * area, 0) : 0);
  }, 0);
}

/** Punto (iu, iv) del pavimento. */
const puntoPavimento = (g: GrigliaLux, iu: number, iv: number): Vec3 => [
  ((iu + 0.5) * g.lunghezzaUM) / g.nU,
  ((iv + 0.5) * g.lunghezzaVM) / g.nV,
  0,
];

describe('cielo dalle aperture: casi di riferimento', () => {
  // Finestrella 0,1 × 0,1 m a 1,9–2,0 m: vista da lontano è quasi un punto e il cielo che si vede
  // da un punto del pavimento è E = L(w) · T · cos θ_ricevente · A · cos θ_apertura / d².
  const piccola = finestra(1.95, 2.05, 1.9, 2.0);
  const atteso = (p: Vec3, vetro: AperturaSole['vetro']) => {
    const c: Vec3 = [2, 0, 1.95];
    const d: Vec3 = [c[0] - p[0], c[1] - p[1], c[2] - p[2]];
    const dist = Math.hypot(...d);
    const w: Vec3 = [d[0] / dist, d[1] / dist, d[2] / dist];
    const cosAp = -w[1];
    const cosRic = w[2];
    const e =
      luminanzaRelativaCielo('coperto', w, null) *
      trasmissioneVetro(vetro, cosAp) *
      cosRic *
      ((0.01 * cosAp) / dist ** 2);
    return (100 * e) / EH_COPERTO;
  };

  for (const vetro of ['nessuno', 'doppio'] as const) {
    it(`fattore di luce diurna sul pavimento da una finestrella (${vetro}): formula entro l'1%`, () => {
      const a = { ...piccola, vetro };
      const r = calcolaIlluminamento(
        ingresso({ aperture: [uscita(a)], giorno: { aperture: [a], adesso: null } }),
      );
      const g = r.pavimento;
      expect(g.fattoreLuceDiurna).not.toBeNull();
      for (const [iu, iv] of [
        [8, 6],
        [2, 9],
        [13, 4],
      ] as const) {
        const k = iv * g.nU + iu;
        const v = g.fattoreLuceDiurna?.[k] ?? 0;
        expect(v).toBeGreaterThan(0);
        expect(Math.abs(v / atteso(puntoPavimento(g, iu, iv), vetro) - 1)).toBeLessThan(0.01);
      }
      // Senza `adesso` non c'è luce del giorno nei lux.
      expect(g.luxGiorno).toBeNull();
      expect(r.giorno).toBeNull();
    });
  }

  it('stanza nera: la luce del cielo arrivata su pavimento e pareti = lumen entrati (entro il 3%)', () => {
    // Il cielo è sopra l'orizzonte: la sua luce entra scendendo e non tocca il soffitto.
    const a = finestra(1, 3, 0.8, 2.2, 'singolo');
    const r = calcolaIlluminamento(
      ingresso({
        aperture: [uscita(a)],
        giorno: {
          aperture: [a],
          adesso: cieloAdesso({ altezzaDeg: 40, azimutDeg: 180 }, 0, 'coperto'),
        },
      }),
    );
    const entrati = r.giorno?.lumenEntrati.cielo ?? 0;
    expect(entrati).toBeGreaterThan(0);
    expect(Math.abs(integrale(r, (g) => g.luxGiorno) / entrati - 1)).toBeLessThan(0.03);
    expect(r.giorno?.lumenEntrati.sole).toBe(0);
  });

  it('sole e cielo sereno, stanza nera: lux integrati = lumen del cielo + lumen del sole (entro il 3%)', () => {
    const a = finestra(1, 3, 0.8, 2.2, 'doppio');
    const r = calcolaIlluminamento(
      // Griglia fine: con il sole a 35° la macchia sulla parete di fondo è alta solo 10 cm.
      ingresso({
        aperture: [uscita(a)],
        giorno: { aperture: [a], adesso: adessoSereno(35) },
        passoGrigliaM: 0.05,
      }),
    );
    const { cielo, sole } = r.giorno?.lumenEntrati ?? { cielo: 0, sole: 0 };
    expect(sole).toBeGreaterThan(cielo);
    expect(Math.abs(integrale(r, (g) => g.luxGiorno) / (cielo + sole) - 1)).toBeLessThan(0.03);
  });

  it('con le interriflessioni: luce entrata = assorbita + uscita', () => {
    const a = finestra(1, 3, 0.8, 2.2, 'singolo');
    const r = calcolaIlluminamento(
      ingresso({
        riflettanze: { pareti: 0.8, soffitto: 0.8, pavimento: 0.35 },
        aperture: [uscita(a, 0.08)],
        giorno: { aperture: [a], adesso: adessoSereno(35) },
      }),
    );
    const gr = r.giorno;
    expect(gr).not.toBeNull();
    if (!gr) return;
    const entrati = gr.lumenEntrati.cielo + gr.lumenEntrati.sole;
    expect(Math.abs((gr.lumenAssorbiti + gr.lumenUsciti) / entrati - 1)).toBeLessThan(1e-5);
    // La parete di fondo, che non vede il sole né molto cielo, riceve luce riflessa.
    const fondo = r.pareti.posteriore.luxGiorno;
    expect(Math.min(...(fondo ?? [0]))).toBeGreaterThan(0);
  });
});

describe('fattore di luce diurna e somma con la lampada', () => {
  const a = finestra(1, 3, 0.8, 2.2, 'doppio');
  const base = {
    riflettanze: { pareti: 0.7, soffitto: 0.8, pavimento: 0.3 },
    aperture: [uscita(a, 0.15)],
  };
  const lampada = {
    posizioneM: [2, 2, 1.6] as Vec3,
    rotazioneDeg: 0,
    flussoLm: 800,
    mappa: mappaDaDistribuzione(distribuzioneIsotropa, 4),
    quoteBande: new Array<number>(N_BANDE).fill(1 / N_BANDE),
  };

  it('non dipende da ora e tipo di cielo: è sempre il cielo coperto CIE', () => {
    const senza = calcolaIlluminamento(
      ingresso({ ...base, giorno: { aperture: [a], adesso: null } }),
    );
    const sereno = calcolaIlluminamento(
      ingresso({ ...base, giorno: { aperture: [a], adesso: adessoSereno(60) } }),
    );
    expect(Array.from(sereno.pianoLavoro.fattoreLuceDiurna ?? [])).toEqual(
      Array.from(senza.pianoLavoro.fattoreLuceDiurna ?? []),
    );
    const stat = statisticheFattoreLuceDiurna([senza.pianoLavoro]);
    expect(stat?.medio).toBeGreaterThan(0.5);
    expect(stat?.medio).toBeLessThan(20);
    expect(stat?.minimo).toBeLessThan(stat?.medio ?? 0);
  });

  it('lux = lampada + giorno (il calcolo è lineare)', () => {
    const giorno = { aperture: [a], adesso: adessoSereno(30) };
    const soloLampada = calcolaIlluminamento(ingresso({ ...base, sorgente: lampada }));
    const soloGiorno = calcolaIlluminamento(ingresso({ ...base, giorno }));
    const insieme = calcolaIlluminamento(ingresso({ ...base, sorgente: lampada, giorno }));
    const g = insieme.pavimento;
    for (let k = 0; k < g.lux.length; k++) {
      const somma = (soloLampada.pavimento.lux[k] ?? 0) + (soloGiorno.pavimento.lux[k] ?? 0);
      expect(g.lux[k]).toBeCloseTo(somma, 1);
      expect(g.luxGiorno?.[k]).toBeCloseTo(soloGiorno.pavimento.lux[k] ?? 0, 2);
    }
    // Il bilancio resta quello della sola lampada.
    expect(insieme.bilancio.emessiLm).toBeCloseTo(soloLampada.bilancio.emessiLm, 6);
    expect(soloGiorno.bilancio.emessiLm).toBe(0);
  });

  it('di notte niente luce del giorno; oscurante chiuso: fattore zero', () => {
    const notte = calcolaIlluminamento(ingresso({ ...base, sorgente: lampada }));
    expect(notte.pavimento.luxGiorno).toBeNull();
    expect(notte.pavimento.fattoreLuceDiurna).toBeNull();
    expect(notte.giorno).toBeNull();
    const chiusa = calcolaIlluminamento(
      ingresso({ ...base, giorno: { aperture: [], adesso: null } }),
    );
    expect(chiusa.pavimento.fattoreLuceDiurna?.every((v) => v === 0)).toBe(true);
  });

  it('sole sotto l’orizzonte: nessuna luce del giorno', () => {
    const notte = cieloAdesso({ altezzaDeg: -5, azimutDeg: 270 }, 0, 'sereno');
    const r = calcolaIlluminamento(ingresso({ ...base, giorno: { aperture: [a], adesso: notte } }));
    expect(r.pavimento.luxGiorno?.every((v) => v === 0)).toBe(true);
    expect(r.giorno?.esternoOrizzontaleLx.totale).toBe(0);
  });

  it('quota di superficie sopra una soglia', () => {
    const r = calcolaIlluminamento(
      ingresso({ ...base, giorno: { aperture: [a], adesso: adessoSereno(30) } }),
    );
    expect(quotaSopraSoglia([r.pavimento], 0, 'luxGiorno')).toBe(1);
    expect(quotaSopraSoglia([r.pavimento], 1e9)).toBe(0);
    const valori = Array.from(r.pavimento.luxGiorno ?? []);
    const meta = (Math.min(...valori) + Math.max(...valori)) / 2;
    const q = quotaSopraSoglia([r.pavimento], meta, 'luxGiorno') ?? -1;
    expect(q).toBeGreaterThan(0);
    expect(q).toBeLessThan(1);
    const notte = calcolaIlluminamento(ingresso({ ...base, sorgente: lampada }));
    expect(quotaSopraSoglia([notte.pavimento], 10, 'luxGiorno')).toBeNull();
    expect(statisticheFattoreLuceDiurna([notte.pavimento])).toBeNull();
  });

  it('ingressi non validi rifiutati', () => {
    expect(() =>
      calcolaIlluminamento(
        ingresso({ giorno: { aperture: [finestra(3, 5, 1, 2)], adesso: null } }),
      ),
    ).toThrow(RangeError);
    expect(() =>
      calcolaIlluminamento(
        ingresso({
          giorno: { aperture: [a], adesso: { ...adessoSereno(30), direzioneSole: [0, 0, 2] } },
        }),
      ),
    ).toThrow(RangeError);
  });
});

describe('dal progetto', () => {
  it('ingressoGiorno: notte → null; senza luogo solo il fattore di luce diurna; con il luogo il cielo', () => {
    const p = creaProgettoPredefinito('prova');
    const stanza = {
      ...p.stanza,
      aperture: [
        {
          id: 'f1',
          tipo: 'finestra' as const,
          parete: 'frontale' as const,
          posizioneM: 1,
          larghezzaM: 1.6,
          altezzaM: 1.6,
          altezzaDalPavimentoM: 0.6,
          vetro: 'doppio' as const,
          oscurante: { tipo: 'nessuno' as const, apertura: 1 },
          aperta: false,
        },
      ],
    };
    const sim = { ...p.simulazione, data: '2026-12-21', minutiDelGiorno: 12 * 60 + 8 };
    expect(ingressoGiorno(stanza, { ...sim, modalita: 'notte' })).toBeNull();
    const senzaLuogo = ingressoGiorno(stanza, { ...sim, modalita: 'giorno' });
    expect(senzaLuogo?.adesso).toBeNull();
    expect(senzaLuogo?.aperture).toHaveLength(1);
    const roma = {
      ...stanza,
      geo: { citta: 'Roma', latitudine: 41.9, longitudine: 12.48, orientamentoNordDeg: 180 },
    };
    const g = ingressoGiorno(roma, { ...sim, modalita: 'giorno', cielo: 'coperto' });
    expect(g?.adesso?.luminanzaZenitCdM2).toBeGreaterThan(3000);
    expect(g?.adesso?.illuminamentoSoleNormaleLx).toBe(0);
  });

  it('alba e tramonto a Roma il 21 dicembre: a metà c’è il mezzogiorno solare delle 12:08', () => {
    const { alba, tramonto } = albaTramonto('2026-12-21', 41 + 54 / 60, 12 + 29 / 60);
    expect(alba).not.toBeNull();
    expect(tramonto).not.toBeNull();
    const meta = ((alba ?? 0) + (tramonto ?? 0)) / 2;
    // Confronto in UTC (sourceId: timeanddate-roma-mezzogiorno-solare): 12:08 ora di Roma = 11:08 UTC.
    const scarto =
      istanteLocale('2026-12-21', Math.round(meta)).getTime() - Date.UTC(2026, 11, 21, 11, 8);
    expect(Math.abs(scarto)).toBeLessThan(3 * 60000);
    // Giornata invernale di circa 9 ore a Roma.
    expect((tramonto ?? 0) - (alba ?? 0)).toBeGreaterThan(8.5 * 60);
    expect((tramonto ?? 0) - (alba ?? 0)).toBeLessThan(9.6 * 60);
  });

  it('ore di sole sulla lampada: finestra a sud sì, a nord no', () => {
    const lat = 41.9;
    const lon = 12.48;
    const a = finestra(1, 3, 0.6, 2.2, 'doppio');
    const lampada: Vec3 = [2, 1, 1];
    const sud = intervalliSoleSuPunto('2026-12-21', lat, lon, 180, [a], misure, lampada);
    expect(sud.length).toBeGreaterThan(0);
    const mezzogiorno = sud.some((i) => {
      const da = istanteLocale('2026-12-21', i.daMinuti).getTime();
      const al = istanteLocale('2026-12-21', i.aMinuti).getTime();
      const t = Date.UTC(2026, 11, 21, 11, 8);
      return da <= t && t < al;
    });
    expect(mezzogiorno).toBe(true);
    expect(intervalliSoleSuPunto('2026-12-21', lat, lon, 0, [a], misure, lampada)).toEqual([]);
    // Coerente con la direzione del sole: a mezzogiorno il raggio verso il sole va verso −y.
    const d = direzioneSoleStanza(
      posizioneSole(new Date(Date.UTC(2026, 11, 21, 11, 8)), lat, lon),
      180,
    );
    expect(d[1]).toBeLessThan(0);
    expect(d[2]).toBeCloseTo(Math.sin(24.69 * RAD), 2);
  });
});

describe('azioni del giorno (per 6.2)', () => {
  beforeEach(() => useApp.getState().nuovoProgetto());
  const sim = () => useApp.getState().progetto.simulazione;

  it('modalità, cielo e lampada', () => {
    impostaModalita('giorno');
    impostaCielo('coperto');
    impostaLampadaAccesa(false);
    expect(sim().modalita).toBe('giorno');
    expect(sim().cielo).toBe('coperto');
    expect(useApp.getState().progetto.lampadina.acceso).toBe(false);
  });

  it('data: solo date vere', () => {
    impostaData('2026-06-21');
    expect(sim().data).toBe('2026-06-21');
    impostaData('2026-02-30');
    impostaData('21/06/2026');
    expect(sim().data).toBe('2026-06-21');
  });

  it('ora tagliata e arrotondata; l’animazione ricomincia dopo la mezzanotte', () => {
    impostaOra(-10);
    expect(sim().minutiDelGiorno).toBe(0);
    impostaOra(2000);
    expect(sim().minutiDelGiorno).toBe(1439);
    impostaOra(612.4);
    expect(sim().minutiDelGiorno).toBe(612);
    impostaOra(1430);
    avanzaOra(15);
    expect(sim().minutiDelGiorno).toBe(5);
    avanzaOra(-10);
    expect(sim().minutiDelGiorno).toBe(1435);
  });
});
