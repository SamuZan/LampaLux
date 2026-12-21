/*
 * Scrittore dei file EULUMDAT (.ldt) con la luce calcolata della lampada. Righe come il lettore
 * (src/import/ldt.ts, descrizioni del formato di DIALux e AGi32); spiegazione in docs/fisica.md,
 * «Export IES ed EULUMDAT».
 */
import { flussoLm } from '../import/fotometria.ts';
import type { Simmetria } from '../import/fotometria.ts';
import {
  comeFotometria,
  dataIso,
  frazioneVersoIlBasso,
  numeroFile,
  PASSO_C_DEG,
  testoAscii,
  type DatiFileFotometrico,
  type GrigliaFotometrica,
} from './fotometria.ts';

/** Simmetria → Isym (riga 3). */
const ISYM: Record<Simmetria, number> = {
  nessuna: 0,
  rotazionale: 1,
  c0_c180: 2,
  c90_c270: 3,
  quadranti: 4,
};

/** I campi di testo del formato hanno al massimo 78 caratteri. */
const testo = (valore: string) => testoAscii(valore, 78) || '-';
const A_CAPO = '\r\n';

/**
 * File LDT della lampada. Le intensità sono in cd per 1000 lm della lampadina; LORL (riga 23) è il
 * rapporto tra il flusso che esce dalle intensità e quello della lampadina. I rapporti diretti per
 * gli indici del locale (10 valori) valgono 0: Lampalux non li calcola.
 */
export function fileLdt(griglia: GrigliaFotometrica, dati: DatiFileFotometrico): string {
  const { simmetria, gammaDeg } = griglia;
  const rotazionale = simmetria === 'rotazionale';
  // Mc: piani di tutto il giro (360° / passo), uno solo se la luce è uguale in ogni piano.
  const mc = rotazionale ? 1 : 360 / PASSO_C_DEG;
  const angoliC = Array.from({ length: mc }, (_, i) => i * PASSO_C_DEG);
  const flussoLampadina = dati.flussoLampadinaLm;
  const lor = flussoLampadina > 0 ? flussoLm(comeFotometria(griglia)) / flussoLampadina : 0;
  const perMille = flussoLampadina > 0 ? 1000 / flussoLampadina : 0;
  const { x, y, z } = dati.ingombroMm;
  const righe = [
    'Lampalux', // 1 produttore
    rotazionale ? '1' : '3', // 2 Ityp: puntiforme con simmetria verticale (1) o altra (3)
    String(ISYM[simmetria]), // 3 Isym
    String(mc), // 4 Mc
    rotazionale ? '0' : numeroFile(PASSO_C_DEG), // 5 Dc
    String(gammaDeg.length), // 6 Ng
    numeroFile(gammaDeg[1] ?? 0), // 7 Dg
    'Simulazione Lampalux, non misurata', // 8 rapporto di misura
    testo(dati.nomeProgetto), // 9 apparecchio
    testo(dati.nomeProgetto), // 10 codice dell'apparecchio
    testo(`${dati.nomeProgetto}.ldt`), // 11 nome del file
    `${dataIso(dati.data)} Lampalux`, // 12 data e autore
    numeroFile(x), // 13 lunghezza o diametro (mm)
    numeroFile(y), // 14 larghezza
    numeroFile(z), // 15 altezza
    numeroFile(x), // 16 superficie luminosa: lunghezza
    numeroFile(y), // 17 superficie luminosa: larghezza
    ...Array.from({ length: 4 }, () => numeroFile(z)), // 18–21 altezza in C0, C90, C180, C270
    numeroFile(100 * frazioneVersoIlBasso(griglia)), // 22 DFF (%)
    numeroFile(100 * lor), // 23 LORL (%)
    '1', // 24 fattore di conversione delle intensità
    '0', // 25 inclinazione durante la misura
    '1', // 26 set di lampade
    '1', // 26a numero di lampade
    testo(dati.lampadina), // 26b tipo di lampada
    numeroFile(flussoLampadina), // 26c flusso (lm)
    '-', // 26d temperatura di colore
    '-', // 26e resa cromatica
    numeroFile(dati.potenzaW ?? 0), // 26f potenza (W)
    ...Array.from({ length: 10 }, () => '0'), // 27 rapporti diretti
    ...angoliC.map(numeroFile), // 28 angoli C
    ...gammaDeg.map(numeroFile), // 29 angoli γ
    ...griglia.candela.flatMap((piano) => piano.map((v) => numeroFile(v * perMille))), // 30
  ];
  return righe.join(A_CAPO) + A_CAPO;
}
