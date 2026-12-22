import Module, { type ManifoldToplevel } from 'manifold-3d';
import { beforeAll, describe, expect, it } from 'vitest';
import { LAMPADINE } from '../src/data/lampadine.ts';
import type { Lampadina, ModuloLed } from '../src/data/schemaLampadina.ts';
import { contenuto3mf } from '../src/export/3mf/index.ts';
import { guidaKitLed } from '../src/export/kitLed.ts';
import { zipDaStampare } from '../src/export/pezzi.ts';
import { generaParalume } from '../src/geometry/pipeline.ts';
import { generaSupporto } from '../src/geometry/supporto/index.ts';
import testi from '../src/i18n/it.json';
import { creaProgettoPredefinito } from '../src/store/predefiniti.ts';
import type { Progetto } from '../src/store/schema.ts';

/** Kit LED piatto nell'export: parti, cosa comprare, stampa e montaggio (compito 9.1d). */

const t = testi.esportazioneKit;
const KIT = LAMPADINE.find((l) => l.id === 'ledvance-mag-led-ring-p-12w-3000k') as Lampadina;

function progetto(
  attacco: Partial<Progetto['paralume']['attacco']> = {},
  bulbId: string | null = KIT.id,
): Progetto {
  const p = creaProgettoPredefinito('Prova kit');
  return {
    ...p,
    lampadina: { ...p.lampadina, bulbId },
    paralume: {
      ...p.paralume,
      diametroMm: 200,
      attacco: { ...p.paralume.attacco, tipo: 'MODULO_LED', ...attacco },
    },
  };
}

/** Lampadina di prova (non del database) con il kit dato. */
function kitDiProva(modulo: Partial<ModuloLed>): Lampadina {
  return {
    ...KIT,
    id: 'prova',
    modulo: { ...(KIT.modulo as ModuloLed), ...modulo },
  } as Lampadina;
}

const testoDi = (g: ReturnType<typeof guidaKitLed>) =>
  [
    ...g.sezioni.flatMap((s) => [s.titolo ?? '', ...s.righe.map((r) => r.testo)]),
    ...g.precauzioni.map((r) => r.testo),
  ].join('\n');

describe('guida del kit LED', () => {
  it('senza kit scelto: niente', () => {
    expect(guidaKitLed(progetto({}, null))).toEqual({ sezioni: [], precauzioni: [] });
    const e27 = LAMPADINE.find((l) => l.base === 'E27');
    expect(guidaKitLed(progetto({ tipo: 'E27' }, e27?.id ?? null)).sezioni).toEqual([]);
  });

  it('kit del database: codice, viti, e il verso della luce ammesso dalle istruzioni', () => {
    const tl = testi.passoLampadina.scheda.kit.limiti;
    const giu = guidaKitLed(progetto({ posizione: 'alto', luce: null }));
    expect(testoDi(giu)).toContain('AC89944');
    expect(testoDi(giu)).toContain(t.passi.viti);
    expect(testoDi(giu)).not.toContain("piastrina d'acciaio");
    expect(giu.precauzioni.map((r) => r.testo)).toEqual([t.rete, tl.soloSoffittoParete]);
    const su = guidaKitLed(progetto({ posizione: 'basso', luce: null }));
    expect(su.precauzioni.map((r) => r.testo)).toEqual([t.rete, tl.versoAlto, tl.conclusione]);
  });

  it('kit magnetico: CE del produttore, piastrina da comprare, montaggio e limiti', () => {
    const magnetico = kitDiProva({
      fissaggio: { tipo: 'magneti', numero: null, diametroMm: null, piastrinaFornita: null },
      limiti: {
        nonCoprire: true,
        nonSuSuperficiInfiammabili: true,
        distanzaMinimaOggettiM: 0.5,
        nonVersoAlto: false,
        sourceIds: ['prova'],
      },
    });
    const g = guidaKitLed(progetto(), magnetico);
    const testo = testoDi(g);
    expect(testo).toContain(t.ceProduttore);
    // La scheda non dice se la piastrina è nel kit: va tra le cose da comprare, con le misure.
    expect(testo).toContain("piastrina d'acciaio");
    expect(testo).toContain('⌀ 40 mm');
    expect(testo).toContain(t.tubetto);
    expect(testo).toContain(t.passi.piastrina);
    expect(testo).toContain(t.passi.magneti);
    expect(testo).not.toContain(t.colla);
    // R9: i limiti delle istruzioni (non coprire, non su superfici infiammabili, 0,5 m).
    const tl = testi.passoLampadina.scheda.kit.limiti;
    expect(g.precauzioni.map((r) => r.testo)).toEqual([
      t.rete,
      tl.nonCoprire,
      tl.nonSuSuperficiInfiammabili,
      tl.distanza.replace('{m}', '0,5'),
      tl.conclusione,
    ]);
    expect(g.sezioni.map((s) => s.titolo)).toEqual([
      t.sezioneKit,
      t.sezioneComprare,
      t.sezioneStampa,
      t.sezioneMontaggio,
    ]);
  });

  it('piastrina compresa nel kit: non si compra', () => {
    const l = kitDiProva({
      fissaggio: { tipo: 'magneti', numero: 4, diametroMm: 10, piastrinaFornita: true },
    });
    expect(testoDi(guidaKitLed(progetto(), l))).not.toContain('⌀ 40 mm');
  });

  it('viti: numero e diametro del foro della scheda, svasatura se c’è', () => {
    const l = kitDiProva({
      fissaggio: { tipo: 'viti', fori: 3, interasseMm: 70, diametroForoMm: 3.2 },
    });
    const dritte = testoDi(guidaKitLed(progetto(), l));
    expect(dritte).toContain('3 viti per i fori da ⌀ 3,2 mm');
    expect(dritte).not.toContain('svasate');
    const svasate = testoDi(guidaKitLed(progetto({ parametri: { svasaturaMm: 6 } }), l));
    expect(svasate).toContain('⌀ 6 mm');
    expect(svasate).toContain(t.passi.viti);
  });

  it('driver esterno: colla e passo del coperchio', () => {
    const l = kitDiProva({
      driver: { tipo: 'esterno', dimensioniMm: { l: 50, w: 30, h: 20 }, cavoMm: null },
    });
    const testo = testoDi(guidaKitLed(progetto(), l));
    expect(testo).toContain(t.colla);
    expect(testo).toContain(t.passi.driver);
  });

  it('verso della luce nel montaggio', () => {
    expect(testoDi(guidaKitLed(progetto({ posizione: 'basso', luce: null })))).toContain(
      t.passi.versi.alto,
    );
    expect(testoDi(guidaKitLed(progetto({ posizione: 'basso', luce: 'basso' })))).toContain(
      t.passi.versi.basso,
    );
  });

  it('kit con un altro attacco: niente inserto, lo dice', () => {
    const g = guidaKitLed(progetto({ tipo: 'E27' }));
    expect(testoDi(g)).toContain(t.senzaInserto);
    expect(g.sezioni.map((s) => s.titolo)).toEqual([t.sezioneKit, t.sezioneComprare]);
  });
});

describe('parti del kit negli export', () => {
  let wasm: ManifoldToplevel;
  beforeAll(async () => {
    wasm = await Module();
    wasm.setup();
  });
  const qualita = { segmenti: 32, passoVerticaleMm: 20 };

  it('STL: inserto nello zip e kit in pezzi.txt; 3MF: inserto tra gli oggetti e kit nelle istruzioni', () => {
    const p = progetto();
    const modulo = KIT.modulo;
    const paralume = generaParalume(wasm, p.paralume, qualita, undefined, undefined, { modulo });
    const supporto = generaSupporto(wasm, p.lampada, p.paralume, qualita, undefined, modulo);
    expect(supporto.parti.map((x) => x.tipo)).toContain('inserto_modulo');

    const kit = guidaKitLed(p);
    const { zip, voci } = zipDaStampare('Prova kit', paralume, supporto, kit.sezioni);
    expect(voci.map((v) => v.nome)).toContain(testi.geometria.parti.inserto_modulo);
    const testoZip = new TextDecoder().decode(zip);
    expect(testoZip).toContain('inserto-del-kit-led.stl');
    expect(testoZip).toContain(t.sezioneComprare);

    const c = contenuto3mf({ progetto: p, paralume, supporto, nomeBase: 'prova' });
    const oggetti = c.piatti.flatMap((x) => x.piatto.oggetti.map((o) => o.nome));
    expect(oggetti).toContain(testi.geometria.parti.inserto_modulo);
    expect(c.istruzioni).toContain(t.sezioneMontaggio);
    expect(c.istruzioni).toContain('AC89944');
  });
});
