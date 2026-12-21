import { useApp } from './progetto.ts';

/**
 * Azioni dello step 6: parte «Notte» (compito 5.3c) e controlli del giorno (compito 6.1b, per i
 * compiti 6.2-6.3). Come azioniStanza.ts, tagliano i valori fuori limite: i campi dell'interfaccia
 * prendono i limiti da `LIMITI_SIMULAZIONE`.
 */

/**
 * Limiti dei campi. Piano di lavoro in metri (il massimo vero è anche sotto il soffitto:
 * `limitiPianoLavoro`); ora in minuti dalla mezzanotte (predefinito: mezzogiorno).
 */
export const LIMITI_SIMULAZIONE = {
  altezzaPianoLavoroM: { min: 0, max: 1.5, passo: 0.05, predefinito: 0.75 },
  minutiDelGiorno: { min: 0, max: 1439, passo: 5, predefinito: 720 },
} as const;

const MINUTI_GIORNO = 1440;

/** Distanza minima del piano di lavoro dal soffitto (m). */
const SOTTO_SOFFITTO_M = 0.1;

/** Limiti del piano di lavoro per l'altezza attuale della stanza. */
export function limitiPianoLavoro(altezzaStanzaM: number): {
  min: number;
  max: number;
  passo: number;
} {
  const l = LIMITI_SIMULAZIONE.altezzaPianoLavoroM;
  return {
    min: l.min,
    max: Math.max(l.min, Math.min(l.max, altezzaStanzaM - SOTTO_SOFFITTO_M)),
    passo: l.passo,
  };
}

/** Accende o spegne la heatmap dei lux (salvata nel progetto). */
export function impostaHeatmap(attiva: boolean): void {
  useApp.getState().aggiornaSezione('simulazione', { heatmap: attiva });
}

/** Altezza del piano di lavoro (m), tagliata ai limiti della stanza attuale. */
export function impostaAltezzaPianoLavoro(altezzaM: number): void {
  const { progetto, aggiornaSezione } = useApp.getState();
  const { min, max } = limitiPianoLavoro(progetto.stanza.altezzaM);
  if (!Number.isFinite(altezzaM)) return;
  aggiornaSezione('simulazione', {
    altezzaPianoLavoroM: Math.min(Math.max(altezzaM, min), max),
  });
}

/** Mostra la heatmap su pareti e pavimento oppure sul piano di lavoro. */
export function impostaHeatmapSu(superficie: 'stanza' | 'piano_lavoro'): void {
  useApp.getState().impostaHeatmapSu(superficie);
}

/** Di giorno la heatmap mostra i lux oppure il fattore di luce diurna (compito 7.0a). */
export function impostaHeatmapGiorno(grandezza: 'lux' | 'fattore_luce_diurna'): void {
  useApp.getState().impostaHeatmapGiorno(grandezza);
}

/**
 * Vista «da fuori» di una finestra o porta (id), oppure null per tornare alla vista normale. Un id
 * che non esiste più vale come null.
 */
export function impostaVistaDaFuori(idApertura: string | null): void {
  const { progetto, impostaVistaDaFuori: imposta } = useApp.getState();
  const esiste = idApertura !== null && progetto.stanza.aperture.some((a) => a.id === idApertura);
  imposta(esiste ? idApertura : null);
}

/** Apertura da mostrare all'inizio nella vista da fuori: la prima finestra, se no la prima porta. */
export function aperturaPerVistaDaFuori(
  aperture: readonly { id: string; tipo: string }[],
): string | null {
  return (aperture.find((a) => a.tipo === 'finestra') ?? aperture[0])?.id ?? null;
}

/** Simulazione di notte o di giorno. */
export function impostaModalita(modalita: 'notte' | 'giorno'): void {
  useApp.getState().aggiornaSezione('simulazione', { modalita });
}

/** Data della simulazione (AAAA-MM-GG); una data non valida o inesistente si ignora. */
export function impostaData(dataIso: string): void {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dataIso);
  if (!m) return;
  const [anno, mese, giorno] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const d = new Date(Date.UTC(anno, mese - 1, giorno));
  const esiste =
    d.getUTCFullYear() === anno && d.getUTCMonth() === mese - 1 && d.getUTCDate() === giorno;
  if (esiste) useApp.getState().aggiornaSezione('simulazione', { data: dataIso });
}

/** Ora del giorno (minuti dalla mezzanotte, ora del dispositivo), arrotondata e tagliata a 0–1439. */
export function impostaOra(minuti: number): void {
  if (!Number.isFinite(minuti)) return;
  const { min, max } = LIMITI_SIMULAZIONE.minutiDelGiorno;
  useApp.getState().aggiornaSezione('simulazione', {
    minutiDelGiorno: Math.min(Math.max(Math.round(minuti), min), max),
  });
}

/**
 * Fa avanzare l'ora di `minuti` (anche negativi) e ricomincia dall'inizio del giorno dopo la
 * mezzanotte: per l'animazione play/pausa. La data non cambia.
 */
export function avanzaOra(minuti: number): void {
  if (!Number.isFinite(minuti)) return;
  const attuale = useApp.getState().progetto.simulazione.minutiDelGiorno;
  const nuovo = (((attuale + Math.round(minuti)) % MINUTI_GIORNO) + MINUTI_GIORNO) % MINUTI_GIORNO;
  useApp.getState().aggiornaSezione('simulazione', { minutiDelGiorno: nuovo });
}

/** Cielo sereno o coperto (modelli CIE, src/physics/cielo.ts). */
export function impostaCielo(cielo: 'sereno' | 'coperto'): void {
  useApp.getState().aggiornaSezione('simulazione', { cielo });
}

/**
 * Lampada accesa o spenta: è lo stesso interruttore dello step 3 (`lampadina.acceso`). Di giorno,
 * spenta, i lux sono solo quelli della luce del giorno.
 */
export function impostaLampadaAccesa(acceso: boolean): void {
  useApp.getState().aggiornaSezione('lampadina', { acceso });
}
