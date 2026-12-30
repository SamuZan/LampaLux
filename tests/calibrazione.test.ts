import { describe, expect, it } from 'vitest';
import {
  FILAMENTI,
  riflettanzaPerCalcolo,
  tgPerControllo,
  type Filamento,
} from '../src/data/filamenti.ts';
import {
  materialePersonaleSchema,
  type MaterialePersonale,
} from '../src/data/materialePersonale.ts';
import { meshInStlBinario } from '../src/export/stl.ts';
import {
  campioneCalibrazione,
  LARGHEZZA_GRADINO_MM,
  PROFONDITA_CAMPIONE_MM,
  SPESSORI_CAMPIONE_MM,
} from '../src/geometry/campioneCalibrazione.ts';
import { calibra, trasmissioneLuminosa } from '../src/physics/calibrazione.ts';
import {
  CONVEZIONE_NATURALE_W_M2K,
  INDICE_RIFRAZIONE_PLA,
  TEMPERATURA_AMBIENTE_C,
} from '../src/physics/constants.ts';
import { alphaDaTd, riflettanzaDaHex } from '../src/physics/filamento.ts';
import { bandeUniformi, type Bande } from '../src/physics/spettro.ts';
import { controlloTermico, temperaturaParete } from '../src/physics/termico.ts';
import { creaProgettoPredefinito } from '../src/store/predefiniti.ts';
import { progettoSchema } from '../src/store/schema.ts';
import { datiTermici } from '../src/steps/termicoProgetto.ts';
import { LAMPADINE } from '../src/data/lampadine.ts';

/** Calibrazione del materiale (physics/calibrazione.ts, campione a gradini) e controllo termico. */

const n = INDICE_RIFRAZIONE_PLA;
/** Materiale che non diffonde (Beer-Lambert). */
const NESSUNA = bandeUniformi(0);

describe('campione a gradini', () => {
  const mesh = campioneCalibrazione();
  const p = mesh.posizioni;
  const vertice = (i: number) => [p[i * 3] ?? 0, p[i * 3 + 1] ?? 0, p[i * 3 + 2] ?? 0];

  it('è chiuso: ogni spigolo è usato da due triangoli in versi opposti', () => {
    const spigoli = new Map<string, number>();
    for (let t = 0; t < mesh.indici.length; t += 3)
      for (let k = 0; k < 3; k++) {
        const a = mesh.indici[t + k] ?? 0;
        const b = mesh.indici[t + ((k + 1) % 3)] ?? 0;
        spigoli.set(`${a}>${b}`, (spigoli.get(`${a}>${b}`) ?? 0) + 1);
      }
    for (const [chiave, volte] of spigoli) {
      const [a, b] = chiave.split('>');
      expect(volte, chiave).toBe(1);
      expect(spigoli.get(`${b}>${a}`), chiave).toBe(1);
    }
  });

  it('ha il volume dei gradini e le normali verso l’esterno', () => {
    let volume = 0;
    for (let t = 0; t < mesh.indici.length; t += 3) {
      const [a, b, c] = [0, 1, 2].map((k) => vertice(mesh.indici[t + k] ?? 0)) as number[][];
      const [ax = 0, ay = 0, az = 0] = a ?? [];
      const [bx = 0, by = 0, bz = 0] = b ?? [];
      const [cx = 0, cy = 0, cz = 0] = c ?? [];
      volume +=
        (ax * (by * cz - bz * cy) - ay * (bx * cz - bz * cx) + az * (bx * cy - by * cx)) / 6;
    }
    const atteso =
      SPESSORI_CAMPIONE_MM.reduce((s, d) => s + d, 0) *
      LARGHEZZA_GRADINO_MM *
      PROFONDITA_CAMPIONE_MM;
    expect(volume).toBeCloseTo(atteso, 3);
  });

  it('poggia sul piatto, sta nel piatto dell’A1 e si esporta in STL', () => {
    const z: number[] = [];
    const x: number[] = [];
    for (let i = 0; i < p.length; i += 3) {
      x.push(p[i] ?? 0);
      z.push(p[i + 2] ?? 0);
    }
    expect(Math.min(...z)).toBe(0);
    expect(Math.max(...z)).toBeCloseTo(2, 5);
    expect(Math.max(...x)).toBeLessThanOrEqual(256);
    const stl = meshInStlBinario(mesh);
    expect(stl.byteLength).toBe(84 + (mesh.indici.length / 3) * 50);
  });

  it('rifiuta spessori non crescenti', () => {
    expect(() => campioneCalibrazione([0.8, 0.4])).toThrow(RangeError);
    expect(() => campioneCalibrazione([])).toThrow(RangeError);
  });
});

/** Lux «misurati» con un materiale che segue esattamente il modello. */
function misureSimulate(alpha: Bande, perdita = 1, riferimento = 800, rInf: Bande = NESSUNA) {
  return {
    riferimentoLux: riferimento,
    gradini: SPESSORI_CAMPIONE_MM.map((d) => ({
      spessoreMm: d,
      lux: riferimento * perdita * trasmissioneLuminosa(alpha, d, n, rInf),
    })),
  };
}

describe('fit dei coefficienti', () => {
  it('ritrova l’α di un materiale neutro, anche con perdite che non dipendono dallo spessore', () => {
    const alpha = new Array<number>(8).fill(0.9);
    for (const perdita of [1, 0.6]) {
      const esito = calibra(misureSimulate(alpha, perdita), '#808080', n, NESSUNA);
      expect(esito.ok).toBe(true);
      if (!esito.ok) return;
      const r = esito.risultato;
      expect(r.alphaLuminosoPerMm).toBeCloseTo(0.9, 10);
      expect(r.r2).toBeCloseTo(1, 10);
      for (const a of r.alphaPerMm) expect(a).toBeCloseTo(0.9, 6);
      expect(r.trasmissioneSpessoreZero).toBeCloseTo(
        perdita * (1 - ((n - 1) / (n + 1)) ** 2) ** 2,
        8,
      );
      expect(r.avvisi).toEqual([]);
    }
  });

  it('per un colore ritrova il TD da cui vengono le misure', () => {
    for (const [hex, td] of [
      ['#C12E1F', 3],
      ['#0056B8', 1.2],
      ['#E4E7E3', 8],
    ] as const) {
      // Sia per un materiale che non diffonde sia per uno coprente (Kubelka-Munk).
      for (const rInf of [NESSUNA, riflettanzaDaHex(hex)]) {
        const alpha = alphaDaTd(td, hex, n, rInf);
        const esito = calibra(misureSimulate(alpha, 1, 800, rInf), hex, n, rInf);
        if (!esito.ok) throw new Error(esito.errore);
        expect(esito.risultato.tdEquivalenteMm).toBeCloseTo(td, 4);
        expect(esito.risultato.riflettanzaInfinita).toEqual(rInf);
        alpha.forEach((a, i) => expect(esito.risultato.alphaPerMm[i]).toBeCloseTo(a, 4));
      }
    }
  });

  it('se nessun TD riproduce le misure: α uguale in tutte le bande e avviso', () => {
    // Troppo opaco per un rosso (le bande rosse passano sempre di più) e quasi trasparente.
    for (const [alpha, hex] of [
      [20, '#C12E1F'],
      [1e-5, '#808080'],
    ] as const) {
      const esito = calibra(misureSimulate(bandeUniformi(alpha)), hex, n, NESSUNA);
      if (!esito.ok) throw new Error(esito.errore);
      expect(esito.risultato.tdEquivalenteMm).toBeNull();
      expect(esito.risultato.avvisi).toContain('td_non_trovato');
      for (const a of esito.risultato.alphaPerMm) {
        expect(a).toBeCloseTo(esito.risultato.alphaLuminosoPerMm, 12);
      }
    }
  });

  it('segnala misure sbagliate', () => {
    const base = misureSimulate(new Array<number>(8).fill(0.9));
    expect(calibra({ ...base, riferimentoLux: 0 }, '#808080', n, NESSUNA)).toEqual({
      ok: false,
      errore: 'riferimento_mancante',
    });
    expect(calibra({ ...base, gradini: base.gradini.slice(0, 1) }, '#808080', n, NESSUNA)).toEqual({
      ok: false,
      errore: 'pochi_gradini',
    });
    const crescente = {
      ...base,
      gradini: [...base.gradini]
        .reverse()
        .map((g, i) => ({ ...g, spessoreMm: SPESSORI_CAMPIONE_MM[i] ?? 1 })),
    };
    expect(calibra(crescente, '#808080', n, NESSUNA)).toEqual({
      ok: false,
      errore: 'trasmissione_crescente',
    });
  });

  it('avvisa per lux bassi, valori sopra il riferimento e retta imprecisa', () => {
    const bassi = misureSimulate(new Array<number>(8).fill(2), 1, 50);
    const esito = calibra(bassi, '#808080', n, NESSUNA);
    expect(esito.ok && esito.risultato.avvisi).toContain('lux_bassi');

    const disordinate = {
      riferimentoLux: 100,
      gradini: [
        { spessoreMm: 0.4, lux: 120 },
        { spessoreMm: 0.8, lux: 40 },
        { spessoreMm: 1.2, lux: 60 },
        { spessoreMm: 1.6, lux: 20 },
      ],
    };
    const e2 = calibra(disordinate, '#808080', n, NESSUNA);
    expect(e2.ok && e2.risultato.avvisi).toEqual(['sopra_riferimento', 'retta_imprecisa']);
  });

  it('ignora i gradini senza lettura', () => {
    const base = misureSimulate(new Array<number>(8).fill(0.5));
    const conVuoto = { ...base, gradini: [...base.gradini, { spessoreMm: 3, lux: 0 }] };
    const esito = calibra(conVuoto, '#808080', n, NESSUNA);
    expect(esito.ok && esito.risultato.gradiniUsati).toBe(5);
  });
});

describe('materiale personale', () => {
  const materiale: MaterialePersonale = {
    id: 'personale-ab12cd34',
    nome: 'Rosso calibrato',
    filamentoBaseId: 'bambu-pla-basic-red',
    type: 'PLA',
    hex: '#C12E1F',
    tgC: 60,
    alphaPerMm: new Array<number>(8).fill(1),
    riflettanzaInfinita: [...riflettanzaPerCalcolo({ clarity: 'opaque', hex: '#C12E1F' })],
    alphaLuminosoPerMm: 1,
    tdEquivalenteMm: 2.5,
    trasmissioneSpessoreZero: 0.7,
    r2: 0.99,
    misure: { riferimentoLux: 500, gradini: [{ spessoreMm: 0.4, lux: 300 }] },
    altezzaStratoMm: 0.2,
    calibratoIl: '2026-11-03',
    origine: 'misura_utente',
  };

  it('lo schema accetta un materiale valido e rifiuta id senza prefisso', () => {
    expect(materialePersonaleSchema.safeParse(materiale).success).toBe(true);
    expect(materialePersonaleSchema.safeParse({ ...materiale, id: 'ab12' }).success).toBe(false);
  });

  it('i materiali salvati senza R∞ (prima della revisione R4) valgono come non diffondenti', () => {
    const vecchio: Record<string, unknown> = { ...materiale };
    delete vecchio.riflettanzaInfinita;
    expect(materialePersonaleSchema.parse(vecchio).riflettanzaInfinita).toEqual(NESSUNA);
  });

  it('i progetti salvati prima restano validi (elenco vuoto predefinito)', () => {
    const p = creaProgettoPredefinito('Prova');
    const vecchio: Record<string, unknown> = { ...p.materiale };
    delete vecchio.personalizzati;
    const letto = progettoSchema.parse({ ...p, materiale: vecchio });
    expect(letto.materiale.personalizzati).toEqual([]);
  });
});

describe('controllo termico', () => {
  it('bilancio di una sfera chiusa: tutta la potenza esce dalla faccia esterna, h·ΔT·4πr² = P', () => {
    const { flussoWm2, temperaturaC } = temperaturaParete(10, 100, false);
    expect(flussoWm2).toBeCloseTo(10 / (4 * Math.PI * 0.01), 8);
    const dT = temperaturaC - TEMPERATURA_AMBIENTE_C;
    expect(CONVEZIONE_NATURALE_W_M2K.chiuso * dT * 4 * Math.PI * 0.1 ** 2).toBeCloseTo(10, 8);
    // Con l'aerazione l'aria passa anche dentro: due facce, 2h·ΔT·4πr² = P.
    const aerato = temperaturaParete(10, 100, true).temperaturaC - TEMPERATURA_AMBIENTE_C;
    expect(2 * CONVEZIONE_NATURALE_W_M2K.aerato * aerato * 4 * Math.PI * 0.1 ** 2).toBeCloseTo(
      10,
      8,
    );
    expect(temperaturaParete(10, 100, true).temperaturaC).toBeLessThan(temperaturaC);
    expect(temperaturaParete(10, 50, false).temperaturaC).toBeGreaterThan(temperaturaC);
    expect(() => temperaturaParete(10, 0, false)).toThrow(RangeError);
  });

  const base = {
    tecnologia: 'led' as const,
    distanzaMm: 60,
    aerazione: true,
    tgC: 60,
    maxTempLampadinaC: null,
  };

  it('LED di poca potenza in PLA: ok', () => {
    expect(controlloTermico({ ...base, potenzaW: 8 }).livello).toBe('ok');
  });

  it('incandescenza da 60 W in PLA: problema, con il motivo della tecnologia', () => {
    const e = controlloTermico({ ...base, potenzaW: 60, tecnologia: 'incandescent' });
    expect(e.livello).toBe('problema');
    expect(e.motivi).toEqual(['parete_sopra_tg', 'tecnologia_calda']);
  });

  it('alogena anche se la parete resta fredda: almeno attenzione', () => {
    const e = controlloTermico({ ...base, potenzaW: 1, tecnologia: 'halogen' });
    expect(e.livello).toBe('attenzione');
  });

  it('parete vicina alla Tg, lampadina più calda della Tg, Tg sconosciuta', () => {
    const vicina = controlloTermico({ ...base, potenzaW: 30, distanzaMm: 60, aerazione: true });
    expect(vicina.temperaturaPareteC).toBeGreaterThan(50);
    expect(vicina.temperaturaPareteC).toBeLessThan(60);
    expect(vicina.livello).toBe('attenzione');
    expect(controlloTermico({ ...base, potenzaW: 5, maxTempLampadinaC: 90 }).motivi).toEqual([
      'lampadina_sopra_tg',
    ]);
    expect(controlloTermico({ ...base, potenzaW: 5, tgC: null }).livello).toBe('sconosciuto');
  });

  it('senza Tg dichiarata usa la mediana del tipo; nessuna per i tipi senza dati', () => {
    const prusa = FILAMENTI.find((f) => f.brand === 'Prusament' && f.type === 'PLA') as Filamento;
    const tg = tgPerControllo(prusa);
    expect(tg?.stimata).toBe(true);
    expect(tg?.tgC).toBeGreaterThanOrEqual(54);
    expect(tgPerControllo({ type: 'PC', tgC: null })).toBeNull();
  });

  it('dal progetto: serve una lampadina e un materiale; distanza = raggio + distanza minima', () => {
    const p = creaProgettoPredefinito('Prova');
    p.lampadina.bulbId = null;
    p.materiale.filamentId = null;
    expect(datiTermici(p)).toEqual({ ok: false, manca: 'lampadina' });
    const lampadina = LAMPADINE.find((l) => l.sizeMm !== null) ?? LAMPADINE[0];
    if (!lampadina) throw new Error('database vuoto');
    const conLampadina = { ...p, lampadina: { ...p.lampadina, bulbId: lampadina.id } };
    expect(datiTermici(conLampadina)).toEqual({ ok: false, manca: 'materiale' });
    const completo = {
      ...conLampadina,
      materiale: { ...p.materiale, filamentId: 'bambu-pla-basic-red' },
    };
    const d = datiTermici(completo);
    if (!d.ok) throw new Error(d.manca);
    expect(d.distanzaMm).toBe((lampadina.sizeMm?.d ?? 0) / 2 + p.paralume.attacco.distanzaMinimaMm);
    expect(d.tgC).toBe(60);
    expect(d.tgStimata).toBe(false);
  });
});
