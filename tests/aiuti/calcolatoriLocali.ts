import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import Module, { type ManifoldToplevel } from 'manifold-3d';
import type { Calcolatori, EsitoCalcolo } from '../../src/confronto/calcolaRisultati.ts';
import { erroreAnnullato } from '../../src/confronto/codaWorker.ts';
import { generaParalume, REGISTRI } from '../../src/geometry/pipeline.ts';
import { generaSupporto } from '../../src/geometry/supporto/index.ts';
import { ErroreGeometria } from '../../src/geometry/tipi.ts';
import { calcolaIlluminamento } from '../../src/physics/illuminamento.ts';
import { calcolaMappaParalume } from '../../src/render/clienteMappaParalume.ts';
import { calcolaLuce } from '../../src/steps/risultatiProgetto.ts';

/**
 * Le funzioni dei Web Worker chiamate direttamente, per i test in Node e in jsdom: geometria
 * (src/geometry/worker.ts, senza immagini: i progetti di prova non ne hanno), luce del paralume,
 * cubemap e illuminamento. Il .wasm di manifold si passa come byte, così si carica anche in jsdom
 * (dove manifold crederebbe di essere in un browser e lo cercherebbe con fetch).
 */

let caricamento: Promise<ManifoldToplevel> | null = null;

export function manifoldLocale(): Promise<ManifoldToplevel> {
  const richiedi = createRequire(import.meta.url);
  caricamento ??= Module({
    wasmBinary: readFileSync(richiedi.resolve('manifold-3d/manifold.wasm')),
  } as unknown as Parameters<typeof Module>[0]).then((wasm) => {
    wasm.setup();
    return wasm;
  });
  return caricamento;
}

function esegui<R>(calcolo: () => R): EsitoCalcolo<R> {
  try {
    return { ok: true, risultato: calcolo() };
  } catch (errore) {
    return errore instanceof ErroreGeometria
      ? { ok: false, errore: errore.codice, dettagli: errore.message }
      : { ok: false, errore: 'interno', dettagli: String(errore) };
  }
}

/** Calcoli asincroni come quelli dei worker (un turno del ciclo degli eventi), annullabili. */
async function asincrono<R>(
  segnale: AbortSignal | undefined,
  calcolo: () => R,
): Promise<EsitoCalcolo<R>> {
  await new Promise((r) => setTimeout(r, 0));
  if (segnale?.aborted) throw erroreAnnullato();
  return esegui(calcolo);
}

export interface CalcolatoriLocali extends Calcolatori {
  /** Quante richieste per tipo (per i test). */
  conteggi: Record<keyof Calcolatori, number>;
}

export async function calcolatoriLocali(): Promise<CalcolatoriLocali> {
  const wasm = await manifoldLocale();
  const conteggi = { paralume: 0, supporto: 0, mappa: 0, luce: 0, lux: 0 };
  return {
    conteggi,
    paralume: (parametri, opzioni, segnale) => {
      conteggi.paralume++;
      return asincrono(segnale, () =>
        generaParalume(
          wasm,
          parametri,
          'anteprima',
          REGISTRI,
          { pattern: null, rilievo: null },
          opzioni,
        ),
      );
    },
    supporto: (lampada, paralume, stampa, modulo, segnale) => {
      conteggi.supporto++;
      return asincrono(segnale, () =>
        generaSupporto(wasm, lampada, paralume, 'anteprima', stampa, modulo),
      );
    },
    mappa: (ingresso, segnale) => {
      conteggi.mappa++;
      return asincrono(segnale, () => calcolaMappaParalume(ingresso));
    },
    luce: (ingresso, segnale) => {
      conteggi.luce++;
      return asincrono(segnale, () =>
        calcolaLuce(ingresso.progetto, ingresso.lampadina, ingresso.dati),
      );
    },
    lux: (ingresso, segnale) => {
      conteggi.lux++;
      return asincrono(segnale, () => calcolaIlluminamento(ingresso));
    },
  };
}
