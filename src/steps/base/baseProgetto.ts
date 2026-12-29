import { SBALZO_MASSIMO_GRADI } from '../../data/stampante.ts';
import { risolviParametri } from '../../geometry/parametri.ts';
import { RAGGIO_MINIMO } from '../../geometry/profili/spline.ts';
import { SEZIONI } from '../../geometry/sezioni/index.ts';
import {
  altezzaEffettivaMm,
  baseConDiametro,
  contornoPianta,
  controllaBase,
  quoteFianco,
  raggioFianco,
  versiPossibili,
  versoDiStampa,
  type ContestoBase,
  type InternoBase,
} from '../../geometry/supporto/regoleBase.ts';
import { SPEGNIMENTO_GRADI } from '../../geometry/texture/fianco.ts';
import { modelloDi, type ModelloBase } from '../../store/basiPronte.ts';
import {
  basePersonalizzataPredefinita,
  type BasePersonalizzata,
  type Progetto,
} from '../../store/schema.ts';
import { MISURE_LAMPADA } from '../misure.ts';

/**
 * Calcoli dell'editor della base (compito 14.3), senza React. Le linee guida restano in
 * src/geometry/supporto/regoleBase.ts: qui si applicano i modelli e si preparano le note.
 */

type Lampada = Progetto['lampada'];

const daCorreggere = (lampada: Lampada, contesto: ContestoBase) =>
  controllaBase(lampada, contesto).filter((r) => r.esito === 'corretta');

/**
 * Porta larghezza e altezza a quelle che servono (paralume più largo, incastri più grandi), senza
 * toccare il disegno. Oltre il massimo dello slider ci pensano le linee guida.
 */
export function adattaMisure(lampada: Lampada, contesto: ContestoBase): Lampada {
  const { max, passo } = MISURE_LAMPADA.diametroBase;
  let adatta: Lampada = {
    ...lampada,
    base: { ...lampada.base, altezzaMm: altezzaEffettivaMm(lampada) },
  };
  const conDiametro = (mm: number) => {
    const diametroMm = Math.min(max, Math.ceil(mm / passo) * passo);
    adatta = { ...adatta, base: { ...adatta.base, diametroMm } };
  };
  while (baseConDiametro(adatta) && adatta.base.diametroMm < max) {
    const stretta = daCorreggere(adatta, contesto).find(
      (r) => r.id === 'piano' || r.id === 'pareti',
    );
    if (!stretta) break;
    const { diametroMm } = adatta.base;
    const { valore, limite } = stretta;
    // La cima si allarga in proporzione alla base: ci si arriva in un passo.
    const inProporzione =
      stretta.id === 'piano' && typeof valore === 'number' && typeof limite === 'number'
        ? (diametroMm * limite) / valore
        : 0;
    conDiametro(Math.max(diametroMm + passo, inProporzione - 1e-6));
  }
  return adatta;
}

/**
 * Lampada con un modello pronto, nelle misure adatte al suo tipo. L'uscita del cavo resta quella
 * scelta. La sabbia si toglie se con il disegno del modello non ci sta (una cupola non si stampa
 * capovolta, e con la sabbia si può solo così).
 */
export function conModello(
  lampada: Lampada,
  { personalizzata, misure }: ModelloBase,
  contesto: ContestoBase,
): Lampada {
  if (lampada.tipo === 'sospensione') return lampada;
  const { uscitaCavoDeg } = lampada.base.personalizzata;
  const nuova = adattaMisure(
    {
      ...lampada,
      base: {
        ...lampada.base,
        ...misure[lampada.tipo],
        modo: 'personalizzata',
        personalizzata: { ...structuredClone(personalizzata), uscitaCavoDeg },
      },
    },
    contesto,
  );
  return nuova.base.zavorra !== 'nessuna' && daCorreggere(nuova, contesto).length > 0
    ? { ...nuova, base: { ...nuova.base, zavorra: 'nessuna' } }
    : nuova;
}

/**
 * Lampada con un altro tipo. Una base pronta lasciata nelle sue misure prende quelle del tipo nuovo;
 * le misure scelte dall'utente non si toccano (se non bastano lo dicono i controlli di progetto).
 */
export function conTipo(
  lampada: Lampada,
  tipo: Lampada['tipo'],
  contesto: (l: Lampada) => ContestoBase,
): Lampada {
  const nuova = { ...lampada, tipo };
  const { base } = lampada;
  const modello = base.modo === 'personalizzata' ? modelloDi(base.personalizzata) : undefined;
  if (!modello || lampada.tipo === 'sospensione' || tipo === 'sospensione') return nuova;
  const sue = conModello(lampada, modello, contesto(lampada)).base;
  return sue.diametroMm === base.diametroMm && sue.altezzaMm === base.altezzaMm
    ? conModello(nuova, modello, contesto(nuova))
    : nuova;
}

/** Raggio minimo (0–1) del fianco a una quota: lì dentro c'è l'innesto, il dado o il paralume. */
export const raggioMinimoA = (minimi: InternoBase['minimi'], h: number): number =>
  Math.min(
    1,
    Math.max(RAGGIO_MINIMO, ...minimi.filter((m) => h >= m.da && h <= m.a).map((m) => m.r)),
  );

const gradi = (rad: number) => (rad * 180) / Math.PI;
/** Angolo in 0–360. */
export const giro = (deg: number) => ((deg % 360) + 360) % 360;

/**
 * Se il cavo esce più vicino a una punta della stella che a una rientranza, l'angolo della rientranza
 * più vicina; altrimenti null. Il canale si mangerebbe la punta.
 */
export function uscitaInRientranza({ pianta, uscitaCavoDeg }: BasePersonalizzata): number | null {
  if (pianta.tipo !== 'stella') return null;
  const { punte = 5 } = risolviParametri(SEZIONI['stella']?.parametri ?? [], pianta.parametri);
  const spigoli = Array.from({ length: 2 * punte }, (_, k) => {
    const a = (Math.PI * k) / punte;
    const angolo = gradi(Math.atan2(Math.sin(a) * pianta.proporzione, Math.cos(a)));
    const deg = giro(angolo + pianta.rotazioneDeg);
    const scarto = Math.abs(giro(deg - uscitaCavoDeg + 180) - 180);
    return { deg, scarto, punta: k % 2 === 0 };
  }).sort((a, b) => a.scarto - b.scarto);
  if (!spigoli[0]?.punta) return null;
  const rientranza = spigoli.find((s) => !s.punta);
  return rientranza ? Math.round(rientranza.deg) % 360 : null;
}

/** Quanto prima dei 45° il rilievo comincia a non avere più posto (scelta di progetto). */
const MARGINE_RILIEVO_GRADI = 5;

/** Perché su una parte del fianco disegnato la texture può mancare. */
export function fiancoSenzaRilievo(lampada: Lampada): { ripiani: boolean; sbalzi: boolean } {
  const { base } = lampada;
  if (base.modo === 'standard') return { ripiani: false, sbalzi: false };
  const { fianco } = base.personalizzata;
  const altezzaMm = altezzaEffettivaMm(lampada);
  const raggioMm = base.diametroMm / 2;
  const versi = versiPossibili(lampada);
  const segno =
    (versoDiStampa(fianco, altezzaMm, raggioMm, versi) ?? versi[0]) === 'capovolta' ? -1 : 1;
  const quote = quoteFianco(fianco, altezzaMm, raggioMm, 1);
  // Inclinazione dalla verticale: positiva dove il fianco si allarga salendo nel verso di stampa.
  const angoli = quote.slice(1).map((h, i) => {
    const prima = quote[i] ?? 0;
    const largo = (raggioFianco(fianco, h) - raggioFianco(fianco, prima)) * raggioMm;
    return segno * gradi(Math.atan2(largo, (h - prima) * altezzaMm));
  });
  return {
    ripiani: angoli.some((a) => Math.abs(a) > SPEGNIMENTO_GRADI.da),
    sbalzi: angoli.some((a) => a > SBALZO_MASSIMO_GRADI - MARGINE_RILIEVO_GRADI),
  };
}

const PUNTI_PIANTA = 72;

/** Pianta vista dall'alto con misura massima `raggio` (path SVG, y verso il basso). */
export function tracciatoPianta(pianta: BasePersonalizzata['pianta'], raggio: number): string {
  const { contorno } = contornoPianta(
    // Il fondo del paralume non è una sezione: si disegna come un cerchio.
    pianta.tipo === 'segue_paralume' ? basePersonalizzataPredefinita().pianta : pianta,
    PUNTI_PIANTA,
  );
  const punti = contorno.map(([x, y]) => `${(x * raggio).toFixed(2)},${(-y * raggio).toFixed(2)}`);
  return `M${punti.join(' L')} Z`;
}
