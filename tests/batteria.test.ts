import type { ManifoldToplevel } from 'manifold-3d';
import { beforeAll, describe, expect, it } from 'vitest';
import { LAMPADINE } from '../src/data/lampadine.ts';
import type { Lampadina } from '../src/data/schemaLampadina.ts';
import { PROFILO_PREDEFINITO } from '../src/data/stampante.ts';
import { guidaAlimentazione, righeAccensione } from '../src/export/alimentazione.ts';
import {
  aperturaManoMm,
  aperturaNecessariaMm,
  APERTURA_MANO_MM,
} from '../src/geometry/apertura.ts';
import { verificaVarieta } from '../src/geometry/mesh.ts';
import { generaSupporto } from '../src/geometry/supporto/index.ts';
import {
  altezzaMinimaMm,
  controllaBase,
  internoBase,
} from '../src/geometry/supporto/regoleBase.ts';
import type { TextureRisolta } from '../src/geometry/texture/sorgente.ts';
import type { ParametriLampada, ParteSupporto } from '../src/geometry/tipi.ts';
import testi from '../src/i18n/it.json';
import { contestoBase } from '../src/steps/base/contestoBase.ts';
import { massaLampadinaPredefinita } from '../src/steps/stabilitaProgetto.ts';
import { risultatiSenzaLuce } from '../src/steps/risultatiProgetto.ts';
import {
  alimentazioniLampadina,
  lampadinaInUso,
  lumenABatteriaIgnoti,
  modiAccensione,
} from '../src/store/alimentazione.ts';
import { MODELLI_BASE } from '../src/store/basiPronte.ts';
import { statoIniziale } from '../src/store/luce.ts';
import { creaProgettoPredefinito } from '../src/store/predefiniti.ts';
import type { Progetto } from '../src/store/schema.ts';
import { manifoldLocale } from './aiuti/calcolatoriLocali.ts';

/** Lampada a batteria con lampadina ricaricabile (compito 14.4a). */

const A_BATTERIA = { tipo: 'lampadina_ricaricabile' } as const;
const TIPI = ['terra', 'tavolo', 'piantana'] as const;
const trova = (prova: (l: Lampadina) => boolean) => {
  const l = LAMPADINE.find(prova);
  if (!l) throw new Error('lampadina assente');
  return l;
};
const LAPERA = trova((l) => l.id === 'newgarden-lapera-e27');
const NORMALE = trova((l) => l.base === 'E27' && !l.ricaricabile && !l.smart);
const SENZA_VANI = { powerBank: false, sabbia: false };
const RICARICABILE = LAPERA.ricaricabile as NonNullable<Lampadina['ricaricabile']>;
const con = (r: Partial<typeof RICARICABILE>): Lampadina => ({
  ...LAPERA,
  ricaricabile: { ...RICARICABILE, ...r },
});

function progetto(
  tipo: Progetto['lampada']['tipo'],
  aBatteria: boolean,
  lampadina?: Lampadina,
): Progetto {
  const p = creaProgettoPredefinito('Prova');
  p.lampada.tipo = tipo;
  if (aBatteria) p.lampada.alimentazione = { ...A_BATTERIA };
  p.lampadina = lampadina
    ? { ...p.lampadina, ...statoIniziale(lampadina) }
    : { ...p.lampadina, bulbId: null };
  return p;
}

describe('lumen a batteria', () => {
  const lampada = progetto('tavolo', true).lampada;
  const aFilo = progetto('tavolo', false).lampada;
  const debole = con({ lumenABatteria: 200 });

  it('si usano solo con questa alimentazione e solo se sono dichiarati', () => {
    expect(lampadinaInUso(debole, lampada).lumen).toBe(200);
    expect(lampadinaInUso(debole, aFilo)).toBe(debole);
    expect(lampadinaInUso(debole, { ...lampada, tipo: 'sospensione' })).toBe(debole);
    expect(lampadinaInUso(NORMALE, lampada)).toBe(NORMALE);
    expect(lampadinaInUso(null, lampada)).toBeNull();
    const ignoti = con({ lumenABatteria: null });
    expect(lampadinaInUso(ignoti, lampada)).toBe(ignoti);
    expect(lumenABatteriaIgnoti(ignoti, lampada)).toBe(true);
    expect(lumenABatteriaIgnoti(ignoti, aFilo)).toBe(false);
    expect(lumenABatteriaIgnoti(debole, lampada)).toBe(false);
  });

  it('i risultati partono da quel flusso', () => {
    const flusso = (aBatteria: boolean) =>
      risultatiSenzaLuce(progetto('tavolo', aBatteria, debole), null, null, [debole])
        .flussoEmessoLm;
    expect(flusso(true)).toBeCloseTo(200);
    expect(flusso(false)).toBeCloseTo(LAPERA.lumen);
  });
});

describe('senza cavo', () => {
  let wasm: ManifoldToplevel;
  beforeAll(async () => {
    wasm = await manifoldLocale();
  });
  const paralume = creaProgettoPredefinito('Prova').paralume;
  const genera = (lampada: ParametriLampada, texture: TextureRisolta | null = null) =>
    generaSupporto(wasm, lampada, paralume, 'anteprima', PROFILO_PREDEFINITO, null, texture);
  const sotto = (parti: ParteSupporto[]) => {
    const p = parti.find((x) => x.tipo === 'base' || x.tipo === 'zoccolo');
    if (!p) throw new Error('manca la base');
    return p;
  };
  /** Contorni della sezione poco sopra il piano: con l'uscita aperta il giro esterno si interrompe. */
  function contorni({ posizioni, indici }: ParteSupporto) {
    const mesh = new wasm.Mesh({ numProp: 3, vertProperties: posizioni, triVerts: indici });
    const solido = new wasm.Manifold(mesh);
    const sezione = solido.slice(4);
    const n = sezione.numContour();
    sezione.delete();
    solido.delete();
    return n;
  }

  const CASI = TIPI.flatMap((tipo) =>
    [null, 'cupola', 'gradini'].map((modello) => ({ tipo, modello })),
  );
  it.each(CASI)('$tipo, base $modello: fianco chiuso e varietà', ({ tipo, modello }) => {
    const { lampada } = progetto(tipo, true);
    const m = MODELLI_BASE.find((x) => x.id === modello);
    if (modello && !m) throw new Error(`manca ${modello}`);
    if (m) {
      Object.assign(lampada.base, m.misure[tipo], {
        modo: 'personalizzata',
        personalizzata: m.personalizzata,
      });
    }
    for (const zavorra of ['nessuna', 'cavita_sabbia'] as const) {
      lampada.base.zavorra = zavorra;
      const parti = genera(lampada).parti;
      for (const p of parti) expect(verificaVarieta(p), p.tipo).toMatchObject({ manifold: true });
      const conCavo = genera({ ...lampada, alimentazione: { tipo: 'filo' } }).parti;
      if (zavorra === 'nessuna') {
        // Un giro esterno e il foro al centro; con il cavo i due si uniscono nell'uscita.
        expect(contorni(sotto(parti))).toBe(2);
        expect(contorni(sotto(conCavo))).toBe(1);
      }
    }
  });

  it('a filo la mesh non dipende dalla scelta salvata; la sabbia a batteria ha più posto', () => {
    const { lampada } = progetto('tavolo', true);
    lampada.base.zavorra = 'cavita_sabbia';
    const senza = genera(lampada).zavorra?.volumeMm3 ?? 0;
    const cavo = genera({ ...lampada, alimentazione: { tipo: 'filo' } }).zavorra?.volumeMm3 ?? 0;
    expect(cavo).toBeGreaterThan(0);
    expect(senza).toBeGreaterThan(cavo);
  });

  it('la texture copre anche il lato dell’uscita', () => {
    const piena: TextureRisolta = { campiona: () => 1, aspetto: 1, dettaglio: 1 };
    const { lampada } = progetto('tavolo', true);
    lampada.base.texture.profonditaMm = 1;
    const raggioDavanti = (l: ParametriLampada) => {
      const { posizioni } = sotto(genera(l, piena).parti);
      let massimo = 0;
      for (let i = 0; i < posizioni.length; i += 3) {
        const [x = 0, y = 0, z = 0] = posizioni.subarray(i, i + 3);
        if (z > 5 && z < 9 && Math.abs(y) < 3) massimo = Math.max(massimo, x);
      }
      return massimo;
    };
    expect(raggioDavanti(lampada)).toBeGreaterThan(lampada.base.diametroMm / 2 + 0.8);
  });

  it('altezza minima e disegno interno senza il canale, mai più alti che a filo', () => {
    for (const tipo of TIPI) {
      const { lampada } = progetto(tipo, true);
      const filo = { ...lampada, alimentazione: { tipo: 'filo' } } as const;
      expect(altezzaMinimaMm(lampada)).toBeLessThanOrEqual(altezzaMinimaMm(filo));
      const contesto = contestoBase({ ...progetto(tipo, true), lampada });
      const interno = internoBase(lampada, contesto);
      expect(interno?.ingombri.some((o) => o.tipo === 'canale')).toBe(false);
      expect(interno?.solcoMm).toBe(0);
      expect(internoBase(filo, contesto)?.ingombri.some((o) => o.tipo === 'canale')).toBe(true);
    }
  });
});

describe('regole batteria e luce dal progetto', () => {
  const regole = (p: Progetto) =>
    Object.fromEntries(controllaBase(p.lampada, contestoBase(p)).map((r) => [r.id, r]));

  it('luce: attenzione nei due sensi, con l’alimentazione adatta', () => {
    expect(regole(progetto('tavolo', true, NORMALE)).luce).toMatchObject({
      esito: 'attenzione',
      correzione: { alimentazione: { tipo: 'filo' } },
    });
    expect(regole(progetto('tavolo', false, LAPERA)).luce).toMatchObject({
      esito: 'attenzione',
      correzione: { alimentazione: A_BATTERIA },
    });
    expect(regole(progetto('tavolo', true, LAPERA)).luce?.esito).toBe('ok');
    expect(regole(progetto('tavolo', false, NORMALE)).luce?.esito).toBe('ok');
    expect(regole(progetto('tavolo', true)).luce).toBeUndefined();
  });

  it('una lampadina che si ricarica anche nel portalampada va bene pure a filo', () => {
    expect(alimentazioniLampadina(con({ ricarica: 'entrambe' }))).toContain('filo');
    expect(alimentazioniLampadina(con({ ricarica: null }))).toContain('filo');
    expect(alimentazioniLampadina(LAPERA)).not.toContain('filo');
  });

  it('batteria: conta l’apertura dal lato opposto all’attacco', () => {
    const p = progetto('tavolo', true, LAPERA);
    p.paralume.diametroMm = 200;
    expect(regole(p).batteria?.esito).toBe('ok');
    p.paralume.diametroMm = 90;
    const stretta = regole(p).batteria;
    expect(stretta).toMatchObject({ esito: 'attenzione', correzione: null });
    expect(stretta?.valore).toBeLessThan(90);
    expect(stretta?.limite).toBe(aperturaNecessariaMm(65));
    p.lampada.alimentazione = { tipo: 'filo' };
    expect(regole(p).batteria).toBeUndefined();
  });

  it('un cono si apre dal lato largo o da quello stretto secondo l’attacco', () => {
    const { paralume } = creaProgettoPredefinito('Prova');
    paralume.diametroMm = 200;
    paralume.profilo = {
      ...paralume.profilo,
      tipo: 'spline',
      puntiControllo: [
        { h: 0, r: 1 },
        { h: 1, r: 0.4 },
      ],
    };
    const apertura = (posizione: 'basso' | 'alto', integrato = true) =>
      aperturaManoMm({ ...paralume, attacco: { ...paralume.attacco, posizione, integrato } }) ?? 0;
    expect(apertura('basso')).toBeLessThan(APERTURA_MANO_MM);
    expect(apertura('alto')).toBeGreaterThan(APERTURA_MANO_MM);
    expect(apertura('basso', false)).toBe(apertura('alto'));
    const modello = { nomeFile: 'a.stl', triangoli: 1, posizioni: '', indici: '' };
    expect(aperturaManoMm({ ...paralume, modello })).toBeNull();
  });
});

describe('peso, accensione e istruzioni', () => {
  it('il peso viene dalla scheda; se manca resta il predefinito, segnalato', () => {
    const p = progetto('tavolo', true, LAPERA);
    expect(massaLampadinaPredefinita(p.lampadina)).toMatchObject({ grammi: 120, ignota: false });
    const senza = { ...con({ massaG: null, sourceIds: [] }), id: 'utente-prova' };
    p.lampadina.personalizzate = [senza as never];
    p.lampadina.bulbId = 'utente-prova';
    expect(massaLampadinaPredefinita(p.lampadina)).toMatchObject({ grammi: 40, ignota: true });
    expect(massaLampadinaPredefinita(progetto('tavolo', true).lampadina).ignota).toBe(false);
  });

  it('come si accende viene dai dati, l’autonomia solo se dichiarata', () => {
    const { lampada } = progetto('tavolo', true);
    const aFilo = progetto('tavolo', false).lampada;
    expect(modiAccensione(LAPERA, lampada)).toEqual(['telecomando']);
    expect(modiAccensione(con({ telecomando: null }), lampada)).toEqual(['pulsante']);
    expect(modiAccensione({ ...NORMALE, smart: true }, aFilo)).toEqual(['app']);
    expect(modiAccensione(NORMALE, aFilo)).toEqual(['interruttore']);
    const autonomia = (l: Lampadina, dove = lampada) =>
      righeAccensione(l, dove).find((r) => r.testo.includes('6 ore'));
    expect(autonomia(LAPERA)?.sourceIds).toEqual(['newgarden-lapera-scheda']);
    expect(autonomia(LAPERA, aFilo)).toBeUndefined();
    expect(righeAccensione(con({ autonomiaH: null }), lampada)).toHaveLength(1);
  });

  it('istruzioni: passi numerati e avvertenze giuste per ogni alimentazione', () => {
    const t = testi.esportazioneAlimentazione;
    for (const tipo of TIPI) {
      const batteria = guidaAlimentazione(progetto(tipo, true, LAPERA), SENZA_VANI);
      const filo = guidaAlimentazione(progetto(tipo, false, NORMALE), SENZA_VANI);
      const testo = (g: typeof filo) => g.sezioni[0]?.righe.map((r) => r.testo).join('\n') ?? '';
      expect(testo(batteria)).toMatch(/^1\. /);
      expect(testo(batteria)).toContain(t.passi.ricarica.usb);
      expect(testo(batteria)).not.toContain('spina');
      expect(testo(filo)).toContain(t.passi.cavo[tipo]);
      const avvertenze = (g: typeof filo) => g.precauzioni.map((r) => r.testo);
      expect(avvertenze(batteria)).toEqual([t.precauzioni.maiRete, t.precauzioni.batteriaRovinata]);
      expect(avvertenze(filo)).toEqual([t.precauzioni.ce, t.precauzioni.spina]);
    }
    expect(guidaAlimentazione(progetto('sospensione', true, LAPERA), SENZA_VANI).sezioni).toEqual(
      [],
    );
    const sbagliata = guidaAlimentazione(progetto('tavolo', true, NORMALE), SENZA_VANI);
    expect(sbagliata.sezioni[0]?.righe[0]?.testo).toBe(t.nonRicaricabile);
    // Con quell'alimentazione non si accende: niente «Come si accende».
    expect(sbagliata.sezioni).toHaveLength(1);
  });
});
