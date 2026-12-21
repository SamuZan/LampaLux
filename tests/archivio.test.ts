// IndexedDB finto in memoria per Node: va importato prima dei moduli che usano idb-keyval.
import 'fake-indexeddb/auto';
import { createStore, set } from 'idb-keyval';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  archivioVuoto,
  caricaProgetto,
  caricaUltimoProgetto,
  elencaProgetti,
  eliminaProgetto,
  leggiProgettoGrezzo,
  salvaProgetto,
} from '../src/store/archivio.ts';
import { avviaAutosalvataggio, salvaSubito } from '../src/store/autosalvataggio.ts';
import { salvaEApriProgetto, ripristinaUltimoProgetto } from '../src/store/azioniProgetto.ts';
import { ESEMPI, progettoDaEsempio } from '../src/store/esempi.ts';
import { creaProgettoPredefinito } from '../src/store/predefiniti.ts';
import { progettoSchema } from '../src/store/schema.ts';
import { useApp } from '../src/store/progetto.ts';

async function svuotaArchivio() {
  for (const voce of await elencaProgetti()) await eliminaProgetto(voce.id);
}

describe('archivio IndexedDB', () => {
  beforeEach(svuotaArchivio);

  it('salva, elenca, carica ed elimina', async () => {
    const vecchio = creaProgettoPredefinito('Vecchio', new Date('2026-01-01T00:00:00Z'));
    const recente = creaProgettoPredefinito('Recente', new Date('2026-06-01T00:00:00Z'));
    await salvaProgetto(vecchio);
    await salvaProgetto(recente);

    const elenco = await elencaProgetti();
    expect(elenco.map((v) => v.nome)).toEqual(['Recente', 'Vecchio']);
    expect(await caricaProgetto(vecchio.meta.id)).toEqual(vecchio);
    expect(await caricaUltimoProgetto()).toEqual(recente);

    await eliminaProgetto(recente.meta.id);
    expect(await caricaProgetto(recente.meta.id)).toBeNull();
    expect(await caricaUltimoProgetto()).toBeNull();
    expect((await elencaProgetti()).map((v) => v.nome)).toEqual(['Vecchio']);
  });

  it('restituisce null per un id inesistente', async () => {
    expect(await caricaProgetto('non-esiste')).toBeNull();
  });

  it('elenca anche i progetti non apribili, in fondo e con il motivo', async () => {
    const buono = creaProgettoPredefinito('Buono');
    await salvaProgetto(buono);
    // Stesso database e object store dell'archivio: un progetto rovinato e uno di una versione futura.
    const archivio = createStore('lampalux-progetti', 'progetti');
    const rovinato = {
      ...buono,
      meta: { ...buono.meta, id: 'rovinato', nome: 'Rovinato' },
      paralume: 3,
    };
    await set('rovinato', rovinato, archivio);
    await set(
      'futuro',
      { ...buono, versioneSchema: 999, meta: { ...buono.meta, id: 'futuro' } },
      archivio,
    );
    await set('senza-nome', 'non è un progetto', archivio);

    const elenco = await elencaProgetti();
    expect(elenco[0]).toMatchObject({ nome: 'Buono', apribile: true });
    expect(elenco.slice(1).every((v) => !v.apribile)).toBe(true);
    // Il nome si recupera dai dati quando c'è, altrimenti si usa la chiave.
    expect(
      elenco
        .slice(1)
        .map((v) => v.nome)
        .sort(),
    ).toEqual(['Buono', 'Rovinato', 'senza-nome']);
    const motivi = Object.fromEntries(elenco.map((v) => [v.id, v.apribile ? null : v.motivo]));
    expect(motivi).toMatchObject({
      rovinato: 'dati_non_validi',
      futuro: 'versione_futura',
      'senza-nome': 'formato_sconosciuto',
    });
    // I dati si possono ancora scaricare così come sono.
    expect(await leggiProgettoGrezzo('rovinato')).toEqual(rovinato);
  });

  it('rivalida solo i progetti nuovi o cambiati dall’ultimo elenco', async () => {
    const a = creaProgettoPredefinito('A', new Date('2026-01-01T00:00:00Z'));
    const b = creaProgettoPredefinito('B', new Date('2026-02-01T00:00:00Z'));
    const archivio = createStore('lampalux-progetti', 'progetti');
    // Scritti «da fuori» (come da un'altra scheda): l'archivio non li conosce ancora.
    await set(a.meta.id, a, archivio);
    await set(b.meta.id, b, archivio);
    const valida = vi.spyOn(progettoSchema, 'safeParse');
    try {
      expect((await elencaProgetti()).map((v) => v.nome)).toEqual(['B', 'A']);
      expect(valida).toHaveBeenCalledTimes(2);

      valida.mockClear();
      await elencaProgetti();
      expect(valida).not.toHaveBeenCalled();

      // Un salvataggio dall'app aggiorna il riepilogo senza validare.
      const a2 = {
        ...a,
        meta: { ...a.meta, nome: 'A2', modificatoIl: '2026-03-01T00:00:00.000Z' },
      };
      await salvaProgetto(a2);
      expect((await elencaProgetti()).map((v) => v.nome)).toEqual(['A2', 'B']);
      expect(valida).not.toHaveBeenCalled();

      // Cambiato da fuori (nuova data di modifica, dati rovinati): si rivalida solo quello.
      await set(
        b.meta.id,
        { ...b, meta: { ...b.meta, modificatoIl: '2026-04-01' }, paralume: 3 },
        archivio,
      );
      const elenco = await elencaProgetti();
      expect(valida).toHaveBeenCalledTimes(1);
      expect(elenco.map((v) => [v.nome, v.apribile])).toEqual([
        ['A2', true],
        ['B', false],
      ]);
    } finally {
      valida.mockRestore();
    }
  });
});

describe('primo avvio e progetti da esempio (compito 7.5)', () => {
  beforeEach(async () => {
    await svuotaArchivio();
    useApp.getState().nuovoProgetto();
  });

  it('archivio vuoto: ripristinaUltimoProgetto lo segnala (si apre la galleria)', async () => {
    expect(await archivioVuoto()).toBe(true);
    expect(await ripristinaUltimoProgetto()).toBe(true);
  });

  it('un progetto da esempio si apre, si salva subito e l’archivio non è più vuoto', async () => {
    const esempio = ESEMPI[0];
    if (!esempio) throw new Error('nessun esempio');
    const progetto = progettoDaEsempio(esempio);
    await salvaEApriProgetto(progetto);
    expect(useApp.getState().progetto).toEqual(progetto);
    expect(useApp.getState().statoSalvataggio).toBe('salvato');
    expect(await caricaProgetto(progetto.meta.id)).toEqual(progetto);
    expect(await archivioVuoto()).toBe(false);
    useApp.getState().nuovoProgetto();
    expect(await ripristinaUltimoProgetto()).toBe(false);
    expect(useApp.getState().progetto.meta.id).toBe(progetto.meta.id);
  });
});

describe('salvataggio automatico', () => {
  beforeEach(async () => {
    await svuotaArchivio();
    useApp.getState().nuovoProgetto();
  });
  afterEach(() => vi.useRealTimers());

  it('non salva un progetto nuovo mai modificato', async () => {
    await salvaSubito();
    expect(await elencaProgetti()).toEqual([]);
    expect(useApp.getState().statoSalvataggio).toBe('nuovo');
  });

  it('salva dopo una pausa raggruppando le modifiche', async () => {
    vi.useFakeTimers();
    const ferma = avviaAutosalvataggio(500);
    const { aggiornaSezione } = useApp.getState();
    aggiornaSezione('paralume', { altezzaMm: 200 });
    vi.advanceTimersByTime(300);
    aggiornaSezione('paralume', { altezzaMm: 260 });
    vi.advanceTimersByTime(499);
    expect(useApp.getState().statoSalvataggio).toBe('modificato');
    vi.advanceTimersByTime(1);
    expect(useApp.getState().statoSalvataggio).toBe('in_corso');

    // IndexedDB finto completa le operazioni con i timer reali.
    vi.useRealTimers();
    await vi.waitFor(() => expect(useApp.getState().statoSalvataggio).toBe('salvato'), {
      timeout: 2000,
    });
    ferma();

    const salvato = await caricaProgetto(useApp.getState().progetto.meta.id);
    expect(salvato?.paralume.altezzaMm).toBe(260);
  });
});
