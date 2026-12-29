import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  DIMENSIONE_MASSIMA_DECOMPRESSA,
  LUNGHEZZA_MASSIMA_LINK,
  PREFISSO_LINK,
  creaLink,
  eLinkProgetto,
  leggiLink,
} from '../src/app/linkProgetto.ts';
import { conBasePersonalizzata } from './aiuti/basePersonalizzata.ts';
import { leggiRotta } from '../src/app/rotte.ts';
import type { MaterialePersonale } from '../src/data/materialePersonale.ts';
import { leggiIes } from '../src/import/ies.ts';
import { FORMATO_FILE } from '../src/store/fileProgetto.ts';
import { bozzaConFotometria, bozzaVuota, creaLampadina } from '../src/store/lampadineUtente.ts';
import {
  creaProgettoPredefinito,
  livelloImmagineIntero,
  nuovoLivelloTexture,
} from '../src/store/predefiniti.ts';
import { VERSIONE_SCHEMA, type Progetto } from '../src/store/schema.ts';

const APP = 'https://lampalux.example/app/';
const PNG =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAAAAAA6fptVAAAACklEQVR4nGNgAAAAAgABSK+kcQAAAABJRU5ErkJggg==';

/** Il progetto letto da un link ha id e data di modifica nuovi: il resto deve coincidere. */
const senzaIdentita = (p: Progetto) => ({
  ...p,
  meta: { ...p.meta, id: '', modificatoIl: '' },
});

/** Hash di un link costruito a mano con un JSON qualsiasi (per i casi di errore). */
async function hashDa(json: string, versione = 1): Promise<string> {
  const flusso = new Blob([new TextEncoder().encode(json)])
    .stream()
    .pipeThrough(new CompressionStream('deflate-raw'));
  const byte = new Uint8Array(await new Response(flusso).arrayBuffer());
  return `${PREFISSO_LINK}${versione}.${Buffer.from(byte).toString('base64url')}`;
}

const hashDi = (link: string) => link.slice(link.indexOf('#'));

function lampadinaConIes(): ReturnType<typeof creaLampadina> {
  const testo = readFileSync(
    join(import.meta.dirname, 'fixtures', 'fotometria', 'isotropa-1000lm.ies'),
    'utf-8',
  );
  const ies = leggiIes(testo);
  if (!ies.ok) throw new Error(ies.errore);
  return creaLampadina(
    bozzaConFotometria({ ...bozzaVuota(), cctK: '2700' }, 'isotropa.ies', ies.fotometria),
    'utente-ies',
    '2026-12-13',
  );
}

const materiale: MaterialePersonale = {
  id: 'personale-ab12cd34',
  nome: 'Rosso calibrato',
  filamentoBaseId: 'bambu-pla-basic-red',
  type: 'PLA',
  hex: '#C12E1F',
  tgC: 60,
  alphaPerMm: new Array<number>(8).fill(1),
  riflettanzaInfinita: new Array<number>(8).fill(0),
  alphaLuminosoPerMm: 1,
  tdEquivalenteMm: 2.5,
  trasmissioneSpessoreZero: 0.7,
  r2: 0.99,
  misure: { riferimentoLux: 500, gradini: [{ spessoreMm: 0.4, lux: 300 }] },
  altezzaStratoMm: 0.2,
  calibratoIl: '2026-11-03',
  origine: 'misura_utente',
};

/** Testo base64 che non si comprime (byte pseudocasuali ripetibili). */
function base64Casuale(byte: number): string {
  let seme = 12345;
  const dati = Uint8Array.from({ length: byte }, () => {
    seme = (seme * 1103515245 + 12345) & 0x7fffffff;
    return seme >> 16;
  });
  return Buffer.from(dati).toString('base64');
}

describe('link del progetto: andata e ritorno', () => {
  it('un progetto senza immagini torna identico, a parte id e data di modifica', async () => {
    const progetto = creaProgettoPredefinito('Lampada del salotto');
    const creato = await creaLink(progetto, APP);
    if (!creato.ok) throw new Error('link non creato');
    expect(creato.link.startsWith(`${APP}#progetto=1.`)).toBe(true);
    expect(creato.link.length).toBeLessThanOrEqual(LUNGHEZZA_MASSIMA_LINK);
    expect(creato.tolti).toEqual([]);

    const letto = await leggiLink(hashDi(creato.link));
    if (!letto.ok) throw new Error(letto.errore);
    expect(senzaIdentita(letto.progetto)).toEqual(senzaIdentita(progetto));
    expect(letto.progetto.meta.id).not.toBe(progetto.meta.id);
    expect(letto.tolti).toEqual([]);
  });

  it('la base personalizzata e il power bank restano nel link', async () => {
    const progetto = creaProgettoPredefinito('Base mia');
    progetto.lampada = conBasePersonalizzata(progetto.lampada);
    const creato = await creaLink(progetto, APP);
    if (!creato.ok) throw new Error('link non creato');
    expect(creato.tolti).toEqual([]);
    const letto = await leggiLink(hashDi(creato.link));
    if (!letto.ok) throw new Error(letto.errore);
    expect(senzaIdentita(letto.progetto)).toEqual(senzaIdentita(progetto));
  });

  it('un hash già presente nell’indirizzo dell’app viene sostituito', async () => {
    const creato = await creaLink(creaProgettoPredefinito('A'), `${APP}#progetto`);
    expect(creato.ok && creato.link.split('#')).toHaveLength(2);
  });

  it('IES delle lampadine e materiali calibrati entrano se il link resta corto', async () => {
    const base = creaProgettoPredefinito('Con dati utente');
    const lampadina = lampadinaConIes();
    if (!lampadina.ok) throw new Error(lampadina.errori.join());
    const progetto: Progetto = {
      ...base,
      lampadina: { ...base.lampadina, personalizzate: [lampadina.lampadina] },
      materiale: { ...base.materiale, filamentId: materiale.id, personalizzati: [materiale] },
    };
    const creato = await creaLink(progetto, APP);
    if (!creato.ok) throw new Error('link non creato');
    expect(creato.tolti).toEqual([]);
    const letto = await leggiLink(hashDi(creato.link));
    if (!letto.ok) throw new Error(letto.errore);
    expect(senzaIdentita(letto.progetto)).toEqual(senzaIdentita(progetto));
  });
});

describe('link del progetto: cosa si toglie', () => {
  it('texture della base: motivo e catalogo restano, l’immagine propria si toglie', async () => {
    const base = creaProgettoPredefinito('Texture');
    const conSorgente = (sorgente: Progetto['lampada']['base']['texture']['sorgente']) => ({
      ...base,
      lampada: {
        ...base.lampada,
        base: {
          ...base.lampada.base,
          texture: { ...base.lampada.base.texture, sorgente, profonditaMm: 1.4 },
        },
      },
    });
    const giro = async (p: Progetto) => {
      const creato = await creaLink(p, APP);
      if (!creato.ok) throw new Error('link non creato');
      const letto = await leggiLink(hashDi(creato.link));
      if (!letto.ok) throw new Error(letto.errore);
      expect(letto.tolti).toEqual(creato.tolti);
      return letto;
    };
    for (const p of [
      conSorgente({ tipo: 'motivo', id: 'esagoni', parametri: { larghezzaFuga: 0.2 } }),
      conSorgente({ tipo: 'catalogo', id: 'mattoni' }),
    ]) {
      const letto = await giro(p);
      expect(letto.tolti).toEqual([]);
      expect(senzaIdentita(letto.progetto)).toEqual(senzaIdentita(p));
    }
    const letto = await giro(
      conSorgente({ tipo: 'immagine', nome: 'tela.png', immagineDataUrl: PNG }),
    );
    expect(letto.tolti).toEqual([{ cosa: 'immagine_texture', quanti: 1 }]);
    expect(letto.progetto.lampada.base.texture).toMatchObject({
      sorgente: { tipo: 'immagine', nome: 'tela.png', immagineDataUrl: null },
      profonditaMm: 1.4,
    });
  });

  it('texture del paralume: il catalogo resta, l’immagine propria si toglie dal livello', async () => {
    const p = creaProgettoPredefinito('Texture');
    p.paralume.parete.rilievo = {
      attivo: true,
      profonditaMm: 1,
      livelli: [
        { ...nuovoLivelloTexture(), sorgente: { tipo: 'catalogo', id: 'mattoni' } },
        {
          ...nuovoLivelloTexture(),
          sorgente: { tipo: 'immagine', nome: 'tela', immagineDataUrl: PNG },
          ruotata: true,
        },
      ],
    };
    const creato = await creaLink(p, APP);
    if (!creato.ok) throw new Error('link non creato');
    const letto = await leggiLink(hashDi(creato.link));
    if (!letto.ok) throw new Error(letto.errore);
    expect(letto.tolti).toEqual([{ cosa: 'immagini_livelli', quanti: 1 }]);
    const { livelli } = letto.progetto.paralume.parete.rilievo;
    expect(livelli[0]).toEqual(p.paralume.parete.rilievo.livelli[0]);
    expect(livelli[1]).toMatchObject({
      sorgente: { tipo: 'immagine', nome: 'tela', immagineDataUrl: null },
      ruotata: true,
    });
  });

  it('le immagini si tolgono sempre e chi apre il link lo sa', async () => {
    const base = creaProgettoPredefinito('Litofania');
    const { paralume } = base;
    const progetto: Progetto = {
      ...base,
      paralume: {
        ...paralume,
        pattern: { ...paralume.pattern, immagineDataUrl: PNG },
        parete: {
          ...paralume.parete,
          rilievo: {
            ...paralume.parete.rilievo,
            attivo: true,
            livelli: [livelloImmagineIntero(PNG), livelloImmagineIntero(PNG)],
          },
        },
      },
    };
    const creato = await creaLink(progetto, APP);
    if (!creato.ok) throw new Error('link non creato');
    const attesi = [
      { cosa: 'immagine_pattern', quanti: 1 },
      { cosa: 'immagini_livelli', quanti: 2 },
    ];
    expect(creato.tolti).toEqual(attesi);
    expect(creato.link).not.toContain('iVBOR');

    const letto = await leggiLink(hashDi(creato.link));
    if (!letto.ok) throw new Error(letto.errore);
    expect(letto.tolti).toEqual(attesi);
    expect(letto.progetto.paralume.pattern.immagineDataUrl).toBeNull();
    const livelli = letto.progetto.paralume.parete.rilievo.livelli;
    expect(livelli).toHaveLength(2);
    expect(livelli.every((l) => l.tipo === 'immagine' && l.immagineDataUrl === null)).toBe(true);
    // Il resto dei livelli (posizione, rotazione, id) resta.
    expect(livelli.map((l) => l.id)).toEqual(
      progetto.paralume.parete.rilievo.livelli.map((l) => l.id),
    );
  });

  it('se il link è troppo lungo si tolgono le distribuzioni IES, poi i materiali calibrati', async () => {
    const base = creaProgettoPredefinito('Lunga');
    const lampadina = lampadinaConIes();
    if (!lampadina.ok || !lampadina.lampadina.fotometria) throw new Error('lampadina');
    // Una distribuzione molto fitta di valori che non si comprimono bene.
    const dati = lampadina.lampadina.fotometria.dati;
    const pesante = {
      ...lampadina.lampadina,
      fotometria: {
        nomeFile: 'fitta.ies',
        dati: { ...dati, extra: base64Casuale(12_000) },
      },
    } as typeof lampadina.lampadina;
    const zona = { id: 'z1', filamentId: materiale.id, da: 0, a: 1 };
    const progetto: Progetto = {
      ...base,
      lampadina: { ...base.lampadina, bulbId: pesante.id, personalizzate: [pesante] },
      materiale: {
        ...base.materiale,
        filamentId: materiale.id,
        zone: [zona],
        personalizzati: [materiale],
      },
    };
    const soloIes = await creaLink(progetto, APP);
    if (!soloIes.ok) throw new Error('link non creato');
    expect(soloIes.tolti).toEqual([{ cosa: 'fotometrie', quanti: 1 }]);
    const letto = await leggiLink(hashDi(soloIes.link));
    if (!letto.ok) throw new Error(letto.errore);
    expect(letto.progetto.lampadina.personalizzate[0]?.fotometria).toBeNull();
    expect(letto.progetto.lampadina.personalizzate[0]?.lumen).toBe(pesante.lumen);
    expect(letto.progetto.materiale.personalizzati).toEqual([materiale]);

    // Con anche un materiale enorme, il materiale cede il posto al filamento di partenza.
    const enorme = { ...materiale, misure: { ...materiale.misure, nota: base64Casuale(12_000) } };
    const conEnorme: Progetto = {
      ...progetto,
      materiale: { ...progetto.materiale, personalizzati: [enorme] },
    };
    const entrambi = await creaLink(conEnorme, APP);
    if (!entrambi.ok) throw new Error('link non creato');
    expect(entrambi.tolti).toEqual([
      { cosa: 'fotometrie', quanti: 1 },
      { cosa: 'materiali_calibrati', quanti: 1 },
    ]);
    const letto2 = await leggiLink(hashDi(entrambi.link));
    if (!letto2.ok) throw new Error(letto2.errore);
    expect(letto2.progetto.materiale.personalizzati).toEqual([]);
    expect(letto2.progetto.materiale.filamentId).toBe(materiale.filamentoBaseId);
    expect(letto2.progetto.materiale.zone[0]?.filamentId).toBe(materiale.filamentoBaseId);
  });

  it('un progetto che non sta nel link non dà un link (si propone il file .json)', async () => {
    const base = creaProgettoPredefinito('Modello importato');
    const progetto: Progetto = {
      ...base,
      paralume: {
        ...base.paralume,
        modello: {
          nomeFile: 'paralume.stl',
          triangoli: 1000,
          posizioni: base64Casuale(40_000),
          indici: base64Casuale(12_000),
        },
      },
    };
    const creato = await creaLink(progetto, APP);
    expect(creato.ok).toBe(false);
    expect(!creato.ok && creato.lunghezza).toBeGreaterThan(LUNGHEZZA_MASSIMA_LINK);
  });
});

describe('link del progetto: errori in lettura', () => {
  it('dati base64 non validi → link danneggiato', async () => {
    expect((await leggiLink(`${PREFISSO_LINK}1.non*valido!`)).ok).toBe(false);
    expect(await leggiLink(`${PREFISSO_LINK}1.non*valido!`)).toMatchObject({
      errore: 'link_danneggiato',
    });
    expect(await leggiLink(`${PREFISSO_LINK}1.`)).toMatchObject({ errore: 'link_danneggiato' });
    expect(await leggiLink(`${PREFISSO_LINK}1.QUJD`)).toMatchObject({ errore: 'link_danneggiato' });
    expect(await leggiLink(`${PREFISSO_LINK}abc`)).toMatchObject({ errore: 'link_danneggiato' });
  });

  it('link troncato (come lo tagliano certe app) → link danneggiato', async () => {
    const creato = await creaLink(creaProgettoPredefinito('Tagliato'), APP);
    if (!creato.ok) throw new Error('link non creato');
    const hash = hashDi(creato.link);
    expect(await leggiLink(hash.slice(0, hash.length - 40))).toMatchObject({
      errore: 'link_danneggiato',
    });
  });

  it('JSON compresso ma non JSON → link danneggiato', async () => {
    expect(await leggiLink(await hashDa('non è json'))).toMatchObject({
      errore: 'link_danneggiato',
    });
  });

  it('JSON valido ma senza formato Lampalux → formato sconosciuto', async () => {
    expect(await leggiLink(await hashDa('{"ciao":1}'))).toMatchObject({
      errore: 'formato_sconosciuto',
    });
  });

  it('JSON valido ma progetto non valido → dati non validi', async () => {
    const progetto = { ...creaProgettoPredefinito('X'), paralume: { altezzaMm: -5 } };
    const esito = await leggiLink(
      await hashDa(JSON.stringify({ formato: FORMATO_FILE, progetto })),
    );
    expect(esito).toMatchObject({ ok: false, errore: 'dati_non_validi' });
  });

  it('progetto di una versione futura o link di un formato futuro → versione futura', async () => {
    const progetto = { ...creaProgettoPredefinito('X'), versioneSchema: VERSIONE_SCHEMA + 1 };
    const json = JSON.stringify({ formato: FORMATO_FILE, progetto });
    expect(await leggiLink(await hashDa(json))).toMatchObject({ errore: 'versione_futura' });
    expect(await leggiLink(await hashDa(json, 2))).toMatchObject({ errore: 'versione_futura' });
  });

  it('una bomba di decompressione viene rifiutata senza decomprimerla tutta', async () => {
    const enorme = `{"formato":"${FORMATO_FILE}","x":"${'a'.repeat(DIMENSIONE_MASSIMA_DECOMPRESSA + 1024)}"}`;
    const hash = await hashDa(enorme);
    // Pochi kB che diventerebbero più di 5 MB.
    expect(hash.length).toBeLessThan(LUNGHEZZA_MASSIMA_LINK);
    expect(await leggiLink(hash)).toMatchObject({ errore: 'link_danneggiato' });
  });

  it('dati compressi troppo lunghi si rifiutano subito', async () => {
    const hash = `${PREFISSO_LINK}1.${'A'.repeat(4 * LUNGHEZZA_MASSIMA_LINK + 4)}`;
    expect(await leggiLink(hash)).toMatchObject({ errore: 'link_danneggiato' });
  });

  it('voci «tolti» non riconosciute si ignorano', async () => {
    const progetto = creaProgettoPredefinito('X');
    const tolti = [{ cosa: 'boh', quanti: 1 }, { cosa: 'immagine_pattern', quanti: 1 }, 3];
    const esito = await leggiLink(
      await hashDa(JSON.stringify({ formato: FORMATO_FILE, tolti, progetto })),
    );
    expect(esito.ok && esito.tolti).toEqual([{ cosa: 'immagine_pattern', quanti: 1 }]);
  });
});

describe('link del progetto e pagine dell’app', () => {
  it('gli hash delle pagine non sono link di progetto', () => {
    for (const hash of [
      '',
      '#',
      '#progetto',
      '#crediti',
      '#fonti',
      '#fonti/cie-2018',
      '#installa',
    ]) {
      expect(eLinkProgetto(hash)).toBe(false);
    }
    expect(eLinkProgetto('#progetto=1.abc')).toBe(true);
  });

  it('le pagine continuano a funzionare', () => {
    expect(leggiRotta('#progetto')).toEqual({ pagina: 'app' });
    expect(leggiRotta('#crediti')).toEqual({ pagina: 'crediti' });
    expect(leggiRotta('#fonti/cie-2018')).toEqual({ pagina: 'fonti', idFonte: 'cie-2018' });
  });
});
