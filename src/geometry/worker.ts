import { caricaManifold } from './caricaManifold.ts';
import { codificaMappaPng, decodificaImmagine } from './decodificaImmagine.ts';
import { famigliaFont } from './fontLivelli.ts';
import { mappaRilievo, sviluppoParalume, type Contesto2D } from './livelli.ts';
import { ricreaOmbra } from './ombraInversa.ts';
import { generaParalume, REGISTRI } from './pipeline.ts';
import { generaSupporto } from './supporto/index.ts';
import { punteggioGiunta } from './texture/editor/giunta.ts';
import { applicaRicetta } from './texture/editor/ricetta.ts';
import { risolviTexture } from './texture/sorgente.ts';
import type { RichiestaGeometria, RispostaGeometria } from './protocollo.ts';
import { ErroreGeometria, type CodiceAvviso, type MappaGrigi } from './tipi.ts';

/**
 * Web Worker della geometria (CONTRIBUTING.it.md: la geometria pesante non gira mai nel thread principale).
 * Riceve i parametri del paralume (o della lampada, per base e stelo), decodifica le eventuali immagini (pattern) e compone i livelli del rilievo, genera la
 * mesh con manifold-3d e la rimanda trasferendo i buffer (senza copiarli).
 */

interface AmbitoWorker {
  onmessage: ((evento: MessageEvent<RichiestaGeometria>) => void) | null;
  postMessage(messaggio: RispostaGeometria, trasferibili?: Transferable[]): void;
}
const ambito = self as unknown as AmbitoWorker;

/** Un'immagine che non si legge non blocca la forma: si genera senza e lo si segnala. */
async function leggi(
  dataUrl: string | null,
  serve: boolean,
  avvisi: CodiceAvviso[],
): Promise<MappaGrigi | null> {
  if (!dataUrl || !serve) return null;
  try {
    return await decodificaImmagine(dataUrl);
  } catch {
    avvisi.push('immagine_non_leggibile');
    return null;
  }
}

function creaContesto(larghezza: number, altezza: number): Contesto2D {
  const ctx = new OffscreenCanvas(larghezza, altezza).getContext('2d');
  if (!ctx) throw new Error('OffscreenCanvas 2D non disponibile');
  return ctx;
}

ambito.onmessage = async ({ data }) => {
  try {
    const { lavoro } = data;
    if (lavoro.tipo === 'ombra') {
      // Solo griglie e immagini: manifold-3d non serve.
      const avvisi: CodiceAvviso[] = [];
      const bersaglio = await leggi(lavoro.ombra.immagineDataUrl, true, avvisi);
      const risultato = ricreaOmbra(lavoro.paralume, lavoro.scena, lavoro.ombra, bersaglio);
      const immagineDataUrl = bersaglio ? await codificaMappaPng(risultato.maschera) : null;
      ambito.postMessage({ id: data.id, ok: true, risultato: { ...risultato, immagineDataUrl } }, [
        risultato.maschera.valori.buffer,
        risultato.ponti.buffer,
      ]);
      return;
    }
    if (lavoro.tipo === 'texture') {
      // Trasparente = 0, come in risolviTexture: per le texture il nero è liscio.
      const originale = await decodificaImmagine(lavoro.immagineDataUrl, 0);
      const mappa = applicaRicetta(originale, lavoro.ricetta);
      const immagineDataUrl = await codificaMappaPng(mappa);
      const risultato = { mappa, giunta: punteggioGiunta(mappa), immagineDataUrl };
      ambito.postMessage({ id: data.id, ok: true, risultato }, [mappa.valori.buffer]);
      return;
    }
    const wasm = await caricaManifold();
    if (lavoro.tipo === 'supporto') {
      const { base, tipo } = lavoro.lampada;
      // La sospensione non ha base: la texture salvata non serve e non deve dare avvisi.
      const { texture, avvisi } = await risolviTexture(
        tipo === 'sospensione' ? { tipo: 'nessuna' } : base.texture.sorgente,
      );
      const risultato = generaSupporto(
        wasm,
        lavoro.lampada,
        lavoro.paralume,
        data.qualita,
        lavoro.stampa,
        lavoro.modulo,
        texture,
      );
      risultato.avvisi.push(...avvisi);
      const buffer = risultato.parti.flatMap((p) => [p.posizioni.buffer, p.indici.buffer]);
      ambito.postMessage({ id: data.id, ok: true, risultato }, buffer);
      return;
    }
    const { pattern, parete } = lavoro.parametri;
    const avvisi: CodiceAvviso[] = [];
    // Livelli del rilievo (immagini, testi e texture) composti in una sola mappa di grigi.
    let rilievo: MappaGrigi | null = null;
    if (parete.rilievo.attivo && parete.modalita === 'spessore') {
      const composto = await mappaRilievo(
        parete.rilievo.livelli,
        sviluppoParalume(lavoro.parametri),
        { decodifica: decodificaImmagine, creaContesto, famigliaFont, texture: risolviTexture },
      );
      rilievo = composto.mappa;
      avvisi.push(...composto.avvisi);
    }
    const immagini = {
      pattern: await leggi(pattern.immagineDataUrl, pattern.tipo === 'immagine', avvisi),
      rilievo,
    };
    const risultato = generaParalume(
      wasm,
      lavoro.parametri,
      data.qualita,
      REGISTRI,
      immagini,
      lavoro.opzioni,
    );
    risultato.avvisi = [...new Set([...risultato.avvisi, ...avvisi])];
    ambito.postMessage({ id: data.id, ok: true, risultato }, [
      risultato.posizioni.buffer,
      risultato.indici.buffer,
      ...[
        ...risultato.pezzi,
        ...risultato.volumiZona,
        ...risultato.pezzi.flatMap((p) => p.volumiZona),
      ].flatMap((m) => [m.posizioni.buffer, m.indici.buffer]),
      ...(risultato.pareteFisica
        ? [
            risultato.pareteFisica.posizioni.buffer,
            risultato.pareteFisica.spessoriMm.buffer,
            risultato.pareteFisica.aperti.buffer,
          ]
        : []),
      ...(risultato.pareteDiffusore
        ? [
            risultato.pareteDiffusore.posizioni.buffer,
            risultato.pareteDiffusore.spessoriMm.buffer,
            risultato.pareteDiffusore.aperti.buffer,
          ]
        : []),
    ]);
  } catch (errore) {
    if (errore instanceof ErroreGeometria) {
      ambito.postMessage({
        id: data.id,
        ok: false,
        errore: errore.codice,
        dettagli: errore.message,
      });
    } else {
      ambito.postMessage({ id: data.id, ok: false, errore: 'interno', dettagli: String(errore) });
    }
  }
};
