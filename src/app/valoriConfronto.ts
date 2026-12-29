import type {
  DifferenzaParametro,
  DifferenzaRisultato,
  ValoreParametro,
} from '../confronto/differenze.ts';
import { formatta } from '../i18n/formatta.ts';
import testi from '../i18n/testi.ts';
import { lampadinaScelta } from '../render/luceLampadina.ts';
import { formattaOra } from '../steps/formattaOra.ts';
import { descriviFilamento } from '../steps/zoneColore.ts';
import type { RiepilogoProgetto } from '../store/archivio.ts';
import type { Progetto } from '../store/schema.ts';
import { formattaNumero } from '../ui/numeri.ts';

/**
 * Testi della vista del confronto A/B (compito 8.3b): valori dei risultati e dei parametri pronti
 * da mostrare. Solo funzioni pure, così si provano senza montare la vista.
 */

const t = testi.confronto;
const v = t.vista.valori;

/** Decimali secondo la grandezza del numero: 1234 lx, 12,3 lm, 0,42 kWh. */
export function decimaliPer(valore: number): number {
  const assoluto = Math.abs(valore);
  if (assoluto >= 100 || Number.isInteger(valore)) return 0;
  if (assoluto >= 10) return 1;
  return 2;
}

export function formattaConUnita(valore: number, unita: string | null): string {
  const numero = formattaNumero(valore, decimaliPer(valore));
  if (!unita) return numero;
  // Gradi d'angolo e percentuali attaccati al numero, le altre unità con lo spazio.
  return unita === '°' || unita === '%' ? `${numero}${unita}` : `${numero} ${unita}`;
}

const VALORI_CATEGORIE: Readonly<Record<string, string>> = t.valoriCategorie;

export const eColoreHex = (valore: string) => /^#[0-9a-f]{6}$/i.test(valore);

/** Valore di A o di B di una riga dei risultati; null se manca. */
export function testoValoreRisultato(
  riga: DifferenzaRisultato,
  valore: number | string | null,
): string | null {
  if (valore === null) return null;
  if (typeof valore === 'number') return formattaConUnita(valore, riga.unita);
  if (eColoreHex(valore)) return valore.toUpperCase();
  return VALORI_CATEGORIE[valore] ?? valore;
}

/** Differenza B − A con segno e percentuale; null per le categorie, i valori identici o mancanti. */
export function testoDifferenza(riga: DifferenzaRisultato): string | null {
  if (riga.differenza === null || riga.identici) return null;
  const segno = (x: number) => (x > 0 ? '+' : x < 0 ? '−' : '');
  const differenza = `${segno(riga.differenza)}${formattaConUnita(Math.abs(riga.differenza), riga.unita)}`;
  if (riga.percentuale === null || riga.unita === '%') return differenza;
  const p = riga.percentuale;
  return formatta(t.vista.differenzaPercento, {
    differenza,
    percentuale: `${segno(p)}${formattaNumero(Math.abs(p), Math.abs(p) >= 10 ? 0 : 1)}`,
  });
}

/** Etichetta di una riga dei risultati: per le righe per filamento, con il nome del filamento. */
export function etichettaRisultato(
  riga: DifferenzaRisultato,
  materialeA: Progetto['materiale'],
  materialeB: Progetto['materiale'],
): string {
  if (riga.filamentId === null) return riga.etichetta;
  const descrizione =
    descriviFilamento(riga.filamentId, materialeA) ??
    descriviFilamento(riga.filamentId, materialeB);
  return formatta(riga.etichetta, { filamento: descrizione?.nome ?? riga.filamentId });
}

// ── Parametri ───────────────────────────────────────────────────────────────

/** Etichette degli step per i parametri a scelta, dove esistono. */
const ETICHETTE_SCELTE: Readonly<Record<string, Readonly<Record<string, unknown>>>> = {
  'lampada.tipo': testi.anteprima.tipi,
  'lampada.base.modo': testi.passoTipo.base.modi,
  'lampada.base.forma': testi.passoTipo.base.forme,
  'lampada.base.personalizzata.pianta.tipo': {
    ...testi.geometria.sezioni,
    segue_paralume: testi.passoTipo.base.piantaSegueParalume,
  },
  'lampada.alimentazione.tipo': testi.passoTipo.alimentazioni,
  'paralume.profilo.tipo': testi.geometria.profili,
  'paralume.pattern.tipo': testi.geometria.pattern,
  'simulazione.cielo': testi.passoSimulazione.giorno.cielo,
};

function nomeLampadina(id: string, progetto: Progetto): string {
  const l = lampadinaScelta({ ...progetto.lampadina, bulbId: id });
  return l ? `${l.brand} ${l.model}` : id;
}

/** Valore di un parametro di A o di B, come testo. `progetto` è il progetto da cui viene. */
export function testoParametro(
  differenza: DifferenzaParametro,
  valore: ValoreParametro,
  progetto: Progetto,
): string {
  const { percorso, unita } = differenza;
  if (valore === null) return v.nessuno;
  if (typeof valore === 'boolean') return valore ? v.si : v.no;
  if (typeof valore === 'number') {
    if (percorso === 'simulazione.minutiDelGiorno') return formattaOra(valore);
    return formattaConUnita(valore, unita);
  }
  if (typeof valore === 'string') {
    if (percorso === 'materiale.filamentId')
      return descriviFilamento(valore, progetto.materiale)?.nome ?? valore;
    if (percorso === 'lampadina.bulbId') return nomeLampadina(valore, progetto);
    const scelta = ETICHETTE_SCELTE[percorso]?.[valore];
    return typeof scelta === 'string' ? scelta : valore;
  }
  switch (valore.tipo) {
    case 'immagine':
      return v.immagine;
    case 'modello':
      return formatta(v.modello, {
        nomeFile: valore.nomeFile,
        triangoli: String(valore.triangoli),
      });
    case 'elenco':
      return valore.elementi === 1
        ? v.elemento
        : formatta(v.elementi, { n: String(valore.elementi) });
    case 'gruppo':
      return v.cambiato;
  }
}

/** «a → b» per una riga di «Cosa cambia»; le immagini diverse non hanno un prima e un dopo. */
export function testoCambiamento(d: DifferenzaParametro, a: Progetto, b: Progetto): string {
  const immagine = (x: ValoreParametro) =>
    typeof x === 'object' && x !== null && x.tipo === 'immagine';
  if (immagine(d.a) && immagine(d.b)) return v.immagineDiversa;
  if (
    typeof d.a === 'object' &&
    d.a?.tipo === 'gruppo' &&
    typeof d.b === 'object' &&
    d.b?.tipo === 'gruppo'
  )
    return v.cambiato;
  return formatta(v.freccia, { a: testoParametro(d, d.a, a), b: testoParametro(d, d.b, b) });
}

/** Differenze dei parametri per sezione del wizard, nell'ordine in cui arrivano. */
export function perSezione(differenze: readonly DifferenzaParametro[]) {
  const sezioni = new Map<string, DifferenzaParametro[]>();
  for (const d of differenze) sezioni.set(d.sezione, [...(sezioni.get(d.sezione) ?? []), d]);
  return [...sezioni];
}

// ── Scelta di B ─────────────────────────────────────────────────────────────

export type ProgettoApribile = Extract<RiepilogoProgetto, { apribile: true }>;

/** Candidati B: i progetti apribili tranne A, prima le varianti di A, poi gli altri. */
export function candidatiB(
  elenco: readonly RiepilogoProgetto[],
  idA: string,
): { varianti: ProgettoApribile[]; altri: ProgettoApribile[] } {
  const apribili = elenco.filter((p): p is ProgettoApribile => p.apribile && p.id !== idA);
  return {
    varianti: apribili.filter((p) => p.varianteDi === idA),
    altri: apribili.filter((p) => p.varianteDi !== idA),
  };
}
