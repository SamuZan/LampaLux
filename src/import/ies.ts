/*
 * Lettore dei file IES (ANSI/IES LM-63, versioni 1986, 1991, 1995, 2002 e 2019).
 *
 * Adattato da IESLoader di three.js (classe IESLamp: ordine dei campi, gestione di TILT, lettura
 * dei valori):
 *   https://github.com/mrdoob/three.js/blob/r186/examples/jsm/loaders/IESLoader.js
 *   Licenza MIT, © 2010-2026 three.js authors, versione three 0.186.1.
 * Differenze rispetto all'originale:
 *   - i numeri si leggono come un flusso unico, indipendente dagli a capo (IESLoader richiede che
 *     ogni blocco finisca a fine riga);
 *   - le intensità restano in candele assolute (IESLoader le eleva al quadrato per errore,
 *     `*=` invece di `=`, e le normalizza al massimo);
 *   - si accetta solo la fotometria di tipo C e si controllano angoli e quantità di valori.
 */
import {
  ErroreLettura,
  val,
  esitoDa,
  type AvvisoFotometria,
  type EsitoFotometria,
  type Simmetria,
} from './fotometria.ts';

/** Valore della parola chiave `[CHIAVE] valore`, unendo le righe `[MORE]` che la seguono. */
function parolaChiave(intestazione: readonly string[], chiavi: readonly string[]): string | null {
  for (const chiave of chiavi) {
    const i = intestazione.findIndex((riga) => riga.toUpperCase().startsWith(`[${chiave}]`));
    if (i < 0) continue;
    const parti = [(intestazione[i] ?? '').slice(chiave.length + 2).trim()];
    for (let k = i + 1; k < intestazione.length && /^\[MORE\]/i.test(intestazione[k] ?? ''); k++) {
      parti.push((intestazione[k] ?? '').slice(6).trim());
    }
    const valore = parti.join(' ').trim();
    if (valore) return valore;
  }
  return null;
}

/** Legge i numeri uno alla volta, separati da spazi, tabulazioni, a capo o virgole. */
function lettoreNumeri(testo: string) {
  const elementi = testo.split(/[\s,]+/).filter(Boolean);
  let pos = 0;
  const numero = (campo: string): number => {
    const elemento = elementi[pos++];
    if (elemento === undefined) throw new ErroreLettura('dati_incompleti', [campo]);
    const valore = Number(elemento);
    if (!Number.isFinite(valore))
      throw new ErroreLettura('numero_non_valido', [`${campo}: «${elemento}»`]);
    return valore;
  };
  const elenco = (quanti: number, campo: string) =>
    Array.from({ length: quanti }, (_, i) => numero(`${campo} ${i + 1}/${quanti}`));
  return { numero, elenco };
}

/** Simmetria dagli angoli orizzontali, secondo le convenzioni LM-63 per il tipo C. */
function simmetriaIes(orizzontali: readonly number[]): Simmetria {
  const primo = val(orizzontali, 0);
  const ultimo = val(orizzontali, orizzontali.length - 1);
  if (orizzontali.length === 1) return 'rotazionale';
  if (primo === 0 && ultimo === 90) return 'quadranti';
  if (primo === 0 && ultimo === 180) return 'c0_c180';
  if (primo === 90 && ultimo === 270) return 'c90_c270';
  if (primo === 0 && ultimo > 180 && ultimo <= 360) return 'nessuna';
  throw new ErroreLettura('angoli_non_validi', [`piani orizzontali da ${primo}° a ${ultimo}°`]);
}

const intero = (valore: number, campo: string, minimo: number) => {
  if (!Number.isInteger(valore) || valore < minimo) {
    throw new ErroreLettura('numero_non_valido', [`${campo}: ${valore}`]);
  }
  return valore;
};

export function leggiIes(testo: string): EsitoFotometria {
  return esitoDa(() => {
    const righe = testo.split(/\r\n|\n|\r/);
    const iTilt = righe.findIndex((riga) => /^\s*TILT\s*=/i.test(riga));
    if (iTilt < 0) throw new ErroreLettura('formato_sconosciuto', ['riga TILT= mancante']);
    const intestazione = righe.slice(0, iTilt).map((riga) => riga.trim());
    const tilt = (righe[iTilt] ?? '').split('=')[1]?.trim().toUpperCase();
    const avvisi: AvvisoFotometria[] = [];
    const { numero, elenco } = lettoreNumeri(righe.slice(iTilt + 1).join('\n'));

    if (tilt === 'INCLUDE') {
      // Dati di inclinazione (lampade a scarica): non servono per una lampadina, si saltano.
      numero('TILT geometria');
      const coppie = intero(numero('TILT numero di angoli'), 'TILT numero di angoli', 0);
      elenco(coppie * 2, 'TILT');
    } else if (tilt !== 'NONE') {
      avvisi.push('tilt_esterno_ignorato');
    }

    const lampade = numero('numero di lampade');
    const lumenPerLampada = numero('lumen per lampada');
    const moltiplicatore = numero('moltiplicatore delle candele');
    const nVerticali = intero(
      numero('numero di angoli verticali'),
      'numero di angoli verticali',
      2,
    );
    const nOrizzontali = intero(
      numero('numero di angoli orizzontali'),
      'numero di angoli orizzontali',
      1,
    );
    const tipo = numero('tipo fotometrico');
    elenco(4, 'unità e dimensioni');
    const fattoreReattore = numero('fattore del reattore');
    numero('fattore fotometrico del reattore');
    const watt = numero('potenza');
    if (tipo !== 1) {
      throw new ErroreLettura('tipo_non_supportato', [
        `tipo fotometrico ${tipo} (supportato: 1 = C)`,
      ]);
    }

    const verticali = elenco(nVerticali, 'angolo verticale');
    const orizzontali = elenco(nOrizzontali, 'angolo orizzontale');
    // Il secondo fattore del reattore non si applica: LM-63-2019 lo usa per il tipo di file
    // (es. 1.00001 = non definito), nelle versioni precedenti vale 1.
    const fattore = moltiplicatore * fattoreReattore;
    const candela = orizzontali.map((_, i) =>
      elenco(nVerticali, `candele piano ${i + 1}`).map((v) => v * fattore),
    );

    // Per il tipo C lo standard ammette 0–90°, 90–180° o 0–180° in verticale.
    if (val(verticali, 0) < 0 || val(verticali, verticali.length - 1) > 180) {
      throw new ErroreLettura('angoli_non_validi', [`angoli verticali ${verticali.join(' ')}`]);
    }
    const simmetria = simmetriaIes(orizzontali);
    return {
      fotometria: {
        formato: 'ies',
        produttore: parolaChiave(intestazione, ['MANUFAC']),
        apparecchio: parolaChiave(intestazione, ['LUMINAIRE', 'LUMCAT']),
        lampada: parolaChiave(intestazione, ['LAMP', 'LAMPCAT']),
        simmetria,
        pianiCDeg: simmetria === 'rotazionale' ? [0] : orizzontali,
        gammaDeg: verticali,
        candela,
        // lumen per lampada = −1: fotometria assoluta, il file non dichiara il flusso delle lampade.
        flussoLampadeLm: lumenPerLampada > 0 && lampade > 0 ? lumenPerLampada * lampade : null,
        potenzaW: watt > 0 ? watt : null,
      },
      avvisi,
    };
  });
}
