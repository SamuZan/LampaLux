import { POWER_BANK } from '../../src/data/powerbank.ts';
import { SEZIONI } from '../../src/geometry/sezioni/index.ts';
import { PARAMETRI_SUPPORTO } from '../../src/geometry/supporto/parametri.ts';
import { PARAMETRI_POWER_BANK } from '../../src/geometry/supporto/postoVano.ts';
import type {
  DefinizioneParametro,
  ParametriLampada,
  ParametriParalume,
} from '../../src/geometry/tipi.ts';
import { MISURE_LAMPADA } from '../../src/steps/misure.ts';
import { creaProgettoPredefinito } from '../../src/store/predefiniti.ts';
import { PIANTE_BASE, SEZIONI as FORME, type Alimentazione } from '../../src/store/schema.ts';

/** Numeri pseudocasuali ripetibili (mulberry32). */
export function casuale(seme: number) {
  let a = seme;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const TIPI = ['terra', 'tavolo', 'piantana'] as const;
const STELI = ['segmenti_filetto', 'segmenti_baionetta', 'tubo_commerciale'] as const;

/**
 * Base qualsiasi che si può fare con i comandi dello step 1 (stessi minimi, massimi e passi), con il
 * paralume su cui poggia. Lo stesso seme dà sempre la stessa base.
 */
export function baseCasuale(seme: number): {
  lampada: ParametriLampada;
  paralume: ParametriParalume;
} {
  const caso = casuale(seme);
  const uno = <T>(elenco: readonly T[]): T => elenco[Math.floor(caso() * elenco.length)] as T;
  const misura = ({ min, max, passo }: DefinizioneParametro) =>
    Number((min + Math.round((caso() * (max - min)) / passo) * passo).toFixed(3));
  /** Una parte dei parametri cambiata, gli altri predefiniti. */
  const parametri = (definizioni: readonly DefinizioneParametro[], quanti: number) =>
    Object.fromEntries(
      definizioni.filter(() => caso() < quanti).map((d) => [d.chiave, misura(d)] as const),
    );

  const { lampada, paralume } = creaProgettoPredefinito('Prova');
  const pianta = uno(PIANTE_BASE);
  const n = 2 + Math.floor(caso() * 6);
  const punti = Array.from({ length: n }, (_, i) => ({
    h: i === 0 ? 0 : i === n - 1 ? 1 : Math.round(caso() * 100) / 100,
    r: Math.round((0.3 + 0.7 * caso()) * 100) / 100,
  }));
  const alimentazione = ((): Alimentazione => {
    const tipo = uno(['filo', 'lampadina_ricaricabile', 'power_bank'] as const);
    if (tipo !== 'power_bank') return { tipo };
    const { misureMm, massaG } = uno(POWER_BANK);
    return { tipo, misureMm, massaG, energia: null };
  })();
  const sezione = uno(FORME);
  return {
    lampada: {
      ...lampada,
      tipo: uno(TIPI),
      alimentazione,
      parametri: parametri([...PARAMETRI_SUPPORTO, ...PARAMETRI_POWER_BANK], 0.2),
      piantana: {
        ...lampada.piantana,
        altezzaSteloMm: 220,
        diametroSteloMm: misura(MISURE_LAMPADA.diametroStelo),
        stelo: uno(STELI),
      },
      base: {
        ...lampada.base,
        modo: caso() < 0.85 ? 'personalizzata' : 'standard',
        forma: uno(['rotonda', 'quadrata'] as const),
        diametroMm: misura(MISURE_LAMPADA.diametroBase),
        altezzaMm: misura(MISURE_LAMPADA.altezzaBase),
        zavorra: uno(['nessuna', 'cavita_sabbia'] as const),
        personalizzata: {
          pianta: {
            tipo: pianta,
            parametri: parametri(SEZIONI[pianta]?.parametri ?? [], 1),
            proporzione: misura(MISURE_LAMPADA.proporzioneBase),
            rotazioneDeg: misura(MISURE_LAMPADA.rotazioneBase),
          },
          fianco: { punti, raccordo: uno(['curva', 'spigolo'] as const) },
          uscitaCavoDeg: Math.floor(caso() * 360),
        },
      },
    },
    paralume: {
      ...paralume,
      diametroMm: 100 + 5 * Math.floor(caso() * 37),
      sezione: { tipo: sezione, parametri: parametri(SEZIONI[sezione]?.parametri ?? [], 1) },
    },
  };
}
