import { useEffect, useMemo } from 'react';
import {
  BufferAttribute,
  BufferGeometry,
  DataTexture,
  LinearFilter,
  RGBAFormat,
  SRGBColorSpace,
  UnsignedByteType,
} from 'three';
import {
  PARETI_STANZA,
  type GrigliaLux,
  type RisultatoIlluminamento,
} from '../physics/illuminamento.ts';
import { angoliGriglia, type SuperficieHeatmap } from './notte.ts';
import { immagineHeatmap, type IdScala } from './scalaLux.ts';
import { inScena, type MisureStanza } from './stanza.ts';

/**
 * Heatmap dei lux (compito 5.3c; di giorno anche del fattore di luce diurna, 7.0a): un rettangolo
 * per griglia, appena staccato dalla sua superficie, con l'immagine a falsi colori di scalaLux.ts. Materiale senza luce: i colori sono quelli della
 * scala, non dipendono dall'illuminazione della scena. I punti su finestre e porte restano vuoti.
 */

function geometriaGriglia(superficie: SuperficieHeatmap, m: MisureStanza, quotaM: number) {
  const { angoli, uv } = angoliGriglia(superficie, m, quotaM);
  const ordine = [0, 1, 2, 0, 2, 3];
  const posizioni = new Float32Array(ordine.flatMap((i) => [...inScena(angoli[i] ?? [0, 0, 0])]));
  const coordinate = new Float32Array(ordine.flatMap((i) => uv[i] ?? [0, 0]));
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(posizioni, 3));
  g.setAttribute('uv', new BufferAttribute(coordinate, 2));
  g.computeVertexNormals();
  return g;
}

function texturaGriglia(griglia: GrigliaLux, scala: IdScala): DataTexture {
  const { larghezza, altezza, dati } = immagineHeatmap(griglia, 4, scala);
  const t = new DataTexture(dati, larghezza, altezza, RGBAFormat, UnsignedByteType);
  t.colorSpace = SRGBColorSpace;
  t.magFilter = LinearFilter;
  t.minFilter = LinearFilter;
  t.needsUpdate = true;
  return t;
}

function StratoGriglia({
  superficie,
  griglia,
  misure,
  quotaM,
  scala,
}: {
  superficie: SuperficieHeatmap;
  griglia: GrigliaLux;
  misure: MisureStanza;
  quotaM: number;
  scala: IdScala;
}) {
  const geometria = useMemo(
    () => geometriaGriglia(superficie, misure, quotaM),
    [superficie, misure, quotaM],
  );
  const textura = useMemo(() => texturaGriglia(griglia, scala), [griglia, scala]);
  useEffect(() => () => geometria.dispose(), [geometria]);
  useEffect(() => () => textura.dispose(), [textura]);
  return (
    <mesh geometry={geometria} renderOrder={1}>
      {/* alphaTest: i punti sulle aperture (alfa 0) non si disegnano e non coprono vetri e oscuranti. */}
      <meshBasicMaterial map={textura} toneMapped={false} alphaTest={0.5} />
    </mesh>
  );
}

export interface HeatmapStanzaProps {
  risultato: RisultatoIlluminamento;
  misure: MisureStanza;
  /** Pareti e pavimento, oppure pareti e piano di lavoro. */
  su: 'stanza' | 'piano_lavoro';
  altezzaPianoLavoroM: number;
  /** Scala dei colori (scalaLux.ts): notte, lux del giorno o fattore di luce diurna. */
  scala: IdScala;
}

/** Heatmap su pareti e pavimento (o piano di lavoro); va dentro il gruppo della stanza. */
export function HeatmapStanza({
  risultato,
  misure,
  su,
  altezzaPianoLavoroM,
  scala,
}: HeatmapStanzaProps) {
  const orizzontale: SuperficieHeatmap = su === 'stanza' ? 'pavimento' : 'pianoLavoro';
  return (
    <>
      <StratoGriglia
        superficie={orizzontale}
        griglia={su === 'stanza' ? risultato.pavimento : risultato.pianoLavoro}
        misure={misure}
        quotaM={altezzaPianoLavoroM}
        scala={scala}
      />
      {PARETI_STANZA.map((p) => (
        <StratoGriglia
          key={p}
          superficie={p}
          griglia={risultato.pareti[p]}
          misure={misure}
          quotaM={0}
          scala={scala}
        />
      ))}
    </>
  );
}
