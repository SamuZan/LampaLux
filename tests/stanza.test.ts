import { describe, expect, it } from 'vitest';
import { descrizioneStanza, vistaPerStep } from '../src/render/descrizioneAnteprima.ts';
import {
  albedoSuperficie,
  angoliArredo,
  angoloPiano,
  apertureSovrapposte,
  creaApertura,
  creaArredo,
  daScena,
  direzioneAzimut,
  inquadraturaPianta,
  inScena,
  MARGINI_PIANTA_PX,
  limitaApertura,
  limitaArredo,
  luminanzaLineare,
  pannelliOscurante,
  pannelliParete,
  posizioneLampada,
  puntoSottoArredo,
  quadPavimento,
  quadSoffitto,
  quadSuParete,
  quotaAppoggio,
  rettangoloApertura,
  sistemaParete,
  type Apertura,
  type Punto3,
  type Rettangolo,
  type Stanza,
} from '../src/render/stanza.ts';
import { creaProgettoPredefinito } from '../src/store/predefiniti.ts';
import { ID_STEP } from '../src/store/progetto.ts';
import { PARETI } from '../src/store/schema.ts';

/** Geometria della stanza (src/render/stanza.ts, compito 5.1). */

const progetto = creaProgettoPredefinito('Prova');
const stanza = (modifiche: Partial<Stanza> = {}): Stanza => ({
  ...progetto.stanza,
  larghezzaM: 5,
  profonditaM: 3,
  altezzaM: 2.7,
  ...modifiche,
});

const sottrai = (a: Punto3, b: Punto3): Punto3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const vettoriale = (a: Punto3, b: Punto3): Punto3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
const normaleQuad = ([a, b, c]: Punto3[]): Punto3 =>
  vettoriale(sottrai(b as Punto3, a as Punto3), sottrai(c as Punto3, b as Punto3));
const area = (r: Rettangolo) => (r.u1 - r.u0) * (r.v1 - r.v0);
const finestra = (modifiche: Partial<Apertura> = {}): Apertura => ({
  ...creaApertura('finestra', 'frontale', stanza()),
  ...modifiche,
});

describe('sistema delle pareti', () => {
  const s = stanza();
  it.each(PARETI)(
    'parete %s: normale verso il centro, u da sinistra a destra vista dall’interno',
    (parete) => {
      const p = sistemaParete(parete, s.larghezzaM, s.profonditaM);
      // Il centro della stanza sta dal lato della normale.
      const centro = [s.larghezzaM / 2 - p.origine[0], s.profonditaM / 2 - p.origine[1]] as const;
      expect(centro[0] * p.normale[0] + centro[1] * p.normale[1]).toBeGreaterThan(0);
      // Chi guarda la parete dall'interno ha la destra = direzione ruotata in senso orario di −normale.
      const sguardo = [-p.normale[0], -p.normale[1]] as const;
      expect(sguardo[1]).toBeCloseTo(p.direzione[0], 12);
      expect(-sguardo[0]).toBeCloseTo(p.direzione[1], 12);
      // La fine della parete è un angolo della stanza.
      const fine = [
        p.origine[0] + p.direzione[0] * p.lunghezza,
        p.origine[1] + p.direzione[1] * p.lunghezza,
      ];
      expect([0, s.larghezzaM]).toContain(fine[0]);
      expect([0, s.profonditaM]).toContain(fine[1]);
    },
  );

  it('le pareti si susseguono: la fine di una è l’inizio della successiva', () => {
    const ordine = ['frontale', 'sinistra', 'posteriore', 'destra'] as const;
    ordine.forEach((parete, i) => {
      const p = sistemaParete(parete, 5, 3);
      const dopo = sistemaParete(ordine[(i + 1) % 4] ?? 'frontale', 5, 3);
      const fine = [
        p.origine[0] + p.direzione[0] * p.lunghezza,
        p.origine[1] + p.direzione[1] * p.lunghezza,
      ];
      expect(fine).toEqual([dopo.origine[0], dopo.origine[1]]);
    });
  });

  it('pareti, pavimento e soffitto hanno la faccia verso l’interno, anche nella scena three.js', () => {
    const s3 = stanza();
    const centro: Punto3 = [s3.larghezzaM / 2, s3.profonditaM / 2, s3.altezzaM / 2];
    const quad = [
      ...PARETI.map((parete) =>
        quadSuParete(sistemaParete(parete, s3.larghezzaM, s3.profonditaM), {
          u0: 0.5,
          u1: 1.5,
          v0: 0.5,
          v1: 1.5,
        }),
      ),
      quadPavimento(s3),
      quadSoffitto(s3),
    ];
    for (const q of quad) {
      const n = normaleQuad(q);
      const versoCentro = sottrai(centro, q[0] as Punto3);
      expect(n[0] * versoCentro[0] + n[1] * versoCentro[1] + n[2] * versoCentro[2]).toBeGreaterThan(
        0,
      );
      // inScena è una rotazione: la normale dei punti trasformati è la normale trasformata.
      const nScena = normaleQuad(q.map(inScena));
      inScena(n).forEach((x, k) => expect(nScena[k]).toBeCloseTo(x, 12));
    }
  });

  it('inquadraturaPianta: la stanza sta tutta fuori dai margini, al centro dello spazio libero', () => {
    const { sopra, sotto, lati } = MARGINI_PIANTA_PX;
    for (const [l, p, w, h] of [
      [5, 6, 703, 595],
      [5, 4, 375, 400],
      [1.2, 5, 1200, 500],
    ] as const) {
      const { zoom, scostamentoM } = inquadraturaPianta({ larghezzaM: l, profonditaM: p }, w, h);
      expect(l * zoom).toBeLessThanOrEqual(w - 2 * lati);
      expect(p * zoom).toBeLessThanOrEqual(h - sopra - sotto);
      // Centro della stanza sullo schermo (pixel dall'alto): la camera è spostata verso +z, che
      // sullo schermo è in basso, quindi la stanza sale di scostamento × zoom.
      const centroY = h / 2 - scostamentoM * zoom;
      expect(centroY).toBeCloseTo(sopra + (h - sopra - sotto) / 2, 9);
    }
  });

  it('direzioneAzimut: la parete frontale guarda (−y) verso l’orientamento', () => {
    const vicino = (p: readonly number[], q: readonly number[]) =>
      p.forEach((x, k) => expect(x).toBeCloseTo(q[k] ?? NaN, 12));
    // Orientamento = azimut della parete frontale verso l'esterno: è sempre −y.
    for (const o of [0, 37, 90, 180, 270]) vicino(direzioneAzimut(o, o), [0, -1]);
    // Frontale verso nord: il nord è −y, l'est è a destra di chi guarda fuori (−x).
    vicino(direzioneAzimut(0, 0), [0, -1]);
    vicino(direzioneAzimut(0, 90), [-1, 0]);
    // Frontale verso est: il nord è +x, il sud −x, l'ovest dietro (+y).
    vicino(direzioneAzimut(90, 0), [1, 0]);
    vicino(direzioneAzimut(90, 180), [-1, 0]);
    vicino(direzioneAzimut(90, 270), [0, 1]);
  });

  it('daScena è l’inverso di inScena', () => {
    const p: Punto3 = [1.2, 3.4, 0.75];
    expect(daScena(inScena(p))).toEqual(p);
    expect(inScena(daScena(p))).toEqual(p);
  });

  it('angoloPiano: 0 lungo x, 90° lungo y', () => {
    expect(angoloPiano([1, 0])).toBe(0);
    expect(angoloPiano([0, 1])).toBeCloseTo(Math.PI / 2, 12);
  });
});

describe('pannelli della parete con le aperture', () => {
  it('senza aperture la parete è un solo pannello', () => {
    expect(pannelliParete(4, 2.7, [])).toEqual([{ u0: 0, u1: 4, v0: 0, v1: 2.7 }]);
  });

  it('i pannelli coprono la parete tranne i buchi, senza sovrapporsi ai buchi', () => {
    const finestraBuco: Rettangolo = { u0: 0.5, u1: 1.7, v0: 0.9, v1: 2.3 };
    const portaBuco: Rettangolo = { u0: 2.5, u1: 3.3, v0: 0, v1: 2.1 }; // sul pavimento
    const buchi = [finestraBuco, portaBuco];
    const pannelli = pannelliParete(4, 2.7, buchi);
    const totale = pannelli.reduce((s, r) => s + area(r), 0);
    expect(totale).toBeCloseTo(4 * 2.7 - area(finestraBuco) - area(portaBuco), 10);
    for (const p of pannelli) {
      for (const b of buchi) {
        const sovrapposti = p.u0 < b.u1 && b.u0 < p.u1 && p.v0 < b.v1 && b.v0 < p.v1;
        expect(sovrapposti).toBe(false);
      }
    }
  });

  it('aperture sovrapposte: si toglie la loro unione, una volta sola', () => {
    const buchi: Rettangolo[] = [
      { u0: 1, u1: 2, v0: 1, v1: 2 },
      { u0: 1.5, u1: 2.5, v0: 1, v1: 2 },
    ];
    const totale = pannelliParete(4, 3, buchi).reduce((s, r) => s + area(r), 0);
    expect(totale).toBeCloseTo(12 - 1.5, 10);
  });

  it('un buco che esce dalla parete viene tagliato ai bordi', () => {
    const totale = pannelliParete(4, 3, [{ u0: 3, u1: 6, v0: 0, v1: 1 }]).reduce(
      (s, r) => s + area(r),
      0,
    );
    expect(totale).toBeCloseTo(12 - 1, 10);
  });
});

describe('aperture', () => {
  it('creaApertura: al centro della parete, dentro la stanza', () => {
    const s = stanza();
    const f = creaApertura('finestra', 'sinistra', s);
    expect(f.posizioneM + f.larghezzaM / 2).toBeCloseTo(s.profonditaM / 2, 10);
    expect(f.altezzaDalPavimentoM + f.altezzaM).toBeLessThanOrEqual(s.altezzaM);
    const p = creaApertura('porta', 'frontale', s);
    expect(p.altezzaDalPavimentoM).toBe(0);
    expect(p.id).not.toBe(creaApertura('porta', 'frontale', s).id);
  });

  it('limitaApertura riporta nella parete un’apertura troppo grande o fuori posto', () => {
    const s = stanza({ larghezzaM: 2, altezzaM: 2.4 });
    const a = limitaApertura(
      finestra({ larghezzaM: 5, posizioneM: 4, altezzaM: 3, altezzaDalPavimentoM: 1 }),
      s,
    );
    const r = rettangoloApertura(a);
    expect(r.u0).toBeGreaterThanOrEqual(0);
    expect(r.u1).toBeLessThanOrEqual(2);
    expect(r.v1).toBeLessThanOrEqual(2.4);
    expect(r.v0).toBeGreaterThanOrEqual(0);
  });

  it('le porte partono sempre dal pavimento', () => {
    const porta = { ...creaApertura('porta', 'destra', stanza()), altezzaDalPavimentoM: 0.5 };
    expect(limitaApertura(porta, stanza()).altezzaDalPavimentoM).toBe(0);
  });

  it('un’apertura già valida non cambia', () => {
    const f = finestra();
    expect(limitaApertura(f, stanza())).toEqual(f);
  });

  it('apertureSovrapposte trova solo le coppie sulla stessa parete', () => {
    const a = finestra({ id: 'a', posizioneM: 1 });
    const b = finestra({ id: 'b', posizioneM: 1.5 });
    const c = { ...finestra({ id: 'c', posizioneM: 1 }), parete: 'posteriore' as const };
    expect(apertureSovrapposte(stanza({ aperture: [a, b, c] }))).toEqual([['a', 'b']]);
  });

  it('tenda e tapparella coprono la parte chiusa dell’apertura', () => {
    const base = finestra({ larghezzaM: 1.2, altezzaM: 1.4 });
    const coperta = (a: Apertura) =>
      pannelliOscurante(a).reduce((s, r) => s + area(r), 0) / (a.larghezzaM * a.altezzaM);
    expect(coperta({ ...base, oscurante: { tipo: 'tenda', apertura: 0.25 } })).toBeCloseTo(
      0.75,
      10,
    );
    expect(coperta({ ...base, oscurante: { tipo: 'tapparella', apertura: 0.6 } })).toBeCloseTo(
      0.4,
      10,
    );
    expect(pannelliOscurante({ ...base, oscurante: { tipo: 'tenda', apertura: 1 } })).toEqual([]);
    expect(pannelliOscurante({ ...base, oscurante: { tipo: 'nessuno', apertura: 0 } })).toEqual([]);
    // La tapparella scende dall'alto.
    const [t] = pannelliOscurante({ ...base, oscurante: { tipo: 'tapparella', apertura: 0.6 } });
    expect(t?.v1).toBe(1.4);
  });
});

describe('arredi', () => {
  it('creaArredo: al centro della stanza', () => {
    const a = creaArredo('tavolo', stanza());
    expect([a.xM, a.yM]).toEqual([2.5, 1.5]);
  });

  it('ruotato di 90° scambia larghezza e profondità', () => {
    const a = { ...creaArredo('letto', stanza()), rotazioneDeg: 90 };
    const xs = angoliArredo(a).map(([x]) => x);
    expect(Math.max(...xs) - Math.min(...xs)).toBeCloseTo(a.profonditaM, 10);
    expect(puntoSottoArredo(a, a.xM, a.yM + a.larghezzaM / 2 - 0.01)).toBe(true);
    // Lungo y ora c'è la larghezza (1,6 m), non la profondità (2 m).
    expect(puntoSottoArredo(a, a.xM, a.yM + a.profonditaM / 2 - 0.01)).toBe(false);
  });

  it('limitaArredo tiene tutti gli angoli dentro le pareti', () => {
    const s = stanza();
    const a = limitaArredo({ ...creaArredo('divano', s), xM: 0, yM: 10, rotazioneDeg: 30 }, s);
    for (const [x, y] of angoliArredo(a)) {
      expect(x).toBeGreaterThanOrEqual(-1e-9);
      expect(x).toBeLessThanOrEqual(s.larghezzaM + 1e-9);
      expect(y).toBeGreaterThanOrEqual(-1e-9);
      expect(y).toBeLessThanOrEqual(s.profonditaM + 1e-9);
    }
  });
});

describe('lampada nella stanza', () => {
  const tavolo = { ...creaArredo('tavolo', stanza()), id: 't', xM: 1, yM: 1 };

  it('quota: pavimento, piano di un arredo o soffitto per le sospensioni', () => {
    const s = stanza({ arredi: [tavolo] });
    expect(quotaAppoggio(s, 'tavolo', 1, 1)).toBe(tavolo.altezzaM);
    expect(quotaAppoggio(s, 'terra', 4, 2)).toBe(0);
    expect(quotaAppoggio(s, 'sospensione', 1, 1)).toBe(s.altezzaM);
  });

  it('il centro resta dentro le pareti con l’ingombro della lampada', () => {
    const s = stanza();
    expect(posizioneLampada(s, 'terra', 0.2, -3, 9)).toEqual({ xM: 0.2, yM: 2.8, zM: 0 });
    // Ingombro più grande della stanza: la lampada sta al centro.
    expect(posizioneLampada(s, 'terra', 4, 1, 1)).toMatchObject({ xM: 2.5, yM: 1.5 });
  });

  it('la quota segue gli arredi anche senza trascinare', () => {
    const s = stanza({ arredi: [tavolo], lampada: { xM: 1, yM: 1, zM: 0, rotazioneDeg: 0 } });
    expect(posizioneLampada(s, 'tavolo', 0.1).zM).toBe(tavolo.altezzaM);
  });
});

describe('colore delle superfici', () => {
  it('la luminanza del colore è uguale alla riflettanza', () => {
    for (const [hex, rho] of [
      ['#ffffff', 0.8],
      ['#c9a77c', 0.4],
      ['#ff0000', 0.8], // tinta satura e chiara: va schiarita verso il bianco
      ['#204080', 0.05],
      ['#000000', 0.3], // nero: diventa grigio
    ] as const) {
      const c = albedoSuperficie(hex, rho);
      expect(luminanzaLineare(c)).toBeCloseTo(rho, 6);
      c.forEach((x) => {
        expect(x).toBeGreaterThanOrEqual(0);
        expect(x).toBeLessThanOrEqual(1 + 1e-12);
      });
    }
  });

  it('la tinta resta la stessa quando non serve schiarirla', () => {
    const [r, g, b] = albedoSuperficie('#c9a77c', 0.2);
    const [r2, g2, b2] = albedoSuperficie('#c9a77c', 0.4);
    expect(r2 / r).toBeCloseTo(2, 10);
    expect(g2 / g).toBeCloseTo(2, 10);
    expect(b2 / b).toBeCloseTo(2, 10);
  });
});

describe('anteprima della stanza', () => {
  it('la stanza si vede negli step della stanza e della simulazione', () => {
    expect(ID_STEP.filter((id) => vistaPerStep(id) === 'stanza')).toEqual([
      'stanza',
      'simulazione',
    ]);
  });

  it('la descrizione per i lettori di schermo conta aperture e arredi', () => {
    const s = stanza({
      aperture: [finestra(), finestra({ id: 'f2' }), creaApertura('porta', 'destra', stanza())],
      arredi: [creaArredo('letto', stanza())],
    });
    const testo = descrizioneStanza(s, progetto.lampada, progetto.paralume, true);
    expect(testo).toContain('Finestre: 2, porte: 1, arredi: 1');
    expect(testo).toContain('larga 5,00 m');
  });
});
