import { autonomiaPowerBankH, type PowerBank } from '../data/powerbank.ts';
import type { Lampadina } from '../data/schemaLampadina.ts';
import { passaggioStriscia } from '../geometry/passaggioStriscia.ts';
import { misureVano } from '../geometry/supporto/postoVano.ts';
import type { TipoParte } from '../geometry/tipi.ts';
import { misureSupporto } from '../geometry/supporto/parametri.ts';
import { altezzaEffettivaMm } from '../geometry/supporto/regoleBase.ts';
import { formatta } from '../i18n/formatta.ts';
import testi from '../i18n/testi.ts';
import { lampadinaScelta } from '../render/luceLampadina.ts';
import {
  alimentazioneInUso,
  alimentazioniLampadina,
  correnteUsbMa,
  modelloPowerBank,
  modiAccensione,
} from '../store/alimentazione.ts';
import type { DatiPowerBank, Progetto } from '../store/schema.ts';
import { formattaNumero } from '../ui/numeri.ts';
import type { RigaGuida, SezioneGuida } from './3mf/guida.ts';

/**
 * Montaggio della lampada a filo, con la lampadina ricaricabile o con il power bank, «Come si
 * accende» e avvertenze (compiti 14.4a e 14.4d). Va in `istruzioni.txt` (3MF), in `pezzi.txt` (STL) e nella guida dello step 7;
 * «Come si accende» anche nello step 3.
 */

const t = testi.esportazioneAlimentazione;
const riga = (testo: string): RigaGuida => ({ testo, rientro: 0 });
const numerate = (passi: readonly string[]) => passi.map((p, i) => riga(`${i + 1}. ${p}`));
const mm = (v: number) => formattaNumero(v, v % 1 ? 1 : 0);

/**
 * Autonomia stimata, corrente e spegnimento automatico di un power bank con una luce USB (null =
 * non ancora scelta). `modello` null = power bank dell'utente: di lui si sa solo ciò che ha scritto.
 */
export function righePowerBank(
  luce: Lampadina | null,
  { energia, modello }: Pick<DatiPowerBank, 'energia'> & { modello: PowerBank | null },
): RigaGuida[] {
  const p = t.powerBank;
  const sourceIds = modello?.sourceIds;
  const righe: RigaGuida[] = [];
  if (luce) {
    const ore = autonomiaPowerBankH(energia, luce.watt);
    righe.push(
      ore === null
        ? riga(p.autonomiaIgnota)
        : {
            ...riga(formatta(p.autonomia, { ore: formattaNumero(ore, ore < 10 ? 1 : 0) })),
            sourceIds,
          },
    );
    const chiestaMa = correnteUsbMa(luce);
    const massimaMa = modello?.correnteMaxMa ?? null;
    const ampere = (mA: number) => formattaNumero(mA / 1000, mA % 1000 ? 2 : 0);
    const chiesta = ampere(chiestaMa);
    righe.push(
      massimaMa === null
        ? riga(formatta(p.correnteIgnota, { chiesta }))
        : {
            ...riga(
              formatta(chiestaMa <= massimaMa ? p.corrente : p.correnteScarsa, {
                chiesta,
                massima: ampere(massimaMa),
              }),
            ),
            sourceIds,
          },
    );
  }
  const basso = modello?.bassoConsumo;
  righe.push({
    ...riga(p.spegnimento[basso?.modo ?? 'ignoto']),
    sourceIds: basso?.sourceIds,
  });
  return righe;
}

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
  const { alimentazione } = lampada;
  if (alimentazione.tipo === 'power_bank')
    righe.push(
      ...righePowerBank(l, {
        energia: alimentazione.energia,
        modello: modelloPowerBank(alimentazione),
      }),
    );
  return righe;
}

export interface GuidaAlimentazione {
  sezioni: SezioneGuida[];
  precauzioni: RigaGuida[];
}

/** Vani che la geometria ha fatto davvero nella base: quello chiesto può non entrare. */
export interface VaniFatti {
  powerBank: boolean;
  sabbia: boolean;
}

export const vaniFatti = (parti: readonly { tipo: TipoParte }[]): VaniFatti => ({
  powerBank: parti.some((p) => p.tipo === 'coperchio_batteria'),
  sabbia: parti.some((p) => p.tipo === 'coperchio_zavorra'),
});

type ProgettoGuida = Pick<Progetto, 'lampada' | 'lampadina' | 'paralume'>;

/**
 * Lampada con il power bank. La spina non passa dal centro della lampada: è la striscia a salire dal
 * vano, un capo alla volta (geometry/passaggioStriscia.ts).
 */
function guidaPowerBank(
  { lampada, paralume }: ProgettoGuida,
  luce: Lampadina | null,
  vani: VaniFatti,
): GuidaAlimentazione {
  const { alimentazione, tipo } = lampada;
  if (alimentazione.tipo !== 'power_bank' || tipo === 'sospensione')
    return { sezioni: [], precauzioni: [] };
  const c = t.comprare;
  const p = t.passiPowerBank;
  const l = testi.passoLampadina.alimentazione;
  const adatte = luce && alimentazioniLampadina(luce);
  const adatta = adatte?.includes('power_bank') ? luce : null;
  const kit = adatta?.base === 'MODULO_LED';

  const nomeLuce = adatta && `${adatta.brand} ${adatta.model}`;
  const modello = modelloPowerBank(alimentazione);
  const { l: lungo, w, h } = alimentazione.misureMm;
  const misure = { l: mm(lungo), w: mm(w), h: mm(h) };
  const vite = misureVano(lampada, misureSupporto(lampada))?.vite ?? 0;
  const comprare: RigaGuida[] = [
    riga(
      !nomeLuce
        ? c.luceDaScegliere
        : adatta.code
          ? formatta(c.luce, { nome: nomeLuce, codice: adatta.code })
          : formatta(c.luceSenzaCodice, { nome: nomeLuce }),
    ),
    modello
      ? {
          ...riga(formatta(c.powerBank, { nome: `${modello.brand} ${modello.model}`, ...misure })),
          sourceIds: modello.sourceIds,
        }
      : riga(formatta(c.powerBankProprio, misure)),
    ...(vani.powerBank ? [riga(formatta(c.vite, { d: mm(vite) }))] : []),
    riga(c.colla),
  ];

  // Dal fianco al centro, poi su: base ed eventuale stelo. Arrotondato ai 5 cm sopra.
  const larghezzaMm = tipo === 'terra' ? paralume.diametroMm : lampada.base.diametroMm;
  const cavoMm =
    larghezzaMm / 2 +
    altezzaEffettivaMm(lampada) +
    (tipo === 'piantana' ? lampada.piantana.altezzaSteloMm : 0);
  const montaggio = numerate([
    p.prova,
    ...(kit ? [] : [formatta(p.cavo, { cm: Math.ceil(cavoMm / 50) * 5 })]),
    ...(tipo === 'piantana' ? [t.passi.stelo] : []),
    ...(vani.sabbia ? [t.passi.sabbia] : []),
    p.fissa[tipo],
    ...(kit ? [p.kit] : [p.sali, p.incolla]),
    ...(vani.powerBank ? [p.powerBank, p.avanzo, p.coperchio, p.ricarica] : []),
  ]);

  const attenzioni: string[] = [];
  if (!vani.powerBank) attenzioni.push(t.vanoAssente);
  if (luce && !adatta) attenzioni.push(adatte?.includes('filo') ? l.rete : l.haBatteria);
  if (adatta?.base === 'LED_STRIP' && adatta.sizeMm) {
    const { colonna, passa, foroMm, servonoMm } = passaggioStriscia(
      lampada,
      paralume,
      adatta.sizeMm,
    );
    const servono = formattaNumero(servonoMm, 1);
    if (!colonna) attenzioni.push(l.passaggio.attacco);
    else if (!passa)
      attenzioni.push(
        foroMm > 0
          ? formatta(l.passaggio.stretto, { foro: formattaNumero(foroMm, 1), servono })
          : formatta(l.passaggio.chiuso, { servono }),
      );
  }

  const accensione = adatta ? righeAccensione(adatta, lampada) : [];
  const { integro, gonfio, primaProva } = t.precauzioni;
  return {
    sezioni: [
      { titolo: t.sezioneComprare, righe: comprare },
      { titolo: t.sezioneMontaggio.power_bank, righe: [...attenzioni.map(riga), ...montaggio] },
      ...(accensione.length > 0 ? [{ titolo: t.sezioneAccensione, righe: accensione }] : []),
    ],
    precauzioni: [integro, gonfio, primaProva].map(riga),
  };
}

/**
 * Vuota per la sospensione e, senza power bank, per le strisce e i kit LED, che hanno le loro
 * istruzioni.
 */
export function guidaAlimentazione(
  progetto: ProgettoGuida,
  vani: VaniFatti,
  lampadina: Lampadina | null = lampadinaScelta(progetto.lampadina),
): GuidaAlimentazione {
  const { lampada, paralume } = progetto;
  const { tipo } = lampada;
  const alimentazione = alimentazioneInUso(lampada);
  if (alimentazione === 'power_bank') return guidaPowerBank(progetto, lampadina, vani);
  const senzaPortalampada = [lampadina?.base, paralume.attacco.tipo].some(
    (a) => a === 'LED_STRIP' || a === 'MODULO_LED',
  );
  if (tipo === 'sospensione' || senzaPortalampada) return { sezioni: [], precauzioni: [] };

  const aBatteria = alimentazione === 'lampadina_ricaricabile';
  const p = t.passi;
  const passi = [
    ...(tipo === 'piantana' ? [p.stelo] : []),
    ...(vani.sabbia ? [p.sabbia] : []),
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
  const montaggio = numerate(passi);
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
