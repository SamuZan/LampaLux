import { LIMITI_TEXTURE } from '../geometry/texture/rilievo.ts';
import { nuovoId } from './predefiniti.ts';
import { useApp } from './progetto.ts';
import {
  LUNGHEZZA_MASSIMA_TESTO,
  MASSIMO_LIVELLI,
  MISURA_MASSIMA_LIVELLO,
  PESO_MASSIMO_IMMAGINI_LIVELLI,
  pesoImmaginiLivelli,
  type LivelloImmagine,
  type LivelloRilievo,
  type LivelloTesto,
  type LivelloTexture,
} from './schema.ts';

/**
 * Azioni sui livelli del rilievo (litofania a livelli, compito 2.12a). Come in azioniStanza.ts:
 * funzioni pure `(livelli, …) → livelli` che tengono i valori dentro i limiti dello schema (così
 * un progetto salvato si riapre sempre), e in fondo le azioni che le applicano allo store.
 * L'editor (2.12b) usa solo questo file: guida in docs/architettura.md, «Editor dei livelli della litofania».
 */

export interface Limiti {
  min: number;
  max: number;
  passo: number;
}

/** Limiti dei campi numerici dei livelli (scelte dell'interfaccia; i massimi sono quelli dello schema). */
export const LIMITI_LIVELLO = {
  u: { min: 0, max: 1, passo: 0.001 },
  v: { min: 0, max: 1, passo: 0.001 },
  larghezza: { min: 0.01, max: MISURA_MASSIMA_LIVELLO, passo: 0.01 },
  altezza: { min: 0.01, max: MISURA_MASSIMA_LIVELLO, passo: 0.01 },
  rotazioneDeg: { min: -180, max: 180, passo: 1 },
  dimensioneMm: { min: 1, max: 300, passo: 0.5 },
  interlinea: { min: 0.5, max: 4, passo: 0.05 },
} as const satisfies Record<string, Limiti>;

const limita = (x: number, { min, max }: Limiti) =>
  Number.isFinite(x) ? Math.min(max, Math.max(min, x)) : min;

/** Angolo riportato in −180…180. */
const normalizzaAngolo = (gradi: number) => {
  if (!Number.isFinite(gradi)) return 0;
  const a = ((((gradi + 180) % 360) + 360) % 360) - 180;
  return a === -180 ? 180 : a;
};

/** Un livello con tutti i campi numerici nei limiti; `u` fa il giro (1,2 → 0,2). */
export function limitaLivello<L extends LivelloRilievo>(livello: L): L {
  if (livello.tipo === 'texture')
    return {
      ...livello,
      ripetizioneMm: limita(livello.ripetizioneMm, { ...LIMITI_TEXTURE.ripetizioneMm, passo: 1 }),
    };
  const u = Number.isFinite(livello.u) ? ((livello.u % 1) + 1) % 1 : 0.5;
  const comuni = {
    u,
    v: limita(livello.v, LIMITI_LIVELLO.v),
    larghezza: limita(livello.larghezza, LIMITI_LIVELLO.larghezza),
    altezza: limita(livello.altezza, LIMITI_LIVELLO.altezza),
    rotazioneDeg: normalizzaAngolo(livello.rotazioneDeg),
  };
  if (livello.tipo === 'immagine') return { ...livello, ...comuni };
  return {
    ...livello,
    ...comuni,
    contenuto: livello.contenuto.slice(0, LUNGHEZZA_MASSIMA_TESTO),
    dimensioneMm: limita(livello.dimensioneMm, LIMITI_LIVELLO.dimensioneMm),
    interlinea: limita(livello.interlinea, LIMITI_LIVELLO.interlinea),
  };
}

export type EsitoLivelli =
  | { ok: true; livelli: LivelloRilievo[] }
  | { ok: false; motivo: 'troppi_livelli' | 'immagini_troppo_pesanti' };

/** Controlla i due limiti dell'elenco (numero di livelli e peso delle immagini). */
function controlla(livelli: LivelloRilievo[]): EsitoLivelli {
  if (livelli.length > MASSIMO_LIVELLI) return { ok: false, motivo: 'troppi_livelli' };
  if (pesoImmaginiLivelli(livelli) > PESO_MASSIMO_IMMAGINI_LIVELLI)
    return { ok: false, motivo: 'immagini_troppo_pesanti' };
  return { ok: true, livelli };
}

// ── Funzioni pure ───────────────────────────────────────────────────────────

/** Aggiunge in cima (sopra tutti gli altri). */
export function conLivelloAggiunto(livelli: readonly LivelloRilievo[], livello: LivelloRilievo) {
  return controlla([...livelli, limitaLivello(livello)]);
}

type ModificheLivello = Partial<Omit<LivelloImmagine, 'id' | 'tipo'>> &
  Partial<Omit<LivelloTesto, 'id' | 'tipo'>> &
  Partial<Omit<LivelloTexture, 'id' | 'tipo'>>;

/** Modifica un livello; i campi che non appartengono al suo tipo si ignorano. */
export function conLivelloModificato(
  livelli: readonly LivelloRilievo[],
  id: string,
  modifiche: ModificheLivello,
) {
  return controlla(
    livelli.map((l) => {
      if (l.id !== id) return l;
      if (l.tipo === 'texture') {
        const {
          visibile = l.visibile,
          sorgente = l.sorgente,
          ripetizioneMm = l.ripetizioneMm,
          ruotata = l.ruotata,
          invertita = l.invertita,
        } = modifiche;
        return limitaLivello({ ...l, visibile, sorgente, ripetizioneMm, ruotata, invertita });
      }
      const {
        u = l.u,
        v = l.v,
        larghezza = l.larghezza,
        altezza = l.altezza,
        proporzioniBloccate = l.proporzioniBloccate,
        rotazioneDeg = l.rotazioneDeg,
        visibile = l.visibile,
      } = modifiche;
      const comuni = { u, v, larghezza, altezza, proporzioniBloccate, rotazioneDeg, visibile };
      if (l.tipo === 'immagine') {
        const { immagineDataUrl = l.immagineDataUrl } = modifiche;
        return limitaLivello({ ...l, ...comuni, immagineDataUrl });
      }
      const {
        contenuto = l.contenuto,
        font = l.font,
        dimensioneMm = l.dimensioneMm,
        grassetto = l.grassetto,
        allineamento = l.allineamento,
        interlinea = l.interlinea,
      } = modifiche;
      return limitaLivello({
        ...l,
        ...comuni,
        contenuto,
        font,
        dimensioneMm,
        grassetto,
        allineamento,
        interlinea,
      });
    }),
  );
}

/** Porta il livello alla posizione `indice` dell'elenco (0 = sotto tutti). */
export function conLivelloSpostato(
  livelli: readonly LivelloRilievo[],
  id: string,
  indice: number,
): LivelloRilievo[] {
  const da = livelli.findIndex((l) => l.id === id);
  const livello = livelli[da];
  if (!livello) return [...livelli];
  const resto = livelli.filter((l) => l.id !== id);
  const a = Math.min(resto.length, Math.max(0, Math.round(indice)));
  return [...resto.slice(0, a), livello, ...resto.slice(a)];
}

/** Copia subito sopra l'originale, un po' spostata in basso a destra perché si veda (non le texture). */
export function conLivelloDuplicato(livelli: readonly LivelloRilievo[], id: string) {
  const da = livelli.findIndex((l) => l.id === id);
  const originale = livelli[da];
  if (!originale) return controlla([...livelli]);
  const copia =
    originale.tipo === 'texture'
      ? { ...originale, id: nuovoId() }
      : limitaLivello({
          ...originale,
          id: nuovoId(),
          u: originale.u + 0.02,
          v: originale.v - 0.02,
        });
  return controlla([...livelli.slice(0, da + 1), copia, ...livelli.slice(da + 1)]);
}

export function conLivelloEliminato(livelli: readonly LivelloRilievo[], id: string) {
  return livelli.filter((l) => l.id !== id);
}

// ── Azioni dello store ──────────────────────────────────────────────────────

function livelliCorrenti(): LivelloRilievo[] {
  return useApp.getState().progetto.paralume.parete.rilievo.livelli;
}

function salva(livelli: LivelloRilievo[]): void {
  const { progetto, aggiornaSezione } = useApp.getState();
  const { parete } = progetto.paralume;
  aggiornaSezione('paralume', { parete: { ...parete, rilievo: { ...parete.rilievo, livelli } } });
}

function applica(esito: EsitoLivelli): EsitoLivelli {
  if (esito.ok) salva(esito.livelli);
  return esito;
}

/** Aggiunge un livello (es. `livelloImmagineIntero(url)` o `nuovoLivelloTesto(testo)` da predefiniti.ts). */
export const aggiungiLivello = (livello: LivelloRilievo) =>
  applica(conLivelloAggiunto(livelliCorrenti(), livello));
export const modificaLivello = (id: string, modifiche: ModificheLivello) =>
  applica(conLivelloModificato(livelliCorrenti(), id, modifiche));
export const spostaLivello = (id: string, indice: number) =>
  salva(conLivelloSpostato(livelliCorrenti(), id, indice));
export const duplicaLivello = (id: string) => applica(conLivelloDuplicato(livelliCorrenti(), id));
export const eliminaLivello = (id: string) => salva(conLivelloEliminato(livelliCorrenti(), id));
