import { useEffect, useMemo } from 'react';
import type { CubeTexture } from 'three';
import { filtroRgbMappa } from '../physics/gobo.ts';
import { LATO_GOBO, type MappaParalume } from './clienteMappaParalume.ts';
import {
  creaUniformiGobo,
  impostaMappaGobo,
  impostaRotazioneGobo,
  texturaGobo,
  type UniformiGobo,
} from './goboParalume.ts';

export interface StatoGobo {
  uniformi: UniformiGobo;
  /** true se la cubemap c'è: la luce della lampada passa dal gobo. */
  attivo: boolean;
}

/**
 * Gobo del paralume per la stanza. Spostare o ruotare la lampada cambia solo le uniformi. Senza
 * cubemap (niente lampadina, materiale con TD o parete calcolata) la luce resta quella semplice.
 */
export function useGoboParalume(rotazioneDeg: number, paralume: MappaParalume): StatoGobo {
  const mappa = useMemo(
    (): CubeTexture | null =>
      paralume.ok ? texturaGobo(filtroRgbMappa(paralume.mappa, paralume.spettro), LATO_GOBO) : null,
    [paralume],
  );
  useEffect(() => () => mappa?.dispose(), [mappa]);

  // Le uniformi di three.js sono oggetti mutabili per costruzione: si creano una volta e si
  // aggiornano dopo il render, senza ricompilare gli shader.
  const uniformi = useMemo(() => creaUniformiGobo(), []);
  useEffect(() => impostaMappaGobo(uniformi, mappa), [uniformi, mappa]);
  useEffect(() => impostaRotazioneGobo(uniformi, rotazioneDeg), [uniformi, rotazioneDeg]);

  return { uniformi, attivo: mappa !== null };
}
