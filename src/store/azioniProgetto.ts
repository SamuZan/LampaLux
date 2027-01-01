import { profiloStampa } from '../data/stampante.ts';
import testi from '../i18n/testi.ts';
import {
  archivioVuoto,
  caricaProgetto,
  caricaUltimoProgetto,
  eliminaProgetto,
  leggiProgettoGrezzo,
  ricordaUltimoProgetto,
  salvaProgetto,
} from './archivio.ts';
import { salvaSubito } from './autosalvataggio.ts';
import type { GuidaStampa } from '../export/3mf/guida.ts';
import { crea3mf, confiniPerVolumi } from '../export/3mf/index.ts';
import { guidaAlimentazione, vaniFatti } from '../export/alimentazione.ts';
import { guidaDiffusore } from '../export/diffusore.ts';
import { guidaKitLed } from '../export/kitLed.ts';
import { zipDaStampare } from '../export/pezzi.ts';
import { scaricaFile } from '../export/scarica.ts';
import { clienteGeometria } from '../geometry/cliente.ts';
import { moduloScelto } from '../render/luceLampadina.ts';
import type { RisultatoGeometria, RisultatoSupporto } from '../geometry/tipi.ts';
import { formatta } from '../i18n/formatta.ts';
import { formattaNumero } from '../ui/numeri.ts';
import {
  baseNomeFile,
  FORMATO_FILE,
  nomeFileProgetto,
  progettoDaFile,
  progettoInJson,
  type EsitoLettura,
} from './fileProgetto.ts';
import { passoRicordato } from './passoRicordato.ts';
import { useApp } from './progetto.ts';
import type { Progetto } from './schema.ts';

/**
 * Operazioni sul progetto che coinvolgono IndexedDB o file. Prima di cambiare progetto salvano
 * sempre le modifiche in sospeso di quello aperto.
 */

/**
 * All'avvio: riapre l'ultimo progetto, oppure lascia quello nuovo già nello store. Restituisce
 * true se l'archivio è vuoto (primo avvio): allora l'app mostra la galleria di esempi.
 */
export async function ripristinaUltimoProgetto(): Promise<boolean> {
  try {
    const progetto = await caricaUltimoProgetto();
    // Se nel frattempo l'utente ha già iniziato a modificare, non sovrascrivere.
    if (progetto && useApp.getState().statoSalvataggio === 'nuovo') {
      // Chi ricarica la pagina torna al passo in cui era (letto prima: aprire lo azzera).
      const passo = passoRicordato(progetto.meta.id);
      useApp.getState().apriProgetto(progetto, 'salvato');
      useApp.getState().vaiAStep(passo);
    }
    return !progetto && (await archivioVuoto());
  } catch (errore) {
    console.error('Impossibile leggere i progetti salvati', errore);
    return false;
  }
}

export async function apriProgettoSalvato(id: string): Promise<boolean> {
  await salvaSubito();
  const progetto = await caricaProgetto(id);
  if (!progetto) return false;
  useApp.getState().apriProgetto(progetto, 'salvato');
  await ricordaUltimoProgetto(id);
  return true;
}

export async function creaNuovoProgetto(): Promise<void> {
  await salvaSubito();
  useApp.getState().nuovoProgetto();
}

/**
 * Salva subito e apre un progetto che non è ancora nell'archivio (copia di un esempio della
 * galleria, file importato, link ricevuto): compare in «I miei progetti» anche prima della prima
 * modifica. Il progetto deve avere già un id nuovo.
 */
export async function salvaEApriProgetto(progetto: Progetto): Promise<void> {
  await salvaSubito();
  let stato: 'salvato' | 'errore' = 'salvato';
  try {
    await salvaProgetto(progetto);
  } catch (errore) {
    // Archivio pieno o bloccato (navigazione privata): il progetto si apre lo stesso e
    // l'intestazione dice che non è salvato.
    console.error('Salvataggio non riuscito', errore);
    stato = 'errore';
  }
  useApp.getState().apriProgetto(progetto, stato);
}

export async function eliminaProgettoSalvato(id: string): Promise<void> {
  await eliminaProgetto(id);
  // Se era quello aperto, si riparte da un progetto nuovo.
  if (useApp.getState().progetto.meta.id === id) useApp.getState().nuovoProgetto();
}

export function esportaProgettoCorrente(): void {
  const { progetto } = useApp.getState();
  const blob = new Blob([progettoInJson(progetto)], { type: 'application/json' });
  scaricaFile(blob, nomeFileProgetto(progetto));
}

/**
 * Scarica i dati di un progetto non apribile così come sono salvati, nel formato dei file di
 * progetto: si possono reimportare con una versione dell'app che li legge, o correggere a mano.
 */
export async function scaricaProgettoGrezzo(id: string, nome: string): Promise<void> {
  const progetto = await leggiProgettoGrezzo(id);
  const file = { formato: FORMATO_FILE, esportatoIl: new Date().toISOString(), progetto };
  const base = nome
    .normalize('NFD')
    .replace(/[^a-zA-Z0-9-_ ]+/g, '')
    .trim()
    .replace(/\s+/g, '-')
    .toLowerCase()
    .slice(0, 60);
  scaricaFile(
    new Blob([JSON.stringify(file, null, 2)], { type: 'application/json' }),
    `${base || 'progetto'}-copia.lampalux.json`,
  );
}

/** Importa un file `.json`, lo salva subito nell'archivio e lo apre. */
export async function importaFileProgetto(file: File): Promise<EsitoLettura> {
  const esito = await progettoDaFile(file);
  if (esito.ok) await salvaEApriProgetto(esito.progetto);
  return esito;
}

/** «in un punto» / «in 12 punti», per i messaggi sulle isole sospese. */
export function dovePuntiIsole(numero: number): string {
  const t = testi.progetto.puntiIsole;
  return numero === 1 ? t.uno : formatta(t.molti, { n: numero });
}

/** Messaggio per l'utente corrispondente a un errore di lettura. */
export function messaggioErrore(esito: Extract<EsitoLettura, { ok: false }>): string {
  return testi.progetto.errori[esito.errore];
}

/**
 * Genera a qualità «stampa», nel Web Worker dell'export, il paralume (diviso in pezzi se non entra
 * nel piatto e la divisione è attiva, e tagliato alle zone colore se richiesto) e le altre parti.
 * Restituisce i risultati, oppure il messaggio da mostrare se non si può esportare.
 */
async function generaPerStampa(
  confiniZone: readonly number[] = [],
): Promise<
  | { ok: true; paralume: RisultatoGeometria; supporto: RisultatoSupporto }
  | { ok: false; messaggio: string }
> {
  const { progetto } = useApp.getState();
  const cliente = clienteGeometria('export');
  const stampa = profiloStampa(progetto.export.stampante);
  const modulo = moduloScelto(progetto.lampadina);
  const paralume = await cliente.genera(progetto.paralume, 'stampa', {
    dividi: progetto.export.dividiInParti,
    costruisciPezzi: true,
    stampa,
    controllaIsole: true,
    confiniZone,
    modulo,
  });
  if (paralume.stato === 'superata') return { ok: false, messaggio: '' };
  if (paralume.stato === 'errore') {
    return { ok: false, messaggio: testi.geometria.errori[paralume.errore] };
  }
  // Con parti che partono nel vuoto la stampa fallirebbe: nessun file da scaricare.
  const isole = paralume.risultato.isoleSospese;
  if (isole && isole.numero > 0) {
    return {
      ok: false,
      messaggio: formatta(testi.progetto.stlBloccato, {
        dove: dovePuntiIsole(isole.numero),
        quota: formattaNumero(isole.primaQuotaMm ?? 0, 0),
      }),
    };
  }
  const supporto = await cliente.generaSupporto(
    progetto.lampada,
    progetto.paralume,
    'stampa',
    stampa,
    modulo,
  );
  if (supporto.stato === 'superata') return { ok: false, messaggio: '' };
  if (supporto.stato === 'errore') {
    return { ok: false, messaggio: testi.geometria.errori[supporto.errore] };
  }
  return { ok: true, paralume: paralume.risultato, supporto: supporto.risultato };
}

/**
 * Pezzi da stampare in un archivio ZIP con un STL per pezzo. Restituisce il messaggio da mostrare
 * all'utente (riuscita o errore).
 */
export async function esportaPezzi(): Promise<string> {
  const { progetto } = useApp.getState();
  const generato = await generaPerStampa();
  if (!generato.ok) return generato.messaggio;
  const file = `${baseNomeFile(progetto)}-pezzi.zip`;
  const kit = guidaKitLed(progetto);
  const diffusore = guidaDiffusore(
    progetto,
    generato.supporto.parti.some((p) => p.tipo === 'diffusore'),
  );
  const alimentazione = guidaAlimentazione(progetto, vaniFatti(generato.supporto.parti));
  const precauzioni = [...kit.precauzioni, ...alimentazione.precauzioni];
  const { zip, voci } = zipDaStampare(progetto.meta.nome, generato.paralume, generato.supporto, [
    ...kit.sezioni,
    ...diffusore,
    ...alimentazione.sezioni,
    ...(precauzioni.length > 0 ? [{ titolo: null, righe: precauzioni }] : []),
  ]);
  scaricaFile(new Blob([zip], { type: 'application/zip' }), file);
  return formatta(testi.progetto.stlPronto, {
    file,
    pezzi: voci.reduce((s, v) => s + v.quantita, 0),
  });
}

/**
 * File 3MF per lo slicer scelto (`export.slicer`), con le zone colore come volumi separati o come
 * cambi di filamento a quota (src/export/3mf), uno per piatto, più istruzioni.txt, in un ZIP.
 * Restituisce il messaggio e, se l'export è riuscito, la guida «Come stampare» da mostrare.
 */
export async function esporta3mf(): Promise<{ messaggio: string; guida: GuidaStampa | null }> {
  const { progetto } = useApp.getState();
  const generato = await generaPerStampa(confiniPerVolumi(progetto));
  if (!generato.ok) return { messaggio: generato.messaggio, guida: null };
  const nomeBase = baseNomeFile(progetto);
  const { zip, contenuto } = await crea3mf({
    progetto,
    paralume: generato.paralume,
    supporto: generato.supporto,
    nomeBase,
  });
  const file = `${nomeBase}-3mf.zip`;
  scaricaFile(new Blob([zip], { type: 'application/zip' }), file);
  return {
    messaggio: formatta(testi.progetto.treMfPronto, { file, piatti: contenuto.piatti.length }),
    guida: contenuto.guida,
  };
}
