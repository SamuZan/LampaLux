import { CONVEZIONE_NATURALE_W_M2K, MARGINE_TG_K, TEMPERATURA_AMBIENTE_C } from './constants.ts';

/**
 * Controllo termico: temperatura stimata della parete del paralume più vicina alla lampadina,
 * confrontata con la Tg del materiale. Spiegazione e limiti: docs/fisica.md, «Controllo termico».
 *
 * Modello volutamente prudente (sovrastima la temperatura):
 * - tutta la potenza elettrica diventa calore (anche la luce, che la parete in parte assorbe) ed
 *   esce dal centro della lampadina in modo uguale in tutte le direzioni: alla distanza r arriva
 *   un flusso q = P / (4π r²);
 * - la parete assorbe tutto il flusso e lo cede all'aria della stanza per convezione naturale.
 *   Senza aerazione l'aria dentro il paralume non si rinnova: a regime il calore esce solo dalla
 *   faccia esterna, q = h (T − T_amb), quindi T = T_amb + q / h. Con l'aerazione l'aria della
 *   stanza passa anche dentro e raffredda entrambe le facce: T = T_amb + q / (2h);
 * - l'irraggiamento della parete, che porterebbe via altro calore, è ignorato.
 */

export type TecnologiaLampadina = 'led' | 'led_filament' | 'halogen' | 'incandescent';

export interface IngressoTermico {
  /** Potenza elettrica dichiarata (W). */
  potenzaW: number;
  tecnologia: TecnologiaLampadina;
  /** Distanza dal centro della lampadina alla parete (mm). */
  distanzaMm: number;
  aerazione: boolean;
  /** Tg del materiale (°C); null se non si conosce. */
  tgC: number | null;
  /** Temperatura massima dichiarata dal produttore della lampadina (°C), se c'è. */
  maxTempLampadinaC: number | null;
  /**
   * Kit LED piatto appoggiato all'inserto stampato (compito 9.1c): temperatura del disco a contatto
   * (dichiarata, o stimata con `temperaturaModuloStimata`) e driver esterno nel vano chiuso
   * dell'inserto. Assente o null per le lampadine.
   */
  modulo?: IngressoModulo | null;
  /**
   * Diffusore (compito 9.2b): la sua parete è più vicina alla lampadina di quella del paralume e si
   * confronta con la Tg del suo filamento. Assente o null senza diffusore.
   */
  diffusore?: IngressoDiffusore | null;
}

export interface IngressoDiffusore {
  /** Distanza dal centro della sorgente alla parete del diffusore (mm). */
  distanzaMm: number;
  /** Tg del filamento del diffusore (°C); null se non si conosce. */
  tgC: number | null;
  /**
   * L'aria della stanza passa anche dentro il diffusore: c'è l'aerazione dell'attacco e il
   * diffusore è aperto in cima (con disco o cupola l'aria calda resta chiusa dentro).
   */
  aerazione: boolean;
  /**
   * Kit LED piatto: misure del disco (mm), perché da vicino non è un punto e `distanzaMm` parte
   * dalla sua faccia. Assente o null per le lampadine (`distanzaMm` parte dal centro).
   */
  disco?: MisureDisco | null;
}

/** Disco di un kit LED piatto (mm). */
export interface MisureDisco {
  d: number;
  spessore: number;
}

export interface IngressoModulo {
  temperaturaC: number;
  /** true se la temperatura è una stima di Lampalux, non un dato della scheda. */
  stimata: boolean;
  driverInVano: boolean;
}

export type LivelloTermico = 'ok' | 'attenzione' | 'problema' | 'sconosciuto';

export type MotivoTermico =
  | 'parete_sopra_tg'
  | 'parete_vicina_tg'
  | 'tecnologia_calda'
  | 'lampadina_sopra_tg'
  | 'tg_sconosciuta'
  | 'modulo_sopra_tg'
  | 'modulo_vicino_tg'
  | 'driver_vano_chiuso'
  | 'diffusore_sopra_tg'
  | 'diffusore_vicino_tg'
  | 'tg_diffusore_sconosciuta';

export interface EsitoTermico {
  temperaturaPareteC: number;
  /** Temperatura stimata della parete del diffusore (°C); null senza diffusore. */
  temperaturaDiffusoreC: number | null;
  /** Flusso di calore che arriva sulla parete (W/m²). */
  flussoWm2: number;
  livello: LivelloTermico;
  motivi: MotivoTermico[];
}

/** Temperatura della parete a distanza r (mm) da una sorgente di potenza P (W), modello sopra. */
export function temperaturaParete(potenzaW: number, distanzaMm: number, aerazione: boolean) {
  if (!(distanzaMm > 0)) throw new RangeError('Distanza non positiva');
  const r = distanzaMm / 1000;
  const flussoWm2 = Math.max(0, potenzaW) / (4 * Math.PI * r * r);
  return { flussoWm2, temperaturaC: temperaturaDaFlusso(flussoWm2, aerazione) };
}

/** Temperatura (°C) di una parete che assorbe `flussoWm2` e lo cede all'aria, modello sopra. */
function temperaturaDaFlusso(flussoWm2: number, aerazione: boolean): number {
  const h = CONVEZIONE_NATURALE_W_M2K[aerazione ? 'aerato' : 'chiuso'];
  const facce = aerazione ? 2 : 1;
  return TEMPERATURA_AMBIENTE_C + flussoWm2 / (facce * h);
}

/** Flusso di calore (W/m²) che esce dal disco: tutta la potenza da faccia e bordo, non dal retro. */
function flussoDisco(potenzaW: number, disco: MisureDisco): number {
  const d = disco.d / 1000;
  const area = (Math.PI * d * d) / 4 + Math.PI * d * (disco.spessore / 1000);
  if (!(area > 0)) throw new RangeError('Disco senza superficie');
  return Math.max(0, potenzaW) / area;
}

/**
 * Temperatura (°C) di una parete a distanza z (mm) dalla faccia di un kit LED piatto. La faccia
 * emette in modo lambertiano il flusso M di `temperaturaModuloStimata`; il punto più caldo della
 * parete è sull'asse, dove arriva q = M · a² / (a² + z²) (a = raggio del disco). A contatto q = M,
 * quindi a pari aerazione la parete non supera mai la temperatura stimata del disco; una sorgente
 * puntiforme (`temperaturaParete`) invece da vicino diverge.
 * sourceId: lampalux-stima-termica
 */
export function temperaturaPareteDavantiAlDisco(
  potenzaW: number,
  disco: MisureDisco,
  distanzaMm: number,
  aerazione: boolean,
): number {
  if (!(distanzaMm > 0)) throw new RangeError('Distanza non positiva');
  const a = disco.d / 2;
  const vista = (a * a) / (a * a + distanzaMm * distanzaMm);
  return temperaturaDaFlusso(flussoDisco(potenzaW, disco) * vista, aerazione);
}

/**
 * Temperatura stimata del disco di un kit LED piatto (°C) quando la scheda non dichiara `maxTempC`.
 * Stessa impostazione prudente della parete: tutta la potenza P diventa calore e il disco lo cede
 * all'aria per convezione naturale, T = T_amb + P / (h · A), con A = faccia che emette + bordo
 * (π d² / 4 + π d · spessore). Il retro appoggiato all'inserto non disperde (la plastica isola) e
 * l'irraggiamento è ignorato: la stima resta alta. Con l'aerazione h = 10, senza h = 5 W/(m²·K).
 * sourceId: lampalux-stima-termica
 */
export function temperaturaModuloStimata(
  potenzaW: number,
  disco: MisureDisco,
  aerazione: boolean,
): number {
  const h = CONVEZIONE_NATURALE_W_M2K[aerazione ? 'aerato' : 'chiuso'];
  return TEMPERATURA_AMBIENTE_C + flussoDisco(potenzaW, disco) / h;
}

const GRAVITA: Record<LivelloTermico, number> = {
  ok: 0,
  sconosciuto: 1,
  attenzione: 2,
  problema: 3,
};

/**
 * Livello del rischio:
 * - problema: parete stimata alla Tg o sopra;
 * - attenzione: parete entro MARGINE_TG_K dalla Tg; lampadina alogena o a incandescenza (superfici
 *   molto calde, SPECIFICA); temperatura dichiarata della lampadina sopra la Tg (non deve mai
 *   toccare il paralume);
 * - sconosciuto: Tg non nota, il confronto non si può fare.
 * Kit LED piatto: il disco tocca l'inserto, quindi la sua temperatura si confronta con la Tg come
 * quella della parete (problema sopra la Tg, attenzione entro il margine); il driver in un vano
 * chiuso è sempre un'attenzione, perché il vano gli toglie l'aria e la scheda del driver dice
 * quanto caldo regge.
 * Diffusore: la sua parete (più vicina alla lampadina) si confronta con la Tg del suo filamento
 * come quella del paralume (problema, attenzione, sconosciuto se la Tg non è nota).
 */
export function controlloTermico(i: IngressoTermico): EsitoTermico {
  const { flussoWm2, temperaturaC } = temperaturaParete(i.potenzaW, i.distanzaMm, i.aerazione);
  const motivi: MotivoTermico[] = [];
  let livello: LivelloTermico = 'ok';
  const alza = (l: LivelloTermico, m: MotivoTermico) => {
    motivi.push(m);
    if (GRAVITA[l] > GRAVITA[livello]) livello = l;
  };

  if (i.tgC === null) alza('sconosciuto', 'tg_sconosciuta');
  else if (temperaturaC >= i.tgC) alza('problema', 'parete_sopra_tg');
  else if (temperaturaC >= i.tgC - MARGINE_TG_K) alza('attenzione', 'parete_vicina_tg');

  if (i.tecnologia === 'halogen' || i.tecnologia === 'incandescent')
    alza('attenzione', 'tecnologia_calda');
  const m = i.modulo ?? null;
  if (m && i.tgC !== null) {
    if (m.temperaturaC >= i.tgC) alza('problema', 'modulo_sopra_tg');
    else if (m.temperaturaC >= i.tgC - MARGINE_TG_K) alza('attenzione', 'modulo_vicino_tg');
  } else if (i.tgC !== null && i.maxTempLampadinaC !== null && i.maxTempLampadinaC >= i.tgC) {
    alza('attenzione', 'lampadina_sopra_tg');
  }
  if (m?.driverInVano) alza('attenzione', 'driver_vano_chiuso');

  // Diffusore: modello della parete (o del disco, per un kit piatto), con la sua aerazione.
  const d = i.diffusore ?? null;
  let temperaturaDiffusoreC: number | null = null;
  if (d) {
    temperaturaDiffusoreC = d.disco
      ? temperaturaPareteDavantiAlDisco(i.potenzaW, d.disco, d.distanzaMm, d.aerazione)
      : temperaturaParete(i.potenzaW, d.distanzaMm, d.aerazione).temperaturaC;
    if (d.tgC === null) alza('sconosciuto', 'tg_diffusore_sconosciuta');
    else if (temperaturaDiffusoreC >= d.tgC) alza('problema', 'diffusore_sopra_tg');
    else if (temperaturaDiffusoreC >= d.tgC - MARGINE_TG_K)
      alza('attenzione', 'diffusore_vicino_tg');
  }

  return { temperaturaPareteC: temperaturaC, temperaturaDiffusoreC, flussoWm2, livello, motivi };
}
