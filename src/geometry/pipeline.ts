import { PROFILO_PREDEFINITO } from '../data/stampante.ts';
import type { Manifold, ManifoldToplevel } from 'manifold-3d';
import { perimetroGriglia, solidoFori } from './fori.ts';
import { grigio } from './immagine.ts';
import { isoleSospese } from './isole.ts';
import { pianoCrociera, solidoAttacco } from './attacco.ts';
import { pareteDiffusore as costruisciPareteDiffusore } from './diffusore.ts';
import { dividiParalume, schemaDivisione } from './divisione.ts';
import { confiniInMm, tagliaInZone } from './zone.ts';
import { chiudiParete, chiudiPieno } from './mesh.ts';
import { MODIFICATORI } from './modificatori/index.ts';
import { paralumeDaModello } from './modelloImportato.ts';
import { foriSullaGriglia, pareteFisica as costruisciPareteFisica } from './pareteFisica.ts';
import { risolviParametri } from './parametri.ts';
import { LARGHEZZA_LINEA_MM } from './pattern/comune.ts';
import { PATTERN } from './pattern/index.ts';
import { PROFILI } from './profili/index.ts';
import { SEZIONI } from './sezioni/index.ts';
import { solidoDaMesh } from './solido.ts';
import { analizzaStampa, AREA_SBALZI_TOLLERATA_MM2, pareteMinimaMm } from './stampabilita.ts';
import { superficieInterna } from './spessore.ts';
import { superficieEsterna, type Griglia } from './superficie.ts';
import {
  ErroreGeometria,
  type CodiceAvviso,
  type Foro,
  type ImmaginiParalume,
  type ImpostazioniQualita,
  type OpzioniParalume,
  type PareteFisica,
  type PassoTexture,
  type PezzoParalume,
  type ParametriParalume,
  type Qualita,
  type Registri,
  type RisultatoGeometria,
  type VolumeZona,
} from './tipi.ts';

/**
 * Pipeline del paralume: profilo → sezione → modificatori → spessore → pattern → attacco.
 *
 * Le prime fasi descrivono superfici (griglie di punti); dallo spessore in poi si lavora su un
 * solido manifold di manifold-3d. Pattern (fori) e attacco sono operazioni booleane sul solido,
 * per questo vengono dopo lo spessore: un foro deve attraversare tutta la parete.
 *
 * In vase mode non c'è spessore: il solido è pieno e la parete la ricava lo slicer.
 *
 * Funzione pura rispetto all'interfaccia: riceve il modulo WASM già caricato (e le immagini già
 * decodificate), così gira sia nel Web Worker (src/geometry/worker.ts) sia nei test in Node.
 */

/**
 * Mesh del fianco con la texture. I tetti vengono dai tempi misurati con la base più grande
 * (360 × 80 mm): docs/architettura.md, «Texture a rilievo».
 */
export const PASSO_TEXTURE: Record<Qualita, PassoTexture> = {
  anteprima: { passoMm: 1.75, passoMinimoMm: 0.8, triangoliMassimi: 80_000 },
  stampa: { passoMm: 0.5, passoMinimoMm: 0.25, triangoliMassimi: 900_000 },
};

export const QUALITA: Record<Qualita, ImpostazioniQualita> = {
  anteprima: {
    segmenti: 64,
    passoVerticaleMm: 4,
    passoRilievoMm: 2,
    texture: PASSO_TEXTURE.anteprima,
  },
  stampa: {
    segmenti: 256,
    passoVerticaleMm: 1,
    passoRilievoMm: 0.8,
    texture: PASSO_TEXTURE.stampa,
  },
};

/** Limite ai punti per anello con il rilievo: oltre, la mesh diventa troppo pesante. */
const SEGMENTI_MASSIMI_RILIEVO = 1024;

export const REGISTRI: Registri = {
  profili: PROFILI,
  sezioni: SEZIONI,
  modificatori: MODIFICATORI,
  pattern: PATTERN,
};

function controllaMisure(p: ParametriParalume): void {
  const valide = [p.altezzaMm, p.diametroMm, p.parete.spessoreMm].every(
    (v) => Number.isFinite(v) && v > 0,
  );
  if (!valide)
    throw new ErroreGeometria(
      'misure_non_valide',
      'altezza, diametro e spessore devono essere positivi',
    );
  if (p.parete.modalita === 'spessore' && p.parete.spessoreMm * 2 >= p.diametroMm) {
    throw new ErroreGeometria('parete_troppo_spessa', 'lo spessore supera il raggio');
  }
}

/** Con il rilievo servono più punti, in orizzontale e in verticale, perché l'immagine si veda. */
function campionamento(
  parametri: ParametriParalume,
  impostazioni: ImpostazioniQualita,
): ImpostazioniQualita {
  const { rilievo, modalita } = parametri.parete;
  if (!rilievo.attivo || modalita !== 'spessore') return impostazioni;
  const passo = impostazioni.passoRilievoMm ?? impostazioni.passoVerticaleMm;
  return {
    ...impostazioni,
    segmenti: Math.min(
      SEGMENTI_MASSIMI_RILIEVO,
      Math.max(impostazioni.segmenti, Math.ceil((Math.PI * parametri.diametroMm) / passo)),
    ),
    passoVerticaleMm: Math.min(impostazioni.passoVerticaleMm, passo),
    campionaSempre: true,
  };
}

/**
 * Spessore punto per punto con il rilievo (litofania): dove l'immagine è scura la parete è più
 * spessa e passa meno luce. L'immagine fa un giro del paralume, con il suo bordo alto in alto.
 */
function spessoreParete(
  parametri: ParametriParalume,
  esterna: Griglia,
  immagini: ImmaginiParalume,
  avvisi: Set<CodiceAvviso>,
): number | ((i: number, j: number) => number) {
  const { spessoreMm, rilievo } = parametri.parete;
  if (!rilievo.attivo || rilievo.profonditaMm <= 0) return spessoreMm;
  const mappa = immagini.rilievo;
  if (!mappa) {
    avvisi.add('immagine_mancante');
    return spessoreMm;
  }
  return (i, j) =>
    spessoreMm +
    rilievo.profonditaMm * (1 - grigio(mappa, j / esterna.segmenti, 1 - i / (esterna.anelli - 1)));
}

/** Fori del pattern scelto, disposti sulla superficie esterna. */
function disponiFori(
  parametri: ParametriParalume,
  registri: Registri,
  esterna: Griglia,
  immagini: ImmaginiParalume,
  avvisi: Set<CodiceAvviso>,
): Foro[] {
  const { pattern } = parametri;
  if (pattern.tipo === 'nessuno') return [];
  const definizione = registri.pattern[pattern.tipo];
  if (!definizione) {
    avvisi.add('pattern_non_disponibile');
    return [];
  }
  const immagine = immagini.pattern ?? null;
  if (definizione.richiedeImmagine && !immagine) {
    avvisi.add('immagine_mancante');
    return [];
  }
  const fori = definizione.disponi(
    {
      altezzaMm: parametri.altezzaMm,
      perimetroMm: perimetroGriglia(esterna),
      densita: (h) => pattern.densitaBasso + (pattern.densitaAlto - pattern.densitaBasso) * h,
      immagine,
    },
    risolviParametri(definizione.parametri, pattern.parametri),
  );
  if (fori.length === 0) avvisi.add('nessun_foro');
  return fori;
}

export function generaParalume(
  wasm: ManifoldToplevel,
  parametri: ParametriParalume,
  qualita: Qualita | ImpostazioniQualita = 'anteprima',
  registri: Registri = REGISTRI,
  immagini: ImmaginiParalume = {},
  opzioni: OpzioniParalume = {},
): RisultatoGeometria {
  const inizio = performance.now();
  // Modello importato: sostituisce tutta la forma parametrica.
  if (parametri.modello) {
    return paralumeDaModello(wasm, { ...parametri, modello: parametri.modello }, opzioni, inizio);
  }
  const impostazioni = campionamento(
    parametri,
    typeof qualita === 'string' ? QUALITA[qualita] : qualita,
  );
  const avvisi = new Set<CodiceAvviso>();
  controllaMisure(parametri);

  // 1–3. Profilo, sezione, modificatori → superficie esterna.
  const esterna = superficieEsterna(parametri, registri, impostazioni, avvisi);

  // Fori e rilievo richiedono una parete vera: in vase mode non si applicano.
  const vaseMode = parametri.parete.modalita === 'vase_mode';
  if (vaseMode && parametri.pattern.tipo !== 'nessuno') avvisi.add('pattern_ignorato_vase_mode');
  if (vaseMode && parametri.parete.rilievo.attivo) avvisi.add('rilievo_ignorato_vase_mode');
  if (vaseMode && parametri.attacco.integrato) avvisi.add('attacco_ignorato_vase_mode');
  if (vaseMode && parametri.diffusore.attivo) avvisi.add('diffusore_senza_guida');

  // Ogni oggetto WASM creato finisce qui: il garbage collector di JavaScript non li libera.
  const oggetti: Manifold[] = [];
  try {
    let solido: Manifold;
    let numeroFori = 0;
    let pareteFisica: PareteFisica;
    let pareteDiffusore: PareteFisica | null = null;
    if (vaseMode) {
      solido = solidoDaMesh(wasm, chiudiPieno(esterna));
      oggetti.push(solido);
      // In vase mode la parete è una linea sola sulla superficie esterna.
      pareteFisica = costruisciPareteFisica(esterna, LARGHEZZA_LINEA_MM);
    } else {
      // 4. Spessore (uniforme o con il rilievo) → superficie interna e solido chiuso.
      const spessore = spessoreParete(parametri, esterna, immagini, avvisi);
      const interna = superficieInterna(esterna, spessore, avvisi);
      solido = solidoDaMesh(wasm, chiudiParete(esterna, interna));
      oggetti.push(solido);

      // 5. Pattern: i fori si sottraggono dalla parete già spessa.
      const fori = disponiFori(parametri, registri, esterna, immagini, avvisi);
      const daTogliere = solidoFori(wasm, fori, esterna, interna, parametri.altezzaMm);
      if (daTogliere) {
        oggetti.push(daTogliere.solido);
        solido = solido.subtract(daTogliere.solido);
        oggetti.push(solido);
        numeroFori = daTogliere.numero;
      }

      // 6. Attacco: crociera (e colonna LED) unita alla parete. In vase mode il solido è pieno.
      const crociera = pianoCrociera(parametri, esterna, avvisi, opzioni.modulo ?? null);
      if (crociera) {
        const attacco = solidoAttacco(
          wasm,
          crociera,
          parametri,
          esterna,
          impostazioni.segmenti,
          oggetti,
        );
        solido = solido.add(attacco);
        oggetti.push(solido);
      }

      // Il diffusore si incastra solo sulla guida dell'attacco.
      if (parametri.diffusore.attivo && !crociera?.guida) avvisi.add('diffusore_senza_guida');

      // Parete per la luce: superficie interna con i fori, lo spessore del rilievo e la crociera.
      pareteFisica = costruisciPareteFisica(
        interna,
        spessore,
        foriSullaGriglia(fori, esterna, parametri.altezzaMm),
        crociera,
      );
      // Secondo strato della luce (compito 9.2b): il diffusore c'è solo se si incastra sulla guida.
      if (crociera?.guida) {
        pareteDiffusore = costruisciPareteDiffusore(
          crociera.guida,
          parametri.attacco.posizione,
          parametri.altezzaMm,
        );
      }
    }

    const mesh = solido.getMesh();
    const finale = {
      posizioni: Float32Array.from(mesh.vertProperties),
      indici: Uint32Array.from(mesh.triVerts),
    };

    // 7. Stampabilità sulla stampante scelta ed eventuale divisione in pezzi.
    const profilo = opzioni.stampa ?? PROFILO_PREDEFINITO;
    const capovolta =
      !vaseMode && parametri.attacco.integrato && parametri.attacco.posizione === 'alto';
    const stampa = analizzaStampa(finale, capovolta, profilo);
    if (stampa.areaSbalziMm2 > AREA_SBALZI_TOLLERATA_MM2) avvisi.add('sbalzi');
    // Bloccante per l'export: una parte che parte nel vuoto fa fallire la stampa. È il controllo
    // più lento della pipeline, per questo si fa solo se richiesto (export e worker dei controlli).
    const isole = opzioni.controllaIsole ? isoleSospese(solido, capovolta, profilo) : null;
    if (isole && isole.numero > 0) avvisi.add('isole_sospese');
    if (!vaseMode && parametri.parete.spessoreMm < pareteMinimaMm(profilo)) {
      avvisi.add('parete_troppo_sottile');
    }
    const divisione = schemaDivisione(parametri, esterna, stampa, profilo);
    // Zone colore come volumi separati (export 3MF): quote prese dal paralume intero.
    const confiniMm = opzioni.confiniZone?.length ? confiniInMm(solido, opzioni.confiniZone) : [];
    let pezzi: PezzoParalume[] = [];
    if (divisione) {
      // In vase mode il solido è pieno: tagliarlo non darebbe pezzi da incastrare.
      if (vaseMode || !opzioni.dividi) {
        avvisi.add('non_entra_nel_piatto');
      } else if (!opzioni.costruisciPezzi) {
        avvisi.add('paralume_da_dividere');
      } else {
        const diviso = dividiParalume(
          wasm,
          solido,
          parametri,
          esterna,
          divisione,
          capovolta,
          oggetti,
          profilo,
          confiniMm,
        );
        pezzi = diviso.pezzi;
        avvisi.add('paralume_diviso');
        if (!diviso.conGiunzioni) avvisi.add('giunzioni_omesse');
        if (pezzi.some((p) => !p.stampa.entraNelPiatto)) avvisi.add('non_entra_nel_piatto');
      }
    }

    const tieni = (m: Manifold) => {
      oggetti.push(m);
      return m;
    };
    const volumiZona: VolumeZona[] =
      confiniMm.length > 0 && pezzi.length === 0 ? tagliaInZone(solido, confiniMm, tieni) : [];

    return {
      ...finale,
      volumeMm3: solido.volume(),
      pareteFisica,
      pareteDiffusore,
      superficieMm2: solido.surfaceArea(),
      genus: solido.genus(),
      numeroFori,
      stampa,
      isoleSospese: isole,
      capovolta,
      divisione,
      pezzi,
      volumiZona,
      avvisi: [...avvisi],
      tempoMs: performance.now() - inizio,
    };
  } finally {
    for (const o of oggetti) o.delete();
  }
}
