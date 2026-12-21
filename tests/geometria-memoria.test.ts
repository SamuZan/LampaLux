import Module, { type ManifoldToplevel } from 'manifold-3d';
import { beforeAll, describe, expect, it } from 'vitest';
import { generaParalume, REGISTRI } from '../src/geometry/pipeline.ts';
import { generaSupporto } from '../src/geometry/supporto/index.ts';
import type { ParametriLampada, ParametriParalume } from '../src/geometry/tipi.ts';
import { creaProgettoPredefinito } from '../src/store/predefiniti.ts';
import { ATTACCHI, FISSAGGI } from '../src/store/schema.ts';

/**
 * Memoria del WASM di manifold-3d: ogni oggetto creato va liberato con `.delete()`, il garbage
 * collector di JavaScript non lo fa. Un oggetto dimenticato a ogni generazione fa crescere la
 * memoria del worker a ogni movimento di uno slider, fino al blocco.
 *
 * Il test avvolge i metodi di Manifold e CrossSection per tenere l'elenco degli oggetti vivi
 * e controlla che dopo ogni generazione non ne resti nessuno.
 */

let wasm: ManifoldToplevel;
const vivi = new Map<object, string>();

function osservaOggetti(m: ManifoldToplevel) {
  // Mesh è un oggetto JavaScript con array copiati: non ha delete() e non si osserva.
  const classi = ['Manifold', 'CrossSection'] as const;
  type Classe = (new (...a: never[]) => object) & Record<string, unknown>;
  const costruttori = classi.map(
    (c) => (m as unknown as Record<(typeof classi)[number], Classe>)[c],
  );
  const registra = (risultato: unknown, origine: string): unknown => {
    if (Array.isArray(risultato)) risultato.forEach((r) => registra(r, origine));
    else if (risultato && typeof risultato === 'object') {
      if (costruttori.some((K) => risultato instanceof K)) vivi.set(risultato, origine);
    }
    return risultato;
  };
  const avvolgi = (oggetto: Record<string, unknown>, nome: string, origine: string) => {
    const d = Object.getOwnPropertyDescriptor(oggetto, nome);
    if (!d || !('value' in d) || typeof d.value !== 'function' || !d.writable) return;
    const f = d.value as (...a: unknown[]) => unknown;
    oggetto[nome] =
      nome === 'delete'
        ? function (this: object) {
            vivi.delete(this);
            return f.call(this);
          }
        : function (this: unknown, ...a: unknown[]) {
            return registra(f.apply(this, a), origine);
          };
  };
  const avvolti = new Set<object>();
  costruttori.forEach((K, i) => {
    // I metodi delle istanze (translate, add…) stanno nei prototipi genitori: si risale la catena.
    for (
      let proto = K.prototype as Record<string, unknown> | null;
      proto && proto !== Object.prototype;
      proto = Object.getPrototypeOf(proto) as Record<string, unknown> | null
    ) {
      if (avvolti.has(proto)) continue;
      avvolti.add(proto);
      for (const nome of Object.getOwnPropertyNames(proto)) {
        if (nome !== 'constructor') avvolgi(proto, nome, `${classi[i]}.${nome}`);
      }
    }
    for (const nome of Object.getOwnPropertyNames(K)) {
      if (!['prototype', 'length', 'name'].includes(nome)) avvolgi(K, nome, `${classi[i]}.${nome}`);
    }
  });
}

/** Oggetti rimasti vivi dopo `genera`, raggruppati per origine (vuoto = nessuna perdita). */
function rimasti(genera: () => unknown): Record<string, number> {
  vivi.clear();
  genera();
  const conteggio: Record<string, number> = {};
  for (const origine of vivi.values()) conteggio[origine] = (conteggio[origine] ?? 0) + 1;
  return conteggio;
}

beforeAll(async () => {
  wasm = await Module();
  wasm.setup();
  osservaOggetti(wasm);
});

const progetto = creaProgettoPredefinito('Memoria');
const paralume = (modifiche: Partial<ParametriParalume> = {}): ParametriParalume => ({
  ...progetto.paralume,
  ...modifiche,
});

describe('nessun oggetto WASM resta in memoria dopo una generazione', () => {
  it('paralume con ogni attacco e fissaggio', () => {
    for (const tipo of ATTACCHI) {
      for (const fissaggio of FISSAGGI) {
        const attacco = { ...progetto.paralume.attacco, tipo, fissaggio };
        const p = paralume({ attacco });
        const caso = `${tipo} ${fissaggio}`;
        expect(
          rimasti(() => {
            try {
              generaParalume(wasm, p, 'anteprima');
            } catch {
              // Alcune combinazioni sono rifiutate con un errore: anche allora niente perdite.
            }
          }),
          caso,
        ).toEqual({});
      }
    }
  });

  it('paralume con fori, diviso in pezzi', () => {
    for (const tipo of ['griglia', 'esagoni', 'voronoi', 'spirale'] as const) {
      const p = paralume({
        pattern: { ...progetto.paralume.pattern, tipo },
        altezzaMm: 400,
        diametroMm: 300,
      });
      expect(
        rimasti(() =>
          generaParalume(
            wasm,
            p,
            'anteprima',
            REGISTRI,
            {},
            { dividi: true, costruisciPezzi: true },
          ),
        ),
        tipo,
      ).toEqual({});
    }
  }, 60_000);

  it('base, zoccolo e stelo di ogni tipo di lampada', () => {
    const steli = ['segmenti_filetto', 'segmenti_baionetta', 'tubo_commerciale'] as const;
    for (const tipo of ['terra', 'tavolo', 'piantana', 'sospensione'] as const) {
      for (const stelo of steli) {
        for (const forma of ['rotonda', 'quadrata'] as const) {
          const lampada: ParametriLampada = {
            ...progetto.lampada,
            tipo,
            base: { ...progetto.lampada.base, forma, zavorra: 'cavita_sabbia' },
            piantana: { ...progetto.lampada.piantana, stelo },
          };
          expect(
            rimasti(() => generaSupporto(wasm, lampada, progetto.paralume, 'anteprima')),
            `${tipo} ${stelo} ${forma}`,
          ).toEqual({});
        }
      }
    }
  });
});
