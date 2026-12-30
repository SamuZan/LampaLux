import { beforeAll, describe, expect, it } from 'vitest';
import { leggiLink, creaLink } from '../src/app/linkProgetto.ts';
import { calcolaRisultatiProgetto } from '../src/confronto/calcolaRisultati.ts';
import { creaVarianteB } from '../src/store/confronto.ts';
import { FILAMENTI } from '../src/data/filamenti.ts';
import { LAMPADINE } from '../src/data/lampadine.ts';
import { contenuto3mf } from '../src/export/3mf/index.ts';
import { generaParalume } from '../src/geometry/pipeline.ts';
import { generaSupporto } from '../src/geometry/supporto/index.ts';
import { risolviTexture } from '../src/geometry/texture/sorgente.ts';
import { statoIniziale } from '../src/store/luce.ts';
import { progettoDaJson, progettoInJson } from '../src/store/fileProgetto.ts';
import { creaProgettoPredefinito } from '../src/store/predefiniti.ts';
import type { Progetto } from '../src/store/schema.ts';
import { baseCasuale } from './aiuti/basiCasuali.ts';
import {
  calcolatoriLocali,
  manifoldLocale,
  type CalcolatoriLocali,
} from './aiuti/calcolatoriLocali.ts';

/**
 * Revisione R14: le basi disegnate e quelle a batteria nel resto dell'app. File, link, confronto
 * A/B, stabilità, peso, costo, luce nella stanza, texture ed esportazione 3MF.
 */

const luceDi = (tipo: Progetto['lampada']['alimentazione']['tipo']) => {
  const l =
    tipo === 'power_bank'
      ? LAMPADINE.find((x) => x.alimentazione?.tipo === 'usb_5V')
      : tipo === 'lampadina_ricaricabile'
        ? LAMPADINE.find((x) => x.id === 'newgarden-lapera-e27')
        : LAMPADINE.find((x) => x.base === 'E27' && !x.ricaricabile && !x.smart && x.lumen > 0);
  if (!l) throw new Error(tipo);
  return l;
};

let calcolatori: CalcolatoriLocali;
beforeAll(async () => {
  calcolatori = await calcolatoriLocali();
});

function progetto(seme: number): Progetto {
  const nuovo = creaProgettoPredefinito(`Base ${seme}`);
  const { lampada, paralume } = baseCasuale(seme);
  const luce = luceDi(lampada.alimentazione.tipo);
  if (seme % 2)
    lampada.base.texture = {
      ...lampada.base.texture,
      sorgente: { tipo: 'motivo', id: 'mattoni', parametri: {} },
    };
  return {
    ...nuovo,
    lampada,
    paralume: {
      ...paralume,
      attacco: { ...paralume.attacco, tipo: luce.base === 'LED_STRIP' ? 'LED_STRIP' : 'E27' },
    },
    lampadina: { ...nuovo.lampadina, ...statoIniziale(luce) },
    materiale: { ...nuovo.materiale, filamentId: 'bambu-pla-basic-jade-white' },
    simulazione: {
      ...nuovo.simulazione,
      costi: { oreUsoGiorno: 4, prezzoEnergiaEuroKwh: 0.3, prezzoFilamentoEuroKg: 25 },
    },
  };
}

describe('basi nuove nel resto dell’app', () => {
  it('il filamento di prova c’è', () => {
    expect(FILAMENTI.some((f) => f.id === 'bambu-pla-basic-jade-white')).toBe(true);
  });

  it.each(Array.from({ length: 24 }, (_, i) => i + 1))(
    'seme %i',
    async (seme) => {
      const p = progetto(seme);

      // File e link conservano la base e l'alimentazione.
      const daFile = progettoDaJson(progettoInJson(p));
      const link = await creaLink(p, 'https://esempio.test/');
      if (!link.ok) throw new Error(link.errore);
      const daLink = await leggiLink(new URL(link.link).hash);
      for (const e of [daFile, daLink]) {
        if (!e.ok) throw new Error(`${e.errore}: ${e.dettagli.join('; ')}`);
        expect(e.progetto.lampada).toEqual(p.lampada);
      }

      // Una variante uguale dà gli stessi risultati (confronto A/B).
      const segnale = new AbortController().signal;
      const r = await calcolaRisultatiProgetto(p, calcolatori, segnale);
      const b = await calcolaRisultatiProgetto(creaVarianteB(p), calcolatori, segnale);
      expect(b.stabilita).toEqual(r.stabilita);
      expect(b.paralume).toEqual(r.paralume);
      expect(b.notte).toEqual(r.notte);

      expect(r.stampa.errore).toEqual({ paralume: null, supporto: null });
      expect(r.stabilita.stato).toBe('calcolato');
      if (r.stabilita.stato === 'calcolato') {
        expect(r.stabilita.massaTotaleG).toBeGreaterThan(50);
        expect(r.stabilita.angoloGradi).toBeGreaterThan(0);
      }
      expect(r.paralume.filamento?.costoSupportoMassimoEuro).toBeGreaterThan(0);
      expect(r.paralume.luce.ok).toBe(true);
      expect(r.notte.ok).toBe(true);

      const wasm = await manifoldLocale();
      const { texture } = await risolviTexture(p.lampada.base.texture.sorgente);
      const supporto = generaSupporto(
        wasm,
        p.lampada,
        p.paralume,
        'anteprima',
        undefined,
        null,
        texture,
      );
      expect(supporto.texture !== null).toBe(seme % 2 === 1);
      const paralume = generaParalume(
        wasm,
        p.paralume,
        'anteprima',
        undefined,
        {},
        { costruisciPezzi: true },
      );
      const { piatti } = contenuto3mf({ progetto: p, paralume, supporto, nomeBase: 'base' });
      const oggetti = piatti.reduce((n, x) => n + x.piatto.oggetti.length, 0);
      expect(oggetti).toBeGreaterThan(supporto.parti.length);
    },
    60_000,
  );
});
