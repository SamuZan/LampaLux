import { describe, expect, it } from 'vitest';
import { livelloImmagineIntero, nuovoLivelloTesto } from '../src/store/predefiniti.ts';
import {
  adattaAlTesto,
  conMisura,
  geometriaMm,
  localeAMondo,
  misureImmagineNuova,
  pizzica,
  ridimensionaDaAngolo,
  ruotaDi,
  ruotaVerso,
  scalaDi,
  spostaDi,
} from '../src/ui/trasformaLivelli.ts';

/** Trasformazioni dell'editor 2D della litofania (src/ui/EditorLivelli.tsx). */

const s = { giroMm: 400, altezzaMm: 200 };
const base = { ...livelloImmagineIntero('data:image/png;base64,AA'), u: 0.5, v: 0.5 };
/** 100 × 50 mm al centro. */
const quadro = { ...base, larghezza: 0.25, altezza: 0.25, proporzioniBloccate: false };

const vicino = (a: number, b: number, cifre = 6) => expect(a).toBeCloseTo(b, cifre);

describe('editor dei livelli: spostare e ruotare', () => {
  it('sposta in mm e passa la cucitura', () => {
    const l = spostaDi(quadro, s, 40, -20);
    vicino(l.u, 0.6);
    vicino(l.v, 0.4);
    const oltre = spostaDi({ ...quadro, u: 0.95 }, s, 40, 0);
    vicino(oltre.u, 0.05);
  });

  it('la maniglia sopra il centro dà la rotazione antioraria', () => {
    // Puntatore a sinistra del centro: la cima del livello guarda a sinistra = +90°.
    vicino(ruotaVerso(quadro, s, { x: 100, y: 100 }).rotazioneDeg, 90);
    vicino(ruotaVerso(quadro, s, { x: 300, y: 100 }).rotazioneDeg, -90);
    vicino(ruotaVerso(quadro, s, { x: 230, y: 160 }, 15).rotazioneDeg, -30);
    expect(ruotaDi({ ...quadro, rotazioneDeg: 175 }, 10).rotazioneDeg).toBe(-175);
  });
});

describe('editor dei livelli: ridimensionare', () => {
  it("dall'angolo in alto a destra l'angolo opposto resta fermo", () => {
    const l = ridimensionaDaAngolo(quadro, s, { sx: 1, sy: 1 }, { x: 290, y: 140 }, false);
    const g = geometriaMm(l, s);
    vicino(g.w, 140);
    vicino(g.h, 65);
    vicino(g.cx - g.w / 2, 150);
    vicino(g.cy - g.h / 2, 75);
  });

  it('con le proporzioni bloccate il rapporto in mm resta quello di partenza', () => {
    const l = ridimensionaDaAngolo(quadro, s, { sx: 1, sy: 1 }, { x: 350, y: 130 }, true);
    const g = geometriaMm(l, s);
    vicino(g.w / g.h, 2);
    const fermo = localeAMondo(l, s, { x: -g.w / 2, y: -g.h / 2 });
    vicino(fermo.x, 150);
    vicino(fermo.y, 75);
  });

  it('funziona anche ruotato e non scende sotto le misure minime', () => {
    const ruotato = { ...quadro, rotazioneDeg: 90 };
    // Ruotato di 90°: l'angolo «in alto a destra» del livello è in alto a sinistra sul paralume.
    const angolo = localeAMondo(ruotato, s, { x: 50, y: 25 });
    const l = ridimensionaDaAngolo(ruotato, s, { sx: 1, sy: 1 }, angolo, false);
    vicino(geometriaMm(l, s).w, 100);
    vicino(geometriaMm(l, s).h, 50);
    const minimo = ridimensionaDaAngolo(quadro, s, { sx: 1, sy: 1 }, { x: -500, y: -500 }, false);
    expect(minimo.larghezza).toBeCloseTo(0.01);
    expect(minimo.altezza).toBeCloseTo(0.01);
  });

  it('i testi con le proporzioni bloccate scalano anche le lettere', () => {
    const testo = { ...nuovoLivelloTesto('Ciao'), dimensioneMm: 20 };
    expect(scalaDi(testo, s, 1.5).dimensioneMm).toBeCloseTo(30);
    const g = geometriaMm(testo, s);
    // L'angolo in alto a destra portato a (1,5 w, 1,5 h) dal centro: il doppio dall'angolo fermo.
    const angolo = localeAMondo(testo, s, { x: 1.5 * g.w, y: 1.5 * g.h });
    const doppio = ridimensionaDaAngolo(testo, s, { sx: 1, sy: 1 }, angolo, true);
    expect(doppio.dimensioneMm).toBeCloseTo(40);
    const libero = ridimensionaDaAngolo(testo, s, { sx: 1, sy: 1 }, angolo, false);
    expect(libero.dimensioneMm).toBe(20);
  });

  it('i campi numerici seguono il lucchetto', () => {
    const bloccato = conMisura({ ...quadro, proporzioniBloccate: true }, s, 'larghezza', 200);
    vicino(geometriaMm(bloccato, s).h, 100);
    const libero = conMisura(quadro, s, 'altezza', 80);
    vicino(geometriaMm(libero, s).w, 100);
    vicino(geometriaMm(libero, s).h, 80);
  });
});

describe('editor dei livelli: due dita', () => {
  it('allargando le dita scala, girandole ruota, spostandole sposta', () => {
    const da = [
      { x: 180, y: 100 },
      { x: 220, y: 100 },
    ] as const;
    const larghe = pizzica(quadro, s, da, [
      { x: 160, y: 100 },
      { x: 240, y: 100 },
    ]);
    vicino(geometriaMm(larghe, s).w, 200);
    vicino(larghe.u, 0.5);
    const girate = pizzica(quadro, s, da, [
      { x: 200, y: 80 },
      { x: 200, y: 120 },
    ]);
    vicino(girate.rotazioneDeg, 90);
    const spostate = pizzica(quadro, s, da, [
      { x: 190, y: 130 },
      { x: 230, y: 130 },
    ]);
    vicino(spostate.u, 0.525);
    vicino(spostate.v, 0.65);
  });
});

describe('editor dei livelli: misure iniziali', () => {
  it('il riquadro del testo segue righe, interlinea e corpo', () => {
    const testo = { ...nuovoLivelloTesto('Uno\nDue'), dimensioneMm: 10, interlinea: 1.5 };
    const l = adattaAlTesto(testo, s, 2);
    vicino(geometriaMm(l, s).w, 23);
    vicino(geometriaMm(l, s).h, 28);
    vicino(l.u, testo.u);
  });

  it("un'immagine nuova tiene le sue proporzioni ed entra nel giro", () => {
    const alta = misureImmagineNuova(s, 100, 200);
    vicino((alta.larghezza * s.giroMm) / (alta.altezza * s.altezzaMm), 0.5);
    vicino(alta.altezza, 0.5);
    const larghissima = misureImmagineNuova(s, 2000, 100);
    vicino(larghissima.larghezza, 0.9);
  });
});
