import testi from '../i18n/testi.ts';
import { formatta } from '../i18n/formatta.ts';
import { formattaNumero } from '../ui/numeri.ts';
import type { IdStep } from '../store/progetto.ts';
import type { Progetto } from '../store/schema.ts';
import { posizioneLampada, raggioIngombroLampada } from './stanza.ts';

/**
 * Testo alternativo dell'anteprima 3D (WCAG 1.1.1): dice a parole ciò che la scena mostra.
 * Esempio: "Lampada da terra con paralume alto 220 mm e largo 160 mm, accesa."
 */
export function descrizioneAnteprima(
  lampada: Progetto['lampada'],
  paralume: Progetto['paralume'],
  acceso: boolean,
): string {
  const t = testi.anteprima;
  return formatta(t.descrizione, {
    tipo: t.tipi[lampada.tipo],
    altezza: formattaNumero(paralume.altezzaMm, 0),
    diametro: formattaNumero(paralume.diametroMm, 0),
    stato: acceso ? t.stato.accesa : t.stato.spenta,
  });
}

/** Testo alternativo del disegno a linee con le quote. */
export function descrizioneDisegno(
  lampada: Progetto['lampada'],
  paralume: Progetto['paralume'],
): string {
  return formatta(testi.anteprima.disegno.descrizione, {
    tipo: testi.anteprima.tipi[lampada.tipo],
    altezza: formattaNumero(paralume.altezzaMm, 0),
    diametro: formattaNumero(paralume.diametroMm, 0),
  });
}

/** Negli step della stanza e della simulazione l'anteprima mostra la stanza, altrove la sola lampada. */
export function vistaPerStep(idStep: IdStep): 'lampada' | 'stanza' {
  return idStep === 'stanza' || idStep === 'simulazione' ? 'stanza' : 'lampada';
}

/**
 * Testo alternativo della stanza. Esempio: "Stanza larga 4,00 m, profonda 4,00 m e alta 2,70 m.
 * Finestre: 1, porte: 1, arredi: 2. Lampada da terra a 2,00 m dalla parete sinistra e a 2,00 m
 * dalla parete frontale, accesa."
 */
export function descrizioneStanza(
  stanza: Progetto['stanza'],
  lampada: Progetto['lampada'],
  paralume: Progetto['paralume'],
  acceso: boolean,
): string {
  const t = testi.anteprima;
  const posizione = posizioneLampada(
    stanza,
    lampada.tipo,
    raggioIngombroLampada(lampada, paralume),
  );
  const conta = (tipo: 'finestra' | 'porta') =>
    String(stanza.aperture.filter((a) => a.tipo === tipo).length);
  return formatta(t.descrizioneStanza, {
    larghezza: formattaNumero(stanza.larghezzaM, 2),
    profondita: formattaNumero(stanza.profonditaM, 2),
    altezza: formattaNumero(stanza.altezzaM, 2),
    finestre: conta('finestra'),
    porte: conta('porta'),
    arredi: String(stanza.arredi.length),
    tipo: t.tipi[lampada.tipo],
    x: formattaNumero(posizione.xM, 2),
    y: formattaNumero(posizione.yM, 2),
    stato: acceso ? t.stato.accesa : t.stato.spenta,
  });
}
