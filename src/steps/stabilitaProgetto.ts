import { FILAMENTI, type Filamento } from '../data/filamenti.ts';
import { voceMassa } from '../data/masseComponenti.ts';
import {
  angoloCriticoGradi,
  diametroBaseMinimo,
  livelloStabilita,
  sabbiaNecessaria,
  sommaMasse,
  type LivelloStabilita,
  type Massa,
  type Punto3,
} from '../geometry/stabilita.ts';
import { conCavo } from '../geometry/supporto/regoleBase.ts';
import type { TipoParte } from '../geometry/tipi.ts';
import { spostamentoLampadinaMm } from '../geometry/attacco.ts';
import { lampadinaScelta } from '../render/luceLampadina.ts';
import type { DatiParalume, DatiSupporto } from '../store/esitoGeometria.ts';
import type { Progetto } from '../store/schema.ts';
import { quoteParete, trovaMateriale } from './risultatiProgetto.ts';
import { MISURE_LAMPADA } from './misure.ts';

/**
 * Controllo di stabilità dello step 1 (compito 7.0c): unisce progetto, geometria dell'anteprima e
 * masse con fonte e chiama le funzioni pure di src/geometry/stabilita.ts. Solo calcoli: i testi
 * sono in it.json → passoTipo.stabilita.
 *
 * Masse: paralume = area × spessore × densità della sua zona (fori esclusi), scalato sul volume
 * del solido; base e zoccolo = volume × densità × riempimento; stelo, adattatore e coperchio
 * pieni; lampadina dove la tiene il portalampada (come nell'anteprima), portalampada sulla
 * crociera, cavo (se c'è) dal portalampada al pavimento lungo l'asse; power bank nel suo vano, anche
 * fuori centro. La cavità della zavorra si considera
 * piena di sabbia.
 */

export type MotivoSenzaStabilita = 'materiale' | 'densita' | 'geometria';

export type RisultatoStabilita =
  | { stato: 'non_serve' }
  | { stato: 'mancano_dati'; motivo: MotivoSenzaStabilita }
  | {
      stato: 'calcolato';
      massaTotaleG: number;
      /** Base o zoccolo pieni al 100% (g): per ricavare il riempimento dai grammi dello slicer. */
      basePienaG: number;
      baricentroMm: Punto3;
      angoloGradi: number;
      livello: LivelloStabilita;
      /** Con la cavità della zavorra: quanta sabbia ci sta e quanta ne serve (null = non basta). */
      sabbia: { capacitaG: number; necessariaG: number | null } | null;
      /**
       * Misura massima minima della base (diametro o lato), solo quando la lampada non è stabile e la
       * base si allarga con `diametroMm` (non se segue il paralume): null se nemmeno il massimo dello slider basta.
       */
      diametroMinimoMm: number | null | undefined;
    };

/** Parti che si stampano con il riempimento scelto (le altre sono sottili e si contano piene). */
const CON_RIEMPIMENTO: readonly TipoParte[] = ['base', 'zoccolo'];
/** Parti che si allargano con il diametro della base. */
const DELLA_BASE: readonly TipoParte[] = ['base', 'zoccolo', 'coperchio_zavorra'];

/** Massa e baricentro del paralume dalla parete fisica, nella lampada montata. */
function masseParalume(
  materiale: Progetto['materiale'],
  vaseMode: boolean,
  dati: DatiParalume,
  quotaMm: number,
  densitaPrincipale: number,
  database: readonly Filamento[],
): Massa | MotivoSenzaStabilita {
  const parete = dati.pareteFisica;
  if (!parete) return 'geometria';
  const densita = [densitaPrincipale];
  for (const zona of materiale.zone) {
    const d = trovaMateriale(zona.filamentId, materiale, database)?.base?.densityGcm3 ?? null;
    if (d === null) return 'densita';
    densita.push(d);
  }
  const { zMin, zMax } = quoteParete(parete);
  const altezza = zMax - zMin;
  const p = parete.posizioni;
  const masse: Massa[] = [];
  let volume = 0;
  for (let t = 0; t < parete.aperti.length; t++) {
    if (parete.aperti[t] === 1) continue;
    const k = t * 9;
    const v = (i: number) => p[k + i] ?? 0;
    const ux = v(3) - v(0),
      uy = v(4) - v(1),
      uz = v(5) - v(2);
    const wx = v(6) - v(0),
      wy = v(7) - v(1),
      wz = v(8) - v(2);
    const area = Math.hypot(uy * wz - uz * wy, uz * wx - ux * wz, ux * wy - uy * wx) / 2;
    const mm3 = area * (parete.spessoriMm[t] ?? 0);
    const z = (v(2) + v(5) + v(8)) / 3;
    const zRel = altezza > 0 ? (z - zMin) / altezza : 0;
    const zona = materiale.zone.findIndex((x) => zRel >= x.da && zRel < x.a);
    volume += mm3;
    masse.push({
      grammi: (mm3 * (densita[zona + 1] ?? densitaPrincipale)) / 1000,
      baricentroMm: [(v(0) + v(3) + v(6)) / 3, (v(1) + v(4) + v(7)) / 3, z + quotaMm],
    });
  }
  const totale = sommaMasse(masse);
  // Parete con spessore: il solido vero (crociera compresa) ha il volume del worker.
  const scala = !vaseMode && volume > 0 ? dati.volumeMm3 / volume : 1;
  return { grammi: totale.grammi * scala, baricentroMm: totale.baricentroMm };
}

/**
 * Peso predefinito della lampadina: quello dichiarato nella sua scheda (`ricaricabile.massaG`) o, se
 * manca, una lampadina comune. `massaLampadinaG` del progetto, pesata dall'utente, vince.
 */
export function massaLampadinaPredefinita(stato: Progetto['lampadina']): {
  grammi: number;
  sourceIds: readonly string[];
  /** Dalla scheda della lampadina scelta. */
  daScheda: boolean;
  /** Ricaricabile senza peso dichiarato: può pesare più del predefinito. */
  ignota: boolean;
} {
  const ricaricabile = lampadinaScelta(stato)?.ricaricabile;
  if (ricaricabile?.massaG)
    return {
      grammi: ricaricabile.massaG,
      sourceIds: ricaricabile.sourceIds,
      daScheda: true,
      ignota: false,
    };
  const { valore, sourceIds } = voceMassa('lampadina');
  return { grammi: valore, sourceIds, daScheda: false, ignota: Boolean(ricaricabile) };
}

export function calcolaStabilita(
  p: Pick<Progetto, 'lampada' | 'lampadina' | 'materiale' | 'paralume'>,
  datiParalume: DatiParalume | null,
  datiSupporto: DatiSupporto | null,
  database: readonly Filamento[] = FILAMENTI,
): RisultatoStabilita {
  const { lampada } = p;
  if (lampada.tipo === 'sospensione') return { stato: 'non_serve' };
  if (p.materiale.filamentId === null) return { stato: 'mancano_dati', motivo: 'materiale' };
  const densita =
    trovaMateriale(p.materiale.filamentId, p.materiale, database)?.base?.densityGcm3 ?? null;
  if (densita === null) return { stato: 'mancano_dati', motivo: 'densita' };
  if (!datiParalume?.pareteFisica || !datiSupporto) {
    return { stato: 'mancano_dati', motivo: 'geometria' };
  }

  const quota = datiSupporto.quotaParalumeMm;
  const paralume = masseParalume(
    p.materiale,
    p.paralume.parete.modalita === 'vase_mode',
    datiParalume,
    quota,
    densita,
    database,
  );
  if (typeof paralume === 'string') return { stato: 'mancano_dati', motivo: paralume };

  const riempimento = lampada.stabilita.riempimentoBasePercento / 100;
  const fisse: Massa[] = [paralume];
  const base: Massa[] = [];
  let basePienaG = 0;
  for (const parte of datiSupporto.parti) {
    const conRiempimento = CON_RIEMPIMENTO.includes(parte.tipo);
    if (conRiempimento)
      basePienaG += (parte.volumeMm3 * densita * parte.quoteMontaggioMm.length) / 1000;
    const fattore = conRiempimento ? riempimento : 1;
    for (const q of parte.quoteMontaggioMm) {
      const [x, y, z] = parte.baricentroMm;
      const massa: Massa = {
        grammi: (parte.volumeMm3 * densita * fattore) / 1000,
        baricentroMm: [x, y, z + q],
      };
      (DELLA_BASE.includes(parte.tipo) ? base : fisse).push(massa);
    }
  }

  const { zMin, zMax } = quoteParete(datiParalume.pareteFisica);
  const zPortalampada = quota + (p.paralume.attacco.posizione === 'alto' ? zMax : zMin);
  const spostaLampadina = spostamentoLampadinaMm(
    p.paralume,
    lampadinaScelta(p.lampadina)?.sizeMm?.h,
  );
  fisse.push(
    {
      grammi: lampada.stabilita.massaLampadinaG ?? massaLampadinaPredefinita(p.lampadina).grammi,
      baricentroMm: [0, 0, quota + (zMin + zMax) / 2 + spostaLampadina],
    },
    {
      grammi: lampada.stabilita.massaPortalampadaG ?? voceMassa('portalampada').valore,
      baricentroMm: [0, 0, zPortalampada],
    },
  );
  if (conCavo(lampada)) {
    fisse.push({
      grammi: (zPortalampada / 1000) * voceMassa('cavo').valore,
      baricentroMm: [0, 0, zPortalampada / 2],
    });
  }

  // Il vano segue il bordo se la base si allarga: qui resta fermo, quindi con un power bank molto fuori
  // centro il diametro minimo proposto può essere un po' scarso.
  const { alimentazione } = lampada;
  if (alimentazione.tipo === 'power_bank' && datiSupporto.powerBank) {
    fisse.push({
      grammi: alimentazione.massaG,
      baricentroMm: datiSupporto.powerBank.baricentroMm,
    });
  }

  let sabbia: { capacitaG: number; necessariaG: number | null } | null = null;
  const masseSabbia: Massa[] = [];
  // La misura costruita può essere più grande di quella scelta: la correggono le linee guida.
  const { zavorra, improntaMm, diametroBaseMm } = datiSupporto;
  if (zavorra) {
    // g/cm³ → g/mm³: un centimetro cubo sono 1000 mm³.
    const capacitaG = (zavorra.volumeMm3 * voceMassa('sabbia').valore) / 1000;
    sabbia = {
      capacitaG,
      necessariaG: sabbiaNecessaria(
        [...fisse, ...base],
        zavorra.baricentroMm,
        improntaMm,
        capacitaG,
      ),
    };
    masseSabbia.push({ grammi: capacitaG, baricentroMm: zavorra.baricentroMm });
  }

  const tutte = sommaMasse([...fisse, ...base, ...masseSabbia]);
  const angoloGradi = angoloCriticoGradi(tutte.baricentroMm, improntaMm);
  const livello = livelloStabilita(angoloGradi);
  const diametroMinimoMm =
    diametroBaseMm !== null && livello !== 'stabile'
      ? diametroBaseMinimo(
          fisse,
          sommaMasse([...base, ...masseSabbia]),
          improntaMm,
          diametroBaseMm,
          MISURE_LAMPADA.diametroBase.max,
        )
      : undefined;

  return {
    stato: 'calcolato',
    massaTotaleG: tutte.grammi,
    basePienaG,
    baricentroMm: tutte.baricentroMm,
    angoloGradi,
    livello,
    sabbia,
    diametroMinimoMm,
  };
}
