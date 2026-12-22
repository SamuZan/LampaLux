import { LATO_MASSIMO } from '../geometry/decodificaImmagine.ts';
import { clienteGeometria } from '../geometry/cliente.ts';
import { RICETTA_NEUTRA, type RicettaTexture } from '../geometry/texture/editor/ricetta.ts';
import { formatta } from '../i18n/formatta.ts';
import testi from '../i18n/testi.ts';
import { useApp } from '../store/progetto.ts';
import { LUNGHEZZA_MASSIMA_NOME_TEXTURE, type TextureBase } from '../store/schema.ts';
import {
  MASSIMO_TEXTURE_PERSONALI,
  salvaTexturePersonale,
  type ErroreRaccolta,
} from '../store/texturePersonali.ts';

/** Texture nel progetto aperto: azioni comuni a base (step 1), paralume (step 2) ed editor. */

const t = testi.passoTipo.texture.mie;

/**
 * Scrive le modifiche nel progetto, sulla base o su un livello del paralume; false se non si può
 * (immagini dei livelli troppo pesanti).
 */
export type ApplicaTexture = (modifiche: Partial<TextureBase>) => boolean;

/**
 * Texture della base. Legge lo stato del momento: serve così alla griglia (sempre la stessa funzione, non si ridisegna
 * mentre si trascina uno slider) e all'immagine, che arriva dopo la lettura del file.
 */
export const cambiaTexture: ApplicaTexture = (modifiche) => {
  const { progetto, aggiornaSezione } = useApp.getState();
  const { base } = progetto.lampada;
  aggiornaSezione('lampada', { base: { ...base, texture: { ...base.texture, ...modifiche } } });
  return true;
};

export const testoErrore = (errore: ErroreRaccolta) =>
  formatta(t.errori[errore], { n: MASSIMO_TEXTURE_PERSONALI });

export interface Esito {
  ok: boolean;
  testo: string;
}

export interface OpzioniSalvataggio {
  ricetta?: RicettaTexture;
  /** Id della texture propria da sostituire; senza, se ne aggiunge una. */
  sostituisce?: string;
  /** Altre misure della texture da applicare insieme all'immagine. */
  misure?: Partial<TextureBase>;
}

/**
 * Applica un'immagine al progetto e la mette nella raccolta. Prima passa dal worker, che applica la
 * ricetta e la porta in grigio, al massimo a 512 px e con il trasparente nero: progetto e raccolta
 * hanno così la stessa identica immagine. Se la raccolta non la accetta, nel progetto resta comunque
 * (`applicata`).
 */
export async function applicaESalva(
  applica: ApplicaTexture,
  dataUrl: string,
  nomeScelto: string,
  { ricetta = RICETTA_NEUTRA, sostituisce, misure }: OpzioniSalvataggio = {},
): Promise<Esito & { applicata: boolean }> {
  const cliente = clienteGeometria('texture');
  let letta = await cliente.elaboraTexture(dataUrl, ricetta);
  if (letta.stato === 'pronto') {
    const { mappa, immagineDataUrl } = letta.risultato;
    // Lo specchio raddoppia i lati: rileggendola, l'immagine torna entro il massimo.
    if (Math.max(mappa.larghezza, mappa.altezza) > LATO_MASSIMO)
      letta = await cliente.elaboraTexture(immagineDataUrl, RICETTA_NEUTRA);
  }
  if (letta.stato !== 'pronto') return { applicata: false, ok: false, testo: t.immagineNonLetta };
  const { immagineDataUrl } = letta.risultato;
  const nome = nomeScelto.trim().slice(0, LUNGHEZZA_MASSIMA_NOME_TEXTURE).trim() || t.senzaNome;
  if (!applica({ ...misure, sorgente: { tipo: 'immagine', nome, immagineDataUrl } }))
    return {
      applicata: false,
      ok: false,
      testo: testi.passoForma.parete.livelli.esiti.immagini_troppo_pesanti,
    };
  const esito = await salvaTexturePersonale(nome, immagineDataUrl, sostituisce);
  return esito.ok
    ? { applicata: true, ok: true, testo: formatta(t.salvata, { nome }) }
    : {
        applicata: true,
        ok: false,
        testo: `${testoErrore(esito.errore)} ${t.restaNelProgetto}`,
      };
}
