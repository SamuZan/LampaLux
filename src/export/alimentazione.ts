import type { Lampadina } from '../data/schemaLampadina.ts';
import { formatta } from '../i18n/formatta.ts';
import testi from '../i18n/testi.ts';
import { lampadinaScelta } from '../render/luceLampadina.ts';
import {
  alimentazioneInUso,
  alimentazioniLampadina,
  modiAccensione,
} from '../store/alimentazione.ts';
import type { Progetto } from '../store/schema.ts';
import { formattaNumero } from '../ui/numeri.ts';
import type { RigaGuida, SezioneGuida } from './3mf/guida.ts';

/**
 * Montaggio della lampada a filo o con la lampadina ricaricabile, «Come si accende» e avvertenze
 * (compito 14.4a). Va in `istruzioni.txt` (3MF), in `pezzi.txt` (STL) e nella guida dello step 7;
 * «Come si accende» anche nello step 3.
 */

const t = testi.esportazioneAlimentazione;
const riga = (testo: string): RigaGuida => ({ testo, rientro: 0 });

/**
 * «Come si accende», dai dati della lampadina; l'autonomia solo a batteria e se è dichiarata. Vuoto se
 * con l'alimentazione scelta non si accende.
 */
export function righeAccensione(l: Lampadina, lampada: Progetto['lampada']): RigaGuida[] {
  if (!alimentazioniLampadina(l).includes(alimentazioneInUso(lampada))) return [];
  const righe = modiAccensione(l, lampada).map((modo): RigaGuida =>
    modo === 'telecomando'
      ? { ...riga(t.accensione[modo]), sourceIds: l.ricaricabile?.sourceIds }
      : riga(t.accensione[modo]),
  );
  const r = l.ricaricabile;
  if (r?.autonomiaH && alimentazioneInUso(lampada) === 'lampadina_ricaricabile') {
    righe.push({
      ...riga(
        formatta(t.autonomia, { ore: formattaNumero(r.autonomiaH, r.autonomiaH % 1 ? 1 : 0) }),
      ),
      sourceIds: r.sourceIds,
    });
  }
  return righe;
}

export interface GuidaAlimentazione {
  sezioni: SezioneGuida[];
  precauzioni: RigaGuida[];
}

/**
 * Vuota per la sospensione, le strisce e i kit LED (che hanno le loro istruzioni) e per il power bank
 * (compito 14.4d).
 */
export function guidaAlimentazione(
  progetto: Pick<Progetto, 'lampada' | 'lampadina' | 'paralume'>,
  lampadina: Lampadina | null = lampadinaScelta(progetto.lampadina),
): GuidaAlimentazione {
  const { lampada, paralume } = progetto;
  const { tipo } = lampada;
  const alimentazione = alimentazioneInUso(lampada);
  const senzaPortalampada = [lampadina?.base, paralume.attacco.tipo].some(
    (a) => a === 'LED_STRIP' || a === 'MODULO_LED',
  );
  if (tipo === 'sospensione' || alimentazione === 'power_bank' || senzaPortalampada)
    return { sezioni: [], precauzioni: [] };

  const aBatteria = alimentazione === 'lampadina_ricaricabile';
  const p = t.passi;
  const passi = [
    ...(tipo === 'piantana' ? [p.stelo] : []),
    ...(tipo !== 'terra' && lampada.base.zavorra === 'cavita_sabbia' ? [p.sabbia] : []),
    ...(aBatteria ? [] : [p.cavo[tipo]]),
    p.tubetto[tipo],
    ...(aBatteria
      ? [
          p.portalampadaBatteria,
          p.ricarica[lampadina?.ricaricabile?.ricarica ?? 'ignota'],
          p.lampadinaBatteria,
        ]
      : [p.portalampadaFilo, p.lampadinaFilo]),
  ];
  const montaggio = passi.map((passo, i) => riga(`${i + 1}. ${passo}`));
  if (lampadina && !alimentazioniLampadina(lampadina).includes(alimentazione))
    montaggio.unshift(riga(aBatteria ? t.nonRicaricabile : t.soloBatteria));

  const accensione = lampadina ? righeAccensione(lampadina, lampada) : [];
  const { maiRete, batteriaRovinata, ce, spina } = t.precauzioni;
  return {
    sezioni: [
      { titolo: t.sezioneMontaggio[alimentazione], righe: montaggio },
      ...(accensione.length > 0 ? [{ titolo: t.sezioneAccensione, righe: accensione }] : []),
    ],
    precauzioni: [
      ...(aBatteria ? [maiRete] : [ce, spina]),
      ...(aBatteria || lampadina?.ricaricabile ? [batteriaRovinata] : []),
    ].map(riga),
  };
}
