import { join, resolve } from 'node:path';
import Module, { type ManifoldToplevel } from 'manifold-3d';
import sharp from 'sharp';
import { beforeAll, describe, expect, it } from 'vitest';
import { PROFILO_PREDEFINITO } from '../src/data/stampante.ts';
import { TEXTURE } from '../src/data/texture.ts';
import { verificaVarieta } from '../src/geometry/mesh.ts';
import { generaSupporto } from '../src/geometry/supporto/index.ts';
import { campionaMappa } from '../src/geometry/texture/campiona.ts';
import { MOTIVI } from '../src/geometry/texture/index.ts';
import { LIMITI_TEXTURE } from '../src/geometry/texture/rilievo.ts';
import {
  DETTAGLIO_IMMAGINI,
  risolviTexture,
  type TextureRisolta,
} from '../src/geometry/texture/sorgente.ts';
import type { ParametriLampada, ParametriParalume, Qualita } from '../src/geometry/tipi.ts';
import { creaProgettoPredefinito } from '../src/store/predefiniti.ts';
import { TEXTURE_BASE_PREDEFINITA, type TextureBase } from '../src/store/schema.ts';

/**
 * Revisione R13: ogni texture del catalogo e ogni motivo, alla profondità minima e massima, sulle
 * tre forme di fianco. La geometria in sé è provata in geometria-texture.test.ts; qui conta che
 * nessun disegno vero la metta in difficoltà.
 */

const CARTELLA = resolve(__dirname, '../src/data/texture');
const progetto = creaProgettoPredefinito('Prova');

interface Voce {
  nome: string;
  texture: TextureRisolta;
  ripetizioneMm: number;
}
const voci: Voce[] = [];
let wasm: ManifoldToplevel;

beforeAll(async () => {
  wasm = await Module();
  wasm.setup();
  for (const id of Object.keys(MOTIVI)) {
    const { texture } = await risolviTexture({ tipo: 'motivo', id, parametri: {} });
    if (texture)
      voci.push({
        nome: `motivo ${id}`,
        texture,
        ripetizioneMm: TEXTURE_BASE_PREDEFINITA.ripetizioneMm,
      });
  }
  for (const t of TEXTURE) {
    const { data, info } = await sharp(join(CARTELLA, t.file))
      .extractChannel(0)
      .raw()
      .toBuffer({ resolveWithObject: true });
    const mappa = {
      larghezza: info.width,
      altezza: info.height,
      valori: Float32Array.from(data, (v) => v / 255),
    };
    voci.push({
      nome: `catalogo ${t.id}`,
      texture: { campiona: campionaMappa(mappa), aspetto: 1, dettaglio: DETTAGLIO_IMMAGINI },
      ripetizioneMm: t.ripetizioneMm,
    });
  }
});

interface Forma {
  nome: string;
  tipo: ParametriLampada['tipo'];
  base: Partial<ParametriLampada['base']>;
  sezione: ParametriParalume['sezione']['tipo'];
}
const FORME: Forma[] = [
  { nome: 'base tonda', tipo: 'tavolo', base: { forma: 'rotonda' }, sezione: 'cerchio' },
  { nome: 'base quadrata', tipo: 'tavolo', base: { forma: 'quadrata' }, sezione: 'cerchio' },
  { nome: 'zoccolo a stella', tipo: 'terra', base: {}, sezione: 'stella' },
];

function fianco(
  { tipo, base, sezione }: Forma,
  texture: TextureRisolta | null,
  impostazioni: Partial<TextureBase> = {},
  qualita: Qualita = 'anteprima',
) {
  const lampada: ParametriLampada = {
    ...progetto.lampada,
    tipo,
    base: {
      ...progetto.lampada.base,
      altezzaMm: 30,
      ...base,
      texture: { ...TEXTURE_BASE_PREDEFINITA, ...impostazioni },
    },
  };
  const paralume = { ...progetto.paralume, sezione: { tipo: sezione, parametri: {} } };
  const { parti, avvisi } = generaSupporto(
    wasm,
    lampada,
    paralume,
    qualita,
    PROFILO_PREDEFINITO,
    null,
    texture,
  );
  const parte = parti.find((p) => p.tipo === 'base' || p.tipo === 'zoccolo');
  if (!parte) throw new Error('fianco mancante');
  return { parte, avvisi };
}

describe('catalogo e motivi su ogni forma di fianco', () => {
  it('la prova comprende tutto', () => {
    expect(voci).toHaveLength(Object.keys(MOTIVI).length + TEXTURE.length);
  });

  it.each(FORME)(
    '$nome: chiusa, nessun avviso né sbalzo in più, a profondità minima e massima',
    (forma) => {
      const liscia = fianco(forma, null);
      for (const { nome, texture, ripetizioneMm } of voci) {
        for (const profonditaMm of Object.values(LIMITI_TEXTURE.profonditaMm)) {
          const caso = `${nome}, ${profonditaMm} mm`;
          const { parte, avvisi } = fianco(forma, texture, { profonditaMm, ripetizioneMm });
          expect(verificaVarieta(parte).manifold, caso).toBe(true);
          expect(parte.genus, caso).toBe(liscia.parte.genus);
          expect(avvisi, caso).toEqual(liscia.avvisi);
          expect(parte.stampa.areaSbalziMm2, caso).toBeLessThanOrEqual(
            liscia.parte.stampa.areaSbalziMm2 + 0.01,
          );
          expect(parte.volumeMm3, caso).toBeGreaterThan(liscia.parte.volumeMm3);
        }
      }
    },
    60_000,
  );
});
