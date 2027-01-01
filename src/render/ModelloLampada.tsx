import { useContext, useEffect, useMemo } from 'react';
import {
  Color,
  DataTexture,
  DoubleSide,
  NearestFilter,
  SRGBColorSpace,
  type BufferGeometry,
} from 'three';
import { versoLuce } from '../geometry/attaccoModulo.ts';
import { useApp } from '../store/progetto.ts';
import { GoboContesto } from './goboParalume.ts';
import { fasceParalume, hexDiffusore, pixelFasce } from './coloreParalume.ts';
import { coloreBagliore, lampadinaScelta, luceScena } from './luceLampadina.ts';
import { lampadinaInUso } from '../store/alimentazione.ts';
import { BAGLIORE_PARALUME } from './luceParete.ts';
import { biasOmbra } from './luceBase.ts';
import { MaterialeBase } from './MaterialeBase.tsx';
import { MaterialeParalume } from './MaterialeParalume.tsx';
import { MaterialeGobo } from './MaterialeGobo.tsx';
import { baseProvvisoria, type MisureLampada } from './misureLampada.ts';
import { ModelloLampadina } from './ModelloLampadina.tsx';
import type { StatoSupporto } from './useSupportoLampada.ts';

const MM = 0.001;
const RIGHE_FASCE = 256;
/** Base, zoccolo e stelo: grigio neutro, il filamento non è scelto. */
const COLORE_PEZZI = '#9a9187';

/** Texture 1 × RIGHE_FASCE con il colore delle zone lungo l'altezza (coloreParalume.ts). */
function useTexturaFasce(materiale: Parameters<typeof fasceParalume>[0]): DataTexture {
  const fasce = useMemo(() => fasceParalume(materiale), [materiale]);
  const chiave = JSON.stringify(fasce);
  const texture = useMemo(() => {
    const t = new DataTexture(pixelFasce(JSON.parse(chiave), RIGHE_FASCE), 1, RIGHE_FASCE);
    t.colorSpace = SRGBColorSpace;
    t.magFilter = NearestFilter;
    t.minFilter = NearestFilter;
    t.needsUpdate = true;
    return t;
  }, [chiave]);
  useEffect(() => () => texture.dispose(), [texture]);
  return texture;
}

interface ModelloLampadaProps {
  misure: MisureLampada;
  /** Paralume generato nel Web Worker; finché non c'è, un cilindro provvisorio. */
  geometriaParalume: BufferGeometry | null;
  /** Base, zoccolo e stelo; finché non ci sono, cilindri provvisori. */
  supporto: StatoSupporto;
  /**
   * Luce dentro il paralume. Nella stanza i materiali la ricevono attraverso il gobo del paralume
   * (MaterialeGobo); l'intensità è una scala di visualizzazione (i lux arrivano con il 5.3b).
   * `intensita` è quella di una lampadina di riferimento: si scala con i lumen e prende la tinta
   * delle regolazioni dello step 3 (luceLampadina.ts).
   */
  luce: { intensita: number; distanza: number; ombre: boolean };
  /** Tratto di cavo da disegnare sopra il paralume (sospensioni); predefinito: tutto il cavo. */
  cavoDisegnatoM?: number;
  /** Accende la lampada qualunque sia l'interruttore dello step 3 (realtà aumentata). */
  sempreAccesa?: boolean;
  /** Paralume semitrasparente, per vedere il diffusore dentro (anteprima, compito 9.2c). */
  paralumeTrasparente?: boolean;
  /** Senza paralume: nel disegno a linee il diffusore si vede solo così. */
  paralumeNascosto?: boolean;
  /** Scala del paralume (larghezza, altezza) mentre si calcola la forma con le nuove misure. */
  stiraParalume?: readonly [number, number];
}

/** Opacità del paralume quando si guarda il diffusore attraverso. */
const OPACITA_TRASPARENTE = 0.25;

/**
 * Paralume, base, zoccolo e stelo della lampada, con l'origine in `misureLampada` (fondo della
 * base, oppure rosone per le sospensioni). Usato dall'anteprima della lampada e dalla stanza.
 */
export function ModelloLampada({
  misure,
  geometriaParalume,
  supporto,
  luce,
  cavoDisegnatoM,
  sempreAccesa = false,
  paralumeTrasparente = false,
  paralumeNascosto = false,
  stiraParalume = [1, 1],
}: ModelloLampadaProps) {
  const lampada = useApp((s) => s.progetto.lampada);
  const attacco = useApp((s) => s.progetto.paralume.attacco);
  const statoProgetto = useApp((s) => s.progetto.lampadina);
  const statoLuce = useMemo(
    () => (sempreAccesa ? { ...statoProgetto, acceso: true } : statoProgetto),
    [sempreAccesa, statoProgetto],
  );
  const materiale = useApp((s) => s.progetto.materiale);
  const parete = useApp((s) => s.progetto.paralume.parete);
  const diffusore = useApp((s) => s.progetto.paralume.diffusore);
  const fasce = useTexturaFasce(materiale);
  const coloreDiffusore = hexDiffusore(materiale, diffusore);
  const lampadina = useMemo(
    () => lampadinaInUso(lampadinaScelta(statoLuce), lampada),
    [statoLuce, lampada],
  );
  const { colore, fattore } = useMemo(
    () => luceScena(lampadina, statoLuce),
    [lampadina, statoLuce],
  );
  const acceso = statoLuce.acceso && fattore > 0;
  const { raggio, altezza, quota, centroLuce } = misure;
  const centro = quota + altezza / 2;
  // Lampadina: il vetro guarda lontano dall'attacco. Kit LED piatto: la faccia guarda nel verso
  // della luce scelto per l'inserto (compito 9.1c).
  const capovolta = lampadina?.modulo
    ? versoLuce(attacco) === 'basso'
    : attacco.posizione === 'alto';
  const conBase = lampada.tipo === 'piantana' || lampada.tipo === 'tavolo';
  const altezzaBase = conBase ? lampada.base.altezzaMm * MM : 0;
  const altezzaStelo = lampada.tipo === 'piantana' ? lampada.piantana.altezzaSteloMm * MM : 0;
  const supportoPronto = supporto.quotaParalumeMm !== null;
  const provvisoria = baseProvvisoria(lampada.base);
  // Nella stanza la luce che esce dal paralume la dà il gobo; qui la ferma l'ombra della parete, e
  // sui pezzi arriva quella della plastica accesa.
  const nellaStanza = useContext(GoboContesto) !== null;
  const bagliore = acceso ? BAGLIORE_PARALUME * Math.min(1, fattore) : 0;
  const coloreParete = useMemo(
    () => new Color(coloreBagliore(colore)).multiply(new Color(fasceParalume(materiale)[0]?.hex)),
    [colore, materiale],
  );
  const materialePezzo = (origine: number) =>
    nellaStanza ? (
      <MaterialeGobo color={COLORE_PEZZI} roughness={0.6} />
    ) : (
      <MaterialeBase
        color={COLORE_PEZZI}
        roughness={0.6}
        emissive={coloreParete}
        emissiveIntensity={bagliore}
        raggio={raggio}
        altezza={altezza}
        fondo={quota - origine}
      />
    );
  const cavo = cavoDisegnatoM ?? misure.cavo;

  return (
    <>
      {/* userData.realistica: come trattarla nel rendering realistico (src/render/realistica). */}
      <group position={[0, centroLuce, 0]} userData={{ realistica: 'centroLuce' }} />
      <mesh
        position={geometriaParalume ? [0, quota, 0] : [0, centro, 0]}
        geometry={geometriaParalume ?? undefined}
        userData={{ realistica: 'paralume' }}
        visible={!paralumeNascosto}
        castShadow={!nellaStanza && !paralumeTrasparente}
        scale={[stiraParalume[0], stiraParalume[1], stiraParalume[0]]}
      >
        {!geometriaParalume && <cylinderGeometry args={[raggio, raggio, altezza, 64, 1, true]} />}
        {/* La luce che attraversa il paralume prende la tinta di ogni zona: luce × texture a
            fasce, sia come colore (spento) sia come bagliore (acceso). */}
        <MaterialeParalume
          geometria={geometriaParalume}
          parete={parete}
          materiale={materiale}
          quotaLuce={centroLuce - (geometriaParalume ? quota : centro)}
          raggio={raggio}
          map={fasce}
          emissiveMap={fasce}
          emissive={acceso ? coloreBagliore(colore) : '#000000'}
          emissiveIntensity={bagliore}
          side={DoubleSide}
          roughness={0.8}
          transparent={paralumeTrasparente}
          opacity={paralumeTrasparente ? OPACITA_TRASPARENTE : 1}
          depthWrite={!paralumeTrasparente}
        />
      </mesh>
      {lampadina && (
        <ModelloLampadina
          lampadina={lampadina}
          centro={centroLuce}
          capovolta={capovolta}
          coloreLuce={acceso ? colore : null}
        />
      )}
      {acceso && (
        <pointLight
          color={colore}
          position={[0, centroLuce, 0]}
          intensity={luce.intensita * fattore}
          distance={luce.distanza}
          castShadow={luce.ombre}
          shadow-mapSize={nellaStanza ? [512, 512] : [1024, 1024]}
          shadow-camera-near={0.01}
          shadow-bias={nellaStanza ? -0.002 : biasOmbra(luce.distanza)}
        />
      )}

      {supporto.parti.flatMap((parte) =>
        parte.quoteMm.map((quotaParte, copia) => (
          <mesh
            key={`${parte.tipo}-${copia}`}
            position={[0, quotaParte * MM, 0]}
            geometry={parte.geometria}
            castShadow={luce.ombre}
            receiveShadow={!nellaStanza}
          >
            {parte.tipo === 'diffusore' ? (
              // Il diffusore ha il colore del suo filamento e, acceso, si illumina come il paralume.
              <meshStandardMaterial
                color={coloreDiffusore}
                emissive={
                  acceso ? new Color(colore).multiply(new Color(coloreDiffusore)) : '#000000'
                }
                emissiveIntensity={acceso ? 0.8 * Math.min(1, fattore) : 0}
                side={DoubleSide}
                roughness={0.8}
              />
            ) : (
              materialePezzo(quotaParte * MM)
            )}
          </mesh>
        )),
      )}
      {!supportoPronto && conBase && (
        <mesh
          position={[0, altezzaBase / 2, 0]}
          rotation={[0, provvisoria.giro, 0]}
          scale={[1, 1, provvisoria.proporzione]}
        >
          <cylinderGeometry
            args={[provvisoria.raggioAlto, provvisoria.raggioBasso, altezzaBase, provvisoria.lati]}
          />
          {materialePezzo(altezzaBase / 2)}
        </mesh>
      )}
      {!supportoPronto && altezzaStelo > 0 && (
        <mesh position={[0, altezzaBase + altezzaStelo / 2, 0]}>
          <cylinderGeometry
            args={[
              (lampada.piantana.diametroSteloMm / 2) * MM,
              (lampada.piantana.diametroSteloMm / 2) * MM,
              altezzaStelo,
              24,
            ]}
          />
          {materialePezzo(altezzaBase + altezzaStelo / 2)}
        </mesh>
      )}
      {lampada.tipo === 'sospensione' && cavo > 0 && (
        <mesh position={[0, quota + altezza + cavo / 2, 0]}>
          <cylinderGeometry args={[0.002, 0.002, cavo, 8]} />
          <meshStandardMaterial color="#333333" />
        </mesh>
      )}
    </>
  );
}
