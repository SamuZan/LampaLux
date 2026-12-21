import type { TelaVideo } from '../store/telaVideo.ts';
import { passoAnimazione } from './animazioneOra.ts';

/**
 * «Registra video» dello step 6 (compito 8.7): la giornata dall'alba al tramonto ripresa dalla
 * tela dell'anteprima con `MediaRecorder` su `canvas.captureStream()`, salvata in WebM. Nessuna
 * libreria: solo le API del browser. L'ora avanza a passi di minuti interi come l'animazione
 * (`passoAnimazione`, compito 7.0a), a una velocità che fa stare la giornata nella durata scelta.
 */

/** Durate scelte prima di registrare (secondi). */
export const DURATE_VIDEO_S = ['10', '15', '20'] as const;
export type DurataVideo = (typeof DURATE_VIDEO_S)[number];

/** Lato corto del video in pixel; l'altro segue la proporzione della vista. */
export const LATI_VIDEO_PX = ['480', '720', '1080'] as const;
export type LatoVideo = (typeof LATI_VIDEO_PX)[number];

/** Fotogrammi al secondo chiesti a `captureStream` (scelta di progetto). */
export const FOTOGRAMMI_AL_SECONDO = 30;

/** Bit per pixel per fotogramma: qualità buona per un'animazione lenta (scelta di progetto). */
const BIT_PER_PIXEL = 0.1;

/** Formati provati in ordine: VP9 è più compatto, VP8 più diffuso. */
const FORMATI_WEBM = ['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm'] as const;

/** Prima ora (00:00) e ultima (23:59) del giorno, in minuti. */
const PRIMO_MINUTO = 0;
const ULTIMO_MINUTO = 1439;

export interface Risoluzione {
  larghezzaPx: number;
  altezzaPx: number;
}

/**
 * Pixel del video: il lato corto scelto, l'altro dalla proporzione della vista. Entrambi pari,
 * come vogliono i codificatori video.
 */
export function risoluzioneVideo(latoCortoPx: number, proporzione: number): Risoluzione {
  if (!(latoCortoPx > 0) || !(proporzione > 0) || !Number.isFinite(proporzione)) {
    throw new RangeError(`Risoluzione non valida: ${latoCortoPx}, ${proporzione}`);
  }
  const pari = (v: number) => Math.max(2, 2 * Math.round(v / 2));
  return proporzione >= 1
    ? { larghezzaPx: pari(latoCortoPx * proporzione), altezzaPx: pari(latoCortoPx) }
    : { larghezzaPx: pari(latoCortoPx), altezzaPx: pari(latoCortoPx / proporzione) };
}

/** Bit al secondo chiesti al registratore per questa risoluzione. */
export function bitAlSecondo({ larghezzaPx, altezzaPx }: Risoluzione): number {
  return Math.round(larghezzaPx * altezzaPx * FOTOGRAMMI_AL_SECONDO * BIT_PER_PIXEL);
}

/**
 * Dalla mattina alla sera: dall'alba al tramonto (minuti, da `albaTramonto`). Se uno dei due manca
 * (il sole quel giorno non sorge o non tramonta) si registra l'intera giornata.
 */
export function intervalloVideo(
  alba: number | null,
  tramonto: number | null,
): { daMinuti: number; aMinuti: number } {
  if (alba === null || tramonto === null || tramonto <= alba) {
    return { daMinuti: PRIMO_MINUTO, aMinuti: ULTIMO_MINUTO };
  }
  return { daMinuti: Math.round(alba), aMinuti: Math.round(tramonto) };
}

export interface PianoVideo {
  /** Ore da mostrare una dopo l'altra (minuti dalla mezzanotte), l'ultima è la fine. */
  ore: number[];
  /** Tempo reale per ogni ora (ms): `ore.length × intervalloMs` = durata del video. */
  intervalloMs: number;
}

/**
 * Ore del video: passi di minuti interi come l'animazione (`passoAnimazione` alla velocità che
 * copre l'intervallo nella durata), con l'ultima ora sempre uguale alla fine; il tempo per passo è
 * ricavato in modo che il video duri esattamente `durataS`.
 */
export function pianoVideo(daMinuti: number, aMinuti: number, durataS: number): PianoVideo {
  if (!(aMinuti > daMinuti) || !(durataS > 0)) {
    throw new RangeError(`Piano non valido: ${daMinuti}–${aMinuti} in ${durataS} s`);
  }
  const { minuti } = passoAnimazione((aMinuti - daMinuti) / durataS);
  const ore: number[] = [];
  for (let m = daMinuti; m < aMinuti; m += minuti) ore.push(m);
  ore.push(aMinuti);
  return { ore, intervalloMs: (durataS * 1000) / ore.length };
}

/** Primo formato WebM che il browser sa registrare, null se nessuno. */
export function formatoWebm(supporta: (mime: string) => boolean): string | null {
  return FORMATI_WEBM.find((f) => supporta(f)) ?? null;
}

/** Perché non si può registrare in questo browser (chiave dei testi), null se si può. */
export type MotivoNonSupportato = 'registratore' | 'tela' | 'webm';

export interface AmbienteVideo {
  registratore?: { isTypeSupported(mime: string): boolean };
  /** La tela ha `captureStream`. */
  captureStream: boolean;
}

/** Ambiente del browser in cui gira l'app. */
export function ambienteBrowser(): AmbienteVideo {
  return {
    registratore: typeof MediaRecorder === 'undefined' ? undefined : MediaRecorder,
    captureStream:
      typeof HTMLCanvasElement !== 'undefined' && 'captureStream' in HTMLCanvasElement.prototype,
  };
}

export function supportoVideo(
  ambiente: AmbienteVideo,
): { mime: string; motivo: null } | { mime: null; motivo: MotivoNonSupportato } {
  const { registratore } = ambiente;
  if (!registratore) return { mime: null, motivo: 'registratore' };
  if (!ambiente.captureStream) return { mime: null, motivo: 'tela' };
  const mime = formatoWebm((f) => registratore.isTypeSupported(f));
  return mime ? { mime, motivo: null } : { mime: null, motivo: 'webm' };
}

/** Nome del file, es. «lampada-salotto-giorno-2026-06-21-1280x720.webm». */
export function nomeFileVideo(base: string, dataIso: string, r: Risoluzione): string {
  return `${base}-giorno-${dataIso}-${r.larghezzaPx}x${r.altezzaPx}.webm`;
}

/** Interruzioni della registrazione con un motivo per l'interfaccia. */
export class ErroreVideo extends Error {
  constructor(readonly motivo: 'annullato' | 'vistaCambiata' | 'registratore') {
    super(motivo);
    this.name = 'ErroreVideo';
  }
}

export interface OpzioniRegistrazione {
  tela: TelaVideo;
  mime: string;
  risoluzione: Risoluzione;
  piano: PianoVideo;
  impostaOra(minuti: number): void;
  /** Tela registrata adesso: se cambia (vista cambiata, render realistico) la registrazione si ferma. */
  telaAttuale(): TelaVideo | null;
  segnale: AbortSignal;
  suAvanzamento?(frazione: number, ora: number): void;
  /** Per i test. */
  Registratore?: typeof MediaRecorder;
}

function attendi(ms: number, segnale: AbortSignal): Promise<void> {
  return new Promise((risolvi, rifiuta) => {
    if (segnale.aborted) return rifiuta(new ErroreVideo('annullato'));
    const id = setTimeout(() => {
      segnale.removeEventListener('abort', annulla);
      risolvi();
    }, ms);
    const annulla = () => {
      clearTimeout(id);
      rifiuta(new ErroreVideo('annullato'));
    };
    segnale.addEventListener('abort', annulla, { once: true });
  });
}

/**
 * Registra la giornata e restituisce il WebM. Rimette sempre la tela ai pixel dello schermo; l'ora
 * del progetto la rimette chi chiama. Con il segnale annullato si ferma con `ErroreVideo`.
 */
export async function registraVideo(o: OpzioniRegistrazione): Promise<Blob> {
  const { tela, piano, segnale } = o;
  const [prima, ...resto] = piano.ore;
  if (prima === undefined) throw new RangeError('Piano senza ore');
  const Registratore = o.Registratore ?? MediaRecorder;
  tela.impostaPixel(o.risoluzione.larghezzaPx, o.risoluzione.altezzaPx);
  o.impostaOra(prima);
  const flusso = tela.canvas.captureStream(FOTOGRAMMI_AL_SECONDO);
  const pezzi: Blob[] = [];
  let erroreRegistratore = false;
  const registratore = new Registratore(flusso, {
    mimeType: o.mime,
    videoBitsPerSecond: bitAlSecondo(o.risoluzione),
  });
  registratore.addEventListener('dataavailable', (e) => {
    if (e.data.size > 0) pezzi.push(e.data);
  });
  registratore.addEventListener('error', () => {
    erroreRegistratore = true;
  });
  const fermo = new Promise<void>((risolvi) =>
    registratore.addEventListener('stop', () => risolvi(), { once: true }),
  );
  try {
    const passo = async () => {
      await attendi(piano.intervalloMs, segnale);
      if (erroreRegistratore) throw new ErroreVideo('registratore');
      if (o.telaAttuale() !== tela) throw new ErroreVideo('vistaCambiata');
    };
    registratore.start(1000);
    o.suAvanzamento?.(0, prima);
    // Ogni ora resta sullo schermo `intervalloMs`, l'ultima compresa.
    let ora = prima;
    for (const [i, prossima] of resto.entries()) {
      await passo();
      ora = prossima;
      o.impostaOra(ora);
      o.suAvanzamento?.((i + 1) / piano.ore.length, ora);
    }
    await passo();
    o.suAvanzamento?.(1, ora);
    registratore.stop();
    await fermo;
    if (erroreRegistratore) throw new ErroreVideo('registratore');
    return new Blob(pezzi, { type: o.mime.split(';')[0] });
  } finally {
    if (registratore.state !== 'inactive') registratore.stop();
    flusso.getTracks().forEach((traccia) => traccia.stop());
    tela.ripristina();
  }
}
