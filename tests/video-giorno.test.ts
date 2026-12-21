import { afterEach, describe, expect, it, vi } from 'vitest';
import type { TelaVideo } from '../src/store/telaVideo.ts';
import { PASSI_MASSIMI_AL_SECONDO } from '../src/steps/animazioneOra.ts';
import {
  bitAlSecondo,
  ErroreVideo,
  formatoWebm,
  intervalloVideo,
  nomeFileVideo,
  pianoVideo,
  registraVideo,
  risoluzioneVideo,
  supportoVideo,
  type OpzioniRegistrazione,
} from '../src/steps/videoGiorno.ts';

/** «Registra video» dello step 6 (compito 8.7). */

describe('risoluzione del video', () => {
  it('lato corto scelto, l’altro dalla proporzione, entrambi pari', () => {
    expect(risoluzioneVideo(720, 16 / 9)).toEqual({ larghezzaPx: 1280, altezzaPx: 720 });
    expect(risoluzioneVideo(1080, 16 / 9)).toEqual({ larghezzaPx: 1920, altezzaPx: 1080 });
    // Vista verticale (smartphone): il lato corto è la larghezza.
    expect(risoluzioneVideo(480, 375 / 500)).toEqual({ larghezzaPx: 480, altezzaPx: 640 });
    const dispari = risoluzioneVideo(720, 1.2345);
    expect(dispari.larghezzaPx % 2).toBe(0);
    expect(dispari.altezzaPx % 2).toBe(0);
    expect(() => risoluzioneVideo(720, 0)).toThrow(RangeError);
  });

  it('bit al secondo crescono con i pixel', () => {
    const basso = bitAlSecondo(risoluzioneVideo(480, 16 / 9));
    const alto = bitAlSecondo(risoluzioneVideo(1080, 16 / 9));
    expect(alto).toBeGreaterThan(basso);
    expect(bitAlSecondo({ larghezzaPx: 1280, altezzaPx: 720 })).toBe(2_764_800);
  });
});

describe('dalla mattina alla sera', () => {
  it('dall’alba al tramonto, arrotondati al minuto', () => {
    expect(intervalloVideo(452.4, 1017.6)).toEqual({ daMinuti: 452, aMinuti: 1018 });
  });

  it('senza alba o tramonto (vicino ai poli) tutta la giornata', () => {
    expect(intervalloVideo(null, 1000)).toEqual({ daMinuti: 0, aMinuti: 1439 });
    expect(intervalloVideo(300, null)).toEqual({ daMinuti: 0, aMinuti: 1439 });
  });
});

describe('piano del video', () => {
  for (const durataS of [10, 15, 20]) {
    it(`dura ${durataS} s, passi di minuti interi, dall’alba al tramonto`, () => {
      const piano = pianoVideo(450, 1020, durataS);
      expect(piano.ore[0]).toBe(450);
      expect(piano.ore.at(-1)).toBe(1020);
      expect(piano.ore.length * piano.intervalloMs).toBeCloseTo(durataS * 1000, 6);
      for (const [i, ora] of piano.ore.entries()) {
        expect(Number.isInteger(ora)).toBe(true);
        if (i > 0) expect(ora).toBeGreaterThan(piano.ore[i - 1] ?? Infinity);
      }
      // Passi piccoli come l'animazione (7.0a): almeno 4 al secondo, non molti più del massimo.
      const passiAlSecondo = 1000 / piano.intervalloMs;
      expect(passiAlSecondo).toBeGreaterThanOrEqual(4);
      expect(passiAlSecondo).toBeLessThanOrEqual(PASSI_MASSIMI_AL_SECONDO + 1);
    });
  }

  it('intervallo vuoto o durata nulla: errore', () => {
    expect(() => pianoVideo(600, 600, 10)).toThrow(RangeError);
    expect(() => pianoVideo(600, 700, 0)).toThrow(RangeError);
  });
});

describe('supporto del browser', () => {
  it('sceglie VP9, poi VP8, poi WebM generico', () => {
    expect(formatoWebm(() => true)).toBe('video/webm;codecs=vp9');
    expect(formatoWebm((f) => f !== 'video/webm;codecs=vp9')).toBe('video/webm;codecs=vp8');
    expect(formatoWebm((f) => f === 'video/webm')).toBe('video/webm');
    expect(formatoWebm(() => false)).toBeNull();
  });

  it('dice perché non si può registrare', () => {
    expect(supportoVideo({ captureStream: true })).toEqual({ mime: null, motivo: 'registratore' });
    const tutto = { isTypeSupported: () => true };
    expect(supportoVideo({ registratore: tutto, captureStream: false }).motivo).toBe('tela');
    // Safari registra solo MP4.
    const soloMp4 = { isTypeSupported: (f: string) => f.startsWith('video/mp4') };
    expect(supportoVideo({ registratore: soloMp4, captureStream: true }).motivo).toBe('webm');
    expect(supportoVideo({ registratore: tutto, captureStream: true })).toEqual({
      mime: 'video/webm;codecs=vp9',
      motivo: null,
    });
  });

  it('nome del file', () => {
    expect(
      nomeFileVideo('lampada-salotto', '2026-06-21', { larghezzaPx: 1280, altezzaPx: 720 }),
    ).toBe('lampada-salotto-giorno-2026-06-21-1280x720.webm');
  });
});

/** Registratore finto: produce un pezzo di video a ogni `stop`. */
class RegistratoreFinto extends EventTarget {
  static ultimo: RegistratoreFinto | null = null;
  state: 'inactive' | 'recording' = 'inactive';
  constructor(
    readonly flusso: unknown,
    readonly opzioni: { mimeType: string; videoBitsPerSecond: number },
  ) {
    super();
    RegistratoreFinto.ultimo = this;
  }
  start() {
    this.state = 'recording';
  }
  stop() {
    if (this.state === 'inactive') return;
    this.state = 'inactive';
    const dati = new Event('dataavailable') as Event & { data: Blob };
    dati.data = new Blob(['video']);
    this.dispatchEvent(dati);
    this.dispatchEvent(new Event('stop'));
  }
}

function telaFinta() {
  const traccia = { stop: vi.fn() };
  const tela = {
    canvas: { captureStream: vi.fn(() => ({ getTracks: () => [traccia] })) },
    proporzione: 16 / 9,
    impostaPixel: vi.fn(),
    ripristina: vi.fn(),
  };
  return { tela: tela as unknown as TelaVideo & typeof tela, traccia };
}

function opzioni(tela: TelaVideo, extra: Partial<OpzioniRegistrazione> = {}) {
  const ore: number[] = [];
  const o: OpzioniRegistrazione = {
    tela,
    mime: 'video/webm;codecs=vp9',
    risoluzione: { larghezzaPx: 1280, altezzaPx: 720 },
    piano: pianoVideo(450, 1020, 10),
    impostaOra: (m) => ore.push(m),
    telaAttuale: () => tela,
    segnale: new AbortController().signal,
    Registratore: RegistratoreFinto as unknown as typeof MediaRecorder,
    ...extra,
  };
  return { o, ore };
}

describe('registrazione', () => {
  afterEach(() => vi.useRealTimers());

  it('mostra tutte le ore in ordine, dura quanto scelto e rimette la tela', async () => {
    vi.useFakeTimers();
    const { tela, traccia } = telaFinta();
    const { o, ore } = opzioni(tela);
    const video = registraVideo(o);
    await vi.advanceTimersByTimeAsync(10_000);
    const blob = await video;
    expect(blob.type).toBe('video/webm');
    expect(blob.size).toBeGreaterThan(0);
    expect(ore).toEqual(o.piano.ore);
    expect(tela.impostaPixel).toHaveBeenCalledWith(1280, 720);
    expect(tela.ripristina).toHaveBeenCalledOnce();
    expect(traccia.stop).toHaveBeenCalled();
    expect(RegistratoreFinto.ultimo?.opzioni).toEqual({
      mimeType: 'video/webm;codecs=vp9',
      videoBitsPerSecond: 2_764_800,
    });
  });

  it('annullata: si ferma, rimette la tela, nessun video', async () => {
    vi.useFakeTimers();
    const { tela } = telaFinta();
    const annulla = new AbortController();
    const { o } = opzioni(tela, { segnale: annulla.signal });
    const video = registraVideo(o);
    const esito = expect(video).rejects.toMatchObject({ motivo: 'annullato' });
    await vi.advanceTimersByTimeAsync(2_000);
    annulla.abort();
    await esito;
    expect(tela.ripristina).toHaveBeenCalledOnce();
    expect(RegistratoreFinto.ultimo?.state).toBe('inactive');
  });

  it('vista cambiata durante la registrazione: errore chiaro', async () => {
    vi.useFakeTimers();
    const { tela } = telaFinta();
    let attuale: TelaVideo | null = tela;
    const { o } = opzioni(tela, { telaAttuale: () => attuale });
    const video = registraVideo(o);
    const esito = expect(video).rejects.toBeInstanceOf(ErroreVideo);
    await vi.advanceTimersByTimeAsync(1_000);
    attuale = null;
    await vi.advanceTimersByTimeAsync(1_000);
    await esito;
    await expect(video).rejects.toMatchObject({ motivo: 'vistaCambiata' });
    expect(tela.ripristina).toHaveBeenCalledOnce();
  });
});
