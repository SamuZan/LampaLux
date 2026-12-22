import { DIAMETRO_TUBETTO_MM } from '../data/attacchi.ts';
import { eDellUtente, type Lampadina, type LimitiModulo } from '../data/schemaLampadina.ts';
import { parametriAttacco } from '../geometry/attacco.ts';
import { misureInserto, versoLuce, type VersoLuce } from '../geometry/attaccoModulo.ts';
import { risolviParametri } from '../geometry/parametri.ts';
import { formatta } from '../i18n/formatta.ts';
import testi from '../i18n/testi.ts';
import { lampadinaScelta } from '../render/luceLampadina.ts';
import { datiTermici } from '../steps/termicoProgetto.ts';
import { descriviFilamento } from '../steps/zoneColore.ts';
import type { Progetto } from '../store/schema.ts';
import { formattaNumero } from '../ui/numeri.ts';
import type { RigaGuida, SezioneGuida } from './3mf/guida.ts';

/**
 * Kit LED piatto nella guida di stampa (compito 9.1d): kit con il codice, cosa comprare (viti con
 * la misura, piastrina se non è nel kit, tubetto, colla), stampa dell'inserto e montaggio breve.
 * Le misure sono quelle della geometria (`misureInserto`), così coincidono con i file esportati.
 * Va in `istruzioni.txt` (3MF), in `pezzi.txt` (STL) e nella guida dello step 7.
 */

export interface GuidaKitLed {
  /** Sezioni da aggiungere alla guida; vuoto se la lampadina scelta non è un kit LED. */
  sezioni: SezioneGuida[];
  /** Righe da mettere tra le precauzioni (collegamento alla rete). */
  precauzioni: RigaGuida[];
}

const t = testi.esportazioneKit;
const riga = (testo: string, rientro: 0 | 1 = 0): RigaGuida => ({ testo, rientro });
const mm = (v: number) => formattaNumero(v, Number.isInteger(Math.round(v * 10) / 10) ? 0 : 1);

const tl = testi.passoLampadina.scheda.kit.limiti;

/**
 * Frasi dei limiti delle istruzioni che la lampada non rispetta; vuoto se non ce ne sono. `luce` è
 * il verso in cui emette il disco: null se non si conosce (scheda del kit nello step 3).
 */
export function frasiLimitiKit(limiti: LimitiModulo, luce: VersoLuce | null): string[] {
  const frasi: string[] = [];
  if (limiti.nonCoprire) frasi.push(tl.nonCoprire);
  if (limiti.nonSuSuperficiInfiammabili) frasi.push(tl.nonSuSuperficiInfiammabili);
  if (limiti.distanzaMinimaOggettiM !== null) {
    frasi.push(formatta(tl.distanza, { m: formattaNumero(limiti.distanzaMinimaOggettiM, 1) }));
  }
  if (limiti.nonVersoAlto && luce === 'alto') frasi.push(tl.versoAlto);
  return frasi;
}

type ProgettoKit = Pick<Progetto, 'lampadina' | 'materiale' | 'paralume'>;

export function guidaKitLed(
  progetto: ProgettoKit,
  lampadina: Lampadina | null = lampadinaScelta(progetto.lampadina),
): GuidaKitLed {
  const modulo = lampadina?.modulo;
  if (!lampadina || !modulo) return { sezioni: [], precauzioni: [] };

  const nome = {
    marca: lampadina.brand,
    modello: lampadina.model,
    codice: lampadina.code ?? t.codiceNonDichiarato,
  };
  const kit: SezioneGuida = {
    titolo: t.sezioneKit,
    righe: [
      riga(formatta(t.kit, nome)),
      riga(eDellUtente(lampadina) ? t.ceUtente : t.ceProduttore),
    ],
  };
  const comprare: RigaGuida[] = [riga(formatta(t.compraKit, nome))];
  const luce = versoLuce(progetto.paralume.attacco);
  const limiti = frasiLimitiKit(modulo.limiti, luce);
  const precauzioni = [
    riga(t.rete),
    ...(modulo.limiti.nonVersoAlto && luce !== 'alto' ? [riga(tl.soloSoffittoParete)] : []),
    ...(limiti.length > 0 ? [...limiti, tl.conclusione].map((f) => riga(f)) : []),
  ];

  const { attacco } = progetto.paralume;
  const conInserto =
    attacco.tipo === 'MODULO_LED' &&
    attacco.integrato &&
    progetto.paralume.parete.modalita !== 'vase_mode' &&
    !progetto.paralume.modello;
  if (!conInserto) {
    kit.righe.push(riga(t.senzaInserto));
    return { sezioni: [kit, { titolo: t.sezioneComprare, righe: comprare }], precauzioni };
  }

  const valori = risolviParametri(parametriAttacco('MODULO_LED', modulo), attacco.parametri);
  const m = misureInserto(attacco, modulo, valori, DIAMETRO_TUBETTO_MM);
  const f = m.fissaggio;
  const fissaggioKit = modulo.fissaggio;

  if (f.tipo === 'viti') {
    comprare.push(
      riga(
        formatta(t.viti, {
          n: f.numero,
          foro: mm(2 * f.raggioForo),
          piastra: mm(m.spessorePiastra),
        }),
      ),
    );
    if (f.raggioSvasatura > 0) {
      comprare.push(riga(formatta(t.vitiSvasate, { testa: mm(2 * f.raggioSvasatura) }), 1));
    }
  }
  const piastrinaDaComprare =
    fissaggioKit.tipo === 'magneti' && fissaggioKit.piastrinaFornita !== true;
  if (piastrinaDaComprare) {
    comprare.push(
      riga(
        formatta(t.piastrina, {
          d: mm(valori['diametroPiastrinaMm'] ?? 0),
          s: mm(valori['spessorePiastrinaMm'] ?? 0),
        }),
      ),
    );
  }
  if (f.tipo === 'adesivo') comprare.push(riga(t.biadesivo));
  comprare.push(riga(t.tubetto));
  if (m.vano) comprare.push(riga(t.colla));

  const termico = datiTermici(progetto);
  const nomeMateriale =
    progetto.materiale.filamentId !== null
      ? (descriviFilamento(progetto.materiale.filamentId, progetto.materiale)?.nome ?? '')
      : '';
  const caldo =
    termico.ok &&
    termico.esito.motivi.some((x) => x === 'modulo_sopra_tg' || x === 'modulo_vicino_tg');
  const materiale = !termico.ok
    ? t.materialeSconosciuto
    : formatta(caldo ? t.materialeCaldo : t.materialeOk, { nome: nomeMateriale });

  const passi: string[] = [];
  if (fissaggioKit.tipo === 'magneti') passi.push(t.passi.piastrina);
  if (m.vano) passi.push(t.passi.driver);
  passi.push(t.passi[f.tipo]);
  passi.push(formatta(t.passi.inserto, { verso: t.passi.versi[m.luce] }));
  passi.push(t.passi.cavo);

  return {
    sezioni: [
      kit,
      { titolo: t.sezioneComprare, righe: comprare },
      { titolo: t.sezioneStampa, righe: [riga(materiale), riga(t.impostazioni)] },
      {
        titolo: t.sezioneMontaggio,
        righe: passi.map((p, i) => riga(`${i + 1}. ${p}`)),
      },
    ],
    precauzioni,
  };
}
