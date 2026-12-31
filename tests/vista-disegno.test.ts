import { beforeEach, describe, expect, it } from 'vitest';
import { calcolaQuote, type PuntiQuote } from '../src/render/quoteDisegno.ts';
import { inDisegno, lampadaIlluminata, puoIlluminare } from '../src/render/vistaDisegno.ts';
import { ID_STEP, useApp, type IdStep } from '../src/store/progetto.ts';

const app = () => useApp.getState();
const vai = (id: IdStep) => app().vaiAStep(ID_STEP.indexOf(id));

describe('disegno a linee o lampada accesa', () => {
  beforeEach(() => app().nuovoProgetto());

  it('un progetto nuovo parte dal disegno, anche con la lampadina di partenza accesa', () => {
    expect(puoIlluminare(app())).toBe(true);
    expect(inDisegno(app(), 'lampada')).toBe(true);
    expect(lampadaIlluminata(app(), 'lampada')).toBe(false);
  });

  it('cambiare la forma non esce dal disegno; scegliere luce o materiale sì', () => {
    app().aggiornaSezione('paralume', { altezzaMm: 180 });
    expect(inDisegno(app(), 'lampada')).toBe(true);
    app().aggiornaSezione('materiale', { zone: [] });
    expect(inDisegno(app(), 'lampada')).toBe(false);
    app().impostaVistaDisegno(true);
    app().aggiornaSezione('lampadina', { intensita: 0.5 });
    expect(lampadaIlluminata(app(), 'lampada')).toBe(true);
  });

  it('con la lampada spenta o senza lampadina torna il disegno, tranne nel materiale', () => {
    for (const modifica of [{ acceso: false }, { acceso: true, bulbId: null }]) {
      app().aggiornaSezione('lampadina', modifica);
      vai('forma');
      expect(puoIlluminare(app())).toBe(false);
      expect(inDisegno(app(), 'lampada')).toBe(true);
      vai('materiale');
      expect(inDisegno(app(), 'lampada')).toBe(false);
    }
  });

  it('la stanza non è mai un disegno; un altro progetto riparte dal disegno', () => {
    expect(inDisegno(app(), 'stanza')).toBe(false);
    expect(lampadaIlluminata(app(), 'stanza')).toBe(true);
    app().impostaVistaDisegno(false);
    app().apriProgetto(app().progetto, 'salvato');
    expect(inDisegno(app(), 'lampada')).toBe(true);
  });
});

describe('quote del disegno', () => {
  const punti: PuntiQuote = {
    bassoSinistra: [200, 400],
    bassoDestra: [400, 400],
    altoSinistra: [200, 100],
    altoDestra: [400, 100],
    asseBasso: [300, 440],
    asseAlto: [300, 100],
    fondoY: 460,
    sinistraX: 180,
    totale: true,
  };

  it('altezza a destra, diametro sotto, totale a sinistra, ognuno a metà della sua linea', () => {
    const q = calcolaQuote(punti, 700, 600);
    expect(q.altezza[0]).toBeGreaterThan(400);
    expect(q.altezza[1]).toBe(250);
    expect(q.diametro[0]).toBe(300);
    expect(q.diametro[1]).toBeGreaterThan(460);
    expect(q.totale?.[0]).toBeLessThan(180);
    expect(q.totale?.[1]).toBe(270);
    expect(q.linee + q.asse).not.toContain('NaN');
  });

  it('su uno schermo stretto i numeri restano dentro e il totale si omette', () => {
    const q = calcolaQuote({ ...punti, sinistraX: 60 }, 420, 470);
    expect(q.altezza[0]).toBeLessThanOrEqual(420 - 50);
    expect(q.diametro[1]).toBeLessThanOrEqual(470);
    expect(q.totale).toBeNull();
    expect(calcolaQuote({ ...punti, totale: false }, 700, 600).totale).toBeNull();
  });
});
