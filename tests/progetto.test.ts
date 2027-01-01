import { beforeEach, describe, expect, it } from 'vitest';
import { conBasePersonalizzata } from './aiuti/basePersonalizzata.ts';
import {
  FORMATO_FILE,
  DIMENSIONE_MASSIMA_PROGETTO,
  leggiProgetto,
  migra,
  MIGRAZIONI,
  nomeFileProgetto,
  progettoDaFile,
  progettoDaJson,
  progettoInJson,
} from '../src/store/fileProgetto.ts';
import { MISURE_LAMPADA, MISURE_PARALUME } from '../src/steps/misure.ts';
import { LIMITI_STANZA } from '../src/store/azioniStanza.ts';
import { creaProgettoPredefinito } from '../src/store/predefiniti.ts';
import { ID_STEP, NUMERO_STEP, useApp } from '../src/store/progetto.ts';
import {
  LUNGHEZZA_MASSIMA_IMMAGINE,
  VERSIONE_SCHEMA,
  immagineIncorporata,
  progettoSchema,
} from '../src/store/schema.ts';

const adesso = new Date('2026-10-29T10:00:00.000Z');

describe('progetto predefinito', () => {
  it('rispetta lo schema', () => {
    const progetto = creaProgettoPredefinito('Prova', adesso);
    expect(progettoSchema.safeParse(progetto).success).toBe(true);
    expect(progetto.versioneSchema).toBe(VERSIONE_SCHEMA);
    expect(progetto.meta.creatoIl).toBe(adesso.toISOString());
  });

  it('non usa prezzi inventati', () => {
    const { costi } = creaProgettoPredefinito('Prova', adesso).simulazione;
    expect(costi.prezzoEnergiaEuroKwh).toBeNull();
    expect(costi.prezzoFilamentoEuroKg).toBeNull();
  });

  it('assegna id diversi a ogni progetto', () => {
    expect(creaProgettoPredefinito('A').meta.id).not.toBe(creaProgettoPredefinito('B').meta.id);
  });
});

describe('file .json del progetto', () => {
  it('esporta e reimporta lo stesso progetto con un id nuovo', () => {
    const originale = creaProgettoPredefinito('Lampada salotto', adesso);
    originale.paralume.altezzaMm = 300;
    const esito = progettoDaJson(progettoInJson(originale, adesso));
    expect(esito.ok).toBe(true);
    if (!esito.ok) return;
    expect(esito.progetto.meta.id).not.toBe(originale.meta.id);
    expect(esito.progetto.paralume).toEqual(originale.paralume);
    expect(esito.progetto.stanza).toEqual(originale.stanza);
    expect(esito.progetto.meta.nome).toBe('Lampada salotto');
  });

  it('base personalizzata e power bank tornano uguali, anche nel modo non attivo', () => {
    const originale = creaProgettoPredefinito('Base mia', adesso);
    originale.lampada = conBasePersonalizzata(originale.lampada);
    for (const modo of ['personalizzata', 'standard'] as const) {
      originale.lampada.base.modo = modo;
      const esito = progettoDaJson(progettoInJson(originale, adesso));
      expect(esito.ok && esito.progetto.lampada).toEqual(originale.lampada);
    }
  });

  it('rifiuta testo non JSON', () => {
    const esito = progettoDaJson('non sono json {');
    expect(esito).toMatchObject({ ok: false, errore: 'json_non_valido' });
  });

  it('rifiuta JSON che non è un progetto Lampalux', () => {
    expect(progettoDaJson('{"ciao": 1}')).toMatchObject({
      ok: false,
      errore: 'formato_sconosciuto',
    });
    expect(progettoDaJson('[1, 2]')).toMatchObject({ ok: false, errore: 'formato_sconosciuto' });
  });

  it('rifiuta progetti di una versione futura', () => {
    const progetto = {
      ...creaProgettoPredefinito('X', adesso),
      versioneSchema: VERSIONE_SCHEMA + 1,
    };
    const testo = JSON.stringify({ formato: FORMATO_FILE, progetto });
    expect(progettoDaJson(testo)).toMatchObject({ ok: false, errore: 'versione_futura' });
  });

  it('rifiuta valori fuori range e indica dove', () => {
    const progetto = creaProgettoPredefinito('X', adesso);
    const guasto = { ...progetto, lampadina: { ...progetto.lampadina, intensita: 1.5 } };
    const esito = leggiProgetto(guasto);
    expect(esito.ok).toBe(false);
    if (esito.ok) return;
    expect(esito.errore).toBe('dati_non_validi');
    expect(esito.dettagli.some((riga) => riga.startsWith('lampadina.intensita'))).toBe(true);
  });

  it('rifiuta un nome vuoto', () => {
    const progetto = creaProgettoPredefinito('X', adesso);
    const esito = leggiProgetto({ ...progetto, meta: { ...progetto.meta, nome: '  ' } });
    expect(esito).toMatchObject({ ok: false, errore: 'dati_non_validi' });
  });

  it('crea nomi di file sicuri', () => {
    const progetto = creaProgettoPredefinito('Lampada «Città» / n.1', adesso);
    expect(nomeFileProgetto(progetto)).toBe('lampada-citta-n1.lampalux.json');
    const vuoto = creaProgettoPredefinito('///', adesso);
    expect(nomeFileProgetto(vuoto)).toBe('progetto.lampalux.json');
  });
});

describe('store del wizard', () => {
  beforeEach(() => useApp.getState().nuovoProgetto());

  it('ha 7 step', () => {
    expect(NUMERO_STEP).toBe(7);
    expect(ID_STEP[0]).toBe('tipo');
    expect(ID_STEP[6]).toBe('export');
  });

  it('naviga avanti e indietro senza uscire dai limiti', () => {
    const { avanti, indietro, vaiAStep } = useApp.getState();
    indietro();
    expect(useApp.getState().stepCorrente).toBe(0);
    avanti();
    avanti();
    expect(useApp.getState().stepCorrente).toBe(2);
    vaiAStep(99);
    expect(useApp.getState().stepCorrente).toBe(NUMERO_STEP - 1);
    avanti();
    expect(useApp.getState().stepCorrente).toBe(NUMERO_STEP - 1);
    vaiAStep(-3);
    expect(useApp.getState().stepCorrente).toBe(0);
  });

  it('aggiorna una sezione e segna il progetto come modificato', () => {
    const prima = useApp.getState().progetto;
    expect(useApp.getState().statoSalvataggio).toBe('nuovo');
    useApp.getState().aggiornaSezione('paralume', { altezzaMm: 250 });
    const dopo = useApp.getState().progetto;
    expect(dopo.paralume.altezzaMm).toBe(250);
    expect(dopo.paralume.diametroMm).toBe(prima.paralume.diametroMm);
    expect(dopo.stanza).toBe(prima.stanza);
    expect(useApp.getState().statoSalvataggio).toBe('modificato');
    expect(progettoSchema.safeParse(dopo).success).toBe(true);
  });

  it('apre un progetto tornando al primo step', () => {
    useApp.getState().vaiAStep(4);
    const altro = creaProgettoPredefinito('Altro', adesso);
    useApp.getState().apriProgetto(altro, 'salvato');
    expect(useApp.getState().progetto).toBe(altro);
    expect(useApp.getState().stepCorrente).toBe(0);
    expect(useApp.getState().statoSalvataggio).toBe('salvato');
  });
});

describe('immagini incorporate nel progetto', () => {
  const png = 'data:image/png;base64,iVBORw0KGgo=';

  it('accetta solo data URL raster in base64', () => {
    expect(immagineIncorporata.parse(png)).toBe(png);
    expect(immagineIncorporata.parse('data:image/jpeg;base64,/9j/4AAQ')).toBe(
      'data:image/jpeg;base64,/9j/4AAQ',
    );
    expect(immagineIncorporata.parse(null)).toBeNull();
  });

  it('un indirizzo o un formato non previsto diventa null invece di bloccare il progetto', () => {
    for (const valore of [
      'https://example.com/traccia.png',
      'http://localhost/immagine.png',
      'blob:https://example.com/123',
      'data:image/svg+xml;base64,PHN2Zz4=',
      'data:text/html;base64,PGgxPg==',
      'data:image/png,non-base64',
      `data:image/png;base64,${'A'.repeat(LUNGHEZZA_MASSIMA_IMMAGINE)}`,
    ]) {
      expect(immagineIncorporata.parse(valore), valore.slice(0, 40)).toBeNull();
    }
  });

  it('un progetto importato con un URL esterno si apre senza quell’immagine', () => {
    const progetto = creaProgettoPredefinito('Ricevuto');
    const pattern = {
      ...progetto.paralume.pattern,
      tipo: 'immagine' as const,
      immagineDataUrl: 'https://example.com/x.png',
    };
    const file = JSON.stringify({
      formato: 'lampalux-progetto',
      esportatoIl: new Date().toISOString(),
      progetto: { ...progetto, paralume: { ...progetto.paralume, pattern } },
    });
    const esito = progettoDaJson(file);
    expect(esito.ok).toBe(true);
    if (esito.ok) expect(esito.progetto.paralume.pattern.immagineDataUrl).toBeNull();
  });
});

describe('migrazioni dello schema', () => {
  it('esiste un passo per ogni versione precedente a quella corrente', () => {
    for (let v = 1; v < VERSIONE_SCHEMA; v++)
      expect(MIGRAZIONI[v], `${v} → ${v + 1}`).toBeTypeOf('function');
  });

  it('applica i passi in ordine e aggiorna la versione', () => {
    const passi = {
      1: (d: Record<string, unknown>) => ({ ...d, nuovo: 'a' }),
      2: (d: Record<string, unknown>) => ({ ...d, nuovo: `${String(d['nuovo'])}b` }),
    };
    expect(migra({ versioneSchema: 1, x: 1 }, passi, 3)).toEqual({
      versioneSchema: 3,
      x: 1,
      nuovo: 'ab',
    });
    expect(migra({ versioneSchema: 2, nuovo: 'z' }, passi, 3)).toEqual({
      versioneSchema: 3,
      nuovo: 'zb',
    });
    // Senza versione il progetto è della versione 1.
    expect(migra({}, passi, 3)).toMatchObject({ versioneSchema: 3, nuovo: 'ab' });
    // Già aggiornato: nessun passo.
    expect(migra({ versioneSchema: 3 }, passi, 3)).toEqual({ versioneSchema: 3 });
  });

  it('7 → 8: base standard e a filo, il resto del progetto non cambia', () => {
    const nuovo = creaProgettoPredefinito('Vecchio', adesso);
    nuovo.lampada.base = { ...nuovo.lampada.base, forma: 'quadrata', diametroMm: 210 };
    const { modo, personalizzata, ...base } = nuovo.lampada.base;
    const { alimentazione, ...lampada } = nuovo.lampada;
    expect([modo, alimentazione]).toEqual(['standard', { tipo: 'filo' }]);
    expect(personalizzata.pianta.tipo).toBe('cerchio');
    const vecchio = { ...nuovo, versioneSchema: 7, lampada: { ...lampada, base } };
    expect(leggiProgetto(vecchio)).toEqual({ ok: true, progetto: nuovo });
    // Senza la migrazione i campi mancano: un progetto della versione 8 deve averli.
    expect(leggiProgetto({ ...vecchio, versioneSchema: 8 }).ok).toBe(false);
  });

  it('se manca un passo lo dice, invece di aprire dati sbagliati', () => {
    expect(() => migra({ versioneSchema: 1 }, {}, 2)).toThrow(/dalla versione 1 alla 2/);
  });
});

describe('import di un file di progetto', () => {
  it('rifiuta i file troppo grandi senza leggerli', async () => {
    let letto = false;
    const finto = {
      size: DIMENSIONE_MASSIMA_PROGETTO + 1,
      text: () => {
        letto = true;
        return Promise.resolve('');
      },
    } as unknown as File;
    expect(await progettoDaFile(finto)).toMatchObject({ ok: false, errore: 'file_troppo_grande' });
    expect(letto).toBe(false);
  });

  it('legge un file normale', async () => {
    const progetto = creaProgettoPredefinito('Da file');
    const file = new File([progettoInJson(progetto)], 'p.lampalux.json');
    const esito = await progettoDaFile(file);
    expect(esito.ok && esito.progetto.meta.nome).toBe('Da file');
  });
});

describe('file rovinati o scritti a mano', () => {
  const leggiCon = (modifica: (p: ReturnType<typeof creaProgettoPredefinito>) => void) => {
    const p = creaProgettoPredefinito('Prova');
    modifica(p);
    return leggiProgetto(p);
  };

  it('una versione che non esiste è un dato non valido, non un errore che ferma l’app', () => {
    for (const versioneSchema of [-1, 0]) {
      const esito = leggiProgetto({ ...creaProgettoPredefinito('Prova'), versioneSchema });
      expect(esito).toMatchObject({ ok: false, errore: 'dati_non_validi' });
    }
  });

  it('misure impossibili, che esaurirebbero la memoria, si rifiutano', () => {
    const casi = [
      leggiCon((p) => (p.paralume.altezzaMm = 1e5)),
      leggiCon((p) => (p.paralume.diametroMm = 1e300)),
      leggiCon((p) => (p.lampada.piantana.altezzaSteloMm = 1e6)),
      leggiCon((p) => (p.stanza.larghezzaM = 1e6)),
      leggiCon((p) => (p.materiale.stampa.altezzaStratoMm = 1e-6)),
    ];
    for (const esito of casi) expect(esito).toMatchObject({ ok: false, errore: 'dati_non_validi' });
  });

  it('i massimi dei cursori restano validi', () => {
    const esito = leggiCon((p) => {
      p.paralume.altezzaMm = MISURE_PARALUME.altezza.max;
      p.paralume.diametroMm = MISURE_PARALUME.diametro.max;
      p.lampada.base.diametroMm = MISURE_LAMPADA.diametroBase.max;
      p.lampada.piantana.altezzaSteloMm = MISURE_LAMPADA.altezzaStelo.max;
      p.lampada.sospensione.lunghezzaCavoMm = MISURE_LAMPADA.lunghezzaCavo.max;
      p.stanza.larghezzaM = LIMITI_STANZA.larghezzaM.max;
      p.stanza.profonditaM = LIMITI_STANZA.profonditaM.max;
    });
    expect(esito.ok).toBe(true);
  });
});
