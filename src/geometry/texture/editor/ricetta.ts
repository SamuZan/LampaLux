import { z } from 'zod';
import type { MappaGrigi } from '../../tipi.ts';
import { sfumaBordi, specchia } from './ripetibile.ts';
import { ritaglia, ruota } from './ritaglio.ts';
import { sfoca, type Bordo } from './sfocatura.ts';
import { gradini, inverti, regolaLivelli, uniformaLuce } from './toni.ts';

/**
 * Ricetta dell'editor delle texture (compito 13.5a): da un'immagine qualsiasi a una texture da
 * ripetere. Non si salva nel progetto, dove resta solo il risultato.
 */

/** Limiti della ricetta, gli stessi per gli slider dell'editor. */
export const LIMITI_RICETTA = {
  uniformaLuce: { min: 0, max: 1 },
  /** Larghezza della striscia sfumata, in frazione del lato. */
  striscia: { min: 0.05, max: 0.5 },
  /** Sigma della sfocatura, in pixel (le immagini hanno al massimo 512 px di lato). */
  sfocaturaPx: { min: 0, max: 10 },
  mezzitoni: { min: 0.2, max: 5 },
  gradini: { min: 2, max: 8 },
} as const;

const tra = ({ min, max }: { min: number; max: number }) => z.number().min(min).max(max);
const frazione = z.number().min(0).max(1);

export const ricettaTextureSchema = z.strictObject({
  /** Gradi in senso orario. Si gira prima di ritagliare. */
  rotazione: z.literal([0, 90, 180, 270]),
  /** In frazioni dell'immagine già girata. */
  ritaglio: z.strictObject({
    x: frazione,
    y: frazione,
    larghezza: frazione.positive(),
    altezza: frazione.positive(),
    quadrato: z.boolean(),
  }),
  uniformaLuce: tra(LIMITI_RICETTA.uniformaLuce),
  /** `nessuna` = l'immagine si ripete già. */
  ripetizione: z.discriminatedUnion('tipo', [
    z.strictObject({ tipo: z.literal('nessuna') }),
    z.strictObject({ tipo: z.literal('sfuma'), striscia: tra(LIMITI_RICETTA.striscia) }),
    z.strictObject({ tipo: z.literal('specchio') }),
  ]),
  sfocaturaPx: tra(LIMITI_RICETTA.sfocaturaPx),
  livelli: z
    .strictObject({ nero: frazione, bianco: frazione, mezzitoni: tra(LIMITI_RICETTA.mezzitoni) })
    .refine(({ nero, bianco }) => nero < bianco, { message: 'Il nero deve stare sotto il bianco' }),
  invertita: z.boolean(),
  /** Numero di altezze; null = rilievo continuo. */
  gradini: tra(LIMITI_RICETTA.gradini).int().nullable(),
});

export type RicettaTexture = z.infer<typeof ricettaTextureSchema>;

/** Striscia di «rendi ripetibile» proposta all'inizio, come in img2texture. */
export const STRISCIA_PREDEFINITA = 0.25;

/** Lascia l'immagine com'è: punto di partenza dell'editor. */
export const RICETTA_NEUTRA: RicettaTexture = {
  rotazione: 0,
  ritaglio: { x: 0, y: 0, larghezza: 1, altezza: 1, quadrato: false },
  uniformaLuce: 0,
  ripetizione: { tipo: 'nessuna' },
  sfocaturaPx: 0,
  livelli: { nero: 0, bianco: 1, mezzitoni: 1 },
  invertita: false,
  gradini: null,
};

function rendiRipetibile(mappa: MappaGrigi, scelta: RicettaTexture['ripetizione']): MappaGrigi {
  switch (scelta.tipo) {
    case 'nessuna':
      return mappa;
    case 'sfuma':
      return sfumaBordi(mappa, scelta.striscia);
    case 'specchio':
      return specchia(mappa);
  }
}

/**
 * Applica la ricetta, sempre in quest'ordine: rotazione, ritaglio, luce uniforme, ripetizione,
 * sfocatura, livelli, inversione, gradini.
 *
 * La ripetizione viene prima dei toni per due motivi: sfumando i bordi dopo i gradini nascerebbero
 * altezze intermedie, e così i livelli recuperano il contrasto che la sfumatura toglie. Da lì in poi
 * niente rovina la giunta: la sfocatura continua dall'altro lato, il resto lavora pixel per pixel.
 *
 * Restituisce sempre una mappa nuova, da trasferire senza rovinare quella ricevuta (che nel worker è
 * tenuta in memoria). Lancia un errore se la ricetta non è valida.
 */
export function applicaRicetta(mappa: MappaGrigi, ricetta: RicettaTexture): MappaGrigi {
  const r = ricettaTextureSchema.parse(ricetta);
  // Se l'immagine si ripete già, anche togliere le ombre deve lasciarla ripetibile.
  const bordo: Bordo = r.ripetizione.tipo === 'nessuna' ? 'ripeti' : 'specchio';
  let m = ritaglia(ruota(mappa, r.rotazione), r.ritaglio);
  m = uniformaLuce(m, r.uniformaLuce, bordo);
  m = rendiRipetibile(m, r.ripetizione);
  m = sfoca(m, r.sfocaturaPx, 'ripeti');
  m = regolaLivelli(m, r.livelli);
  if (r.invertita) m = inverti(m);
  return r.gradini === null ? m : gradini(m, r.gradini);
}
