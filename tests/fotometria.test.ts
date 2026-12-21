import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  decodificaTesto,
  DIMENSIONE_MASSIMA_BYTE,
  leggiFileFotometrico,
} from '../src/import/fileFotometrico.ts';
import {
  flussoLm,
  intensita,
  riassunto,
  type EsitoFotometria,
  type Fotometria,
} from '../src/import/fotometria.ts';
import { leggiIes } from '../src/import/ies.ts';
import { leggiLdt } from '../src/import/ldt.ts';

/**
 * Import dei file fotometrici IES ed EULUMDAT (src/import). I file di esempio in
 * tests/fixtures/fotometria sono sintetici, con distribuzioni dal flusso noto analiticamente:
 * - sorgente isotropa I: Φ = 4π·I;
 * - lambertiana verso il basso I = I₀·cos γ: Φ = π·I₀.
 */

const cartella = join(import.meta.dirname, 'fixtures', 'fotometria');
const fixture = (nome: string) => readFileSync(join(cartella, nome), 'latin1');

function letta(esito: EsitoFotometria): Fotometria {
  if (!esito.ok) throw new Error(`${esito.errore}: ${esito.dettagli.join('; ')}`);
  return esito.fotometria;
}

const errore = (esito: EsitoFotometria) => (esito.ok ? null : esito.errore);
const avvisi = (esito: EsitoFotometria) => (esito.ok ? esito.avvisi : []);
const cos = (gradi: number) => Math.cos((gradi * Math.PI) / 180);

describe('file IES', () => {
  it('legge una sorgente isotropa e ne ricava il flusso', () => {
    const f = letta(leggiIes(fixture('isotropa-1000lm.ies')));
    expect(f).toMatchObject({
      formato: 'ies',
      produttore: 'Lampalux (file di prova)',
      apparecchio: 'Sorgente isotropa ideale',
      lampada: 'Lampadina ideale 1000 lm',
      simmetria: 'rotazionale',
      pianiCDeg: [0],
      flussoLampadeLm: 1000,
      potenzaW: 8,
    });
    expect(flussoLm(f)).toBeCloseTo(1000, 0);
    expect(intensita(f, 123, 77)).toBeCloseTo(79.577, 3);
    // Senza massimo verso il basso non c'è un fascio.
    expect(riassunto(f).angoloFascioDeg).toBeNull();
  });

  it('salta TILT=INCLUDE, legge numeri a capo o con virgole e applica moltiplicatore e reattore', () => {
    const esito = leggiIes(fixture('faretto-c0-c180.ies'));
    const f = letta(esito);
    expect(avvisi(esito)).toEqual([]);
    expect(f.apparecchio).toBe('Faretto lambertiano asimmetrico con simmetria C0-C180');
    expect(f.simmetria).toBe('c0_c180');
    expect(f.gammaDeg).toHaveLength(10);
    // Moltiplicatore 4 × fattore del reattore 0,5: i valori del file raddoppiano.
    expect(intensita(f, 0, 0)).toBeCloseTo(100, 6);
    expect(intensita(f, 90, 0)).toBeCloseTo(200, 6);
    expect(intensita(f, 45, 60)).toBeCloseTo(150 * cos(60), 6);
    // Fotometria assoluta (lumen per lampada = −1): nessun flusso di lampada dichiarato.
    expect(f.flussoLampadeLm).toBeNull();
  });

  it('ricava i piani mancanti per simmetria e vale zero sopra l’orizzonte', () => {
    const f = letta(leggiIes(fixture('faretto-c0-c180.ies')));
    expect(intensita(f, 270, 30)).toBeCloseTo(intensita(f, 90, 30), 9);
    expect(intensita(f, 315, 30)).toBeCloseTo(intensita(f, 45, 30), 9);
    expect(intensita(f, -45, 30)).toBeCloseTo(intensita(f, 45, 30), 9);
    expect(intensita(f, 0, 120)).toBe(0);
  });

  it('calcola flusso e angolo del fascio di una lambertiana', () => {
    const f = letta(leggiIes(fixture('faretto-c0-c180.ies')));
    // Media sui piani C del profilo 1×, 2×, 1× (interpolato linearmente) = 1,5 × π × 100 cd.
    const r = riassunto(f);
    expect(r.flussoLm).toBeCloseTo(1.5 * Math.PI * 100, -1);
    expect(Math.abs(r.flussoLm / (1.5 * Math.PI * 100) - 1)).toBeLessThan(0.01);
    expect(r.intensitaMaxCd).toBeCloseTo(200, 6);
    // cos γ = 0,5 a 60°: fascio di 120° (con 1° di tolleranza per l'interpolazione lineare).
    expect(r.angoloFascioDeg).toBeGreaterThan(119);
    expect(r.angoloFascioDeg).toBeLessThan(121);
  });

  const minimo = (corpo: string) => `IESNA:LM-63-2002\nTILT=NONE\n${corpo}`;

  it('legge i file LM-63-1986 senza intestazione e senza parole chiave', () => {
    const f = letta(
      leggiIes('Vecchio file\nTILT=NONE\n1 500 1 3 1 1 1 0 0 0\n1 1 5\n0 45 90\n0\n10 8 2\n'),
    );
    expect(f.produttore).toBeNull();
    expect(f.gammaDeg).toEqual([0, 45, 90]);
    expect(f.potenzaW).toBe(5);
  });

  it('segnala TILT esterno e valori negativi senza bloccare', () => {
    const esito = leggiIes('TILT=lampada.tlt\n1 500 1 2 1 1 1 0 0 0\n1 1 5\n0 90\n0\n10 -0.2\n');
    expect(avvisi(esito)).toEqual(['tilt_esterno_ignorato', 'valori_negativi_azzerati']);
    expect(letta(esito).candela[0]).toEqual([10, 0]);
  });

  it('riconosce le simmetrie dagli angoli orizzontali', () => {
    const conPiani = (piani: number[]) => {
      const valori = piani.map(() => '1 1').join('\n');
      const testa = `1 -1 1 2 ${piani.length} 1 2 0 0 0\n1 1 1\n0 90\n${piani.join(' ')}`;
      return leggiIes(minimo(`${testa}\n${valori}`));
    };
    const simmetria = (piani: number[]) => {
      const esito = conPiani(piani);
      return esito.ok ? esito.fotometria.simmetria : esito.errore;
    };
    expect(simmetria([0])).toBe('rotazionale');
    expect(simmetria([0, 45, 90])).toBe('quadranti');
    expect(simmetria([0, 90, 180])).toBe('c0_c180');
    expect(simmetria([90, 180, 270])).toBe('c90_c270');
    expect(simmetria([0, 90, 180, 270, 360])).toBe('nessuna');
    expect(simmetria([0, 120])).toBe('angoli_non_validi');
  });

  it('rifiuta file non validi con un codice d’errore', () => {
    expect(errore(leggiIes('non è un file IES'))).toBe('formato_sconosciuto');
    expect(errore(leggiIes(minimo('1 500 1 3 1 1 1 0 0 0\n1 1 5\n0 45 90\n0\n10 8')))).toBe(
      'dati_incompleti',
    );
    expect(errore(leggiIes(minimo('1 500 1 3 1 1 1 0 0 0\n1 1 5\n0 45 x\n0\n10 8 2')))).toBe(
      'numero_non_valido',
    );
    expect(errore(leggiIes(minimo('1 500 1 3 1 2 1 0 0 0\n1 1 5\n0 45 90\n0\n10 8 2')))).toBe(
      'tipo_non_supportato',
    );
    expect(errore(leggiIes(minimo('1 500 1 3 1 1 1 0 0 0\n1 1 5\n0 90 45\n0\n10 8 2')))).toBe(
      'dati_non_validi',
    );
    expect(errore(leggiIes(minimo('1 500 1 2 1 1 1 0 0 0\n1 1 5\n0 200\n0\n10 8')))).toBe(
      'angoli_non_validi',
    );
  });
});

/** File EULUMDAT minimo con i valori indicati (cd/1000 lm), un valore per riga. */
function creaLdt(opzioni: {
  isym: number;
  angoliC: number[];
  gamma: number[];
  valori: number[];
  flusso?: number;
  lampade?: number;
  lor?: number;
  fattore?: string;
}): string {
  const { isym, angoliC, gamma, valori, flusso = 1000, lampade = 1, lor = 100 } = opzioni;
  return [
    'Prova',
    '1',
    String(isym),
    String(angoliC.length),
    '0',
    String(gamma.length),
    '0',
    'R1',
    'Apparecchio',
    'N1',
    'f.ldt',
    'data',
    ...Array.from({ length: 9 }, () => '0'),
    '100',
    String(lor),
    opzioni.fattore ?? '1',
    '0',
    '1',
    String(lampade),
    'LED',
    String(flusso),
    '3000',
    '80',
    '10',
    ...Array.from({ length: 10 }, () => '0'),
    ...angoliC.map(String),
    ...gamma.map(String),
    ...valori.map(String),
  ].join('\n');
}

describe('file EULUMDAT', () => {
  it('legge un downlight con virgola decimale e righe CRLF', () => {
    const esito = leggiLdt(fixture('downlight.ldt'));
    const f = letta(esito);
    expect(avvisi(esito)).toEqual([]);
    expect(f).toMatchObject({
      formato: 'ldt',
      produttore: 'Lampalux (file di prova)',
      apparecchio: 'Downlight lambertiano di prova',
      lampada: 'LED 9W',
      simmetria: 'rotazionale',
      flussoLampadeLm: 800,
      potenzaW: 9.5,
    });
    // 318,31 cd/klm × 0,8 klm = 254,6 cd verso il basso; Φ = π × 254,6 = 800 lm.
    expect(intensita(f, 200, 0)).toBeCloseTo(254.65, 1);
    const r = riassunto(f);
    expect(Math.abs(r.flussoLm / 800 - 1)).toBeLessThan(0.005);
    expect(r.angoloFascioDeg).toBeGreaterThan(119);
    expect(r.angoloFascioDeg).toBeLessThan(121);
  });

  it('memorizza i piani giusti per ogni Isym', () => {
    const gamma = [0, 90];
    const angoliC = [0, 90, 180, 270];
    // Valore del piano = angolo C + 1, così ogni piano si riconosce.
    const piani = (isym: number, ordine: number[]) =>
      letta(
        leggiLdt(creaLdt({ isym, angoliC, gamma, valori: ordine.flatMap((c) => [c + 1, c + 1]) })),
      );

    const nessuna = piani(0, [0, 90, 180, 270]);
    expect(nessuna.pianiCDeg).toEqual([0, 90, 180, 270]);
    // Tra C270 e C360 si interpola verso C0.
    expect(intensita(nessuna, 315, 0)).toBeCloseTo((271 + 1) / 2, 9);

    expect(piani(1, [0]).pianiCDeg).toEqual([0]);

    const c0c180 = piani(2, [0, 90, 180]);
    expect(c0c180.pianiCDeg).toEqual([0, 90, 180]);
    expect(intensita(c0c180, 270, 0)).toBe(91);

    // Isym 3: il file elenca C270, C0, C90; si riflettono su 90°–270°.
    const c90c270 = piani(3, [270, 0, 90]);
    expect(c90c270.simmetria).toBe('c90_c270');
    expect(c90c270.pianiCDeg).toEqual([90, 180, 270]);
    expect(intensita(c90c270, 90, 0)).toBe(91);
    expect(intensita(c90c270, 0, 0)).toBe(1);
    expect(intensita(c90c270, 180, 0)).toBe(1);
    expect(intensita(c90c270, 270, 0)).toBe(271);

    const quadranti = piani(4, [0, 90]);
    expect(quadranti.pianiCDeg).toEqual([0, 90]);
    expect(intensita(quadranti, 270, 0)).toBe(91);
    expect(intensita(quadranti, 180, 0)).toBe(1);
  });

  it('usa il flusso dell’apparecchio in fotometria assoluta', () => {
    const f = letta(
      leggiLdt(
        creaLdt({
          isym: 1,
          angoliC: [0],
          gamma: [0, 90],
          valori: [100, 0],
          flusso: 2000,
          lampade: -1,
        }),
      ),
    );
    expect(f.candela[0]?.[0]).toBeCloseTo(200, 9);
    expect(f.flussoLampadeLm).toBeNull();
  });

  it('avvisa se il flusso calcolato non torna con LORL × flusso delle lampade', () => {
    const lambertiana = (lor: number) =>
      leggiLdt(
        creaLdt({
          isym: 1,
          angoliC: [0],
          gamma: [0, 30, 60, 90],
          valori: [0, 30, 60, 90].map((g) => (1000 / Math.PI) * cos(g)),
          lor,
        }),
      );
    expect(avvisi(lambertiana(100))).toEqual([]);
    expect(avvisi(lambertiana(50))).toEqual(['flusso_diverso']);
  });

  it('segnala fattore di conversione e più set di lampade', () => {
    const base = { isym: 1, angoliC: [0], gamma: [0, 90], valori: [10, 0], lor: 0 };
    expect(avvisi(leggiLdt(creaLdt({ ...base, fattore: '1,5' })))).toEqual([
      'fattore_conversione_ignorato',
    ]);
    const dueSet = creaLdt(base)
      .split('\n')
      .flatMap((riga, i) =>
        i === 25 ? ['2'] : i === 31 ? [riga, '1', 'LED B', '500', '4000', '80', '5'] : [riga],
      )
      .join('\n');
    const esito = leggiLdt(dueSet);
    expect(avvisi(esito)).toEqual(['piu_set_lampade']);
    expect(letta(esito).flussoLampadeLm).toBe(1000);
  });

  it('rifiuta file non validi con un codice d’errore', () => {
    expect(errore(leggiLdt('Solo una riga'))).toBe('dati_incompleti');
    const base = { isym: 1, angoliC: [0], gamma: [0, 90], valori: [10, 0] };
    expect(errore(leggiLdt(creaLdt({ ...base, isym: 7 })))).toBe('numero_non_valido');
    expect(errore(leggiLdt(creaLdt({ ...base, valori: [10] })))).toBe('dati_incompleti');
    expect(errore(leggiLdt(creaLdt({ ...base, flusso: 0 })))).toBe('dati_incompleti');
    expect(errore(leggiLdt(creaLdt({ ...base, isym: 4, angoliC: [0, 60, 120] })))).toBe(
      'angoli_non_validi',
    );
  });
});

describe('lettura dei file scelti dall’utente', () => {
  it('sceglie il lettore dall’estensione o dal contenuto', async () => {
    const ies = new File([fixture('isotropa-1000lm.ies')], 'LAMPADA.IES');
    const ldt = new File([readFileSync(join(cartella, 'downlight.ldt'))], 'downlight.ldt');
    const senzaEstensione = new File([fixture('isotropa-1000lm.ies')], 'fotometria');
    expect(letta(await leggiFileFotometrico(ies)).formato).toBe('ies');
    expect(letta(await leggiFileFotometrico(ldt)).formato).toBe('ldt');
    expect(letta(await leggiFileFotometrico(senzaEstensione)).formato).toBe('ies');
  });

  it('rifiuta i file troppo grandi', async () => {
    const grande = new File([new Uint8Array(DIMENSIONE_MASSIMA_BYTE + 1)], 'x.ies');
    expect(errore(await leggiFileFotometrico(grande))).toBe('file_troppo_grande');
  });

  it('decodifica UTF-8 e, se non valido, Windows-1252', () => {
    expect(decodificaTesto(new TextEncoder().encode('Lampada 30°'))).toBe('Lampada 30°');
    expect(decodificaTesto(new Uint8Array([0x4c, 0xfc, 0x6d, 0x65, 0x6e, 0x20, 0xb0]))).toBe(
      'Lümen °',
    );
  });
});
