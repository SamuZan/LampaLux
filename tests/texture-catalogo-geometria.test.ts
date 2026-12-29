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
import {
  basePersonalizzataPredefinita,
  TEXTURE_BASE_PREDEFINITA,
  type BasePersonalizzata,
  type TextureBase,
} from '../src/store/schema.ts';

/**
 * Revisione R13: ogni texture del catalogo e ogni motivo, alla profondità minima e massima, su
 * tre forme di fianco verticale e su tre che cambiano raggio (compito 14.2b). La geometria in sé è
 * provata in geometria-texture.test.ts e texture-fianco.test.ts; qui conta che nessun disegno vero
 * la metta in difficoltà.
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
/** Base disegnata: pianta tonda e il cavo che esce di lato. */
const conFianco = (
  raccordo: BasePersonalizzata['fianco']['raccordo'],
  ...punti: [number, number][]
): Forma['base'] => {
  const p = basePersonalizzataPredefinita();
  return {
    altezzaMm: 40,
    modo: 'personalizzata',
    personalizzata: {
      pianta: { ...p.pianta, tipo: 'cerchio' },
      fianco: { punti: punti.map(([h, r]) => ({ h, r })), raccordo },
      uscitaCavoDeg: 200,
    },
  };
};
const SVASATO = conFianco('spigolo', [0, 0.8], [1, 1]);
const GRADINI = conFianco(
  'spigolo',
  [0, 1],
  [0.33, 1],
  [0.34, 0.8],
  [0.66, 0.8],
  [0.67, 0.6],
  [1, 0.6],
);
const CUPOLA = conFianco('curva', [0, 1], [0.5, 0.87], [0.8, 0.6], [1, 0.25]);

const FORME: Forma[] = [
  { nome: 'base tonda', tipo: 'tavolo', base: { forma: 'rotonda' }, sezione: 'cerchio' },
  { nome: 'base quadrata', tipo: 'tavolo', base: { forma: 'quadrata' }, sezione: 'cerchio' },
  { nome: 'zoccolo a stella', tipo: 'terra', base: {}, sezione: 'stella' },
  { nome: 'svasata', tipo: 'tavolo', base: SVASATO, sezione: 'cerchio' },
  { nome: 'svasata da terra', tipo: 'terra', base: SVASATO, sezione: 'cerchio' },
  { nome: 'a gradini', tipo: 'tavolo', base: GRADINI, sezione: 'cerchio' },
  { nome: 'a cupola', tipo: 'tavolo', base: CUPOLA, sezione: 'cerchio' },
  { nome: 'a cupola da terra', tipo: 'terra', base: CUPOLA, sezione: 'cerchio' },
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
