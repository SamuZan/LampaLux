import { OrbitControls, PerspectiveCamera, View } from '@react-three/drei';
import { Canvas } from '@react-three/fiber';
import { useEffect, useMemo, useRef, type MutableRefObject } from 'react';
import {
  Color,
  DataTexture,
  DoubleSide,
  NearestFilter,
  SRGBColorSpace,
  type BufferGeometry,
} from 'three';
import type { OrbitControls as ControlliOrbita } from 'three-stdlib';
import type { RisultatiProgetto } from '../confronto/calcolaRisultati.ts';
import testi from '../i18n/testi.ts';
import { fasceParalume, pixelFasce } from '../render/coloreParalume.ts';
import { creaGeometriaParte, creaGeometriaScena } from '../render/geometriaScena.ts';
import { quotaSorgenteMm } from '../geometry/attacco.ts';
import { biasOmbra, INTENSITA_PER_RAGGIO2 } from '../render/luceBase.ts';
import { BAGLIORE_PARALUME } from '../render/luceParete.ts';
import { MaterialeBase } from '../render/MaterialeBase.tsx';
import { coloreBagliore, lampadinaScelta, luceScena } from '../render/luceLampadina.ts';
import { lampadinaInUso } from '../store/alimentazione.ts';
import { misureLampada } from '../render/misureLampada.ts';
import type { Progetto } from '../store/schema.ts';
import type { Versione } from '../store/confronto.ts';

/**
 * Anteprime 3D del confronto A/B (compito 8.3b): **un solo** `Canvas` (un contesto WebGL) con una
 * `View` di drei per lampada. Le geometrie sono quelle già calcolate per i risultati
 * (`risultati.anteprima`), non si rigenerano. Le due camere si muovono insieme: a ogni `change`
 * dei controlli di una vista, posizione e bersaglio si copiano sull'altra. Inquadratura e scala
 * sono le stesse per A e B, così le misure si confrontano a occhio. Luci: scala di
 * visualizzazione, come nell'anteprima del wizard, non dati fisici.
 *
 * Il canvas è **fisso a tutta finestra** (VistaConfronto.css), come negli esempi di drei: le View
 * misurano i loro riquadri rispetto alla finestra a ogni fotogramma, mentre la posizione di un
 * canvas che scorre con la pagina resta in R3F quella del montaggio (visto nel browser: dopo uno
 * scorrimento la lampada era disegnata spostata). Fisso, la sua posizione non cambia mai.
 */

const MM = 0.001;
const FOV = 35;
/** Fondo del paralume delle sospensioni sopra il pavimento della vista (m). */
const FONDO_SOSPENSIONE_M = 0.3;
/** Fin dove arriva la luce della lampadina (m). */
const PORTATA_LUCE_M = 4;
/** Tratto di cavo disegnato sopra le sospensioni (m). */
const CAVO_DISEGNATO_M = 0.6;
const RIGHE_FASCE = 256;
/** Distanza della camera rispetto a quella in cui la lampada riempirebbe la vista. */
const MARGINE = 2.2;

interface Geometrie {
  paralume: BufferGeometry | null;
  parti: { chiave: string; geometria: BufferGeometry; quoteMm: number[] }[];
  quotaParalumeMm: number | null;
}

function useGeometrie(risultati: RisultatiProgetto | null): Geometrie | null {
  const geometrie = useMemo<Geometrie | null>(() => {
    if (!risultati) return null;
    const { paralume, supporto } = risultati.anteprima;
    return {
      paralume: paralume ? creaGeometriaScena(paralume) : null,
      parti:
        supporto?.parti.map((p, i) => ({
          chiave: `${p.tipo}-${i}`,
          geometria: creaGeometriaParte(p),
          quoteMm: p.quoteMontaggioMm,
        })) ?? [],
      quotaParalumeMm: supporto?.quotaParalumeMm ?? null,
    };
  }, [risultati]);
  useEffect(
    () => () => {
      geometrie?.paralume?.dispose();
      geometrie?.parti.forEach((p) => p.geometria.dispose());
    },
    [geometrie],
  );
  return geometrie;
}

function useTexturaFasce(materiale: Progetto['materiale']): DataTexture {
  const texture = useMemo(() => {
    const t = new DataTexture(pixelFasce(fasceParalume(materiale), RIGHE_FASCE), 1, RIGHE_FASCE);
    t.colorSpace = SRGBColorSpace;
    t.magFilter = NearestFilter;
    t.minFilter = NearestFilter;
    t.needsUpdate = true;
    return t;
  }, [materiale]);
  useEffect(() => () => texture.dispose(), [texture]);
  return texture;
}

/** Quota del fondo del paralume e altezza totale (m), nella vista. */
function ingombro(progetto: Progetto, quotaParalumeMm: number | null) {
  const misure = misureLampada(
    progetto.lampada,
    progetto.paralume,
    { parti: [], quotaParalumeMm, avvisi: [] },
    quotaSorgenteMm(progetto.paralume, lampadinaScelta(progetto.lampadina)),
  );
  const sospensione = progetto.lampada.tipo === 'sospensione';
  const quota = sospensione ? FONDO_SOSPENSIONE_M : misure.quota;
  // La sorgente resta alla sua quota nel paralume anche quando la vista sposta il paralume.
  const centroLuce = quota + misure.centroLuce - misure.quota;
  return { ...misure, quota, centroLuce, sospensione, cima: quota + misure.altezza };
}

function Lampada({ progetto, geometrie }: { progetto: Progetto; geometrie: Geometrie }) {
  const fasce = useTexturaFasce(progetto.materiale);
  const { colore, fattore } = useMemo(
    () =>
      luceScena(
        lampadinaInUso(lampadinaScelta(progetto.lampadina), progetto.lampada),
        progetto.lampadina,
      ),
    [progetto.lampadina, progetto.lampada],
  );
  const coloreParete = useMemo(
    () =>
      new Color(coloreBagliore(colore)).multiply(
        new Color(fasceParalume(progetto.materiale)[0]?.hex),
      ),
    [colore, progetto.materiale],
  );
  const acceso = progetto.lampadina.acceso && fattore > 0;
  const { quota, altezza, raggio, cima, sospensione, centroLuce } = ingombro(
    progetto,
    geometrie.quotaParalumeMm,
  );
  const centro = quota + altezza / 2;
  return (
    <>
      <mesh
        position={geometrie.paralume ? [0, quota, 0] : [0, centro, 0]}
        geometry={geometrie.paralume ?? undefined}
        castShadow
      >
        {!geometrie.paralume && <cylinderGeometry args={[raggio, raggio, altezza, 48, 1, true]} />}
        <meshStandardMaterial
          map={fasce}
          emissiveMap={fasce}
          emissive={acceso ? new Color(colore) : '#000000'}
          emissiveIntensity={acceso ? 0.5 * Math.min(1, fattore) : 0}
          side={DoubleSide}
          roughness={0.8}
        />
      </mesh>
      {!sospensione &&
        geometrie.parti.flatMap((parte) =>
          parte.quoteMm.map((q, copia) => (
            <mesh
              key={`${parte.chiave}-${copia}`}
              position={[0, q * MM, 0]}
              geometry={parte.geometria}
              castShadow
              receiveShadow
            >
              <MaterialeBase
                color="#9a9187"
                roughness={0.6}
                emissive={coloreParete}
                emissiveIntensity={acceso ? BAGLIORE_PARALUME * Math.min(1, fattore) : 0}
                raggio={raggio}
                altezza={altezza}
                fondo={quota - q * MM}
              />
            </mesh>
          )),
        )}
      {sospensione && (
        <mesh position={[0, cima + CAVO_DISEGNATO_M / 2, 0]}>
          <cylinderGeometry args={[0.002, 0.002, CAVO_DISEGNATO_M, 8]} />
          <meshStandardMaterial color="#333333" />
        </mesh>
      )}
      {acceso && (
        <pointLight
          color={colore}
          position={[0, centroLuce, 0]}
          intensity={INTENSITA_PER_RAGGIO2 * raggio ** 2 * fattore}
          distance={PORTATA_LUCE_M}
          castShadow
          shadow-mapSize={[1024, 1024]}
          shadow-camera-near={0.01}
          shadow-bias={biasOmbra(PORTATA_LUCE_M)}
        />
      )}
      <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <circleGeometry args={[Math.max(0.4, raggio * 3), 48]} />
        <meshStandardMaterial color="#8a8494" roughness={0.95} />
      </mesh>
    </>
  );
}

export interface LatoAnteprima {
  quale: Versione;
  progetto: Progetto;
  risultati: RisultatiProgetto | null;
}

interface VistaLampadaProps extends LatoAnteprima {
  indice: number;
  bersaglio: number;
  distanza: number;
  registra: (indice: number, controlli: ControlliOrbita | null) => void;
  onCambia: (indice: number) => void;
}

function VistaLampada({
  quale,
  progetto,
  risultati,
  indice,
  bersaglio,
  distanza,
  registra,
  onCambia,
}: VistaLampadaProps) {
  const geometrie = useGeometrie(risultati);
  const etichetta = testi.confronto.vista.nomi[quale];
  const mancante = risultati !== null && !risultati.anteprima.paralume;
  return (
    <div className="confronto-vista">
      <View index={indice + 1} className="confronto-vista-tela">
        <PerspectiveCamera
          makeDefault
          fov={FOV}
          near={0.01}
          far={50}
          position={[distanza * 0.55, bersaglio + distanza * 0.3, distanza * 0.78]}
        />
        <OrbitControls
          ref={(c) => registra(indice, c)}
          target={[0, bersaglio, 0]}
          enablePan={false}
          maxPolarAngle={Math.PI * 0.55}
          onChange={() => onCambia(indice)}
        />
        <ambientLight intensity={0.7} />
        <directionalLight position={[1.5, 3, 2]} intensity={1.1} />
        {geometrie && <Lampada progetto={progetto} geometrie={geometrie} />}
      </View>
      <span className="confronto-vista-nome" aria-hidden="true">
        {etichetta}
      </span>
      {(!risultati || mancante) && (
        <p className="confronto-vista-attesa">
          {mancante
            ? testi.confronto.vista.anteprime.mancante
            : testi.confronto.vista.anteprime.attesa}
        </p>
      )}
    </div>
  );
}

interface AnteprimeConfrontoProps {
  /** Le lampade da mostrare: A e B affiancate (desktop) o una sola (smartphone). */
  lati: readonly LatoAnteprima[];
  /** Tutte e due, anche quando se ne mostra una: per inquadrarle con la stessa scala. */
  tutti: readonly LatoAnteprima[];
}

export default function AnteprimeConfronto({ lati, tutti }: AnteprimeConfrontoProps) {
  const contenitore = useRef<HTMLDivElement>(null);
  const controlli = useRef<(ControlliOrbita | null)[]>([]);
  const sincronizzando = useRef(false);

  // Stessa inquadratura per A e B: la lampada più grande entra tutta.
  const { bersaglio, distanza } = useMemo(() => {
    let cima = 0.1;
    let raggio = 0.05;
    for (const l of tutti) {
      const i = ingombro(l.progetto, l.risultati?.anteprima.supporto?.quotaParalumeMm ?? null);
      cima = Math.max(cima, i.cima + (i.sospensione ? 0.15 : 0));
      raggio = Math.max(raggio, i.raggio);
    }
    const dimensione = Math.max(cima, raggio * 2);
    return {
      bersaglio: cima / 2,
      // La lampada occupa circa metà dell'altezza della vista: resta spazio per ruotarla.
      distanza: (dimensione / 2 / Math.tan(((FOV / 2) * Math.PI) / 180)) * MARGINE,
    };
  }, [tutti]);

  const registra = (indice: number, c: ControlliOrbita | null) => {
    controlli.current[indice] = c;
  };

  const sincronizza = (indice: number) => {
    if (sincronizzando.current) return;
    const sorgente = controlli.current[indice];
    if (!sorgente) return;
    sincronizzando.current = true;
    controlli.current.forEach((altro, i) => {
      if (!altro || i === indice) return;
      altro.object.position.copy(sorgente.object.position);
      altro.target.copy(sorgente.target);
      altro.update();
    });
    sincronizzando.current = false;
  };

  return (
    <div ref={contenitore} className={`confronto-anteprime confronto-anteprime--${lati.length}`}>
      {lati.map((l, indice) => (
        <VistaLampada
          // Per posizione, non per A/B: sullo smartphone l'interruttore cambia la lampada e la
          // camera resta dov'è.
          key={indice}
          {...l}
          indice={indice}
          bersaglio={bersaglio}
          distanza={distanza}
          registra={registra}
          onCambia={sincronizza}
        />
      ))}
      <Canvas
        className="confronto-anteprime-tela"
        eventSource={contenitore as MutableRefObject<HTMLElement>}
        shadows="percentage"
        dpr={[1, 1.75]}
        gl={{ antialias: true, alpha: true }}
      >
        <View.Port />
      </Canvas>
    </div>
  );
}
