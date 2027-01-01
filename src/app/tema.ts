import { useEffect, useSyncExternalStore } from 'react';

/**
 * Tema chiaro / scuro. Senza una scelta vale quello del sistema (`prefers-color-scheme`); il
 * pulsante dell'intestazione salva la scelta nel browser e la mette sul root come `data-theme`,
 * che in src/app/app.css vince sul sistema (i colori sono `light-dark(giorno, notte)`).
 * Il tema attuale si legge con `useTema` ovunque serva (intestazione, anteprima 3D).
 */

export type Tema = 'light' | 'dark';

const CHIAVE = 'lampalux-tema';
const QUERY_SCURO = '(prefers-color-scheme: dark)';

/** Scelta salvata, o null se non c'è (o se il browser blocca la memoria locale). */
export function temaSalvato(): Tema | null {
  try {
    const valore = window.localStorage.getItem(CHIAVE);
    return valore === 'light' || valore === 'dark' ? valore : null;
  } catch {
    return null;
  }
}

let scelto: Tema | null = typeof window === 'undefined' ? null : temaSalvato();
const ascoltatori = new Set<() => void>();

const temaAttuale = (): Tema =>
  scelto ?? (window.matchMedia(QUERY_SCURO).matches ? 'dark' : 'light');

/** Senza una scelta il tema segue il sistema anche se cambia mentre l'app è aperta. */
function iscrivi(avvisa: () => void) {
  const media = window.matchMedia(QUERY_SCURO);
  ascoltatori.add(avvisa);
  media.addEventListener('change', avvisa);
  return () => {
    ascoltatori.delete(avvisa);
    media.removeEventListener('change', avvisa);
  };
}

/** Applica la scelta salvata prima del primo disegno, per non far lampeggiare l'altro tema. */
export function applicaTemaSalvato() {
  if (scelto) document.documentElement.dataset.theme = scelto;
}

/** Passa all'altro tema; la scelta resta tra le sessioni. */
export function cambiaTema() {
  scelto = temaAttuale() === 'dark' ? 'light' : 'dark';
  document.documentElement.dataset.theme = scelto;
  try {
    window.localStorage.setItem(CHIAVE, scelto);
  } catch {
    // Memoria locale non disponibile: la scelta vale solo fino alla chiusura della pagina.
  }
  ascoltatori.forEach((avvisa) => avvisa());
}

/** Tema attuale (scelto o del sistema) e funzione per passare all'altro. */
export function useTema(): [Tema, () => void] {
  return [useSyncExternalStore(iscrivi, temaAttuale), cambiaTema];
}

/** --sfondo di src/app/app.css, giorno e notte. */
const SFONDO: Record<Tema, string> = { light: '#ecece9', dark: '#0b0b0d' };

/** Barra del browser (e della finestra dell'app installata) del colore della pagina. */
export function useColoreBarra(sempreScura: boolean) {
  const [tema] = useTema();
  const colore = SFONDO[sempreScura ? 'dark' : tema];
  useEffect(() => {
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', colore);
  }, [colore]);
}
