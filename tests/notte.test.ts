import { Vector3 } from 'three';
import { beforeEach, describe, expect, it } from 'vitest';
import { distribuzioneIsotropa } from '../src/physics/distribuzione.ts';
import {
  calcolaIlluminamento,
  mappaDaDistribuzione,
  PARETI_STANZA,
  type GrigliaLux,
} from '../src/physics/illuminamento.ts';
import { riepilogoIlluminamento, statisticheLux } from '../src/physics/riepilogoLux.ts';
import { N_BANDE } from '../src/physics/spettro.ts';
import {
  LASTRE_VETRO,
  riflessioneVetro,
  riflettanzaDiffusaLastre,
  riflettanzaFaccia,
  riflettanzaLastre,
} from '../src/physics/vetro.ts';
import {
  apertureIlluminamento,
  ingombriLampada,
  ingressoIlluminamento,
} from '../src/render/ingressoStanza.ts';
import {
  angoliGriglia,
  inquadraturaDaFuori,
  matriceSpecchio,
  pianiRitaglio,
  vetriRiflettenti,
} from '../src/render/notte.ts';
import { fasciaLux, immagineHeatmap, SCALA_LUX, SOGLIE_LUX } from '../src/render/scalaLux.ts';
import { creaApertura, type Apertura, type Stanza } from '../src/render/stanza.ts';
import {
  aperturaPerVistaDaFuori,
  impostaAltezzaPianoLavoro,
  impostaHeatmap,
  impostaVistaDaFuori,
  limitiPianoLavoro,
} from '../src/store/azioniSimulazione.ts';
import { creaProgettoPredefinito } from '../src/store/predefiniti.ts';
import { useApp } from '../src/store/progetto.ts';

const misure = { larghezzaM: 4, profonditaM: 3, altezzaM: 2.5 };

function griglia(lux: number[], nU: number, nV: number, maschera?: number[]): GrigliaLux {
  return {
    nU,
    nV,
    lunghezzaUM: nU,
    lunghezzaVM: nV,
    lux: Float32Array.from(lux),
    luxDiretti: Float32Array.from(lux),
    luxGiorno: null,
    fattoreLuceDiurna: null,
    escluso: maschera ? Uint8Array.from(maschera) : null,
  };
}

function apertura(parziale: Partial<Apertura>): Apertura {
  return { ...creaApertura('finestra', 'frontale', misure), ...parziale };
}

describe('vetri (Fresnel)', () => {
  it('una faccia a incidenza normale riflette ((n − 1)/(n + 1))², circa 4%', () => {
    expect(riflettanzaFaccia(1.5)).toBeCloseTo(0.04, 10);
    expect(riflettanzaFaccia()).toBeCloseTo(((1.523 - 1) / 2.523) ** 2, 10);
    expect(riflettanzaFaccia()).toBeGreaterThan(0.04);
    expect(riflettanzaFaccia()).toBeLessThan(0.045);
  });

  it('n = 1 non riflette; a incidenza radente riflette tutto', () => {
    expect(riflettanzaFaccia(1)).toBe(0);
    expect(riflettanzaLastre(2, 1)).toBe(0);
    expect(riflettanzaFaccia(1.5, 0)).toBe(1);
  });

  it('pila di lastre: formula di Stokes m·r / (1 + (m − 1)·r)', () => {
    const r = riflettanzaFaccia();
    for (const lastre of [1, 2, 3]) {
      const m = 2 * lastre;
      expect(riflettanzaLastre(lastre)).toBeCloseTo((m * r) / (1 + (m - 1) * r), 12);
    }
    expect(riflettanzaLastre(0)).toBe(0);
  });

  it('più lastre riflettono di più; la luce diffusa più di quella di fronte', () => {
    const n = (v: keyof typeof LASTRE_VETRO) => riflessioneVetro(v);
    expect(n('nessuno')).toEqual({ normale: 0, diffusa: 0 });
    expect(n('singolo').normale).toBeLessThan(n('doppio').normale);
    expect(n('doppio').normale).toBeLessThan(n('triplo').normale);
    for (const v of ['singolo', 'doppio', 'triplo'] as const) {
      expect(n(v).diffusa).toBeGreaterThan(n(v).normale);
      expect(n(v).diffusa).toBeLessThan(1);
    }
  });

  it('luce diffusa su una faccia con n = 1,5: circa 9,2% (valore noto della media di Fresnel)', () => {
    // Una faccia sola = mezza lastra: con m = 1 la formula di Stokes è r stessa.
    // Media emisferica di Fresnel per n = 1,5: 0,0918 (integrale calcolato a parte, 10⁶ punti).
    let somma = 0;
    const N = 100000;
    for (let i = 0; i < N; i++) somma += riflettanzaFaccia(1.5, Math.sqrt(1 - (i + 0.5) / N));
    expect(somma / N).toBeCloseTo(0.0918, 3);
    expect(riflettanzaDiffusaLastre(1, 1.5)).toBeGreaterThan(somma / N);
  });

  it('rifiuta valori non validi', () => {
    expect(() => riflettanzaLastre(-1)).toThrow(RangeError);
    expect(() => riflettanzaLastre(1.5)).toThrow(RangeError);
    expect(() => riflettanzaFaccia(0.5)).toThrow(RangeError);
  });
});

describe('riepilogo dei lux', () => {
  it('media pesata, minimo, massimo e uniformità di una griglia', () => {
    const s = statisticheLux([griglia([10, 20, 30, 40], 2, 2)]);
    expect(s).toEqual({ medioLux: 25, minimoLux: 10, massimoLux: 40, uniformita: 0.4, punti: 4 });
  });

  it('i punti sulle aperture non contano', () => {
    const s = statisticheLux([griglia([10, 1000, 30, 40], 2, 2, [0, 1, 0, 0])]);
    expect(s?.massimoLux).toBe(40);
    expect(s?.punti).toBe(3);
    expect(s?.medioLux).toBeCloseTo(80 / 3, 5);
  });

  it('più griglie: ogni punto pesa la sua area', () => {
    // Prima griglia: una cella di 1 m² a 10 lx; seconda: una cella di 3 m² a 50 lx.
    const piccola = griglia([10], 1, 1);
    const grande = { ...griglia([50], 1, 1), lunghezzaUM: 3 };
    expect(statisticheLux([piccola, grande])?.medioLux).toBeCloseTo(40, 10);
  });

  it('stanza al buio: uniformità null; nessun punto: null', () => {
    expect(statisticheLux([griglia([0, 0], 2, 1)])?.uniformita).toBeNull();
    expect(statisticheLux([griglia([5], 1, 1, [1])])).toBeNull();
    expect(statisticheLux([])).toBeNull();
  });

  it('riepilogo di un calcolo vero: lumen persi da finestre e porte', () => {
    const finestra = apertura({ id: 'f', parete: 'frontale', vetro: 'nessuno' });
    const porta = { ...creaApertura('porta', 'sinistra', misure), id: 'p', aperta: true };
    const stanza = {
      ...creaProgettoPredefinito('Prova').stanza,
      ...misure,
      aperture: [finestra, porta],
    } as Stanza;
    const r = calcolaIlluminamento(
      ingressoIlluminamento(stanza, 0.75, {
        centroM: [2, 1.5, 1.5],
        flussoLm: 800,
        mappa: mappaDaDistribuzione(distribuzioneIsotropa, 4),
        quoteBande: new Array<number>(N_BANDE).fill(1 / N_BANDE),
      }),
    );
    const s = riepilogoIlluminamento(r, { f: 'finestra', p: 'porta' });
    expect(s.lumenPersiFinestre).toBeGreaterThan(0);
    expect(s.lumenPersiPorte).toBeGreaterThan(0);
    expect(s.lumenPersiFinestre + s.lumenPersiPorte).toBeCloseTo(r.bilancio.uscitiLm, 6);
    expect(s.emessiLm).toBeCloseTo(800, 3);
    expect(s.aperture.map((a) => a.tipo)).toEqual(['finestra', 'porta']);
    expect(s.aperture[0]?.quota).toBeCloseTo((s.aperture[0]?.lumenPersi ?? 0) / 800, 6);
    for (const k of ['pavimento', 'pianoLavoro', 'pareti'] as const) {
      const v = s[k];
      expect(v).not.toBeNull();
      if (!v) continue;
      expect(v.minimoLux).toBeLessThanOrEqual(v.medioLux);
      expect(v.medioLux).toBeLessThanOrEqual(v.massimoLux);
    }
    for (const p of PARETI_STANZA) expect(s.perParete[p]).not.toBeNull();
  });
});

describe('scala a falsi colori', () => {
  it('9 fasce contigue, dalla prima (0) all’ultima (aperta)', () => {
    expect(SCALA_LUX).toHaveLength(SOGLIE_LUX.length + 1);
    expect(SCALA_LUX[0]?.da).toBe(0);
    expect(SCALA_LUX.at(-1)?.a).toBeNull();
    for (let i = 1; i < SCALA_LUX.length; i++) expect(SCALA_LUX[i]?.da).toBe(SCALA_LUX[i - 1]?.a);
  });

  it('viridis: estremi #440154 e #fde725, luminosità sempre crescente', () => {
    expect(SCALA_LUX[0]?.colore).toBe('#440154');
    expect(SCALA_LUX.at(-1)?.colore).toBe('#fde725');
    const lin = (c: number) => {
      const x = c / 255;
      return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4;
    };
    const luminanza = SCALA_LUX.map(
      ({ rgb: [r, g, b] }) => 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b),
    );
    for (let i = 1; i < luminanza.length; i++)
      expect(luminanza[i]).toBeGreaterThan(luminanza[i - 1] ?? 0);
  });

  it('fascia di un valore: limiti compresi in basso', () => {
    expect(fasciaLux(-1)).toBe(0);
    expect(fasciaLux(1.99)).toBe(0);
    expect(fasciaLux(2)).toBe(1);
    expect(fasciaLux(499)).toBe(7);
    expect(fasciaLux(500)).toBe(8);
    expect(fasciaLux(1e6)).toBe(8);
  });

  it('immagine: k pixel per cella, punti sulle aperture trasparenti, colori della scala', () => {
    const img = immagineHeatmap(griglia([1, 1000], 2, 1, [0, 1]), 2);
    expect([img.larghezza, img.altezza]).toEqual([4, 2]);
    // Primo pixel (cella buia): primo colore, opaco.
    expect([...img.dati.slice(0, 4)]).toEqual([...(SCALA_LUX[0]?.rgb ?? []), 255]);
    // Ultimo pixel della prima riga: cella sull'apertura, trasparente.
    expect(img.dati[3 * 4 + 3]).toBe(0);
    expect(() => immagineHeatmap(griglia([1], 1, 1), 0)).toThrow(RangeError);
  });
});

describe('ingresso del calcolo dal progetto', () => {
  it('aperture in coordinate assolute (parete vista dall’interno → x o y)', () => {
    // Frontale: origine nell'angolo destro (x = 4), verso −x.
    const [f] = apertureIlluminamento(
      [apertura({ parete: 'frontale', posizioneM: 0.5, larghezzaM: 1, vetro: 'nessuno' })],
      misure,
    );
    expect([f?.u0M, f?.u1M]).toEqual([2.5, 3.5]);
    // Sinistra: origine in y = 0, verso +y. Destra: origine in y = 3, verso −y.
    const [s, d] = apertureIlluminamento(
      [
        apertura({ id: 's', parete: 'sinistra', posizioneM: 0.5, larghezzaM: 1 }),
        apertura({ id: 'd', parete: 'destra', posizioneM: 0.5, larghezzaM: 1 }),
      ],
      misure,
    );
    expect([s?.u0M, s?.u1M]).toEqual([0.5, 1.5]);
    expect([d?.u0M, d?.u1M]).toEqual([1.5, 2.5]);
  });

  it('porte chiuse escluse, porte aperte senza riflessione, vetri con quella diffusa', () => {
    const porta = creaApertura('porta', 'posteriore', misure);
    const lista = apertureIlluminamento(
      [
        { ...porta, id: 'chiusa', aperta: false },
        { ...porta, id: 'aperta', aperta: true, vetro: 'doppio' },
        apertura({ id: 'vetro', vetro: 'doppio' }),
      ],
      misure,
    );
    expect(lista.map((a) => a.id)).toEqual(['aperta', 'vetro']);
    expect(lista[0]?.riflettanza).toBe(0);
    expect(lista[1]?.riflettanza).toBeCloseTo(riflessioneVetro('doppio').diffusa, 12);
  });

  it('lampadina e piano di lavoro tenuti dentro la stanza', () => {
    const stanza = { ...creaProgettoPredefinito('Prova').stanza, ...misure } as Stanza;
    const i = ingressoIlluminamento(stanza, 9, {
      centroM: [5, -1, 3],
      flussoLm: 100,
      mappa: mappaDaDistribuzione(distribuzioneIsotropa, 2),
      quoteBande: new Array<number>(N_BANDE).fill(1 / N_BANDE),
    });
    const [x, y, z] = i.sorgente?.posizioneM ?? [NaN, NaN, NaN];
    expect(x).toBeLessThan(4);
    expect(y).toBeGreaterThan(0);
    expect(z).toBeLessThan(2.5);
    expect(i.altezzaPianoLavoroM).toBeLessThan(2.5);
    expect(() => calcolaIlluminamento(i)).not.toThrow();
  });

  it('ingombri della lampada: base e paralume come cilindri verticali', () => {
    const lampada = creaProgettoPredefinito('Prova').lampada;
    const pos = { xM: 2, yM: 1.5, zM: 0 };
    const misureL = { raggio: 0.08, altezza: 0.22, quota: 0.05, cavo: 0, centroLuce: 0.16 };
    // Da terra: un solo cilindro dal pavimento (zoccolo compreso) alla cima del paralume.
    expect(ingombriLampada({ ...lampada, tipo: 'terra' }, pos, misureL)).toEqual([
      { xM: 2, yM: 1.5, raggioM: 0.08, z0M: 0, z1M: 0.27 },
    ]);
    // Da tavolo su un piano a 0,75 m: base (180 × 20 mm) e paralume sopra.
    const tavolo = ingombriLampada(
      { ...lampada, tipo: 'tavolo', base: { ...lampada.base, diametroMm: 180, altezzaMm: 20 } },
      { ...pos, zM: 0.75 },
      { ...misureL, quota: 0.4 },
    );
    expect(tavolo[0]).toEqual({ xM: 2, yM: 1.5, raggioM: 0.09, z0M: 0.75, z1M: 0.77 });
    expect(tavolo[1]?.z0M).toBeCloseTo(1.15, 12);
    // Sospensione: solo il paralume, lontano dal pavimento.
    const [sosp] = ingombriLampada(
      { ...lampada, tipo: 'sospensione' },
      { ...pos, zM: 2.5 },
      {
        ...misureL,
        quota: -1,
      },
    );
    expect(sosp?.z0M).toBeCloseTo(1.5, 12);
  });

  it('i punti sotto la lampada sono esclusi da statistiche e heatmap', () => {
    const stanza = { ...creaProgettoPredefinito('Prova').stanza, ...misure } as Stanza;
    const sorgente = {
      centroM: [2, 1.5, 0.15] as [number, number, number],
      flussoLm: 800,
      mappa: mappaDaDistribuzione(distribuzioneIsotropa, 8),
      quoteBande: new Array<number>(N_BANDE).fill(1 / N_BANDE),
    };
    const cilindro = { xM: 2, yM: 1.5, raggioM: 0.15, z0M: 0, z1M: 0.3 };
    const ingombri = [cilindro];
    const senza = calcolaIlluminamento(ingressoIlluminamento(stanza, 0.75, sorgente));
    const con = calcolaIlluminamento(ingressoIlluminamento(stanza, 0.75, sorgente, ingombri));
    const g = con.pavimento;
    // Sul pavimento i punti esclusi sono quelli entro 0,15 m dall'asse (passo 0,1 m: 4 punti).
    const esclusi: [number, number][] = [];
    g.escluso?.forEach((e, k) => {
      if (e) esclusi.push([((k % g.nU) + 0.5) / 10, (Math.floor(k / g.nU) + 0.5) / 10]);
    });
    expect(esclusi.length).toBeGreaterThan(0);
    for (const [x, y] of esclusi) expect(Math.hypot(x - 2, y - 1.5)).toBeLessThan(0.15);
    // Il piano di lavoro (sopra la lampada) e le pareti non cambiano maschera.
    expect(con.pianoLavoro.escluso).toBeNull();
    // Il massimo assurdo sotto la lampada sparisce; i valori degli altri punti sono gli stessi.
    const rSenza = statisticheLux([senza.pavimento]);
    const rCon = statisticheLux([con.pavimento]);
    expect(rCon?.punti).toBe((rSenza?.punti ?? 0) - esclusi.length);
    expect(rCon?.massimoLux).toBeLessThan((rSenza?.massimoLux ?? 0) / 2);
    expect(Array.from(con.pavimento.lux)).toEqual(Array.from(senza.pavimento.lux));
    // Nella heatmap i punti esclusi sono trasparenti.
    const img = immagineHeatmap(g, 1);
    const k = g.escluso?.indexOf(1) ?? -1;
    expect(img.dati[k * 4 + 3]).toBe(0);
    // …e il loro valore non colora i pixel accanto: nessun pixel oltre la fascia del massimo vero.
    const fine = immagineHeatmap(g, 4);
    const fasciaMax = fasciaLux(rCon?.massimoLux ?? 0);
    for (let p = 0; p < fine.larghezza * fine.altezza; p++) {
      if (fine.dati[p * 4 + 3] === 0) continue;
      const rgb = [fine.dati[p * 4], fine.dati[p * 4 + 1], fine.dati[p * 4 + 2]].join();
      const fascia = SCALA_LUX.findIndex((f) => f.rgb.join() === rgb);
      expect(fascia).toBeLessThanOrEqual(fasciaMax);
    }
    // Un ingombro non valido è rifiutato.
    expect(() =>
      calcolaIlluminamento(
        ingressoIlluminamento(stanza, 0.75, sorgente, [{ ...cilindro, raggioM: 0 }]),
      ),
    ).toThrow(RangeError);
  });
});

describe('geometria della notte', () => {
  it('rettangoli della heatmap rivolti verso l’interno', () => {
    const interno: Record<string, [number, number, number]> = {
      pavimento: [0, 0, 1],
      pianoLavoro: [0, 0, 1],
      frontale: [0, 1, 0],
      posteriore: [0, -1, 0],
      sinistra: [1, 0, 0],
      destra: [-1, 0, 0],
    };
    for (const [s, n] of Object.entries(interno)) {
      const { angoli } = angoliGriglia(s as keyof typeof interno & 'pavimento', misure, 0.75);
      const [a, b, , d] = angoli.map((p) => new Vector3(...p));
      if (!a || !b || !d) throw new Error('angoli mancanti');
      const normale = b.clone().sub(a).cross(d.clone().sub(a));
      expect(normale.dot(new Vector3(...n)), s).toBeGreaterThan(0);
    }
  });

  it('specchio: un punto e la sua immagine sono simmetrici rispetto al piano', () => {
    const m = matriceSpecchio(new Vector3(0, 0, -1), new Vector3(0, 0, 1));
    const p = new Vector3(0.3, 1.2, 0.5).applyMatrix4(m);
    expect(p.x).toBeCloseTo(0.3);
    expect(p.y).toBeCloseTo(1.2);
    expect(p.z).toBeCloseTo(-2.5);
    expect(m.determinant()).toBeCloseTo(-1);
  });

  it('ritaglio: il riflesso si vede solo attraverso il vetro e solo da dentro', () => {
    // Vetro 1 × 1 nel piano z = 0, stanza dal lato z > 0.
    const angoli: [Vector3, Vector3, Vector3, Vector3] = [
      new Vector3(0, 0, 0),
      new Vector3(1, 0, 0),
      new Vector3(1, 1, 0),
      new Vector3(0, 1, 0),
    ];
    const normale = new Vector3(0, 0, 1);
    const occhio = new Vector3(0.5, 0.5, 2);
    const piani = pianiRitaglio(occhio, angoli, normale);
    if (!piani) throw new Error('piani mancanti');
    const visibile = (p: Vector3) => piani.every((pl) => pl.distanceToPoint(p) >= 0);
    expect(visibile(new Vector3(0.5, 0.5, -1))).toBe(true);
    expect(visibile(new Vector3(3, 0.5, -1))).toBe(false);
    expect(pianiRitaglio(new Vector3(0.5, 0.5, -2), angoli, normale)).toBeNull();
  });

  it('vetri riflettenti: finestre con vetro e porte chiuse con vetro', () => {
    const porta = creaApertura('porta', 'destra', misure);
    const vetri = vetriRiflettenti(
      [
        apertura({ id: 'a', vetro: 'singolo' }),
        apertura({ id: 'b', vetro: 'nessuno' }),
        { ...porta, id: 'c', vetro: 'singolo', aperta: false },
        { ...porta, id: 'd', vetro: 'singolo', aperta: true },
      ],
      misure,
    );
    expect(vetri.map((v) => v.id)).toEqual(['a', 'c']);
    // Finestra frontale: normale verso l'interno (+y della stanza = −z della scena).
    expect(vetri[0]?.normale.z).toBeCloseTo(-1);
  });

  it('vista da fuori: camera fuori dalla parete, davanti al centro dell’apertura', () => {
    const a = apertura({ parete: 'posteriore', posizioneM: 1, larghezzaM: 1 });
    const { camera, bersaglio } = inquadraturaDaFuori(a, misure);
    // Parete posteriore: y = 3 nella stanza → z = −3 nella scena; fuori è z < −3.
    expect(bersaglio[2]).toBeCloseTo(-3);
    expect(camera[2]).toBeLessThan(-3);
    expect(camera[0]).toBeCloseTo(bersaglio[0]);
  });
});

describe('azioni della simulazione', () => {
  beforeEach(() => useApp.getState().nuovoProgetto());

  it('heatmap e piano di lavoro dentro i limiti', () => {
    impostaHeatmap(true);
    expect(useApp.getState().progetto.simulazione.heatmap).toBe(true);
    impostaAltezzaPianoLavoro(99);
    const { max } = limitiPianoLavoro(useApp.getState().progetto.stanza.altezzaM);
    expect(useApp.getState().progetto.simulazione.altezzaPianoLavoroM).toBe(max);
    impostaAltezzaPianoLavoro(-1);
    expect(useApp.getState().progetto.simulazione.altezzaPianoLavoroM).toBe(0);
    expect(limitiPianoLavoro(1).max).toBeCloseTo(0.9);
  });

  it('vista da fuori solo per aperture esistenti', () => {
    impostaVistaDaFuori('inesistente');
    expect(useApp.getState().vistaDaFuori).toBeNull();
    const finestra = creaApertura('finestra', 'frontale', misure);
    useApp.getState().aggiornaSezione('stanza', {
      aperture: [{ ...creaApertura('porta', 'destra', misure), id: 'porta' }, finestra],
    });
    const id = aperturaPerVistaDaFuori(useApp.getState().progetto.stanza.aperture);
    expect(id).toBe(finestra.id);
    impostaVistaDaFuori(id);
    expect(useApp.getState().vistaDaFuori).toBe(finestra.id);
    useApp.getState().nuovoProgetto();
    expect(useApp.getState().vistaDaFuori).toBeNull();
  });
});
