import type { CrossSection, Manifold, ManifoldToplevel } from 'manifold-3d';
import { PROFILO_PREDEFINITO } from '../../src/data/stampante.ts';
import { verificaVarieta } from '../../src/geometry/mesh.ts';
import { QUALITA } from '../../src/geometry/pipeline.ts';
import { fondoParalume, generaSupporto } from '../../src/geometry/supporto/index.ts';
import {
  BORDO_ZOCCOLO_MM,
  misureSupporto,
  PARETE_MINIMA_MM,
} from '../../src/geometry/supporto/parametri.ts';
import {
  contornoPianta,
  controllaBase,
  correggiBase,
  direzioneUscita,
  innestoBase,
  piantaEffettiva,
  postoVano,
  raggioCentro,
  quoteFianco,
  raggioFianco,
  type ContestoBase,
  type PostoVano,
} from '../../src/geometry/supporto/regoleBase.ts';
import { AREA_SBALZI_TOLLERATA_MM2 } from '../../src/geometry/stampabilita.ts';
import type {
  ParametriLampada,
  ParametriParalume,
  ParteSupporto,
  Qualita,
  RisultatoSupporto,
} from '../../src/geometry/tipi.ts';

/**
 * Controlli su una base costruita (revisione R14): mesh chiuse, sbalzi, pareti e pezzi montabili.
 * Restituiscono l'elenco dei difetti, vuoto se va tutto bene.
 */

export type Tieni = <T extends { delete(): void }>(o: T) => T;

/** Esegue `prova` liberando poi gli oggetti WASM registrati con `tieni`. */
export function conMemoria<R>(prova: (tieni: Tieni) => R): R {
  const oggetti: { delete(): void }[] = [];
  try {
    return prova((o) => {
      oggetti.push(o);
      return o;
    });
  } finally {
    for (const o of oggetti) o.delete();
  }
}

/** Volume in comune (mm³). */
export const urto = (a: Manifold, b: Manifold, tieni: Tieni) => tieni(a.intersect(b)).volume();
export const URTO_NULLO_MM3 = 0.05;

/** Base e coperchio montato, girati così che la finestra guardi verso +x. */
export function pezziVano(
  wasm: ManifoldToplevel,
  l: ParametriLampada,
  r: RisultatoSupporto,
  tieni: Tieni,
) {
  const solido = (...tipi: ParteSupporto['tipo'][]) => {
    const p = r.parti.find((x) => tipi.includes(x.tipo));
    if (!p) throw new Error(`Manca ${tipi.join()}`);
    const s = tieni(tieni(solidoDi(wasm, p)).rotate([0, 0, -direzioneUscita(l)]));
    return tieni(s.translate([0, 0, p.quoteMontaggioMm[0] ?? 0]));
  };
  return { base: solido('base', 'zoccolo'), coperchio: solido('coperchio_batteria') };
}

const solidoDi = (wasm: ManifoldToplevel, p: ParteSupporto): Manifold =>
  new wasm.Manifold(new wasm.Mesh({ numProp: 3, vertProperties: p.posizioni, triVerts: p.indici }));

/** Il power bank entra dal basso, non esce a coperchio chiuso, e il coperchio si infila e si chiude. */
export function difettiPowerBank(
  wasm: ManifoldToplevel,
  l: ParametriLampada,
  r: RisultatoSupporto,
  posto: PostoVano,
): string[] {
  const { alimentazione } = l;
  if (alimentazione.tipo !== 'power_bank') return [];
  const [lungo, largo] = [
    Math.max(alimentazione.misureMm.l, alimentazione.misureMm.w),
    Math.min(alimentazione.misureMm.l, alimentazione.misureMm.w),
  ];
  const { h } = alimentazione.misureMm;
  const gioco = (posto.misure.lunghezza - lungo) / 2;
  const difetti: string[] = [];
  const serve = (vero: boolean, difetto: string) => {
    if (!vero) difetti.push(`power bank: ${difetto}`);
  };
  conMemoria((tieni) => {
    const { base, coperchio } = pezziVano(wasm, l, r, tieni);
    /** Il power bank nudo al centro del vano; `giu` lo allunga in basso: è il percorso d'ingresso. */
    const batteria = (giu = 0) => {
      const { finestraMm, misure } = posto;
      const x = finestraMm - misure.lunghezza / 2;
      return tieni(
        tieni(wasm.Manifold.cube([lungo, largo, h + giu])).translate([
          x - lungo / 2,
          -largo / 2,
          misure.fondo - giu,
        ]),
      );
    };
    const pb = batteria();
    serve(urto(base, batteria(100), tieni) < URTO_NULLO_MM3, 'non entra dal basso');
    serve(urto(coperchio, pb, tieni) < URTO_NULLO_MM3, 'urta il coperchio');
    serve(urto(coperchio, base, tieni) < URTO_NULLO_MM3, 'il coperchio urta la base');

    // Non esce: né dal fondo né di lato, nemmeno appoggiato a un angolo della finestra.
    const chiuso = tieni(base.add(coperchio));
    const mosso = (x: number, y: number, z: number) =>
      urto(chiuso, tieni(pb.translate([x, y, z])), tieni);
    serve(mosso(0, 0, -1) > 1, 'cade dal fondo');
    const d = gioco + 2;
    for (const [x, y] of [
      [d, 0],
      [d, gioco],
      [d, -gioco],
      [-d, 0],
      [0, d],
      [0, -d],
    ] as const)
      serve(mosso(x, y, 0) > 1, `esce verso ${x}, ${y}`);

    // Il coperchio si infila dalle linguette (y−), inclinato, e poi si chiude.
    const cerniera = [0, -posto.misure.larghezza / 2, 4] as const;
    const inclinato = (gradi: number, indietro: number) =>
      tieni(
        tieni(
          tieni(coperchio.translate([0, -cerniera[1], -cerniera[2]])).rotate([-gradi, 0, 0]),
        ).translate([0, cerniera[1] + indietro, cerniera[2]]),
      );
    for (const [gradi, indietro] of [
      [5, 2],
      [5, 1],
      [5, 0.3],
      [4, 0],
      [2, 0],
      [1, 0],
    ] as const)
      serve(
        urto(base, inclinato(gradi, indietro), tieni) < 1,
        `coperchio bloccato a ${gradi}°, ${indietro} mm`,
      );
    // Chiuso, dal lato delle linguette non scende, nemmeno spinto tutto dall'altra parte.
    const g = posto.misure.gioco;
    for (const y of [0, g])
      serve(
        urto(base, tieni(coperchio.translate([0, y, -1.5])), tieni) > 1,
        `le linguette non tengono (spinto di ${y} mm)`,
      );
  });
  return difetti;
}

const contesto = (l: ParametriLampada, paralume: ParametriParalume): ContestoBase => ({
  stampa: PROFILO_PREDEFINITO,
  fondoParalume: l.tipo === 'terra' ? fondoParalume(paralume) : null,
  stabilita: null,
  batteria: null,
  luce: null,
});

/** Scarto ammesso tra il disegno e la mesh, in pianta (mm). */
const SCARTO_MM = 0.1;

/** Tutti i difetti della base (standard o disegnata) di questa lampada. */
export function difettiBase(
  wasm: ManifoldToplevel,
  scelta: ParametriLampada,
  paralume: ParametriParalume,
  qualita: Qualita = 'anteprima',
): string[] {
  const c = contesto(scelta, paralume);
  const disegnata = scelta.base.modo === 'personalizzata';
  const l = disegnata ? correggiBase(scelta, c) : scelta;
  const difetti: string[] = [];
  const serve = (vero: boolean, difetto: string) => {
    if (!vero) difetti.push(difetto);
  };
  const esiti = controllaBase(l, c);
  if (disegnata)
    for (const e of esiti) serve(e.esito !== 'corretta', `la regola ${e.id} resta da correggere`);

  const r = generaSupporto(wasm, scelta, paralume, qualita);
  /** Raggio relativo a una quota: tra due anelli la mesh va dritta, anche con la curva. */
  const raggioA = (z: number, H: number, raggioMm: number) => {
    const { fianco } = l.base.personalizzata;
    const quote = quoteFianco(fianco, H, raggioMm, QUALITA[qualita].passoVerticaleMm);
    const i = Math.max(
      1,
      quote.findIndex((h) => h >= z / H),
    );
    const [a, b] = [quote[i - 1] ?? 0, quote[i] ?? 1];
    const [ra, rb] = [raggioFianco(fianco, a), raggioFianco(fianco, b)];
    return ra + ((rb - ra) * (z / H - a)) / (b - a);
  };
  for (const p of r.parti) {
    serve(verificaVarieta(p).manifold, `${p.tipo}: mesh aperta`);
    serve(p.volumeMm3 > 0, `${p.tipo}: vuoto`);
  }
  const steli = ['segmento_stelo', 'segmento_stelo_alto', 'adattatore_tubo'];
  for (const p of r.parti)
    if (!steli.includes(p.tipo))
      serve(p.stampa.areaSbalziMm2 <= AREA_SBALZI_TOLLERATA_MM2, `${p.tipo}: sbalzi`);
  const posto = postoVano(l, c.fondoParalume);
  if (l.alimentazione.tipo === 'power_bank') {
    const entra = esiti.find((e) => e.id === 'batteria')?.esito === 'ok';
    serve(entra === !r.avvisi.includes('power_bank_non_entra'), 'regola e geometria in disaccordo');
    serve(entra === (posto !== null), 'regola e posto del vano in disaccordo');
    const correzione = esiti.find((e) => e.id === 'batteria')?.correzione;
    if (correzione) {
      const sistemata = { ...l, ...correzione };
      const dopo = generaSupporto(wasm, sistemata, paralume, qualita);
      serve(
        !dopo.avvisi.includes('power_bank_non_entra'),
        '«Sistema» non fa entrare il power bank',
      );
    }
  }
  // La sabbia: o il vano c'è, o la geometria lo dice e la regola propone di toglierla.
  if (l.tipo !== 'terra' && l.base.zavorra === 'cavita_sabbia') {
    const sabbiaFatta = !r.avvisi.includes('sabbia_non_entra');
    serve(sabbiaFatta === (r.zavorra !== null), 'la geometria tace sulla sabbia');
    const spazio = controllaBase(l, { ...c, sabbiaFatta }).filter(
      (e) => e.id === 'cavo' || e.id === 'sabbia',
    );
    serve(
      spazio.length === 1 && (spazio[0]?.esito === 'ok') === sabbiaFatta,
      'regola e geometria in disaccordo sulla sabbia',
    );
    if (!sabbiaFatta)
      serve(spazio[0]?.correzione?.base?.zavorra === 'nessuna', '«Sistema» non toglie la sabbia');
  }
  const corpo = r.parti.find((p) => p.tipo === 'base' || p.tipo === 'zoccolo');
  if (!corpo) return [...difetti, 'manca la base'];

  conMemoria((tieni) => {
    const m = misureSupporto(l);
    const s = tieni(solidoDi(wasm, corpo));
    const intero = Math.max(...s.decompose().map((x) => tieni(x).volume()));
    serve(Math.abs(intero - s.volume()) < 1, 'base in più pezzi');
    const H = s.boundingBox().max[2];
    const direzione = direzioneUscita(l);
    const cilindro = (raggio: number, da: number, a: number) =>
      tieni(tieni(wasm.Manifold.cylinder(a - da, raggio, raggio, 64)).translate([0, 0, da]));
    const libero = (pezzo: Manifold, nome: string) =>
      serve(urto(s, pezzo, tieni) < URTO_NULLO_MM3, `${nome}: non c’è posto`);

    // ── Pezzi ──
    const sabbia = r.parti.find((p) => p.tipo === 'coperchio_zavorra');
    if (sabbia) libero(tieni(solidoDi(wasm, sabbia)), 'coperchio della sabbia');
    if (l.alimentazione.tipo === 'filo') {
      const raggio = m.passacavo / 2 - 0.1;
      libero(
        tieni(
          tieni(
            tieni(tieni(wasm.Manifold.cylinder(600, raggio, raggio, 32)).rotate([0, 90, 0])).rotate(
              [0, 0, direzione],
            ),
          ).translate([0, 0, m.passacavo / 2]),
        ),
        'cavo di rete',
      );
    }
    const fondoIncasso = posto?.posizione === 'sotto' ? posto.misure.cima : 0;
    if (l.tipo === 'terra') {
      const fondo = tieni(new wasm.CrossSection([fondoParalume(paralume)]));
      libero(
        tieni(
          tieni(wasm.Manifold.extrude(fondo, 10)).translate([0, 0, H - BORDO_ZOCCOLO_MM + 0.01]),
        ),
        'paralume',
      );
      // Il bordo del paralume appoggia: sotto c'è materiale per gran parte del giro.
      const bordo = tieni(
        fondo.subtract(tieni(fondo.offset(-paralume.parete.spessoreMm, 'Round', 2, 64))),
      );
      const sotto = tieni(s.slice(H - BORDO_ZOCCOLO_MM - 0.05));
      serve(
        tieni(sotto.intersect(bordo)).area() > 0.6 * bordo.area(),
        'il paralume non appoggia sulla base',
      );
      const raggioDado = Math.min(m.incasso.diametro / 2, 1000) - 0.1;
      const spazio = tieni(tieni(wasm.CrossSection.circle(raggioDado, 64)).intersect(fondo));
      const dentro = tieni(spazio.offset(-paralume.parete.spessoreMm, 'Round', 2, 64));
      libero(
        tieni(
          tieni(wasm.Manifold.extrude(dentro, H - fondoIncasso)).translate([0, 0, fondoIncasso]),
        ),
        'dado sotto la crociera',
      );
    } else {
      const innesto = innestoBase(l, m);
      const centro = raggioCentro(innesto, m);
      if (innesto) {
        const raggio = 'giunto' in innesto ? innesto.giunto.raggioNucleo : centro;
        libero(cilindro(raggio - 0.05, H - m.incastro, H + 5), 'stelo');
        libero(cilindro(m.passacavo / 2, 0, H), 'cavo nel centro');
      } else {
        libero(cilindro(5, 0, H + 5), 'tubetto');
        libero(cilindro(centro - 0.1, 0, fondoIncasso + m.incasso.profondita), 'dado');
      }
    }
    if (posto) difetti.push(...difettiPowerBank(wasm, l, r, posto));

    // ── Pareti ──
    const esternoA = (z: number): CrossSection => {
      const pianta = piantaEffettiva(l);
      if (l.tipo === 'terra' && (!disegnata || pianta.tipo === 'segue_paralume')) {
        const fondo = tieni(new wasm.CrossSection([fondoParalume(paralume)]));
        const largo = tieni(
          fondo.offset(m.gioco + m.parete, 'Round', 2, QUALITA[qualita].segmenti),
        );
        const lontano = Math.max(
          ...largo
            .toPolygons()
            .flat()
            .map(([x, y]) => Math.hypot(x, y)),
        );
        return disegnata ? tieni(largo.scale(raggioA(z, H, lontano))) : largo;
      }
      if (!disegnata) {
        const { forma, diametroMm: d } = l.base;
        return tieni(
          forma === 'quadrata'
            ? wasm.CrossSection.square([d, d], true)
            : wasm.CrossSection.circle(d / 2, QUALITA[qualita].segmenti),
        );
      }
      const raggio = (l.base.diametroMm / 2) * raggioA(z, H, l.base.diametroMm / 2);
      return tieni(
        new wasm.CrossSection([
          contornoPianta(pianta, QUALITA[qualita].segmenti).contorno.map(
            ([x, y]): [number, number] => [x * raggio, y * raggio],
          ),
        ]),
      );
    };
    /** Aperture volute nel fianco: canale del cavo e finestra di ricarica. */
    const uscita = (() => {
      const larga =
        l.alimentazione.tipo === 'filo' ? m.passacavo : posto ? posto.misure.finestra : 0;
      if (!larga) return null;
      const da = posto ? posto.finestraMm - 1.5 : 0;
      const striscia = tieni(wasm.CrossSection.square([1000, larga + 0.1]));
      return tieni(tieni(striscia.translate([da, -larga / 2 - 0.05])).rotate(direzione));
    })();
    for (const t of [0.02, 0.12, 0.25, 0.4, 0.55, 0.7, 0.85, 0.98]) {
      const z = t * H;
      const esterno = esternoA(z);
      const sezione = tieni(s.slice(z));
      const sporge = tieni(sezione.subtract(tieni(esterno.offset(SCARTO_MM)))).area();
      serve(sporge < 20, `a ${t}: sporge dal disegno di ${sporge.toFixed(1)} mm²`);
      let vuoto = tieni(esterno.subtract(sezione));
      const tutto = tieni(tieni(vuoto.offset(-SCARTO_MM)).offset(SCARTO_MM));
      if (uscita) vuoto = tieni(vuoto.subtract(uscita));
      const pulito = tieni(tieni(vuoto.offset(-SCARTO_MM)).offset(SCARTO_MM));
      const conParete = tieni(pulito.offset(PARETE_MINIMA_MM - SCARTO_MM));
      const fuori = tieni(conParete.subtract(esterno)).area();
      serve(fuori < 0.05, `a ${t}: fianco sottile (${fuori.toFixed(2)} mm²)`);
      // Tra due vuoti: ciò che sparisce allargandoli di mezza parete è più sottile di una parete.
      const mezza = PARETE_MINIMA_MM / 2 - 0.02;
      const chiuso = tieni(tieni(tutto.offset(mezza, 'Round')).offset(-mezza - 0.02, 'Round'));
      // Le punte di materiale tra due lati della stella e quelle accanto al canale sono
      // spigoli, non pareti: si conta ogni zona da sola.
      const zone = tieni(
        tieni(tieni(chiuso.subtract(tutto)).intersect(esterno)).offset(-0.2, 'Round'),
      ).decompose();
      const sottile = Math.max(0, ...zone.map((c) => tieni(c).area()));
      serve(sottile < 4, `a ${t}: parete interna sottile (${sottile.toFixed(2)} mm²)`);
    }
  });
  return difetti;
}
