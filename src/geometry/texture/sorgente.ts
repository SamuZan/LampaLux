import { TEXTURE, urlTexture } from '../../data/texture.ts';
import { conMemoria, decodificaImmagine, mappaDaBlob } from '../decodificaImmagine.ts';
import { risolviParametri } from '../parametri.ts';
import type { CodiceAvviso, MappaGrigi, ValoriParametri } from '../tipi.ts';
import { campionaMappa, campionaMotivo, type CampionatoreTexture } from './campiona.ts';
import { MOTIVI } from './index.ts';

/**
 * Dalla texture scelta nel progetto alla funzione che ne dà l'altezza (compito 13.1b). Gira nel
 * Web Worker della geometria: le immagini si decodificano lì.
 */

/** Da dove viene la texture. Il progetto salva un id o un'immagine incorporata, mai un indirizzo. */
export type SorgenteTexture =
  | { tipo: 'nessuna' }
  | { tipo: 'motivo'; id: string; parametri: ValoriParametri }
  | { tipo: 'catalogo'; id: string }
  | { tipo: 'immagine'; nome: string; immagineDataUrl: string | null };

export interface TextureRisolta {
  campiona: CampionatoreTexture;
  /** Altezza / larghezza di una ripetizione. */
  aspetto: number;
  /**
   * Dettaglio più fine in frazione della larghezza della ripetizione (la mesh dovrebbe avere un
   * passo di circa la metà). null per le immagini, dove non si conosce.
   */
  dettaglio: number | null;
}

export interface EsitoTexture {
  /** null = fianco liscio. */
  texture: TextureRisolta | null;
  avvisi: CodiceAvviso[];
}

const daMappa = (mappa: MappaGrigi): TextureRisolta => ({
  campiona: campionaMappa(mappa),
  aspetto: mappa.altezza / mappa.larghezza,
  dettaglio: null,
});

/** Immagine del catalogo dai file dell'app. Riceve un id: nessun indirizzo arriva da fuori. */
async function mappaCatalogo(id: string): Promise<MappaGrigi> {
  const voce = TEXTURE.find((t) => t.id === id);
  const url = voce && urlTexture(voce);
  if (!url) throw new Error(`Texture sconosciuta: ${id}`);
  return conMemoria(`catalogo:${id}`, async () => {
    const risposta = await fetch(url);
    if (!risposta.ok) throw new Error(`Texture ${id}: errore ${risposta.status}`);
    return mappaDaBlob(await risposta.blob(), 0);
  });
}

async function risolvi(sorgente: SorgenteTexture): Promise<TextureRisolta | null> {
  switch (sorgente.tipo) {
    case 'nessuna':
      return null;
    case 'motivo': {
      const motivo = Object.hasOwn(MOTIVI, sorgente.id) ? MOTIVI[sorgente.id] : undefined;
      if (!motivo) throw new Error(`Motivo sconosciuto: ${sorgente.id}`);
      return {
        campiona: campionaMotivo(motivo, sorgente.parametri),
        aspetto: motivo.aspetto,
        dettaglio: motivo.dettaglio(risolviParametri(motivo.parametri, sorgente.parametri)),
      };
    }
    case 'catalogo':
      return daMappa(await mappaCatalogo(sorgente.id));
    case 'immagine':
      // Trasparente = 0: qui il nero è liscio, al contrario del rilievo del paralume.
      return daMappa(await decodificaImmagine(sorgente.immagineDataUrl ?? '', 0));
  }
}

/** Una texture che non si trova o non si legge non blocca la forma: fianco liscio e avviso. */
export async function risolviTexture(sorgente: SorgenteTexture): Promise<EsitoTexture> {
  try {
    return { texture: await risolvi(sorgente), avvisi: [] };
  } catch {
    return { texture: null, avvisi: ['texture_non_disponibile'] };
  }
}
