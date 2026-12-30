import { lampadinaScelta } from '../render/luceLampadina.ts';
import { materialeScelto } from '../steps/termicoProgetto.ts';
import { alimentazioneInUso, alimentazioniLampadina } from '../store/alimentazione.ts';
import type { IdStep } from '../store/progetto.ts';
import type { Progetto } from '../store/schema.ts';

/**
 * Step in cui manca una scelta senza la quale la luce non si calcola o la lampada non si accende:
 * la barra di avanzamento non li segna come fatti e lo step 6 dice dove andare.
 */
export function scelteMancanti({
  lampada,
  lampadina,
  materiale,
}: Pick<Progetto, 'lampada' | 'lampadina' | 'materiale'>): IdStep[] {
  const mancanti: IdStep[] = [];
  const luce = lampadinaScelta(lampadina);
  if (!luce || !alimentazioniLampadina(luce).includes(alimentazioneInUso(lampada)))
    mancanti.push('lampadina');
  if (!materialeScelto(materiale)) mancanti.push('materiale');
  return mancanti;
}
