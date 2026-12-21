/*
 * Scrittore dei file IES (ANSI/IES LM-63-2002) con la luce calcolata della lampada. Formato e
 * ordine dei campi come il lettore (src/import/ies.ts); spiegazione in docs/fisica.md, «Export IES
 * ed EULUMDAT».
 */
import {
  dataIso,
  numeroFile,
  testoAscii,
  type DatiFileFotometrico,
  type GrigliaFotometrica,
} from './fotometria.ts';

/** Valori per riga: le righe restano sotto i 256 caratteri ammessi dal formato. */
const VALORI_PER_RIGA = 10;
const LUNGHEZZA_TESTO = 200;
const A_CAPO = '\r\n';

/**
 * Righe di numeri. Ogni blocco (angoli, un piano di intensità) comincia su una riga nuova: IESLoader
 * di three.js legge un blocco solo se finisce a fine riga.
 */
function blocco(valori: readonly number[]): string[] {
  const righe: string[] = [];
  for (let i = 0; i < valori.length; i += VALORI_PER_RIGA) {
    righe.push(
      valori
        .slice(i, i + VALORI_PER_RIGA)
        .map(numeroFile)
        .join(' '),
    );
  }
  return righe;
}

/** Valore di una parola chiave: ASCII e senza «TILT», che IESLoader cerca in tutta l'intestazione. */
const valoreChiave = (testo: string) =>
  testoAscii(testo, LUNGHEZZA_TESTO).replace(/TILT/gi, 'Tilt') || '-';

/**
 * File IES della lampada. Fotometria relativa: una lampada con i lumen della lampadina, moltiplicatore
 * delle candele 1, quindi le intensità sono le candele vere con quella lampadina; il flusso che
 * risulta dalle intensità è quello che esce dal paralume. Piani orizzontali secondo la simmetria
 * della griglia (senza simmetria: 0–360°, con 360° uguale a 0°). Dimensioni in metri.
 */
export function fileIes(griglia: GrigliaFotometrica, dati: DatiFileFotometrico): string {
  const { simmetria, gammaDeg } = griglia;
  const completa = simmetria === 'nessuna';
  const pianiCDeg = completa ? [...griglia.pianiCDeg, 360] : griglia.pianiCDeg;
  const candela = completa ? [...griglia.candela, griglia.candela[0] ?? []] : griglia.candela;
  const data = dataIso(dati.data);
  const m = (mm: number) => numeroFile(mm / 1000);
  const righe = [
    'IESNA:LM-63-2002',
    `[TEST] Lampalux ${data}`,
    `[TESTLAB] Lampalux`,
    `[ISSUEDATE] ${data}`,
    `[MANUFAC] Lampalux`,
    `[LUMCAT] ${valoreChiave(dati.nomeProgetto)}`,
    `[LUMINAIRE] ${valoreChiave(dati.nomeProgetto)}`,
    `[LAMP] ${valoreChiave(dati.lampadina)}`,
    '[OTHER] Simulazione Lampalux, non misurata',
    'TILT=NONE',
    // lampade, lumen per lampada, moltiplicatore, n. angoli verticali e orizzontali, tipo C (1),
    // unità metri (2), larghezza, lunghezza, altezza.
    [
      1,
      numeroFile(dati.flussoLampadinaLm),
      1,
      gammaDeg.length,
      pianiCDeg.length,
      1,
      2,
      m(dati.ingombroMm.x),
      m(dati.ingombroMm.y),
      m(dati.ingombroMm.z),
    ].join(' '),
    // fattore del reattore, fattore fotometrico del reattore, potenza.
    `1 1 ${numeroFile(dati.potenzaW ?? 0)}`,
    ...blocco(gammaDeg),
    ...blocco(pianiCDeg),
    ...candela.flatMap((piano) => blocco(piano)),
  ];
  return righe.join(A_CAPO) + A_CAPO;
}
