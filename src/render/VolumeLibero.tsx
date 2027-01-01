import { useThree } from '@react-three/fiber';
import { useEffect, useMemo } from 'react';
import {
  BoxGeometry,
  BufferGeometry,
  CylinderGeometry,
  DoubleSide,
  EdgesGeometry,
  Float32BufferAttribute,
  LatheGeometry,
  Vector2,
  type Camera,
} from 'three';
import { profiloSpazio, type Occupato, type SpazioLibero } from '../geometry/spazioLibero.ts';

/**
 * Volume da lasciare libero intorno alla lampadina, sopra la vista della lampada. Sta su un livello
 * a parte: nel disegno a linee lo aggiunge DisegnoLinee dopo le linee, altrimenti le coprirebbe.
 */
export const LIVELLO_VOLUME = 1;

/** Colori di --successo, --pericolo e --testo (src/app/app.css), chiaro e scuro. */
const COLORI = {
  light: { libero: '#1f6b3a', occupato: '#b32527', parti: '#17171a' },
  dark: { libero: '#7fd39a', occupato: '#ff7b72', parti: '#f3f1ed' },
};

const MM = 0.001;
const LATI = 48;
const MERIDIANI = 8;

/** Linee del volume: un cerchio per ogni spigolo e qualche meridiano. */
function lineeVolume(profilo: readonly [number, number][]): BufferGeometry {
  const punti: number[] = [];
  const su = (r: number, y: number, angolo: number) =>
    punti.push(r * MM * Math.cos(angolo), y * MM, r * MM * Math.sin(angolo));
  const largo = Math.max(...profilo.map(([r]) => r));
  const fianco = profilo.filter(([r]) => r > largo - 1e-6);
  for (const [r, y] of [fianco[0], fianco[fianco.length - 1]].filter((p) => p !== undefined))
    for (let k = 0; k < LATI; k++) {
      su(r, y, (k / LATI) * 2 * Math.PI);
      su(r, y, ((k + 1) / LATI) * 2 * Math.PI);
    }
  for (let k = 0; k < MERIDIANI; k++) {
    const angolo = (k / MERIDIANI) * 2 * Math.PI;
    profilo.slice(1).forEach(([r, y], i) => {
      const [r0, y0] = profilo[i] ?? [r, y];
      su(r0, y0, angolo);
      su(r, y, angolo);
    });
  }
  return new BufferGeometry().setAttribute('position', new Float32BufferAttribute(punti, 3));
}

function mostraLivello(camera: Camera): () => void {
  camera.layers.enable(LIVELLO_VOLUME);
  return () => camera.layers.disable(LIVELLO_VOLUME);
}

export function VolumeLibero({
  spazio,
  occupato,
  tema,
}: {
  spazio: SpazioLibero;
  occupato: boolean;
  tema: 'light' | 'dark';
}) {
  const camera = useThree((s) => s.camera);
  useEffect(() => mostraLivello(camera), [camera]);
  const { solido, linee } = useMemo(() => {
    const profilo = profiloSpazio(spazio);
    return {
      solido: new LatheGeometry(
        profilo.map(([r, y]) => new Vector2(r * MM, y * MM)),
        LATI,
      ),
      linee: lineeVolume(profilo),
    };
  }, [spazio]);
  useEffect(
    () => () => {
      solido.dispose();
      linee.dispose();
    },
    [solido, linee],
  );
  return (
    <Velo
      solido={solido}
      linee={linee}
      colore={COLORI[tema][occupato ? 'occupato' : 'libero']}
      opacita={0.13}
    />
  );
}

/** Solido trasparente con le sue linee, sopra a tutto il resto. */
function Velo({
  solido,
  linee,
  colore,
  opacita,
}: {
  solido: BufferGeometry;
  linee: BufferGeometry;
  colore: string;
  opacita: number;
}) {
  return (
    <>
      <mesh geometry={solido} layers={LIVELLO_VOLUME} renderOrder={10}>
        <meshBasicMaterial
          color={colore}
          transparent
          opacity={opacita}
          side={DoubleSide}
          depthTest={false}
          depthWrite={false}
          toneMapped={false}
        />
      </mesh>
      <lineSegments geometry={linee} layers={LIVELLO_VOLUME} renderOrder={11}>
        <lineBasicMaterial
          color={colore}
          transparent
          opacity={0.75}
          depthTest={false}
          depthWrite={false}
          toneMapped={false}
        />
      </lineSegments>
    </>
  );
}

/** Portalampada, cavo e power bank: spazi che la lampada occupa già (grigi). */
export function VolumeOccupato({ parte, tema }: { parte: Occupato; tema: 'light' | 'dark' }) {
  const { solido, linee } = useMemo(() => {
    let corpo: BufferGeometry;
    if (parte.forma === 'cilindro') {
      const alto = (parte.a - parte.da) * MM;
      corpo = new CylinderGeometry(parte.raggio * MM, parte.raggio * MM, alto, 24).translate(
        0,
        parte.da * MM + alto / 2,
        0,
      );
    } else {
      const [x, y, z] = parte.centro;
      const [lungo, largo, alto] = parte.misure;
      // Dalle coordinate del generatore alla scena: (x, y, z) → (x, z, −y), come geometriaScena.ts.
      corpo = (
        parte.tondo
          ? new CylinderGeometry((alto / 2) * MM, (alto / 2) * MM, lungo * MM, 24).rotateZ(
              Math.PI / 2,
            )
          : new BoxGeometry(lungo * MM, alto * MM, largo * MM)
      )
        .rotateY((parte.gradi * Math.PI) / 180)
        .translate(x * MM, z * MM, -y * MM);
    }
    return { solido: corpo, linee: new EdgesGeometry(corpo, 30) };
  }, [parte]);
  useEffect(
    () => () => {
      solido.dispose();
      linee.dispose();
    },
    [solido, linee],
  );
  return <Velo solido={solido} linee={linee} colore={COLORI[tema].parti} opacita={0.2} />;
}
