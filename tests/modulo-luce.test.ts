import { describe, expect, it } from 'vitest';
import { FILAMENTI } from '../src/data/filamenti.ts';
import { LAMPADINE } from '../src/data/lampadine.ts';
import type { Lampadina } from '../src/data/schemaLampadina.ts';
import { quotaSorgenteMm, sorgenteModulo } from '../src/geometry/attacco.ts';
import { misureInserto } from '../src/geometry/attaccoModulo.ts';
import { larghezzaPenombraMm } from '../src/physics/gobo.ts';
import { DIAMETRO_TUBETTO_MM } from '../src/data/attacchi.ts';
import {
  distribuzioneLambertiana,
  type Distribuzione,
  type Vec3,
} from '../src/physics/distribuzione.ts';
import { mediaSfera } from '../src/physics/gobo.ts';
import { mappaDaDistribuzione } from '../src/physics/illuminamento.ts';
import { controlloTermico, temperaturaModuloStimata } from '../src/physics/termico.ts';
import { misureLampada } from '../src/render/misureLampada.ts';
import { scenaOmbra } from '../src/steps/ombraProgetto.ts';
import { distribuzioneLampadina, progettoLuce } from '../src/steps/risultatiProgetto.ts';
import { datiTermici } from '../src/steps/termicoProgetto.ts';
import { creaProgettoPredefinito } from '../src/store/predefiniti.ts';
import type { Progetto } from '../src/store/schema.ts';

/**
 * Compito 9.1c: il kit LED piatto nella fisica e nella scena. Emissione da una faccia
 * (lambertiana, tagliata al fascio), sorgente sulla faccia del disco nell'inserto, sorgente estesa
 * per la penombra, controllo termico del disco e del driver.
 */

const kit = LAMPADINE.find((l) => l.base === 'MODULO_LED');
const e27 = LAMPADINE.find((l) => l.base === 'E27' && l.sizeMm !== null);
if (!kit?.modulo || !e27?.sizeMm) throw new Error('database senza kit LED o senza E27');
const modulo = kit.modulo;

/** Integrale di D sulla sfera (o solo dove `dove` è vero), con una griglia fine in θ e φ. */
function integra(d: Distribuzione, dove: (dir: Vec3) => boolean = () => true): number {
  const nt = 1800;
  const np = 90;
  let somma = 0;
  for (let i = 0; i < nt; i++) {
    const theta = ((i + 0.5) * Math.PI) / nt;
    const peso = Math.sin(theta) * (Math.PI / nt) * ((2 * Math.PI) / np);
    for (let j = 0; j < np; j++) {
      const phi = ((j + 0.5) * 2 * Math.PI) / np;
      const dir: Vec3 = [
        Math.sin(theta) * Math.cos(phi),
        Math.sin(theta) * Math.sin(phi),
        Math.cos(theta),
      ];
      if (dove(dir)) somma += d(dir) * peso;
    }
  }
  return somma;
}

/** Progetto con il kit scelto e l'attacco `MODULO_LED` (luce verso l'interno, attacco in basso). */
function progettoKit(lampadina: Lampadina = kit as Lampadina): Progetto {
  const p = creaProgettoPredefinito('Kit');
  return {
    ...p,
    lampadina: { ...p.lampadina, bulbId: lampadina.id },
    paralume: { ...p.paralume, attacco: { ...p.paralume.attacco, tipo: 'MODULO_LED' } },
  };
}

describe('distribuzione del kit LED piatto', () => {
  it.each([170, 120, 60, null])('fascio %s: integrale 1, cioè flusso = lumen (entro 1%)', (f) => {
    const d = distribuzioneLambertiana(f, [0, 0, 1]);
    expect(integra(d)).toBeCloseTo(1, 2);
    expect(Math.abs(integra(d) - 1)).toBeLessThan(0.01);
  });

  it('kit del database: lumen della scheda dalla distribuzione e dalla cubemap della stanza', () => {
    for (const verso of ['alto', 'basso'] as const) {
      const { distribuzione, asse } = distribuzioneLampadina(kit, 'basso', verso);
      expect(asse[2]).toBe(verso === 'alto' ? 1 : -1);
      const flusso = kit.lumen * integra(distribuzione);
      expect(Math.abs(flusso / kit.lumen - 1)).toBeLessThan(0.01);
      // La stanza usa la cubemap G = 4π·D: la media sulla sfera dà la stessa frazione.
      const media = mediaSfera(mappaDaDistribuzione(distribuzione, 64))[0] ?? 0;
      expect(Math.abs(media - 1)).toBeLessThan(0.01);
    }
  });

  it("niente flusso nell'emisfero posteriore (lato del driver)", () => {
    for (const verso of ['alto', 'basso'] as const) {
      const { distribuzione, asse } = distribuzioneLampadina(kit, 'basso', verso);
      const dietro = (dir: Vec3) => dir[0] * asse[0] + dir[1] * asse[1] + dir[2] * asse[2] <= 0;
      expect(integra(distribuzione, dietro)).toBe(0);
      expect(distribuzione([0, 0, -asse[2]])).toBe(0);
      expect(distribuzione([1, 0, 0])).toBe(0);
    }
  });

  it('legge del coseno dentro il fascio, zero oltre metà fascio', () => {
    const d = distribuzioneLambertiana(120, [0, 0, -1]);
    const a = (deg: number): Vec3 => [
      Math.sin((deg * Math.PI) / 180),
      0,
      -Math.cos((deg * Math.PI) / 180),
    ];
    expect(d(a(45)) / d(a(0))).toBeCloseTo(Math.cos(Math.PI / 4), 9);
    expect(d(a(59))).toBeGreaterThan(0);
    expect(d(a(61))).toBe(0);
    expect(() => distribuzioneLambertiana(0)).toThrow(RangeError);
  });

  it('senza attacco del kit la faccia guarda verso l’interno del paralume', () => {
    expect(distribuzioneLampadina(kit, 'basso').asse).toEqual([0, 0, 1]);
    expect(distribuzioneLampadina(kit, 'alto').asse).toEqual([0, 0, -1]);
  });
});

describe('posizione della sorgente', () => {
  it('centro della faccia del disco nell’inserto, non metà paralume', () => {
    const p = progettoKit();
    const s = sorgenteModulo(p.paralume, modulo);
    // Attacco in basso, luce verso l'interno (in alto): anello + piastra + disco.
    const m = misureInserto(p.paralume.attacco, modulo, {}, DIAMETRO_TUBETTO_MM);
    expect(s.verso).toBe('alto');
    expect(s.diametroMm).toBe(modulo.discoMm.d);
    expect(s.quotaMm).toBeCloseTo(4 + m.spessorePiastra + modulo.discoMm.spessore, 9);
    expect(s.quotaMm).not.toBeCloseTo(p.paralume.altezzaMm / 2, 0);
    expect(progettoLuce(p).modulo).toEqual(s);

    // Attacco in alto, luce verso l'interno (in basso): faccia sotto l'inserto.
    const alto = {
      ...p.paralume,
      attacco: { ...p.paralume.attacco, posizione: 'alto' as const },
    };
    const sa = sorgenteModulo(alto, modulo);
    expect(sa.verso).toBe('basso');
    expect(sa.quotaMm).toBeCloseTo(
      p.paralume.altezzaMm - 4 - m.spessorePiastra - modulo.discoMm.spessore,
      9,
    );
  });

  it('la scena e i lux mettono la luce sulla faccia del disco', () => {
    const p = progettoKit();
    const sorgente = quotaSorgenteMm(p.paralume, modulo);
    const misure = misureLampada(
      p.lampada,
      p.paralume,
      { quotaParalumeMm: 300, parti: [], avvisi: [] },
      sorgente,
    );
    expect(misure.centroLuce).toBeCloseTo(0.3 + sorgente / 1000, 9);
    const s = scenaOmbra(p, 300, kit);
    expect(s.centroLampadaM[2]).toBeCloseTo(p.stanza.lampada.zM + misure.centroLuce, 9);
    // Lampadine: metà paralume, come prima.
    expect(quotaSorgenteMm(p.paralume, null)).toBe(p.paralume.altezzaMm / 2);
    expect(progettoLuce(creaProgettoPredefinito('E27')).modulo).toBeNull();
  });
});

describe('sorgente estesa', () => {
  it('penombra più larga di una E27 a parità di distanze', () => {
    const p = progettoKit();
    const diametroKit = scenaOmbra(p, 300, kit).diametroLampadinaMm;
    const diametroE27 = scenaOmbra(p, 300, e27).diametroLampadinaMm;
    expect(diametroKit).toBe(modulo.discoMm.d);
    expect(diametroE27).toBe(e27.sizeMm?.d);
    const penombra = (d: number | null) => larghezzaPenombraMm(d ?? 0, 2000, 100);
    expect(penombra(diametroKit)).toBeGreaterThan(penombra(diametroE27));
  });
});

describe('controllo termico del kit LED', () => {
  const pla = FILAMENTI.find((f) => f.type === 'PLA' && f.tgC !== null && f.tgC <= 65);
  const petg = FILAMENTI.find((f) => f.type === 'PETG' && f.tgC !== null);
  if (!pla?.tgC || !petg) throw new Error('database senza PLA o PETG con Tg');

  const conMateriale = (p: Progetto, filamentId: string): Progetto => ({
    ...p,
    materiale: { ...p.materiale, filamentId },
  });

  it('stima prudente: tutta la potenza dalla faccia e dal bordo del disco', () => {
    // 12 W, Ø 125 × 30 mm, aerazione (h = 10): area 0,0240 m² → 25 + 12 / 0,240 ≈ 74,9 °C.
    expect(temperaturaModuloStimata(12, { d: 125, spessore: 30 }, true)).toBeCloseTo(74.9, 1);
    expect(temperaturaModuloStimata(12, { d: 125, spessore: 30 }, false)).toBeGreaterThan(120);
  });

  it('con PLA: avviso, il disco supera la Tg dell’inserto (stima dichiarata)', () => {
    const d = datiTermici(conMateriale(progettoKit(), pla.id));
    if (!d.ok) throw new Error(d.manca);
    expect(kit.maxTempC).toBeNull();
    expect(d.modulo?.stimata).toBe(true);
    expect(d.esito.livello).toBe('problema');
    expect(d.esito.motivi).toContain('modulo_sopra_tg');
    expect(d.esito.motivi).not.toContain('driver_vano_chiuso');
  });

  it('diffusore chiuso (disco o cupola) sopra il kit: niente aerazione, disco più caldo', () => {
    // R9: il diffusore chiuso intrappola l'aria intorno al disco come per la sua parete.
    const base = conMateriale(progettoKit(), pla.id);
    const conDiffusore = (chiusura: 'aperto' | 'disco' | 'cupola'): Progetto => ({
      ...base,
      paralume: {
        ...base.paralume,
        attacco: { ...base.paralume.attacco, aerazione: true },
        diffusore: { ...base.paralume.diffusore, attivo: true, chiusura },
      },
    });
    const temperatura = (p: Progetto) => {
      const d = datiTermici(p);
      if (!d.ok || !d.modulo) throw new Error('niente dati del kit');
      return d.modulo.temperaturaC;
    };
    const aperto = temperatura(conDiffusore('aperto'));
    expect(temperatura(base)).toBeCloseTo(aperto, 9);
    expect(temperatura(conDiffusore('disco'))).toBeGreaterThan(aperto);
    expect(temperatura(conDiffusore('cupola'))).toBeGreaterThan(aperto);
  });

  it('con un materiale dalla Tg alta (ASA, circa 100 °C) il disco non dà avvisi', () => {
    const modulo = { temperaturaC: 74.9, stimata: true, driverInVano: false };
    const base = {
      potenzaW: 12,
      tecnologia: 'led' as const,
      distanzaMm: 100,
      aerazione: true,
      maxTempLampadinaC: null,
      modulo,
    };
    expect(controlloTermico({ ...base, tgC: 100 }).motivi).toEqual([]);
    expect(controlloTermico({ ...base, tgC: 80 }).motivi).toEqual(['modulo_vicino_tg']);
    expect(controlloTermico({ ...base, tgC: 60 }).motivi).toContain('modulo_sopra_tg');
  });

  it('la parete del diffusore non è mai più calda del disco che la scalda', () => {
    const disco = { d: 125, spessore: 30 };
    for (const aerazione of [false, true]) {
      const temperatura = (distanzaMm: number) =>
        controlloTermico({
          potenzaW: 12,
          tecnologia: 'led',
          distanzaMm: 150,
          aerazione,
          tgC: 60,
          maxTempLampadinaC: null,
          diffusore: { distanzaMm, tgC: 60, aerazione, disco },
        }).temperaturaDiffusoreC ?? NaN;
      const delDisco = temperaturaModuloStimata(12, disco, aerazione);
      let prima = delDisco;
      for (const r of [1, 5, 10, 37.6, 100, 300]) {
        expect(temperatura(r)).toBeLessThan(prima);
        prima = temperatura(r);
      }
      // Il caso trovato in R9 (kit da 12 W con cupola): era circa 160 °C.
      if (!aerazione) expect(temperatura(37.6)).toBeCloseTo(98.3, 1);
      // A contatto e senza ricambio d'aria la parete arriva alla temperatura del disco.
      if (!aerazione) expect(temperatura(0.001)).toBeCloseTo(delDisco, 3);
      // Lontano vale il picco lambertiano della faccia: q = P · (π a² / A) / (π r²).
      const faccia = Math.PI * 0.0625 ** 2;
      const area = faccia + Math.PI * 0.125 * 0.03;
      const facce = aerazione ? 2 * 10 : 5;
      const lontano = (12 * faccia) / area / (Math.PI * 10 ** 2) / facce;
      expect((temperatura(10_000) - 25) / lontano).toBeCloseTo(1, 3);
    }
  });

  it('dal progetto: kit con diffusore chiuso, parete più fresca del disco', () => {
    const base = conMateriale(progettoKit(), pla.id);
    for (const [chiusura, altezzaMm] of [
      ['disco', 100],
      ['cupola', 150],
    ] as const) {
      const d = datiTermici({
        ...base,
        paralume: {
          ...base.paralume,
          diffusore: {
            ...base.paralume.diffusore,
            attivo: true,
            diametroMm: 150,
            altezzaMm,
            chiusura,
          },
        },
      });
      if (!d.ok || !d.modulo) throw new Error('dati mancanti');
      expect(d.esito.temperaturaDiffusoreC).not.toBeNull();
      expect(d.esito.temperaturaDiffusoreC ?? NaN).toBeLessThan(d.modulo.temperaturaC);
      expect(d.esito.motivi).toContain('diffusore_sopra_tg');
    }
  });

  it('temperatura dichiarata dalla scheda al posto della stima', () => {
    const dichiarata: Lampadina = { ...kit, id: 'prova-kit-tc', maxTempC: 55 };
    const d = datiTermici(conMateriale(progettoKit(dichiarata), pla.id), [dichiarata]);
    if (!d.ok) throw new Error(d.manca);
    expect(d.modulo).toMatchObject({ temperaturaC: 55, stimata: false });
    expect(d.esito.motivi).toContain('modulo_vicino_tg');
    expect(d.esito.motivi).not.toContain('lampadina_sopra_tg');
  });

  it('driver esterno nel vano chiuso: attenzione con il controllo della scheda del driver', () => {
    const esterno: Lampadina = {
      ...kit,
      id: 'prova-kit-driver',
      maxTempC: 40,
      modulo: {
        ...modulo,
        driver: { tipo: 'esterno', dimensioniMm: { l: 60, w: 30, h: 20 }, cavoMm: null },
      },
    };
    const d = datiTermici(conMateriale(progettoKit(esterno), petg.id), [esterno]);
    if (!d.ok) throw new Error(d.manca);
    expect(d.esito.motivi).toContain('driver_vano_chiuso');
    expect(d.esito.livello).toBe('attenzione');
    // Con un altro attacco Lampalux non disegna il vano.
    const e27Attacco = progettoKit(esterno);
    const senzaVano = datiTermici(
      conMateriale(
        {
          ...e27Attacco,
          paralume: {
            ...e27Attacco.paralume,
            attacco: { ...e27Attacco.paralume.attacco, tipo: 'E27' },
          },
        },
        petg.id,
      ),
      [esterno],
    );
    if (!senzaVano.ok) throw new Error(senzaVano.manca);
    expect(senzaVano.esito.motivi).not.toContain('driver_vano_chiuso');
  });

  it('le lampadine restano come prima', () => {
    const base = {
      potenzaW: 8,
      tecnologia: 'led' as const,
      distanzaMm: 60,
      aerazione: true,
      tgC: 60,
      maxTempLampadinaC: 70,
    };
    expect(controlloTermico(base).motivi).toEqual(['lampadina_sopra_tg']);
  });
});
