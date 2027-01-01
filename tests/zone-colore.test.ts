import { beforeEach, describe, expect, it } from 'vitest';
import { sceltaSistema, sistemaPerId, SISTEMA_MANUALE } from '../src/data/multimateriale.ts';
import { pareteFisica } from '../src/geometry/pareteFisica.ts';
import type { Griglia } from '../src/geometry/superficie.ts';
import {
  COLORE_PARALUME_PREDEFINITO,
  coloreParalume,
  fasceParalume,
  pixelFasce,
  uvAltezza,
} from '../src/render/coloreParalume.ts';
import { calcolaRisultati, frazioneAreaSotto, indiceZona } from '../src/steps/risultatiProgetto.ts';
import { avvisiZone, confiniASbalzo, confiniConCambio } from '../src/steps/zoneColore.ts';
import {
  aggiungiFascia,
  attivaZone,
  conConfineSpostato,
  conFasciaAggiunta,
  conFasciaDivisa,
  conFilamentoFascia,
  dividiFascia,
  eliminaFascia,
  FASCIA_MINIMA,
  impostaFilamentoFascia,
  impostaSistemaMultimateriale,
  normalizzaZone,
  senzaFascia,
  spostaConfine,
  zoneIniziali,
  type Zona,
} from '../src/store/azioniMateriale.ts';
import type { DatiParalume } from '../src/store/esitoGeometria.ts';
import { creaProgettoPredefinito } from '../src/store/predefiniti.ts';
import { useApp } from '../src/store/progetto.ts';
import type { Progetto } from '../src/store/schema.ts';

/** Zone colore (compito 7.1b): azioni, avvisi, colore dell'anteprima, grammi per filamento. */

const PLA_BIANCO = 'bambu-pla-basic-jade-white'; // #FFFFFF, 1,24 g/cm³, Tg 60 °C
const PLA_BEIGE = 'bambu-pla-basic-beige'; // #F7E6DE, 1,24 g/cm³
const PETG_ROSSO = 'bambu-petg-basic-red'; // #D6001C, 1,25 g/cm³, Tg 69 °C

/** Le fasce rispettano l'invariante: contigue, ordinate, da 0 a 1, nessuna troppo bassa. */
function controllaInvariante(zone: readonly Zona[]) {
  if (zone.length === 0) return;
  expect(zone.length).toBeGreaterThanOrEqual(2);
  expect(zone[0]?.da).toBe(0);
  expect(zone[zone.length - 1]?.a).toBe(1);
  zone.forEach((z, k) => {
    expect(z.a - z.da).toBeGreaterThanOrEqual(FASCIA_MINIMA - 1e-9);
    if (k > 0) expect(z.da).toBe(zone[k - 1]?.a);
  });
  expect(new Set(zone.map((z) => z.id)).size).toBe(zone.length);
}

const zona = (id: string, da: number, a: number, filamentId = PLA_BIANCO): Zona => ({
  id,
  filamentId,
  da,
  a,
});

describe('funzioni pure delle fasce', () => {
  it('normalizza: ordina, chiude i buchi, allarga le fasce troppo basse', () => {
    const z = normalizzaZone([zona('c', 0.7, 0.9), zona('a', 0.1, 0.3), zona('b', 0.31, 0.32)]);
    controllaInvariante(z);
    expect(z.map((x) => x.id)).toEqual(['a', 'b', 'c']);
    expect(normalizzaZone([zona('a', 0, 1)])).toEqual([]);
  });

  it('due fasce iniziali a metà, con il filamento principale', () => {
    const z = zoneIniziali(PLA_BIANCO);
    controllaInvariante(z);
    expect(z.map((x) => [x.da, x.a, x.filamentId])).toEqual([
      [0, 0.5, PLA_BIANCO],
      [0.5, 1, PLA_BIANCO],
    ]);
  });

  it('dividi, aggiungi, sposta, elimina: sempre contigue e ordinate', () => {
    let z = zoneIniziali(PLA_BIANCO);
    z = conFasciaDivisa(z, z[0]?.id ?? '');
    controllaInvariante(z);
    expect(z.map((x) => x.a)).toEqual([0.25, 0.5, 1]);
    z = conFasciaAggiunta(z, PETG_ROSSO);
    controllaInvariante(z);
    expect(z[z.length - 1]).toMatchObject({ da: 0.75, a: 1, filamentId: PETG_ROSSO });
    z = conConfineSpostato(z, 1, 0.6);
    controllaInvariante(z);
    expect(z[1]?.a).toBe(0.6);
    // Oltre i vicini: si ferma a FASCIA_MINIMA dalla fine della fascia sopra.
    z = conConfineSpostato(z, 1, 2);
    controllaInvariante(z);
    expect(z[2]?.a).toBeCloseTo((z[2]?.da ?? 0) + FASCIA_MINIMA, 9);
    z = conConfineSpostato(z, 0, -5);
    controllaInvariante(z);
    expect(z[0]?.a).toBe(FASCIA_MINIMA);
    // Eliminata la prima, la seconda scende fino a 0; eliminata una in mezzo, quella sotto sale.
    const senzaPrima = senzaFascia(z, z[0]?.id ?? '');
    controllaInvariante(senzaPrima);
    const senzaMezzo = senzaFascia(z, z[1]?.id ?? '');
    controllaInvariante(senzaMezzo);
    expect(senzaMezzo[0]?.a).toBe(z[1]?.a);
    expect(senzaFascia(zoneIniziali(PLA_BIANCO), 'nessuna')).toHaveLength(2);
  });

  it('una fascia troppo bassa non si divide', () => {
    const z = conConfineSpostato(zoneIniziali(PLA_BIANCO), 0, 0);
    expect(z[0]?.a).toBe(FASCIA_MINIMA);
    expect(conFasciaDivisa(z, z[0]?.id ?? '')).toEqual(z);
  });

  it('cambia il filamento di una fascia sola', () => {
    const z = zoneIniziali(PLA_BIANCO);
    const nuove = conFilamentoFascia(z, z[1]?.id ?? '', PETG_ROSSO);
    expect(nuove.map((x) => x.filamentId)).toEqual([PLA_BIANCO, PETG_ROSSO]);
  });

  it('la quota 1 (cima) appartiene all’ultima fascia', () => {
    const z = zoneIniziali(PLA_BIANCO);
    expect(indiceZona(z, 0)).toBe(0);
    expect(indiceZona(z, 0.5)).toBe(1);
    expect(indiceZona(z, 1)).toBe(1);
    expect(indiceZona([], 0.5)).toBe(-1);
  });
});

describe('azioni sullo store', () => {
  beforeEach(() => {
    useApp.getState().nuovoProgetto();
  });
  const materiale = () => useApp.getState().progetto.materiale;

  it('senza filamento principale le fasce non si attivano', () => {
    useApp.getState().aggiornaSezione('materiale', { filamentId: null });
    attivaZone(true);
    expect(materiale().zone).toEqual([]);
  });

  it('attiva, modifica e toglie le fasce', () => {
    useApp.getState().aggiornaSezione('materiale', { filamentId: PLA_BIANCO });
    attivaZone(true);
    controllaInvariante(materiale().zone);
    aggiungiFascia(PETG_ROSSO);
    dividiFascia(materiale().zone[0]?.id ?? '');
    spostaConfine(0, 0.1);
    impostaFilamentoFascia(materiale().zone[1]?.id ?? '', PLA_BEIGE);
    controllaInvariante(materiale().zone);
    expect(materiale().zone.map((z) => z.filamentId)).toEqual([
      PLA_BIANCO,
      PLA_BEIGE,
      PLA_BIANCO,
      PETG_ROSSO,
    ]);
    attivaZone(false);
    expect(materiale().zone).toEqual([]);
    expect(materiale().filamentId).toBe(PLA_BIANCO);
  });

  it('eliminando fino a una fascia, il suo filamento diventa il principale', () => {
    useApp.getState().aggiornaSezione('materiale', { filamentId: PLA_BIANCO });
    attivaZone(true);
    impostaFilamentoFascia(materiale().zone[1]?.id ?? '', PETG_ROSSO);
    eliminaFascia(materiale().zone[0]?.id ?? '');
    expect(materiale().zone).toEqual([]);
    expect(materiale().filamentId).toBe(PETG_ROSSO);
  });

  it('il sistema scelto porta lo slicer della sua famiglia; uno incompatibile è ignorato', () => {
    impostaSistemaMultimateriale(SISTEMA_MANUALE);
    expect(useApp.getState().progetto.export).toMatchObject({
      sistemaMultimateriale: SISTEMA_MANUALE,
      slicer: 'bambu_orca',
    });
    impostaSistemaMultimateriale('prusa-mmu3');
    expect(useApp.getState().progetto.export.sistemaMultimateriale).toBe(SISTEMA_MANUALE);
    expect(sceltaSistema('bambu-a1', 'prusa-mmu3')).toBeUndefined();
  });
});

// ── Avvisi ──────────────────────────────────────────────────────────────────

/** Parete di rivoluzione con i raggi dati, anelli equidistanti da 0 ad altezza. */
function rivoluzione(raggi: number[], altezza: number, segmenti = 48): Griglia {
  const punti = [];
  for (let i = 0; i < raggi.length; i++) {
    for (let j = 0; j < segmenti; j++) {
      const a = (2 * Math.PI * j) / segmenti;
      const r = raggi[i] ?? 0;
      punti.push({ x: r * Math.cos(a), y: r * Math.sin(a), z: (altezza * i) / (raggi.length - 1) });
    }
  }
  return { anelli: raggi.length, segmenti, punti };
}

// Cilindro di raggio 80 alto 200 (anelli ogni 20 mm), con un gradino a sbalzo tra 100 e 120 mm:
// il raggio passa da 40 a 80 in 20 mm (63° dalla verticale).
const GRADINO = pareteFisica(rivoluzione([40, 40, 40, 40, 40, 40, 80, 80, 80, 80, 80], 200), 1.6);
const CILINDRO = pareteFisica(
  rivoluzione(
    Array.from({ length: 11 }, () => 80),
    200,
  ),
  1.6,
);

function materialeConZone(
  zone: Zona[],
  modifica: Partial<Progetto['materiale']> = {},
): Progetto['materiale'] {
  const p = creaProgettoPredefinito('Prova');
  return { ...p.materiale, filamentId: PLA_BIANCO, zone, ...modifica };
}

describe('avvisi delle fasce', () => {
  it('nessun avviso con un colore solo o con fasce dello stesso tipo su un cilindro', () => {
    const ams = sistemaPerId('bambu-ams-lite');
    expect(
      avvisiZone({ materiale: materialeConZone([]), sistema: ams, altezzaMm: 200, parete: null }),
    ).toEqual([]);
    const z = [zona('a', 0, 0.5), zona('b', 0.5, 1, PLA_BEIGE)];
    expect(
      avvisiZone({
        materiale: materialeConZone(z),
        sistema: ams,
        altezzaMm: 200,
        parete: CILINDRO,
      }),
    ).toEqual([]);
  });

  it('più filamenti diversi degli slot del sistema', () => {
    const ams = sistemaPerId('bambu-ams-lite'); // 4 filamenti
    const ids = [
      PLA_BIANCO,
      PLA_BEIGE,
      'bambu-pla-basic-red',
      'bambu-pla-basic-black',
      'bambu-pla-basic-blue',
    ];
    const z = normalizzaZone(ids.map((id, k) => zona(`z${k}`, k / 5, (k + 1) / 5, id)));
    const avvisi = avvisiZone({
      materiale: materialeConZone(z),
      sistema: ams,
      altezzaMm: 200,
      parete: null,
    });
    expect(avvisi).toContainEqual({ tipo: 'troppi_filamenti', filamenti: 5, massimo: 4 });
  });

  it('cambio manuale: una pausa per ogni cambio di filamento, alle quote in mm', () => {
    const manuale = sistemaPerId(SISTEMA_MANUALE);
    // Il confine a 0,25 non cambia filamento: niente pausa.
    const z = [
      zona('a', 0, 0.25),
      zona('b', 0.25, 0.5),
      zona('c', 0.5, 0.75, PLA_BEIGE),
      zona('d', 0.75, 1),
    ];
    expect(confiniConCambio(z)).toEqual([0.5, 0.75]);
    const avvisi = avvisiZone({
      materiale: materialeConZone(z),
      sistema: manuale,
      altezzaMm: 220,
      parete: null,
    });
    expect(avvisi).toEqual([{ tipo: 'pause', quoteMm: [110, 165] }]);
  });

  it('tipi diversi nella stessa stampa, con la Tg del database', () => {
    const z = [zona('a', 0, 0.5), zona('b', 0.5, 1, PETG_ROSSO)];
    const avvisi = avvisiZone({
      materiale: materialeConZone(z),
      sistema: sistemaPerId('bambu-ams-lite'),
      altezzaMm: 200,
      parete: null,
    });
    const tipi = avvisi.find((a) => a.tipo === 'tipi_diversi');
    expect(tipi?.tipo === 'tipi_diversi' && tipi.filamenti.map((f) => [f.type, f.tgC])).toEqual([
      ['PLA', 60],
      ['PETG', 69],
    ]);
  });

  it('confine in un punto a sbalzo', () => {
    expect(confiniASbalzo(GRADINO, [0.25, 0.55, 0.85], 0.2)).toEqual([0.55]);
    expect(confiniASbalzo(CILINDRO, [0.25, 0.55, 0.85], 0.2)).toEqual([]);
    const z = [zona('a', 0, 0.55), zona('b', 0.55, 1, PLA_BEIGE)];
    const avvisi = avvisiZone({
      materiale: materialeConZone(z),
      sistema: sistemaPerId('bambu-ams-lite'),
      altezzaMm: 200,
      parete: GRADINO,
    });
    expect(avvisi).toEqual([{ tipo: 'confine_a_sbalzo', quoteMm: [110] }]);
  });
});

// ── Colore dell'anteprima ──────────────────────────────────────────────────

describe('colore per zona nell’anteprima', () => {
  it('senza zone: una fascia del filamento principale, o il colore predefinito', () => {
    expect(fasceParalume(materialeConZone([]))).toEqual([{ da: 0, a: 1, hex: '#FFFFFF' }]);
    expect(fasceParalume(materialeConZone([], { filamentId: null }))).toEqual([
      { da: 0, a: 1, hex: COLORE_PARALUME_PREDEFINITO },
    ]);
  });

  it('una fascia per zona, con il colore del suo filamento', () => {
    const m = materialeConZone([zona('a', 0, 0.25), zona('b', 0.25, 1, PETG_ROSSO)]);
    expect(fasceParalume(m)).toEqual([
      { da: 0, a: 0.25, hex: '#FFFFFF' },
      { da: 0.25, a: 1, hex: '#D6001C' },
    ]);
    // Media pesata sull'altezza per i riflessi: 0,25 × 255 + 0,75 × 214 = 224,25 → E0…
    expect(coloreParalume(m)).toBe('#E04055');
  });

  it('texture a fasce: riga 0 in basso, il colore cambia al confine', () => {
    const m = materialeConZone([zona('a', 0, 0.25), zona('b', 0.25, 1, PETG_ROSSO)]);
    const pixel = pixelFasce(fasceParalume(m), 8);
    const riga = (r: number) => Array.from(pixel.slice(r * 4, r * 4 + 4));
    expect(riga(0)).toEqual([255, 255, 255, 255]);
    expect(riga(1)).toEqual([255, 255, 255, 255]);
    expect(riga(2)).toEqual([0xd6, 0x00, 0x1c, 255]);
    expect(riga(7)).toEqual([0xd6, 0x00, 0x1c, 255]);
  });

  it('uv: v è la quota relativa del vertice', () => {
    const uv = uvAltezza([0, 1, 0, 5, 3, 0, 0, 2, 7]);
    expect(Array.from(uv)).toEqual([0, 0, 0, 1, 0, 0.5]);
  });
});

// ── Grammi per filamento ───────────────────────────────────────────────────

describe('grammi e costo per filamento', () => {
  const dati: DatiParalume = { volumeMm3: 50_000, pareteFisica: CILINDRO };
  const progetto = (zone: Zona[], prezzo: number | null = 20): Progetto => {
    const p = creaProgettoPredefinito('Prova');
    return {
      ...p,
      materiale: { ...p.materiale, filamentId: PLA_BIANCO, zone },
      simulazione: {
        ...p.simulazione,
        costi: { ...p.simulazione.costi, prezzoFilamentoEuroKg: prezzo },
      },
    };
  };

  it('frazione dell’area di un triangolo sotto una quota', () => {
    expect(frazioneAreaSotto(0, 0, 10, 5)).toBeCloseTo(0.75, 12);
    expect(frazioneAreaSotto(0, 10, 10, 5)).toBeCloseTo(0.25, 12);
    expect(frazioneAreaSotto(10, 0, 4, 4)).toBeCloseTo(0.4, 12);
    expect(frazioneAreaSotto(3, 3, 3, 3)).toBe(0);
    expect(frazioneAreaSotto(3, 3, 3, 3.1)).toBe(1);
  });

  it('un triangolo alto quanto il paralume si divide al confine', () => {
    // Cilindro con due anelli soli: ogni triangolo va dal fondo alla cima.
    const due = pareteFisica(rivoluzione([80, 80], 200), 1.6);
    const z = [zona('a', 0, 0.28), zona('b', 0.28, 1, PETG_ROSSO)];
    const f = calcolaRisultati(progetto(z), { volumeMm3: 50_000, pareteFisica: due }, null)
      .filamento?.perFilamento;
    expect(((f?.[0]?.grammi ?? 0) * 1000) / 1.24 / 50_000).toBeCloseTo(0.28, 6);
  });

  it('con un filamento solo non c’è il dettaglio', () => {
    expect(calcolaRisultati(progetto([]), dati, null).filamento?.perFilamento).toBeNull();
  });

  it('il volume si divide come l’altezza su un cilindro; la somma è il paralume', () => {
    const z = [zona('a', 0, 0.3), zona('b', 0.3, 0.6, PETG_ROSSO), zona('c', 0.6, 1)];
    const f = calcolaRisultati(progetto(z), dati, null).filamento;
    const [bianco, rosso] = f?.perFilamento ?? [];
    expect(bianco?.filamentId).toBe(PLA_BIANCO);
    expect(rosso?.filamentId).toBe(PETG_ROSSO);
    // L'area dei triangoli si divide esattamente ai confini: la fascia rossa è il 30%.
    const volumeRosso = ((rosso?.grammi ?? 0) * 1000) / 1.25;
    const volumeBianco = ((bianco?.grammi ?? 0) * 1000) / 1.24;
    expect(volumeRosso + volumeBianco).toBeCloseTo(50_000, 6);
    expect(volumeRosso / 50_000).toBeCloseTo(0.3, 6);
    expect(f?.grammiParalume).toBeCloseTo((bianco?.grammi ?? 0) + (rosso?.grammi ?? 0), 9);
    expect(rosso?.costoEuro).toBeCloseTo(((rosso?.grammi ?? 0) / 1000) * 20, 9);
  });

  it('senza prezzo niente costo; senza densità niente grammi per quel filamento', () => {
    const z = [zona('a', 0, 0.5), zona('b', 0.5, 1, 'prusament-pla-premium-mystic-green')];
    const f = calcolaRisultati(progetto(z, null), dati, null).filamento;
    expect(f?.perFilamento?.[0]?.costoEuro).toBeNull();
    expect(f?.perFilamento?.[1]?.grammi).toBeNull();
    expect(f?.grammiParalume).toBeNull();
  });
});
