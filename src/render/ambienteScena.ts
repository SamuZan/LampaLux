import type { Tema } from '../app/tema.ts';

/**
 * Luci di ambiente e griglia dell'anteprima 3D secondo il tema dell'app. Sono scelte di
 * visualizzazione, non dati fisici: finché la simulazione non distingue giorno e notte (fase 6),
 * col tema chiaro la scena è chiara (luce diffusa bianca), col tema scuro è «di notte» (poca luce
 * fredda, come la luna). La lampada aggiunge sempre la sua luce (ModelloLampada).
 */

export interface AmbienteScena {
  ambiente: { colore: string; intensita: number };
  direzionale: { colore: string; intensita: number };
  /** Colori della griglia sotto la lampada: linee centrali e linee normali. */
  griglia: readonly [string, string];
}

type Vista = 'lampada' | 'stanza';

/** Intensità [lampada accesa, lampada spenta] per vista. */
const NOTTE: Record<Vista, { ambiente: [number, number]; direzionale: [number, number] }> = {
  lampada: { ambiente: [0.15, 0.5], direzionale: [0.25, 0.8] },
  stanza: { ambiente: [0.25, 0.45], direzionale: [0.25, 0.5] },
};

const GIORNO: Record<Vista, { ambiente: number; direzionale: number }> = {
  lampada: { ambiente: 1.4, direzionale: 1.2 },
  stanza: { ambiente: 1.1, direzionale: 0.9 },
};

/** `giorno`: simulazione diurna dello step 6 (fase 6), chiara anche col tema scuro. */
export function ambienteScena(
  tema: Tema,
  vista: Vista,
  acceso: boolean,
  giorno = false,
): AmbienteScena {
  if (tema === 'light' || giorno) {
    const g = GIORNO[vista];
    return {
      ambiente: { colore: '#ffffff', intensita: g.ambiente },
      direzionale: { colore: '#fff6e8', intensita: g.direzionale },
      griglia: ['#9b9b9f', '#cfcfcc'],
    };
  }
  const n = NOTTE[vista];
  const i = acceso ? 0 : 1;
  return {
    ambiente: { colore: '#b9bcc6', intensita: n.ambiente[i] },
    direzionale: { colore: '#c9cedb', intensita: n.direzionale[i] },
    griglia: ['#3a3a3e', '#1c1c1f'],
  };
}
