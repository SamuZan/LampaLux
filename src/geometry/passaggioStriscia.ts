import { parametriAttacco } from './attacco.ts';
import { risolviParametri } from './parametri.ts';
import { misureSupporto, PARAMETRI_SUPPORTO } from './supporto/parametri.ts';
import type { ParametriLampada, ParametriParalume } from './tipi.ts';

/**
 * Passaggio di una striscia LED USB dal vano del power bank al paralume (compito 14.4d).
 *
 * La spina non passa dal centro della lampada, quindi si fa salire la luce dal basso, un capo alla
 * volta, e la spina resta nel vano. Qui si controlla che la striscia entri nei fori.
 */

/** Spazio in più attorno alla striscia. Scelta di progetto, da provare stampando. */
const GIOCO_STRISCIA_MM = 0.3;
const TOLLERANZA_MM = 1e-6;

export interface PassaggioStriscia {
  /** Il paralume ha la colonna su cui incollare la striscia. */
  colonna: boolean;
  /** Foro necessario e foro più stretto lungo la strada (0 = chiuso). */
  servonoMm: number;
  foroMm: number;
  passa: boolean;
  /** Parametri con i fori allargati; null se passa già, o se non basta nemmeno il foro massimo. */
  correzione: { paralume: Record<string, number>; lampada: Record<string, number> } | null;
}

const conColonna = ({ attacco, parete, modello }: ParametriParalume) =>
  attacco.integrato && attacco.tipo === 'LED_STRIP' && parete.modalita !== 'vase_mode' && !modello;

/** Foro più stretto tra paralume e base (o stelo); Infinity se nessuna parte ne ha uno. */
function foroPiuStretto(lampada: ParametriLampada, paralume: ParametriParalume): number {
  const { attacco } = paralume;
  const fori: number[] = [];
  if (conColonna(paralume)) {
    const v = risolviParametri(parametriAttacco('LED_STRIP'), attacco.parametri);
    fori.push(attacco.passacavo ? (v['diametroPassacavoMm'] ?? 8) + (v['giocoMm'] ?? 0) : 0);
  }
  const m = misureSupporto(lampada);
  if (lampada.tipo === 'tavolo') fori.push(2 * m.raggioRaccordo);
  if (lampada.tipo === 'piantana') fori.push(m.passacavo + m.gioco);
  return Math.min(...fori);
}

/** `striscia`: larghezza e spessore (null = non dichiarato: si conta solo la larghezza). */
export function passaggioStriscia(
  lampada: ParametriLampada,
  paralume: ParametriParalume,
  striscia: { d: number; h: number | null },
): PassaggioStriscia {
  const servonoMm = Math.hypot(striscia.d, striscia.h ?? 0) + GIOCO_STRISCIA_MM;
  const entra = (l: ParametriLampada, p: ParametriParalume) =>
    foroPiuStretto(l, p) >= servonoMm - TOLLERANZA_MM;
  const esito = {
    colonna: conColonna(paralume),
    servonoMm,
    foroMm: foroPiuStretto(lampada, paralume),
    passa: entra(lampada, paralume),
  };
  if (esito.passa) return { ...esito, correzione: null };

  const limite = PARAMETRI_SUPPORTO.find((p) => p.chiave === 'diametroPassacavoMm');
  for (let d = limite?.min ?? 4; d <= (limite?.max ?? 12); d += limite?.passo ?? 0.5) {
    const largo = (parametri: Record<string, number>) => ({
      ...parametri,
      diametroPassacavoMm: Math.max(d, parametri['diametroPassacavoMm'] ?? 0),
    });
    const correzione = {
      paralume: largo(paralume.attacco.parametri),
      lampada: largo(lampada.parametri),
    };
    const { attacco } = paralume;
    if (
      entra(
        { ...lampada, parametri: correzione.lampada },
        { ...paralume, attacco: { ...attacco, passacavo: true, parametri: correzione.paralume } },
      )
    )
      return { ...esito, correzione };
  }
  return { ...esito, correzione: null };
}
