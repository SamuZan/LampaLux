import { STAMPANTE_PERSONALIZZATA, stampantePerId } from '../data/stampante.ts';
import { altezzaEffettivaMm } from '../geometry/supporto/regoleBase.ts';
import { formatta } from '../i18n/formatta.ts';
import testi from '../i18n/testi.ts';
import { lampadinaScelta } from '../render/luceLampadina.ts';
import { cctEffettiva, lumenStimati, regolazioni } from '../store/luce.ts';
import type { Progetto } from '../store/schema.ts';
import { nomeTexture } from '../ui/nomiTexture.ts';
import { formattaNumero } from '../ui/numeri.ts';

/**
 * Il valore di ogni sezione, scritto accanto al titolo come nel cartiglio di un disegno tecnico:
 * anche a sezione chiusa si legge che cosa contiene. Funzioni pure, testate in
 * tests/riassunti.test.ts.
 */

const t = testi.riassunti;
const f = testi.passoForma;
const g = testi.geometria;

/** Solo i decimali che servono: 1,6 e non 1,60. */
const corto = (v: number) => {
  const centesimi = Math.round(v * 100);
  return formattaNumero(v, centesimi % 100 === 0 ? 0 : centesimi % 10 === 0 ? 1 : 2);
};
const mm = (v: number) => formatta(t.mm, { v: corto(v) });
const tondo = (d: number, h: number) =>
  formatta(t.tondo, { d: formattaNumero(d, 0), h: formattaNumero(h, 0) });

type Paralume = Progetto['paralume'];
type Lampada = Progetto['lampada'];
type Stanza = Progetto['stanza'];

/** «Bambu Lab A1», ma «Original Prusa MK4S» invece di «Prusa Research Original Prusa MK4S». */
export const nomeStampante = (s: { marca: string; modello: string }) =>
  s.modello.includes(s.marca.split(' ')[0] ?? s.marca) ? s.modello : `${s.marca} ${s.modello}`;

export function riassuntoStampante(id: string): string {
  const stampante = id === STAMPANTE_PERSONALIZZATA ? undefined : stampantePerId(id);
  return stampante ? nomeStampante(stampante) : testi.passoTipo.stampante.personalizzata;
}

// ── Tipo ────────────────────────────────────────────────────────────────────

export function riassuntoBase(lampada: Lampada): string {
  const alta = altezzaEffettivaMm(lampada);
  if (lampada.tipo === 'terra') return formatta(t.alta, { v: formattaNumero(alta, 0) });
  const { modo, forma, diametroMm } = lampada.base;
  // Una base disegnata può avere qualsiasi contorno: si dice solo quanto è larga.
  return modo === 'standard' && forma === 'rotonda'
    ? tondo(diametroMm, alta)
    : formatta(t.largaAlta, { l: formattaNumero(diametroMm, 0), h: formattaNumero(alta, 0) });
}

export const riassuntoTexture = (lampada: Lampada) => nomeTexture(lampada.base.texture.sorgente);

export const riassuntoStelo = ({ piantana }: Lampada) =>
  tondo(piantana.diametroSteloMm, piantana.altezzaSteloMm);

export const riassuntoCavo = ({ sospensione }: Lampada) => mm(sospensione.lunghezzaCavoMm);

// ── Forma ───────────────────────────────────────────────────────────────────

export const riassuntoStampa = ({ parete }: Paralume) => t.stampa[parete.modalita];

export const riassuntoMisure = ({ diametroMm, altezzaMm }: Paralume) =>
  tondo(diametroMm, altezzaMm);

export const riassuntoProfilo = ({ profilo }: Paralume) => g.profili[profilo.tipo];

export const riassuntoSezione = ({ sezione }: Paralume) => g.sezioni[sezione.tipo];

export function riassuntoDecorazioni({ modificatori }: Paralume): string {
  const nomi: Readonly<Record<string, string | undefined>> = g.modificatori;
  const attivi = modificatori.filter((m) => m.attivo).map((m) => nomi[m.tipo] ?? m.tipo);
  return attivi.length === 0 ? t.nessuna : attivi.join(', ');
}

export const riassuntoFori = ({ pattern }: Paralume) =>
  pattern.ombra ? f.fori.ombra.opzione : g.pattern[pattern.tipo];

export function riassuntoParete({ parete }: Paralume): string {
  const spessore = mm(parete.spessoreMm);
  return parete.rilievo.attivo ? formatta(t.conRilievo, { spessore }) : spessore;
}

export const riassuntoAttacco = ({ attacco }: Paralume) =>
  // «E27», senza la spiegazione tra parentesi che serve solo per scegliere.
  attacco.integrato ? (f.attacco.tipi[attacco.tipo].split(' (')[0] ?? '') : t.nessuno;

export const riassuntoDiffusore = ({ diffusore }: Paralume) => (diffusore.attivo ? t.si : t.no);

// ── Lampadina ───────────────────────────────────────────────────────────────

export function riassuntoLuce(stato: Progetto['lampadina']): string | undefined {
  const lampadina = lampadinaScelta(stato);
  if (!lampadina) return undefined;
  const lumen = Math.round(lumenStimati(lampadina, stato));
  if (lumen === 0) return t.spenta;
  // Con una luce colorata la temperatura di colore non dice niente.
  const colorata = regolazioni(lampadina.control).colore && stato.bianco < 1;
  const cct = colorata ? null : cctEffettiva(lampadina, stato);
  const testoLumen = formattaNumero(lumen, 0);
  return cct === null
    ? formatta(t.lumen, { lumen: testoLumen })
    : formatta(t.lumenCct, { lumen: testoLumen, cct: formattaNumero(cct, 0) });
}

// ── Stanza ──────────────────────────────────────────────────────────────────

export const riassuntoStanza = ({ larghezzaM, profonditaM, altezzaM }: Stanza) =>
  formatta(t.stanza, { l: corto(larghezzaM), p: corto(profonditaM), h: corto(altezzaM) });

export function riassuntoAperture({ aperture }: Stanza): string {
  const finestre = aperture.filter((a) => a.tipo === 'finestra').length;
  const porte = aperture.length - finestre;
  const parti = [
    finestre > 0 && (finestre === 1 ? t.finestra : formatta(t.finestre, { n: finestre })),
    porte > 0 && (porte === 1 ? t.porta : formatta(t.porte, { n: porte })),
  ].filter(Boolean);
  return parti.length === 0 ? t.nessuna : parti.join(', ');
}

export const riassuntoArredi = ({ arredi }: Stanza) =>
  arredi.length === 0 ? t.nessuno : formattaNumero(arredi.length, 0);

export const riassuntoLuogo = ({ geo }: Pick<Stanza, 'geo'>) =>
  geo.citta.trim() ||
  (geo.latitudine === null || geo.longitudine === null ? t.daIndicare : t.indicato);
