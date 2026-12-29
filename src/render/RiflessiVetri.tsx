import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import {
  AdditiveBlending,
  Color,
  DoubleSide,
  Matrix4,
  MeshBasicMaterial,
  Plane,
  Vector3,
  type BufferGeometry,
  type Group,
} from 'three';
import { LASTRE_VETRO, riflettanzaLastre } from '../physics/vetro.ts';
import { useApp } from '../store/progetto.ts';
import { coloreParalume } from './coloreParalume.ts';
import { lampadinaScelta, luceScena } from './luceLampadina.ts';
import { lampadinaInUso } from '../store/alimentazione.ts';
import type { MisureLampada } from './misureLampada.ts';
import { matriceSpecchio, pianiRitaglio, vetriRiflettenti, type VetroScena } from './notte.ts';
import { inScena, type Apertura, type MisureStanza, type Punto3 } from './stanza.ts';

/**
 * Riflesso della lampada nei vetri di notte (compito 5.3c). Fuori è buio, quindi il vetro fa da
 * specchio debole: ogni faccia rimanda circa il 4% della luce (src/physics/vetro.ts), un vetro
 * doppio o triplo di più. Il riflesso è una copia speculare del paralume acceso dietro il piano del
 * vetro, ritagliata con la piramide occhio → bordi del vetro, così si vede solo attraverso il
 * vetro e solo da dentro la stanza. Tende e tapparelle chiuse lo coprono (sono davanti).
 *
 * L'intensità è la riflettanza a incidenza normale moltiplicata per `GUADAGNO_RIFLESSO`: lo schermo
 * non può mostrare quanto il paralume acceso sia più luminoso della stanza, quindi senza guadagno
 * un riflesso del 4–15% sparirebbe. È una scala di visualizzazione, non un dato.
 */
const GUADAGNO_RIFLESSO = 4;
const RAD = Math.PI / 180;

interface RiflessoProps {
  vetro: VetroScena;
  riflettanza: number;
  /** Trasformazione della lampada nella stanza (senza la traslazione della stanza). */
  matriceLampada: Matrix4;
  /** Traslazione della stanza nella scena: i piani di ritaglio sono in coordinate del mondo. */
  spostamento: Punto3;
  colore: Color;
  misure: MisureLampada;
  geometriaParalume: BufferGeometry | null;
}

function Riflesso({
  vetro,
  riflettanza,
  matriceLampada,
  spostamento,
  colore,
  misure,
  geometriaParalume,
}: RiflessoProps) {
  const gruppo = useRef<Group>(null);
  const materiale = useMemo(
    () =>
      new MeshBasicMaterial({
        transparent: true,
        blending: AdditiveBlending,
        depthWrite: false,
        toneMapped: false,
        side: DoubleSide,
        clippingPlanes: [new Plane(), new Plane(), new Plane(), new Plane()],
      }),
    [],
  );
  useEffect(() => () => materiale.dispose(), [materiale]);
  useEffect(() => {
    materiale.color.copy(colore).multiplyScalar(Math.min(1, riflettanza * GUADAGNO_RIFLESSO));
  }, [materiale, colore, riflettanza]);

  const matrice = useMemo(
    () => matriceSpecchio(vetro.angoli[0], vetro.normale).multiply(matriceLampada),
    [vetro, matriceLampada],
  );
  const angoliMondo = useMemo(() => {
    const t = new Vector3(...spostamento);
    return vetro.angoli.map((p) => p.clone().add(t)) as [Vector3, Vector3, Vector3, Vector3];
  }, [vetro, spostamento]);

  useFrame(({ camera }) => {
    const g = gruppo.current;
    if (!g) return;
    const piani = pianiRitaglio(
      camera.position,
      angoliMondo,
      vetro.normale,
      materiale.clippingPlanes as [Plane, Plane, Plane, Plane],
    );
    g.visible = piani !== null;
  });

  const { raggio, altezza, quota } = misure;
  return (
    <group ref={gruppo} matrixAutoUpdate={false} matrix={matrice}>
      <mesh
        position={geometriaParalume ? [0, quota, 0] : [0, quota + altezza / 2, 0]}
        geometry={geometriaParalume ?? undefined}
        material={materiale}
      >
        {!geometriaParalume && <cylinderGeometry args={[raggio, raggio, altezza, 48, 1, true]} />}
      </mesh>
    </group>
  );
}

export interface RiflessiVetriProps {
  aperture: Apertura[];
  misure: MisureStanza;
  /** Base della lampada nella stanza (m) e rotazione. */
  posizioneLampada: Punto3;
  rotazioneDeg: number;
  misureLampada: MisureLampada;
  geometriaParalume: BufferGeometry | null;
  spostamento: Punto3;
}

/** Riflessi della lampada accesa in tutti i vetri; va dentro il gruppo della stanza. */
export function RiflessiVetri({
  aperture,
  misure,
  posizioneLampada,
  rotazioneDeg,
  misureLampada,
  geometriaParalume,
  spostamento,
}: RiflessiVetriProps) {
  const statoLuce = useApp((s) => s.progetto.lampadina);
  const lampada = useApp((s) => s.progetto.lampada);
  const materialeParalume = useApp((s) => s.progetto.materiale);
  const colore = useMemo(() => {
    const { colore: luce, fattore } = luceScena(
      lampadinaInUso(lampadinaScelta(statoLuce), lampada),
      statoLuce,
    );
    // Come il bagliore del paralume in ModelloLampada: luce × tinta del filamento.
    return new Color(luce)
      .multiply(new Color(coloreParalume(materialeParalume)))
      .multiplyScalar(Math.min(1, fattore));
  }, [statoLuce, lampada, materialeParalume]);

  const vetri = useMemo(() => vetriRiflettenti(aperture, misure), [aperture, misure]);
  const [x, y, z] = posizioneLampada;
  const matriceLampada = useMemo(
    () =>
      new Matrix4()
        .makeTranslation(...inScena([x, y, z]))
        .multiply(new Matrix4().makeRotationY(rotazioneDeg * RAD)),
    [x, y, z, rotazioneDeg],
  );

  return (
    <>
      {vetri.map((v) => {
        const apertura = aperture.find((a) => a.id === v.id);
        return (
          <Riflesso
            key={v.id}
            vetro={v}
            riflettanza={riflettanzaLastre(LASTRE_VETRO[apertura?.vetro ?? 'singolo'])}
            matriceLampada={matriceLampada}
            spostamento={spostamento}
            colore={colore}
            misure={misureLampada}
            geometriaParalume={geometriaParalume}
          />
        );
      })}
    </>
  );
}
