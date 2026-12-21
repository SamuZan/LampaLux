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
