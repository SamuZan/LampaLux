// @vitest-environment jsdom
// Compito 8.1a: stato online/offline, aggiornamento dell'app (il progetto si salva prima di
// ricaricare), memoria del browser. Compito 8.1b: pulsante «Installa l'app», avviso di
// aggiornamento, indicatore offline, formato dei byte.
import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { caricaProgetto, eliminaProgetto } from '../src/store/archivio.ts';
import { creaProgettoPredefinito } from '../src/store/predefiniti.ts';
import { useApp } from '../src/store/progetto.ts';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { formattaByte } from '../src/i18n/formatta.ts';
import testi from '../src/i18n/it.json';
import {
  avviaStatoRete,
  collegaServiceWorker,
  installaApp,
  usePwa,
  type EventoInstallazione,
} from '../src/store/pwa.ts';
import { AvvisoAggiornamento } from '../src/ui/AvvisoAggiornamento.tsx';
import {
  azzeraRichiestaPersistenza,
  richiediPersistenza,
  stimaSpazio,
} from '../src/store/spazio.ts';

function fingiMemoria(valore: Partial<StorageManager> | undefined) {
  Object.defineProperty(navigator, 'storage', { value: valore, configurable: true });
}

describe('stato della rete', () => {
  it('segue navigator.onLine e gli eventi online/offline', () => {
    const ferma = avviaStatoRete();
    expect(usePwa.getState().online).toBe(navigator.onLine);
    window.dispatchEvent(new Event('offline'));
    expect(usePwa.getState().online).toBe(false);
    window.dispatchEvent(new Event('online'));
    expect(usePwa.getState().online).toBe(true);
    ferma();
    window.dispatchEvent(new Event('offline'));
    expect(usePwa.getState().online).toBe(true);
  });
});

describe('aggiorna()', () => {
  let idProgetto: string;
  beforeEach(() => {
    const progetto = creaProgettoPredefinito('Prova 8.1a');
    idProgetto = progetto.meta.id;
    useApp.getState().apriProgetto(progetto, 'nuovo');
    useApp.getState().rinomina('Da salvare prima');
    expect(useApp.getState().statoSalvataggio).toBe('modificato');
  });
  afterEach(async () => {
    collegaServiceWorker(null);
    await eliminaProgetto(idProgetto);
  });

  it('salva il progetto in IndexedDB prima di attivare il nuovo service worker', async () => {
    const eventi: string[] = [];
    collegaServiceWorker(async (ricarica) => {
      const salvato = await caricaProgetto(idProgetto);
      eventi.push(`attiva(${ricarica}) con ${salvato?.meta.nome ?? 'niente'} salvato`);
    });
    await usePwa.getState().aggiorna();
    expect(eventi).toEqual(['attiva(true) con Da salvare prima salvato']);
    expect(useApp.getState().statoSalvataggio).toBe('salvato');
  });

  it('senza service worker collegato ricarica soltanto, dopo aver salvato', async () => {
    const reload = vi.fn();
    const location = window.location;
    Object.defineProperty(window, 'location', {
      value: { ...location, reload },
      configurable: true,
    });
    try {
      await usePwa.getState().aggiorna();
      expect(reload).toHaveBeenCalledOnce();
      expect((await caricaProgetto(idProgetto))?.meta.nome).toBe('Da salvare prima');
    } finally {
      Object.defineProperty(window, 'location', { value: location, configurable: true });
    }
  });

  // Revisione R8: prima il salvataggio fallito era ignorato e la pagina si ricaricava lo stesso.
  it('se il salvataggio non riesce non attiva la nuova versione', async () => {
    const attiva = vi.fn(async () => {});
    collegaServiceWorker(attiva);
    const errore = vi.spyOn(console, 'error').mockImplementation(() => {});
    const put = vi.spyOn(IDBObjectStore.prototype, 'put').mockImplementation(() => {
      throw new DOMException('pieno', 'QuotaExceededError');
    });
    try {
      expect(await usePwa.getState().aggiorna()).toBe(false);
      expect(attiva).not.toHaveBeenCalled();
      expect(useApp.getState().statoSalvataggio).toBe('errore');
    } finally {
      put.mockRestore();
      errore.mockRestore();
    }
  });

  // Revisione R12: nella scheda della prima visita registerSW attivava la nuova versione senza
  // ricaricare. Ora la pagina si ricarica quando il nuovo service worker la prende.
  it('ricarica quando il nuovo service worker prende la pagina', async () => {
    const reload = vi.fn();
    const location = window.location;
    const serviceWorker = new EventTarget();
    Object.defineProperty(window, 'location', {
      value: { ...location, reload },
      configurable: true,
    });
    Object.defineProperty(navigator, 'serviceWorker', { value: serviceWorker, configurable: true });
    collegaServiceWorker(async () => {
      expect(reload).not.toHaveBeenCalled();
      serviceWorker.dispatchEvent(new Event('controllerchange'));
    });
    try {
      expect(await usePwa.getState().aggiorna()).toBe(true);
      expect(reload).toHaveBeenCalledOnce();
      serviceWorker.dispatchEvent(new Event('controllerchange'));
      expect(reload).toHaveBeenCalledOnce();
    } finally {
      Object.defineProperty(window, 'location', { value: location, configurable: true });
      Reflect.deleteProperty(navigator, 'serviceWorker');
    }
  });

  it('aspetta un salvataggio già in corso prima di attivare', async () => {
    const attiva = vi.fn(async () => {});
    collegaServiceWorker(attiva);
    useApp.getState().impostaStatoSalvataggio('in_corso');
    const esito = usePwa.getState().aggiorna();
    await new Promise((r) => setTimeout(r, 20));
    expect(attiva).not.toHaveBeenCalled();
    useApp.getState().impostaStatoSalvataggio('salvato');
    expect(await esito).toBe(true);
    expect(attiva).toHaveBeenCalledOnce();
  });
});

describe('memoria del browser', () => {
  afterEach(() => {
    fingiMemoria(undefined);
    azzeraRichiestaPersistenza();
  });

  it('stima spazio e persistenza, o null se il browser non li espone', async () => {
    fingiMemoria({
      estimate: async () => ({ usage: 1234, quota: 5_000_000 }),
      persisted: async () => true,
    });
    expect(await stimaSpazio()).toEqual({
      usatoByte: 1234,
      quotaByte: 5_000_000,
      persistente: true,
    });
    await usePwa.getState().aggiornaSpazio();
    expect(usePwa.getState().spazio?.usatoByte).toBe(1234);

    fingiMemoria(undefined);
    expect(await stimaSpazio()).toBeNull();
  });

  it('chiede la persistenza una volta sola e risponde false se manca l’API', async () => {
    const persist = vi.fn(async () => true);
    fingiMemoria({ persist });
    expect(await richiediPersistenza()).toBe(true);
    expect(await richiediPersistenza()).toBe(true);
    expect(persist).toHaveBeenCalledOnce();

    azzeraRichiestaPersistenza();
    fingiMemoria(undefined);
    expect(await richiediPersistenza()).toBe(false);
  });
});

describe('installaApp() (compito 8.1b)', () => {
  afterEach(() => usePwa.setState({ richiestaInstallazione: null, installata: false }));

  function fingiEvento(outcome: 'accepted' | 'dismissed') {
    const prompt = vi.fn(async () => {});
    const evento = {
      prompt,
      userChoice: Promise.resolve({ outcome }),
    } as unknown as EventoInstallazione;
    return { evento, prompt };
  }

  it('senza beforeinstallprompt non fa nulla', async () => {
    expect(await installaApp()).toBeNull();
  });

  it('chiama prompt() una volta sola e scarta l’evento, qualunque sia la risposta', async () => {
    const { evento, prompt } = fingiEvento('dismissed');
    usePwa.getState().impostaRichiestaInstallazione(evento);
    expect(await installaApp()).toBe('dismissed');
    expect(prompt).toHaveBeenCalledOnce();
    expect(usePwa.getState().richiestaInstallazione).toBeNull();
    // Il pulsante sparisce finché Chrome non riemette l'evento.
    expect(await installaApp()).toBeNull();
    expect(prompt).toHaveBeenCalledOnce();
  });

  it('appinstalled segna installata e toglie la richiesta', () => {
    usePwa.getState().impostaRichiestaInstallazione(fingiEvento('accepted').evento);
    usePwa.getState().segnaInstallata();
    expect(usePwa.getState().installata).toBe(true);
    expect(usePwa.getState().richiestaInstallazione).toBeNull();
  });
});

describe('AvvisoAggiornamento (compito 8.1b)', () => {
  afterEach(() => {
    cleanup();
    usePwa.setState({ aggiornamentoDisponibile: false });
  });

  it('non compare finché non c’è una nuova versione', () => {
    render(<AvvisoAggiornamento />);
    expect(screen.queryByRole('status')).toBeNull();
  });

  it('con una nuova versione mostra Aggiorna e Più tardi; Più tardi lo nasconde', () => {
    usePwa.getState().segnaAggiornamentoDisponibile();
    render(<AvvisoAggiornamento />);
    expect(screen.getByRole('status').textContent).toContain(testi.pwa.aggiornamento.titolo);
    fireEvent.click(screen.getByRole('button', { name: testi.pwa.aggiornamento.piuTardi }));
    expect(screen.queryByRole('status')).toBeNull();
  });

  it('Aggiorna chiama aggiorna() dello store', async () => {
    const eventi: boolean[] = [];
    collegaServiceWorker(async (ricarica) => {
      eventi.push(ricarica);
    });
    usePwa.getState().segnaAggiornamentoDisponibile();
    render(<AvvisoAggiornamento />);
    fireEvent.click(screen.getByRole('button', { name: testi.pwa.aggiornamento.aggiorna }));
    await vi.waitFor(() => expect(eventi).toEqual([true]));
    collegaServiceWorker(null);
  });

  it('se il progetto non si salva lo dice e riattiva i pulsanti', async () => {
    const originale = usePwa.getState().aggiorna;
    usePwa.setState({ aggiorna: async () => false });
    try {
      usePwa.getState().segnaAggiornamentoDisponibile();
      render(<AvvisoAggiornamento />);
      const pulsante = screen.getByRole('button', { name: testi.pwa.aggiornamento.aggiorna });
      fireEvent.click(pulsante);
      await vi.waitFor(() =>
        expect(screen.getByRole('status').textContent).toContain(
          testi.pwa.aggiornamento.nonSalvato,
        ),
      );
      expect((pulsante as HTMLButtonElement).disabled).toBe(false);
    } finally {
      usePwa.setState({ aggiorna: originale });
    }
  });
});

describe('formattaByte', () => {
  it('MB con una cifra decimale, GB da 1000 MB', () => {
    expect(formattaByte(0)).toBe('0,0 MB');
    expect(formattaByte(4_390_000)).toBe('4,4 MB');
    expect(formattaByte(2_500_000_000)).toBe('2,5 GB');
  });
});
