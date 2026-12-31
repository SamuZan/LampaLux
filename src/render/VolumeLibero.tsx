import { useThree } from '@react-three/fiber';
import { useEffect, useMemo } from 'react';
import {
  BufferGeometry,
  DoubleSide,
  Float32BufferAttribute,
  LatheGeometry,
  Vector2,
  type Camera,
} from 'three';
import { profiloSpazio, type SpazioLibero } from '../geometry/spazioLibero.ts';

/**
 * Volume da lasciare libero intorno alla lampadina, sopra la vista della lampada. Sta su un livello
 * a parte: nel disegno a linee lo aggiunge DisegnoLinee dopo le linee, altrimenti le coprirebbe.
 */
export const LIVELLO_VOLUME = 1;

/** Colori di --successo e --pericolo (src/app/app.css), chiaro e scuro. */
const COLORI = {
  light: { libero: '#1f6b3a', occupato: '#b32527' },
  dark: { libero: '#7fd39a', occupato: '#ff7b72' },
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
  const colore = COLORI[tema][occupato ? 'occupato' : 'libero'];
  return (
    <>
      <mesh geometry={solido} layers={LIVELLO_VOLUME} renderOrder={10}>
        <meshBasicMaterial
          color={colore}
          transparent
          opacity={0.13}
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
