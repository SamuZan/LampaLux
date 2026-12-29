import { LOCALE } from '../i18n/lingua.ts';
import {
  ALIMENTAZIONI_MODULO,
  ATTACCHI,
  COMANDI_USB,
  CONTROLLI,
  CONTROLLI_CON_INTERVALLO,
  DRIVER_MODULO,
  FISSAGGI_MODULO,
  lampadinaUtenteSchema,
  RICARICHE,
  TECNOLOGIE,
  type LampadinaUtente,
} from '../data/schemaLampadina.ts';
import { riassunto, type Fotometria } from '../import/fotometria.ts';
import { leggiNumero } from '../ui/numeri.ts';

/**
 * Form della lampadina personalizzata (step 3): la bozza tiene i campi come li scrive l'utente
 * (testo, con la virgola), `creaLampadina` la valida con lo schema delle lampadine.
 */

export interface Bozza {
  brand: string;
  model: string;
  code: string;
  base: (typeof ATTACCHI)[number];
  technology: (typeof TECNOLOGIE)[number];
  control: (typeof CONTROLLI)[number];
  smart: boolean;
  watt: string;
  lumen: string;
  cctK: string;
  cctMin: string;
  cctMax: string;
  cri: string;
  beamAngleDeg: string;
  diametro: string;
  altezza: string;
  lengthM: string;
  /** Kit LED piatto (`base: 'MODULO_LED'`): disco, fissaggio, driver, alimentazione, CE. */
  discoD: string;
  discoSpessore: string;
  fissaggio: (typeof FISSAGGI_MODULO)[number];
  viteFori: string;
  viteInterasse: string;
  viteDiametro: string;
  magnetiNumero: string;
  magnetiDiametro: string;
  /** Piastrina d'acciaio nel kit: «si», «no» o «» (non lo so). */
  piastrina: '' | 'si' | 'no';
  driver: (typeof DRIVER_MODULO)[number];
  driverL: string;
  driverW: string;
  driverH: string;
  cavo: string;
  alimentazione: (typeof ALIMENTAZIONI_MODULO)[number];
  volt: string;
  /** Il kit porta la marcatura CE (lo dice l'utente: non è verificato). */
  ce: boolean;
  /** Striscia alimentata dalla USB a 5 V (compito 14.4b). */
  usb: boolean;
  corrente: string;
  comando: '' | (typeof COMANDI_USB)[number];
  /** Batteria interna (compito 14.4a): i campi vuoti restano «non dichiarato». */
  ricaricabile: boolean;
  autonomia: string;
  lumenABatteria: string;
  ricarica: '' | (typeof RICARICHE)[number];
  telecomando: '' | 'si' | 'no';
  massa: string;
  fotometria: LampadinaUtente['fotometria'];
}

export type CampoBozza = Exclude<keyof Bozza, 'fotometria'>;

export function bozzaVuota(): Bozza {
  return {
    brand: '',
    model: '',
    code: '',
    base: 'E27',
    technology: 'led',
    control: 'dimmable',
    smart: false,
    watt: '',
    lumen: '',
    cctK: '',
    cctMin: '',
    cctMax: '',
    cri: '',
    beamAngleDeg: '',
    diametro: '',
    altezza: '',
    lengthM: '',
    discoD: '',
    discoSpessore: '',
    fissaggio: 'magneti',
    viteFori: '',
    viteInterasse: '',
    viteDiametro: '',
    magnetiNumero: '',
    magnetiDiametro: '',
    piastrina: '',
    driver: 'integrato',
    driverL: '',
    driverW: '',
    driverH: '',
    cavo: '',
    alimentazione: 'rete_230V',
    volt: '',
    ce: false,
    usb: false,
    corrente: '',
    comando: '',
    ricaricabile: false,
    autonomia: '',
    lumenABatteria: '',
    ricarica: '',
    telecomando: '',
    massa: '',
    fotometria: null,
  };
}

/** La temperatura di colore si chiede come intervallo per questi controlli, altrimenti fissa. */
export const chiedeIntervalloCct = (control: Bozza['control']) =>
  CONTROLLI_CON_INTERVALLO.includes(control);

/** Solo una lampadina con l'attacco può avere la batteria dentro. */
export const puoEssereRicaricabile = (base: Bozza['base']) =>
  base !== 'LED_STRIP' && base !== 'MODULO_LED';

/** Campo della bozza a cui va attribuito un errore dello schema. */
const CAMPO_DA_PERCORSO: Record<string, CampoBozza> = {
  cctRangeK: 'cctMin',
  sizeMm: 'diametro',
  'sizeMm.d': 'diametro',
  'sizeMm.h': 'altezza',
  'modulo.discoMm.d': 'discoD',
  'modulo.discoMm.spessore': 'discoSpessore',
  'modulo.fissaggio.fori': 'viteFori',
  'modulo.fissaggio.interasseMm': 'viteInterasse',
  'modulo.fissaggio.diametroForoMm': 'viteDiametro',
  'modulo.fissaggio.numero': 'magnetiNumero',
  'modulo.fissaggio.diametroMm': 'magnetiDiametro',
  'modulo.driver.dimensioniMm.l': 'driverL',
  'modulo.driver.dimensioniMm.w': 'driverW',
  'modulo.driver.dimensioniMm.h': 'driverH',
  'modulo.driver.cavoMm': 'cavo',
  'modulo.alimentazione.volt': 'volt',
  'alimentazione.correnteMa': 'corrente',
  'ricaricabile.autonomiaH': 'autonomia',
  'ricaricabile.lumenABatteria': 'lumenABatteria',
  'ricaricabile.massaG': 'massa',
};

/** Campo della bozza a cui va un errore dello schema, anche dentro `modulo`. */
function campoDaPercorso(percorso: (string | number | symbol)[]): CampoBozza {
  const testo = percorso.map(String).join('.');
  return CAMPO_DA_PERCORSO[testo] ?? (String(percorso[0]) as CampoBozza);
}

export type EsitoBozza =
  { ok: true; lampadina: LampadinaUtente } | { ok: false; errori: CampoBozza[] };

/**
 * Valida la bozza. I campi numerici facoltativi vuoti diventano null; un testo che non è un numero
 * è sempre un errore. `id` e `oggi` arrivano da fuori, così la funzione resta pura.
 */
export function creaLampadina(b: Bozza, id: string, oggi: string): EsitoBozza {
  const errori = new Set<CampoBozza>();
  const numero = (campo: CampoBozza, obbligatorio: boolean): number | null => {
    const testo = String(b[campo]).trim();
    if (testo === '') {
      if (obbligatorio) errori.add(campo);
      return null;
    }
    const valore = leggiNumero(testo);
    if (valore === null) errori.add(campo);
    return valore;
  };

  const intervallo = chiedeIntervalloCct(b.control);
  const cctMin = intervallo ? numero('cctMin', true) : null;
  const cctMax = intervallo ? numero('cctMax', true) : null;
  const striscia = b.base === 'LED_STRIP';
  const modulo = b.base === 'MODULO_LED' ? moduloDaBozza(b, numero) : null;
  const diametro = numero('diametro', false);
  const altezza = numero('altezza', false);
  if (diametro === null && altezza !== null) errori.add('diametro');
  const ricaricabile =
    b.ricaricabile && puoEssereRicaricabile(b.base) ? ricaricabileDaBozza(b, numero) : null;

  const candidata = {
    id,
    brand: b.brand,
    model: b.model,
    code: b.code.trim() || null,
    base: b.base,
    technology: b.technology,
    watt: numero('watt', true),
    lumen: numero('lumen', true),
    control: b.control,
    smart: b.smart,
    // Le RGB pure possono non avere un bianco; le altre senza intervallo hanno una CCT fissa.
    cctK: intervallo ? null : numero('cctK', b.control === 'fixed' || b.control === 'dimmable'),
    cctRangeK: cctMin !== null && cctMax !== null ? [cctMin, cctMax] : null,
    cri: numero('cri', false),
    beamAngleDeg: numero('beamAngleDeg', false),
    sizeMm: diametro === null ? null : { d: diametro, h: altezza },
    lengthM: striscia ? numero('lengthM', true) : null,
    // Kit LED e lampadine solo a batteria lo dicono già nei loro campi.
    alimentazione:
      modulo || ricaricabile?.ricarica === 'usb'
        ? null
        : striscia && b.usb
          ? {
              tipo: 'usb_5V' as const,
              correnteMa: numero('corrente', false),
              comando: b.comando === '' ? null : b.comando,
            }
          : { tipo: 'rete_230V' as const },
    modulo,
    ricaricabile,
    maxTempC: null,
    checkedOn: oggi,
    origine: 'misura_utente' as const,
    fotometria: b.fotometria,
  };

  const esito = lampadinaUtenteSchema.safeParse(candidata);
  if (!esito.success) {
    for (const problema of esito.error.issues) errori.add(campoDaPercorso(problema.path));
  }
  if (errori.size > 0 || !esito.success) return { ok: false, errori: [...errori] };
  return { ok: true, lampadina: esito.data };
}

type LeggiNumero = (campo: CampoBozza, obbligatorio: boolean) => number | null;

/** Batteria interna: tutto facoltativo, vuoto = la scheda non lo dice. */
const ricaricabileDaBozza = (b: Bozza, numero: LeggiNumero) => ({
  autonomiaH: numero('autonomia', false),
  lumenABatteria: numero('lumenABatteria', false),
  ricarica: b.ricarica === '' ? null : b.ricarica,
  telecomando: b.telecomando === '' ? null : b.telecomando === 'si',
  massaG: numero('massa', false),
  sourceIds: [],
});

/**
 * Campi del kit LED dalla bozza. Diametro e spessore del disco sono obbligatori (servono
 * all'inserto); le misure di fissaggio e la lunghezza del cavo si possono lasciare vuote, le
 * dimensioni del driver esterno e i volt della bassa tensione no.
 */
function moduloDaBozza(b: Bozza, numero: LeggiNumero) {
  const fissaggio =
    b.fissaggio === 'viti'
      ? {
          tipo: 'viti' as const,
          fori: numero('viteFori', false),
          interasseMm: numero('viteInterasse', false),
          diametroForoMm: numero('viteDiametro', false),
        }
      : b.fissaggio === 'magneti'
        ? {
            tipo: 'magneti' as const,
            numero: numero('magnetiNumero', false),
            diametroMm: numero('magnetiDiametro', false),
            piastrinaFornita: b.piastrina === '' ? null : b.piastrina === 'si',
          }
        : { tipo: b.fissaggio };
  const driver =
    b.driver === 'esterno'
      ? {
          tipo: 'esterno' as const,
          dimensioniMm: {
            l: numero('driverL', true),
            w: numero('driverW', true),
            h: numero('driverH', true),
          },
          cavoMm: numero('cavo', false),
        }
      : { tipo: 'integrato' as const };
  const alimentazione =
    b.alimentazione === 'bassa_tensione'
      ? { tipo: 'bassa_tensione' as const, volt: numero('volt', true) }
      : { tipo: 'rete_230V' as const };
  return {
    discoMm: { d: numero('discoD', true), spessore: numero('discoSpessore', true) },
    fissaggio,
    driver,
    alimentazione,
    latoEmissione: 'opposta_al_fissaggio' as const,
    ce: { dichiarata: b.ce, sourceIds: [] },
  };
}

// Senza zeri finali e senza migliaia: il campo lo rilegge leggiNumero (virgola o punto).
const testoNumero = (valore: number, decimali = 0) =>
  new Intl.NumberFormat(LOCALE, { maximumFractionDigits: decimali, useGrouping: false }).format(
    valore,
  );

/**
 * Bozza con la distribuzione della luce letta da un file: lumen calcolati dalla distribuzione,
 * potenza e angolo del fascio se il file li dà, nomi solo se l'utente non li ha già scritti.
 */
export function bozzaConFotometria(b: Bozza, nomeFile: string, f: Fotometria): Bozza {
  const r = riassunto(f);
  return {
    ...b,
    brand: b.brand || f.produttore || '',
    model: b.model || f.apparecchio || f.lampada || '',
    lumen: testoNumero(r.flussoLm),
    watt: f.potenzaW === null ? b.watt : testoNumero(f.potenzaW, 1),
    beamAngleDeg: r.angoloFascioDeg === null ? b.beamAngleDeg : testoNumero(r.angoloFascioDeg),
    fotometria: { nomeFile, dati: f },
  };
}

/** Id nuovo per una lampadina dell'utente: non può coincidere con quelli del database. */
export const nuovoIdLampadina = () => `utente-${crypto.randomUUID().slice(0, 8)}`;
