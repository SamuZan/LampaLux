import { convertHsvToRgb, convertRgbToHsv, formatHex, parseHex } from 'culori/fn';
import {
  presetRiflettanzaPerId,
  presetStanzaPerId,
  type PresetStanza,
  type Superficie,
} from '../data/presetStanza.ts';
import {
  creaApertura,
  creaArredo,
  limitaApertura,
  limitaArredo,
  posizioneLampada,
  raggioIngombroLampada,
  sistemaParete,
  type Apertura,
  type Arredo,
  type Parete,
  type Stanza,
  type TipoArredo,
  type TipoLampada,
} from '../render/stanza.ts';
import { useApp } from './progetto.ts';
import type { Progetto } from './schema.ts';

/**
 * Azioni dello step 5 (stanza). Ogni modifica passa da una funzione pura `(stanza, …) → stanza`
 * che mantiene i valori validi con le funzioni di src/render/stanza.ts; le azioni esportate in
 * fondo (`applicaPreset`, `impostaMisure`, …) la applicano allo store `useApp`. L'interfaccia
 * usa solo le azioni e i limiti di questo file (docs/architettura.md, «Stanza: stato e azioni»).
 */

// ── Limiti dei campi ────────────────────────────────────────────────────────

export interface Limiti {
  min: number;
  max: number;
  passo: number;
}

/**
 * Limiti dei campi numerici fissi (scelte dell'interfaccia, non dati tecnici). I predefiniti
 * dei progetti nuovi stanno in src/store/predefiniti.ts.
 */
export const LIMITI_STANZA = {
  larghezzaM: { min: 1, max: 20, passo: 0.05 },
  profonditaM: { min: 1, max: 20, passo: 0.05 },
  altezzaM: { min: 2, max: 6, passo: 0.05 },
  riflettanza: { min: 0, max: 1, passo: 0.01 },
  /** Frazione dell'oscurante: 1 = tutto aperto. Nell'interfaccia si mostra in % (× 100). */
  aperturaOscurante: { min: 0, max: 1, passo: 0.05 },
  misuraArredoM: { min: 0.1, max: 5, passo: 0.05 },
  rotazioneDeg: { min: -180, max: 180, passo: 5 },
  latitudine: { min: -90, max: 90, passo: 0.0001 },
  longitudine: { min: -180, max: 180, passo: 0.0001 },
  orientamentoNordDeg: { min: 0, max: 359, passo: 1 },
} as const satisfies Record<string, Limiti>;

const PASSO_M = 0.01;
const limita = (x: number, { min, max }: Pick<Limiti, 'min' | 'max'>) =>
  Math.min(Math.max(x, min), max);

/** Limiti dei campi di un'apertura, che dipendono dalla parete e dall'altezza della stanza. */
export function limitiApertura(
  apertura: Apertura,
  stanza: Stanza,
): Record<'posizioneM' | 'larghezzaM' | 'altezzaM' | 'altezzaDalPavimentoM', Limiti> {
  const a = limitaApertura(apertura, stanza);
  const { lunghezza } = sistemaParete(a.parete, stanza.larghezzaM, stanza.profonditaM);
  return {
    posizioneM: { min: 0, max: Math.max(lunghezza - a.larghezzaM, 0), passo: PASSO_M },
    larghezzaM: { min: 0.1, max: Math.max(lunghezza - 0.1, 0.1), passo: PASSO_M },
    altezzaM: { min: 0.1, max: Math.max(stanza.altezzaM - 0.05, 0.1), passo: PASSO_M },
    altezzaDalPavimentoM: {
      min: 0,
      max: Math.max(stanza.altezzaM - 0.05 - a.altezzaM, 0),
      passo: PASSO_M,
    },
  };
}

/** Limiti della posizione (centro) di un arredo o della lampada. */
export function limitiPosizione(stanza: Stanza): Record<'xM' | 'yM', Limiti> {
  return {
    xM: { min: 0, max: stanza.larghezzaM, passo: PASSO_M },
    yM: { min: 0, max: stanza.profonditaM, passo: PASSO_M },
  };
}

// ── Contesto della lampada ──────────────────────────────────────────────────

/** Ciò che serve per tenere la lampada dentro la stanza e alla quota giusta. */
export interface ContestoLampada {
  tipo: TipoLampada;
  raggio: number;
}

export function contestoLampada(progetto: Progetto): ContestoLampada {
  return {
    tipo: progetto.lampada.tipo,
    raggio: raggioIngombroLampada(progetto.lampada, progetto.paralume),
  };
}

/**
 * Riporta tutto dentro la stanza dopo un cambio di misure o di arredi: aperture, arredi e
 * lampada (con la quota ricalcolata).
 */
export function normalizzaStanza(stanza: Stanza, contesto: ContestoLampada): Stanza {
  const conAperture: Stanza = {
    ...stanza,
    aperture: stanza.aperture.map((a) => limitaApertura(a, stanza)),
    arredi: stanza.arredi.map((a) => limitaArredo(a, stanza)),
  };
  const posizione = posizioneLampada(conAperture, contesto.tipo, contesto.raggio);
  return { ...conAperture, lampada: { ...conAperture.lampada, ...posizione } };
}

// ── Funzioni pure ───────────────────────────────────────────────────────────

/**
 * Stanza di un preset: misure, superfici, aperture, arredi e lampada del preset. La posizione
 * geografica resta quella attuale (non dipende dal tipo di stanza).
 */
export function stanzaDaPreset(
  id: PresetStanza['id'],
  attuale: Stanza,
  contesto: ContestoLampada,
): Stanza {
  const preset = presetStanzaPerId(id);
  if (!preset) return attuale;
  const misure = {
    larghezzaM: preset.larghezzaM,
    profonditaM: preset.profonditaM,
    altezzaM: preset.altezzaM,
  };
  const superficie = (s: Superficie): Stanza['superfici'][Superficie] => {
    const r = presetRiflettanzaPerId(preset.superfici[s]);
    return r
      ? { colore: r.colore, riflettanza: r.riflettanza, presetId: r.id }
      : attuale.superfici[s];
  };
  const stanza: Stanza = {
    ...attuale,
    preset: preset.id,
    ...misure,
    superfici: {
      pareti: superficie('pareti'),
      soffitto: superficie('soffitto'),
      pavimento: superficie('pavimento'),
    },
    aperture: preset.aperture.map(({ tipo, parete, ...campi }) => ({
      ...creaApertura(tipo, parete, misure),
      ...campi,
    })),
    arredi: preset.arredi.map(({ tipo, ...posizione }) => ({
      ...creaArredo(tipo, misure),
      ...posizione,
    })),
    lampada: { ...attuale.lampada, xM: preset.lampada.xM, yM: preset.lampada.yM },
  };
  return normalizzaStanza(stanza, contesto);
}

export type MisureModificabili = Partial<Pick<Stanza, 'larghezzaM' | 'profonditaM' | 'altezzaM'>>;

export function conMisure(
  stanza: Stanza,
  misure: MisureModificabili,
  contesto: ContestoLampada,
): Stanza {
  const nuova: Stanza = {
    ...stanza,
    larghezzaM: limita(misure.larghezzaM ?? stanza.larghezzaM, LIMITI_STANZA.larghezzaM),
    profonditaM: limita(misure.profonditaM ?? stanza.profonditaM, LIMITI_STANZA.profonditaM),
    altezzaM: limita(misure.altezzaM ?? stanza.altezzaM, LIMITI_STANZA.altezzaM),
  };
  return normalizzaStanza(nuova, contesto);
}

/**
 * Modifica di una superficie, con una sola delle tre chiavi:
 * - `presetId`: colore e riflettanza del preset (un id sconosciuto non cambia nulla);
 * - `riflettanza` o `colore`: valore scritto a mano, quindi `presetId` torna null.
 */
export type ModificaSuperficie =
  { presetId: string } | { riflettanza: number } | { colore: string };

export function conSuperficie(
  stanza: Stanza,
  superficie: Superficie,
  modifica: ModificaSuperficie,
): Stanza {
  const attuale = stanza.superfici[superficie];
  let nuova: typeof attuale;
  if ('presetId' in modifica) {
    const p = presetRiflettanzaPerId(modifica.presetId);
    if (!p || !p.superfici.includes(superficie)) return stanza;
    nuova = { colore: p.colore, riflettanza: p.riflettanza, presetId: p.id };
  } else if ('riflettanza' in modifica) {
    nuova = {
      ...attuale,
      riflettanza: limita(modifica.riflettanza, LIMITI_STANZA.riflettanza),
      presetId: null,
    };
  } else {
    const rgb = parseHex(modifica.colore);
    if (!rgb) return stanza;
    nuova = { ...attuale, colore: formatHex(rgb), presetId: null };
  }
  return { ...stanza, superfici: { ...stanza.superfici, [superficie]: nuova } };
}

/** Campi di un'apertura modificabili dall'interfaccia (`oscurante` si può passare a metà). */
export type ModificaApertura = Partial<Omit<Apertura, 'id' | 'tipo' | 'oscurante'>> & {
  oscurante?: Partial<Apertura['oscurante']>;
};

export function conNuovaApertura(stanza: Stanza, tipo: Apertura['tipo'], parete: Parete): Stanza {
  return { ...stanza, aperture: [...stanza.aperture, creaApertura(tipo, parete, stanza)] };
}

export function conApertura(stanza: Stanza, id: string, modifica: ModificaApertura): Stanza {
  return {
    ...stanza,
    aperture: stanza.aperture.map((a) => {
      if (a.id !== id) return a;
      const { oscurante, ...campi } = modifica;
      const nuova: Apertura = {
        ...a,
        ...campi,
        oscurante: {
          ...a.oscurante,
          ...oscurante,
          apertura: limita(
            oscurante?.apertura ?? a.oscurante.apertura,
            LIMITI_STANZA.aperturaOscurante,
          ),
        },
        // «aperta» vale solo per le porte.
        aperta: a.tipo === 'porta' ? (campi.aperta ?? a.aperta) : false,
      };
      return limitaApertura(nuova, stanza);
    }),
  };
}

export function senzaApertura(stanza: Stanza, id: string): Stanza {
  return { ...stanza, aperture: stanza.aperture.filter((a) => a.id !== id) };
}

export type ModificaArredo = Partial<Omit<Arredo, 'id' | 'tipo'>>;

export function conNuovoArredo(
  stanza: Stanza,
  tipo: TipoArredo,
  contesto: ContestoLampada,
): Stanza {
  return normalizzaStanza(
    { ...stanza, arredi: [...stanza.arredi, creaArredo(tipo, stanza)] },
    contesto,
  );
}

export function conArredo(
  stanza: Stanza,
  id: string,
  modifica: ModificaArredo,
  contesto: ContestoLampada,
): Stanza {
  const m = LIMITI_STANZA.misuraArredoM;
  const arredi = stanza.arredi.map((a) => {
    if (a.id !== id) return a;
    const nuovo: Arredo = { ...a, ...modifica };
    return limitaArredo(
      {
        ...nuovo,
        larghezzaM: limita(nuovo.larghezzaM, m),
        profonditaM: limita(nuovo.profonditaM, m),
        altezzaM: limita(nuovo.altezzaM, m),
        rotazioneDeg: limita(nuovo.rotazioneDeg, LIMITI_STANZA.rotazioneDeg),
      },
      stanza,
    );
  });
  // La lampada può trovarsi sopra l'arredo spostato: la quota va ricalcolata.
  return normalizzaStanza({ ...stanza, arredi }, contesto);
}

export function senzaArredo(stanza: Stanza, id: string, contesto: ContestoLampada): Stanza {
  return normalizzaStanza(
    { ...stanza, arredi: stanza.arredi.filter((a) => a.id !== id) },
    contesto,
  );
}

export type ModificaLampada = Partial<Pick<Stanza['lampada'], 'xM' | 'yM' | 'rotazioneDeg'>>;

/** Spostamento della lampada dai campi numerici (lo stesso calcolo del trascinamento nella scena). */
export function conLampada(
  stanza: Stanza,
  modifica: ModificaLampada,
  contesto: ContestoLampada,
): Stanza {
  const posizione = posizioneLampada(
    stanza,
    contesto.tipo,
    contesto.raggio,
    modifica.xM ?? stanza.lampada.xM,
    modifica.yM ?? stanza.lampada.yM,
  );
  const rotazioneDeg = limita(
    modifica.rotazioneDeg ?? stanza.lampada.rotazioneDeg,
    LIMITI_STANZA.rotazioneDeg,
  );
  return { ...stanza, lampada: { ...posizione, rotazioneDeg } };
}

export type ModificaGeo = Partial<Stanza['geo']>;

/**
 * Rotazione di mobili e lampada dopo `passi` scatti della rotellina (positivi = antiorario visto
 * dall'alto), di `LIMITI_STANZA.rotazioneDeg.passo` gradi ciascuno, riportata in [−180, 180):
 * girando oltre 180° si prosegue da −180°, senza fermarsi al limite.
 */
export function rotazioneDopoScatti(gradi: number, passi: number): number {
  const nuovi = gradi + passi * LIMITI_STANZA.rotazioneDeg.passo;
  return ((((nuovi + 180) % 360) + 360) % 360) - 180;
}

/** Gradi riportati in [0, 360): 360 → 0, −90 → 270. */
export function normalizzaGradi(gradi: number): number {
  return ((gradi % 360) + 360) % 360;
}

export function conGeo(stanza: Stanza, modifica: ModificaGeo): Stanza {
  const geo = { ...stanza.geo, ...modifica };
  const coordinata = (x: number | null, limiti: Limiti) =>
    x === null || !Number.isFinite(x) ? null : limita(x, limiti);
  return {
    ...stanza,
    geo: {
      citta: geo.citta,
      latitudine: coordinata(geo.latitudine, LIMITI_STANZA.latitudine),
      longitudine: coordinata(geo.longitudine, LIMITI_STANZA.longitudine),
      orientamentoNordDeg: Number.isFinite(geo.orientamentoNordDeg)
        ? normalizzaGradi(geo.orientamentoNordDeg)
        : stanza.geo.orientamentoNordDeg,
    },
  };
}

// ── Colore per la ruota dei colori ──────────────────────────────────────────

/** #rrggbb → { h, s, v } per <ColorWheel>. Un colore non valido diventa bianco. */
export function hsvDaHex(hex: string): { h: number; s: number; v: number } {
  const rgb = parseHex(hex);
  const hsv = rgb ? convertRgbToHsv(rgb) : { h: 0, s: 0, v: 1 };
  return { h: hsv.h ?? 0, s: hsv.s, v: hsv.v };
}

/** { h, s, v } della <ColorWheel> → #rrggbb da passare a `impostaSuperficie`. */
export function hexDaHsv({ h, s, v }: { h: number; s: number; v: number }): string {
  return formatHex(convertHsvToRgb({ h, s, v }));
}

// ── Azioni sullo store ──────────────────────────────────────────────────────

/** Applica una funzione pura alla stanza del progetto aperto. */
function modifica(cambia: (stanza: Stanza, contesto: ContestoLampada) => Stanza): void {
  const { progetto, aggiornaSezione } = useApp.getState();
  aggiornaSezione('stanza', cambia(progetto.stanza, contestoLampada(progetto)));
}

export const applicaPreset = (id: PresetStanza['id']) =>
  modifica((s, c) => stanzaDaPreset(id, s, c));

export const impostaMisure = (misure: MisureModificabili) =>
  modifica((s, c) => conMisure(s, misure, c));

export const impostaSuperficie = (superficie: Superficie, m: ModificaSuperficie) =>
  modifica((s) => conSuperficie(s, superficie, m));

export const aggiungiApertura = (tipo: Apertura['tipo'], parete: Parete = 'posteriore') =>
  modifica((s) => conNuovaApertura(s, tipo, parete));

export const aggiornaApertura = (id: string, m: ModificaApertura) =>
  modifica((s) => conApertura(s, id, m));

export const rimuoviApertura = (id: string) => modifica((s) => senzaApertura(s, id));

export const aggiungiArredo = (tipo: TipoArredo) => modifica((s, c) => conNuovoArredo(s, tipo, c));

export const aggiornaArredo = (id: string, m: ModificaArredo) =>
  modifica((s, c) => conArredo(s, id, m, c));

export const rimuoviArredo = (id: string) => modifica((s, c) => senzaArredo(s, id, c));

export const spostaLampada = (m: ModificaLampada) => modifica((s, c) => conLampada(s, m, c));

export const impostaGeo = (m: ModificaGeo) => modifica((s) => conGeo(s, m));
