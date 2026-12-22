import type { Progetto } from '../store/schema.ts';
import type { MisureLampada } from './misureLampada.ts';

/**
 * Prova in realtà aumentata (compito 8.6): funzioni pure per la sessione WebXR `immersive-ar`.
 * La sessione chiede solo `hit-test` (trovare il pavimento) e, se c'è, `dom-overlay` (i pulsanti
 * sopra la ripresa). Non chiede l'accesso ai pixel della fotocamera: l'app non li riceve mai,
 * quindi nessuna immagine può essere salvata o inviata.
 */

/** Parte di `navigator.xr` usata per sapere se il pulsante va mostrato. */
export interface SistemaXR {
  isSessionSupported(modo: 'immersive-ar'): Promise<boolean>;
}

/**
 * true solo se il browser dichiara di saper aprire una sessione `immersive-ar`. Senza WebXR (o
 * fuori da HTTPS, dove `navigator.xr` non esiste) o con un errore: false, e il pulsante non c'è.
 */
export async function realtaAumentataDisponibile(
  xr: SistemaXR | undefined | null,
): Promise<boolean> {
  if (!xr) return false;
  try {
    return await xr.isSessionSupported('immersive-ar');
  } catch {
    return false;
  }
}

/** Opzioni della sessione: hit-test obbligatorio, sovrapposizione dei pulsanti se possibile. */
export function opzioniSessione(sovrapposizione: Element | null): XRSessionInit {
  return sovrapposizione
    ? {
        requiredFeatures: ['hit-test'],
        optionalFeatures: ['dom-overlay'],
        domOverlay: { root: sovrapposizione },
      }
    : { requiredFeatures: ['hit-test'] };
}

/** Quanto (m) un punto deve stare sopra il piano trovato per essere un mobile e non il pavimento. */
const RIALZO_MINIMO_M = 0.15;
/** Componente verticale minima della normale: circa 25° di inclinazione al massimo. */
const VERTICALE_MINIMA = 0.9;

/**
 * Sceglie dove appoggiare la lampada fra le pose (matrici 4×4 per colonne, asse Y = normale) dei
 * due hit-test. Il «piano» è la superficie riconosciuta dal telefono: stabile, ma un tavolo liscio
 * spesso non viene riconosciuto e il raggio finisce sul pavimento dietro. Il «punto» è un dettaglio
 * visto dalla fotocamera: meno preciso, ma c'è anche sui mobili. Vale solo se è orizzontale (non una
 * parete) e se manca il piano o sta ben più in alto di lui: sul pavimento resta quindi il piano.
 */
export function scegliAppoggio<M extends ArrayLike<number>>(
  piano: M | undefined,
  punto: M | undefined,
): M | undefined {
  if (!punto || (punto[5] ?? 0) < VERTICALE_MINIMA) return piano;
  if (!piano) return punto;
  return (punto[13] ?? 0) - (piano[13] ?? 0) > RIALZO_MINIMO_M ? punto : piano;
}

/**
 * Quota (m) dell'origine della lampada sopra il punto toccato sul pavimento. Le lampade
 * appoggiate hanno l'origine nel fondo della base: 0. Le sospensioni hanno l'origine nel rosone:
 * lo si mette all'altezza del soffitto della stanza del progetto, così il paralume pende alla
 * stessa altezza che avrà a casa. Se il cavo è più lungo della stanza, il paralume tocca terra.
 */
export function quotaOrigineAR(
  tipo: Progetto['lampada']['tipo'],
  misure: Pick<MisureLampada, 'quota'>,
  altezzaStanzaM: number,
): number {
  if (tipo !== 'sospensione') return 0;
  return Math.max(altezzaStanzaM, -misure.quota);
}
