import { useEffect, useMemo, useState } from 'react';
import { quotaSorgenteMm } from '../geometry/attacco.ts';
import type { Vec3 } from '../physics/distribuzione.ts';
import {
  direzioneSoleStanza,
  illuminamentoSoleNormale,
  istanteLocale,
  passaggiSole,
  posizioneSole,
  type PassaggioSole,
  type PosizioneSole,
} from '../physics/sole.ts';
import { useEsitoGeometria } from '../store/esitoGeometria.ts';
import { useApp } from '../store/progetto.ts';
import { clienteOmbraSole, type OmbraSole } from './clienteOmbraSole.ts';
import { lampadinaScelta } from './luceLampadina.ts';
import { apertureSole } from './ingressoStanza.ts';
import {
  assiOmbraStanza,
  creaUniformiSole,
  impostaOmbraSole,
  impostaSole,
  texturaOmbraSole,
  versoSoleParalume,
  type UniformiSole,
} from './luceSole.ts';
import type { MisureStanza } from './stanza.ts';

/** Texel per lato della mappa dell'ombra del paralume. */
export const LATO_OMBRA_SOLE = 128;

export interface SoleStanza {
  posizione: PosizioneSole;
  /** Versore verso il sole nel sistema della stanza. */
  direzione: Vec3;
  /** Illuminamento su una superficie perpendicolare ai raggi, fuori (lx). */
  illuminamentoNormaleLx: number;
  passaggi: PassaggioSole[];
}

/**
 * Sole del progetto (compito 6.1a): solo nello step 6 in modalità «giorno», con latitudine e
 * longitudine impostate e il sole sopra l'orizzonte; altrimenti null. Con cielo coperto il sole
 * c'è ma la sua luce diretta è nulla.
 */
export function useSoleStanza(attivo: boolean, misure: MisureStanza): SoleStanza | null {
  const geo = useApp((s) => s.progetto.stanza.geo);
  const aperture = useApp((s) => s.progetto.stanza.aperture);
  const { modalita, data, minutiDelGiorno, cielo } = useApp((s) => s.progetto.simulazione);
  return useMemo(() => {
    if (!attivo || modalita !== 'giorno') return null;
    if (geo.latitudine === null || geo.longitudine === null) return null;
    const posizione = posizioneSole(
      istanteLocale(data, minutiDelGiorno),
      geo.latitudine,
      geo.longitudine,
    );
    if (posizione.altezzaDeg <= 0) return null;
    const direzione = direzioneSoleStanza(posizione, geo.orientamentoNordDeg);
    return {
      posizione,
      direzione,
      illuminamentoNormaleLx: illuminamentoSoleNormale(posizione.altezzaDeg, cielo),
      passaggi: passaggiSole(apertureSole(aperture, misure), direzione),
    };
  }, [attivo, modalita, data, minutiDelGiorno, cielo, geo, aperture, misure]);
}

/**
 * Uniformi del sole per i materiali della stanza, con l'ombra del paralume calcolata nel Web
 * Worker. `centroLampadinaM` è il centro della lampadina nella stanza, `origineScena` la posizione
 * nella scena dell'angolo frontale-sinistro del pavimento.
 */
export function useUniformiSole(
  sole: SoleStanza | null,
  misure: MisureStanza,
  origineScena: Vec3,
  centroLampadinaM: Vec3,
  rotazioneDeg: number,
): UniformiSole {
  const uniformi = useMemo(() => creaUniformiSole(), []);
  const materiale = useApp((s) => s.progetto.materiale);
  const modelloImportato = useApp((s) => s.progetto.paralume.modello !== null);
  const sorgenteMm = useApp(({ progetto: p }) =>
    quotaSorgenteMm(p.paralume, lampadinaScelta(p.lampadina)),
  );
  const dati = useEsitoGeometria((s) => s.datiParalume);
  const [ombra, setOmbra] = useState<OmbraSole | null>(null);

  const [ox, oy, oz] = origineScena;
  useEffect(() => {
    impostaSole(
      uniformi,
      sole && sole.illuminamentoNormaleLx > 0
        ? { direzione: sole.direzione, misure, origine: [ox, oy, oz], passaggi: sole.passaggi }
        : null,
    );
  }, [uniformi, sole, misure, ox, oy, oz]);

  // L'ombra si ricalcola quando cambiano la direzione del sole vista dal paralume o la parete.
  const versoSole = useMemo(
    () => (sole ? versoSoleParalume(sole.direzione, rotazioneDeg) : null),
    [sole, rotazioneDeg],
  );
  useEffect(() => {
    if (!versoSole) return;
    let valido = true;
    void clienteOmbraSole()
      .calcola({
        progetto: { materiale, modelloImportato },
        dati,
        versoSole,
        sorgenteMm,
        lato: LATO_OMBRA_SOLE,
      })
      .then((esito) => {
        if (!valido || esito.stato === 'superata') return;
        if (esito.stato === 'pronto') setOmbra(esito.risultato);
        else {
          console.error('Ombra del paralume al sole non calcolata:', esito.dettagli);
          setOmbra(null);
        }
      });
    return () => {
      valido = false;
    };
  }, [versoSole, sorgenteMm, materiale, modelloImportato, dati]);

  const texture = useMemo(
    () => (ombra?.ok ? texturaOmbraSole(ombra.rgba, ombra.mappa.lato) : null),
    [ombra],
  );
  useEffect(() => () => texture?.dispose(), [texture]);

  const [cx, cy, cz] = centroLampadinaM;
  useEffect(() => {
    if (!texture || !ombra?.ok || !versoSole) {
      impostaOmbraSole(uniformi, null);
      return;
    }
    const { asseS, asseT, raggioMm } = ombra.mappa;
    impostaOmbraSole(uniformi, {
      mappa: texture,
      centro: [cx, cy, cz],
      asseS: assiOmbraStanza(asseS, rotazioneDeg, raggioMm),
      asseT: assiOmbraStanza(asseT, rotazioneDeg, raggioMm),
    });
  }, [uniformi, texture, ombra, versoSole, cx, cy, cz, rotazioneDeg]);

  return uniformi;
}
